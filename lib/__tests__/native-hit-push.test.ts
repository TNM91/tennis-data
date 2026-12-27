import {afterEach,expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {sendDueGroupPracticePush,sendDueNativeHitPush,sendDuePartnerPracticePush} from '../native-hit-push'
import {deliverActivityNotifications,nativeActivityPushConfiguration} from '../native-activity-push-server'

vi.mock('server-only',()=>({}))
vi.mock('../native-activity-push-server',()=>({
  deliverActivityNotifications:vi.fn(),nativeActivityPushConfiguration:vi.fn(),
}))
const id=(n:number)=>'92ed28bf-1641-4bcf-a03c-'+String(n).padStart(12,'0')
const device=(n:number)=>({
  reminder_id:id(n),attempt_id:id(n+10),installation_id:id(n+20),profile_id:id(n+30),
  room_id:id(41),hit_id:id(42),device_token:'a'.repeat(64),updated_at:new Date().toISOString(),
  starts_at:new Date(Date.now()+60000).toISOString(),
})
function mockDatabase(claimed:ReturnType<typeof device>[],eligible:string[]) {
  const rpc=vi.fn((name:string,args:{p_members?:string[]})=>{
    if(name==='native_eligible_recipients')return {abortSignal:()=>({retry:()=>Promise.resolve({data:args.p_members,error:null})})}
    const data=name==='claim_native_hit_push'?claimed:name==='native_hit_push_current'?eligible.map(attempt_id=>({attempt_id})):null
    return {abortSignal:()=>({retry:()=>Promise.resolve({data,error:null})})}
  })
  return {rpc,service:{rpc} as unknown as SupabaseClient}
}
afterEach(()=>vi.resetAllMocks())

it('taps through to the confirmed partner practice with no court, person or recap in the push',async()=>{
 const row={...device(1),practice_id:id(60)}
 const rpc=vi.fn((name:string,args:{p_members?:string[]})=>{
  const data=name==='claim_partner_practice_push'?[row]:name==='partner_practice_push_current'?[{attempt_id:row.attempt_id}]:
   name==='native_eligible_recipients'?args.p_members:null
  return {abortSignal:()=>({retry:()=>Promise.resolve({data,error:null})})}
 })
 vi.mocked(nativeActivityPushConfiguration).mockReturnValue({} as NonNullable<ReturnType<typeof nativeActivityPushConfiguration>>)
 vi.mocked(deliverActivityNotifications).mockImplementation(async(requests,_config,payload)=>requests.map(({device,href,collapseId})=>{
  expect(collapseId).toBe(row.practice_id)
  expect(href).toBe('/chats?room='+row.room_id+'&practice='+row.practice_id)
  expect(payload(device.profile_id,href).aps.alert.body).toBe('Your practice is coming up.')
  return {device,result:{status:200},expired:false}
 }))
 expect(await sendDuePartnerPracticePush({rpc} as unknown as SupabaseClient)).toEqual({attempted:1,failed:0})
 expect(rpc.mock.calls.at(-1)?.[0]).toBe('finish_partner_practice_push')
})

it('sends only current claims, expires them at the provider immediately, and receipts each device independently',async()=>{
  const rows=Array.from({length:4},(_,i)=>device(i+1))
  const [sent,revoked,expired,unavailable]=rows
  const {rpc,service}=mockDatabase(rows,[sent.attempt_id,expired.attempt_id,unavailable.attempt_id])
  vi.mocked(nativeActivityPushConfiguration).mockReturnValue({} as NonNullable<ReturnType<typeof nativeActivityPushConfiguration>>)
  vi.mocked(deliverActivityNotifications).mockImplementation(async(requests,_config,payloadFor)=>{
    expect(requests.map(x=>x.device)).toEqual([sent,expired,unavailable])
    expect(requests.some(x=>x.device===revoked)).toBe(false)
    for(const {device,href,expiresAt,collapseId} of requests){
      expect(expiresAt).toBe(0)
      expect(collapseId).toBe(sent.room_id)
      expect(payloadFor(device.profile_id,href)).toEqual({
        aps:{alert:{title:'TenAceIQ',body:'Your hitting plan is coming up.'},sound:'default'},
        recipient:device.profile_id,href:'/chats?room='+sent.room_id+'&hit='+sent.hit_id,
      })
    }
    return [
      {device:sent,result:{status:200},expired:false},
      {device:expired,result:{status:410},expired:true},
      {device:unavailable,result:{status:503},expired:false},
    ]
  })
  expect(await sendDueNativeHitPush(service,sent.hit_id)).toEqual({attempted:3,failed:2})
  expect(rpc.mock.calls[0]).toEqual(['claim_native_hit_push',{p_hit:sent.hit_id}])
  expect(rpc.mock.calls.filter(([name])=>name==='finish_native_hit_push')).toEqual([
    ['finish_native_hit_push',{p_reminder:sent.reminder_id,p_installation:sent.installation_id,p_attempt:sent.attempt_id,p_expired_at:null}],
    ['finish_native_hit_push',{p_reminder:expired.reminder_id,p_installation:expired.installation_id,p_attempt:expired.attempt_id,p_expired_at:expired.updated_at}],
  ])
})

it('sends a generic group practice alert only for a current RSVP and receipts the correct device',async()=>{
 const rows=[1,2].map(n=>({...device(n),practice_id:id(50)}))
 const row=rows[0]
 const rpc=vi.fn((name:string,args:{p_members?:string[]})=>{
   const data=name==='claim_group_practice_push'?rows:name==='group_practice_push_current'?[{attempt_id:row.attempt_id}]:
     name==='native_eligible_recipients'?args.p_members:null
   return {abortSignal:()=>({retry:()=>Promise.resolve({data,error:null})})}
 })
 vi.mocked(nativeActivityPushConfiguration).mockReturnValue({} as NonNullable<ReturnType<typeof nativeActivityPushConfiguration>>)
 vi.mocked(deliverActivityNotifications).mockImplementation(async(requests,_config,payload)=>{
   expect(requests).toHaveLength(1)
   expect(payload(row.profile_id,requests[0].href)).toEqual({
     aps:{alert:{title:'TenAceIQ',body:'Your group practice is coming up.'},sound:'default'},
     recipient:row.profile_id,href:'/chats?room='+row.room_id+'&practice='+row.practice_id,
   })
   expect(requests[0].expiresAt).toBe(0)
   return [{device:row,result:{status:200},expired:false}]
 })
 expect(await sendDueGroupPracticePush({rpc} as unknown as SupabaseClient)).toEqual({attempted:1,failed:0})
 expect(rpc).toHaveBeenLastCalledWith('finish_group_practice_push',{p_reminder:row.reminder_id,p_installation:row.installation_id,
   p_attempt:row.attempt_id,p_expired_at:null})
})

it('separates offers from reminders in a mixed batch, drops expired holds and restricts direct checks to one practice',async()=>{
 const practice=id(50)
 const deadline=new Date(Date.now()+30000).toISOString()
 const expired=new Date(Date.now()-1000).toISOString()
 const rows=[deadline,null,expired,deadline].map((offer_until,index)=>({...device(index+1),practice_id:practice,offer_until}))
 const rpc=vi.fn((name:string,args:{p_members?:string[];p_practice?:string;p_attempts?:string[]})=>{
   const data=name==='claim_group_practice_push'?(args.p_practice?[rows[0]]:rows)
     :name==='group_practice_push_current'?rows.slice(0,3).filter(row=>args.p_attempts?.includes(row.attempt_id)).map(({attempt_id})=>({attempt_id}))
     :name==='native_eligible_recipients'?args.p_members:null
   return {abortSignal:()=>({retry:()=>Promise.resolve({data,error:null})})}
 })
 vi.mocked(nativeActivityPushConfiguration).mockReturnValue({} as NonNullable<ReturnType<typeof nativeActivityPushConfiguration>>)
 const messages:string[]=[]
 vi.mocked(deliverActivityNotifications).mockImplementation(async(requests,_config,payload)=>requests.map(({device,href,expiresAt})=>{
   expect(href).toBe('/chats?room='+rows[0].room_id+'&practice='+practice)
   expect(expiresAt).toBe(0)
   messages.push(payload(device.profile_id,href).aps.alert.body)
   return {device,result:{status:200},expired:false}
 }))
 const db={rpc} as unknown as SupabaseClient
 expect(await sendDueGroupPracticePush(db)).toEqual({attempted:2,failed:0})
 expect(messages).toEqual(['A practice spot is on hold for you. Tap to review it.','Your group practice is coming up.'])
 expect(await sendDueGroupPracticePush(db,practice)).toEqual({attempted:1,failed:0})
 expect(rpc).toHaveBeenCalledWith('claim_group_practice_push',{p_practice:practice})
 expect(messages[2]).toBe(messages[0])
 await expect(sendDueGroupPracticePush(db,id(51))).rejects.toThrow('Invalid reminder claim')
})

it('returns after one bounded claim lookup when no push is due',async()=>{
  const {rpc,service}=mockDatabase([],[])
  vi.mocked(nativeActivityPushConfiguration).mockReturnValue({} as NonNullable<ReturnType<typeof nativeActivityPushConfiguration>>)
  expect(await sendDueNativeHitPush(service)).toEqual({attempted:0,failed:0})
  expect(rpc).toHaveBeenCalledExactlyOnceWith('claim_native_hit_push',{})
  expect(deliverActivityNotifications).not.toHaveBeenCalled()
})
