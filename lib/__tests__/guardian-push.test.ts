import type {SupabaseClient} from '@supabase/supabase-js'
import {beforeEach,expect,it,vi} from 'vitest'
import {guardianEventKey,readGuardianAlert} from '../guardian-alert'
import {guardianPayload,sendGuardianAlert} from '../guardian-push-server'

const provider=vi.hoisted(()=>vi.fn())
vi.mock('server-only',()=>({}))
vi.mock('../native-activity-push-server',()=>({
 nativeActivityPushConfiguration:()=>({apple:{},android:{}}),
 deliverActivityNotifications:provider
}))
const id=(n:number)=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0')
const actor=id(1),scope=id(2),post=id(3),handle=id(4)
const event=guardianEventKey({action:'school',intent:'record',scope,post,handle,revision:0,
 attendance:'present',cue:'split',medal:'effort',drill:'wall-rally-rhythm'})
const device=(n:number)=>({installation_id:id(100+n),profile_id:id(200+n),routing:id(300+n),
 updated_at:'2026-12-28T08:10:00Z',device_token:n%2?'fcm:'+id(400+n):n.toString(16).padStart(64,'a')})
function backend(devices:ReturnType<typeof device>[],eligible:string[]){
 const rpc=vi.fn((name:string)=>({
  abortSignal:()=>({retry:async()=>({data:name==='claim_guardian_alert'?devices:eligible,error:null})})
 }))
 return {rpc,service:{rpc} as unknown as SupabaseClient}
}
beforeEach(()=>provider.mockReset().mockResolvedValue([]))

it('projects only the saved event key and excludes family actions from dispatch',()=>{
 expect(event).toEqual({scope,post,handle,intent:'record',revision:0})
 expect(guardianEventKey({action:'school',scope,intent:'guardianReport',topic:'conduct'})).toBeNull()
 expect(guardianEventKey({action:'school',scope,intent:'guardianDecision',post,revision:1,enabled:true})).toBeNull()
 expect(guardianEventKey({action:'school',scope,intent:'overview'})).toBeNull()
})
it('checks delivery eligibility, bounds APNs and FCM batches and sends a generic notification only',async()=>{
 const devices=Array.from({length:15},(_,i)=>device(i))
 const {service,rpc}=backend(devices,[actor,...devices.slice(0,14).map(d=>d.profile_id)])
 await sendGuardianAlert(service,actor,event)
 expect(rpc).toHaveBeenCalledWith('claim_guardian_alert',{p_actor:actor,p_input:event})
 expect(provider.mock.calls.map(call=>call[0].length)).toEqual([12,2])
 const sent=provider.mock.calls.flatMap(call=>call[0])
 expect(sent.map(r=>r.device)).toEqual(devices.slice(0,14))
 for(const {device:d,href,expiresAt} of sent){
  expect(expiresAt).toBe(0)
  expect(href).toBe('/alerts?family='+d.routing)
  const payload=guardianPayload(d.profile_id,href)
  expect(payload).toEqual({recipient:d.profile_id,href,aps:{alert:{title:'TenAceIQ',body:'Open the app to review an update.'},sound:'default'}})
  expect(readGuardianAlert(payload,d.profile_id)).toBe(d.routing)
  expect(readGuardianAlert(payload,actor)).toBeNull()
 }
})
it('stops for restricted senders, unexpected registrations and duplicate tokens',async()=>{
 const d=device(1)
 await sendGuardianAlert(backend([d],[d.profile_id]).service,actor,event)
 for(const rows of [[d,d],[{...d,profile_id:actor}],[{...d,routing:'bad'}],[{...d,device_token:'bad'}]]){
  await expect(sendGuardianAlert(backend(rows,[actor,d.profile_id]).service,actor,event)).rejects.toThrow()
 }
 expect(provider).not.toHaveBeenCalled()
})
