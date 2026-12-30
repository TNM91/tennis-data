import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {GET,POST} from '../../app/api/mobile/first-party/player-chats/route'
import {playerChatTransport} from '../player-chats-transport'
import {playerChatEndpoint} from '../player-chats-contract'
import {chatHitChangesHeader} from '../chat-hit-contract'
import {exhibitionHeader,exhibitionScore,readExhibitions} from '../chat-exhibition'
import {readWeeklyPractice,weeklyPracticeHeader,weeklyStarts} from '../group-practice-contract'
import {exhibitionCalendar,exhibitionRematch} from '../../mobile/src/group-exhibition-card'

const {auth,rpc,notifyOffers,postResponse}=vi.hoisted(()=>({auth:vi.fn(),rpc:vi.fn(),notifyOffers:vi.fn(),postResponse:vi.fn()}))
vi.mock('next/server',async original=>({...await original<typeof import('next/server')>(),after:postResponse}))
vi.mock('@/lib/native-hit-push',()=>({nativeHitPushConfigured:()=>false,sendDueNativeHitPush:vi.fn(),sendDueGroupPracticePush:notifyOffers}))
vi.mock('@/lib/mobile-account-auth',async original=>({
  ...await original<typeof import('@/lib/mobile-account-auth')>(),
  verifiedAccount:auth,accountClient:()=>({rpc}),
}))
vi.mock('@/lib/team-branding-storage',()=>({loadTeamLogoUrls:async()=>new Map()}))

const owner='10000000-0000-4000-8000-000000000001'
const inviteId='10000000-0000-4000-8000-000000000002'
const expiresAt='2030-01-01T00:00:00Z'
const invite={action:'personal_invite' as const,token:'b'.repeat(64)}
const path='https://example.test'+playerChatEndpoint
const write=(data:object)=>POST(new Request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}))
const respond=(data:object)=>rpc.mockReturnValueOnce({retry:async()=>({data,error:null})})
beforeEach(()=>{
 vi.resetAllMocks()
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','local-fixture')
 auth.mockResolvedValue({user:{id:owner}})
})
afterEach(()=>{vi.unstubAllEnvs()})

it('checks shared proposals against the authenticated pair and refuses extra fields',async()=>{
 const id=crypto.randomUUID()
 const hit={action:'hit_propose',room:crypto.randomUUID(),id,date:'2030-01-01',time:'18:00',clubId:'vetta-west',matchedPlayer:inviteId}
 for(const bad of [{...hit,matchedPlayer:owner},{...hit,clubId:'unknown'},{...hit,courtNumber:0},{...hit,courtNumber:100},
   {...hit,courtNumber:'6'},{...hit,courtNumber:1.5},{...hit,offeredStarts:[]},{...hit,from:owner}]){
   expect((await write(bad)).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'shared_time_changed'})
 expect((await write(hit)).status).toBe(409)
 respond({code:'ok'})
 expect((await write({...hit,courtNumber:6})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_propose_shared_hit',{
   p_owner:owner,p_room:hit.room,p_hit:id,p_player:inviteId,p_club:'vetta-west',p_starts:'2030-01-02T00:00:00.000Z',p_court:6,
 })
})

it('only returns chosen starts and their intersection for the authenticated partner',async()=>{
 const start='2030-01-04T18:00:00.000Z',local='2030-01-04T12:00',revision='10000000-0000-4000-8000-000000000003'
 const action={action:'time_pick',id:inviteId,revision:null,picks:[{start,local}]}
 for(const bad of [{...action,owner},{...action,picks:[{start,local,address:'private'}]},
  {...action,picks:[]},{...action,picks:[...action.picks,...action.picks]},{...action,id:owner}]){
  expect((await write(bad)).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 const times={id:inviteId,mine:[start],shared:[start],revision,partnerIn:true,retryAt:null}
 respond({code:'ok',times:{...times,other:['private']}})
 const result=await write(action)
 expect(result.status).toBe(200)
 expect(result.headers.get('cache-control')).toContain('no-store')
 expect((await result.json()).times).toEqual(times)
 expect(rpc).toHaveBeenCalledWith('native_partner_times',{p_owner:owner,p_action:'time_pick',p_player:inviteId,p_revision:null,p_picks:action.picks})
 respond({code:'forbidden'})
 expect((await write({action:'time_check',id:inviteId})).status).toBe(403)
 respond({code:'stale'})
 expect((await write({action:'time_stop',id:inviteId,revision})).status).toBe(409)
 respond({code:'ok',times:{...times,mine:[]}})
 expect((await write({action:'time_check',id:inviteId})).status).toBe(503)
 const transport=playerChatTransport(owner,async()=>({status:200,data:{ok:true,releaseScope:'first-party',owner,times}}))
 await expect(transport.times({action:'time_check',id:owner})).rejects.toThrow()
})

it('keeps existing chat clients working when matching is unavailable',async()=>{
 const inbox={code:'ok',contacts:[],rooms:[],connections:{cards:[],history:[]}}
 rpc.mockReturnValueOnce({retry:async()=>({error:{code:'PGRST202'}})})
 respond(inbox)
 const r=await GET(new Request(path,{headers:{'X-TiQ-Connections':'1','X-TiQ-Partner-Times':'1'}}))
 expect(r.status).toBe(200)
 expect(rpc.mock.calls.map(call=>call[0])).toEqual(['native_partner_times','native_player_connections'])
 respond(inbox)
 await GET(new Request(path,{headers:{'X-TiQ-Connections':'1'}}))
 expect(rpc.mock.lastCall?.[0]).toBe('native_player_connections')
})

it('only offers a score reply on server-backed private requests and rejects forged decisions',async()=>{
 const id='10000000-0000-4000-8000-000000000003'
 const post={id,author:owner,name:'Jamie',body:'Score check requested\nTeam A vs B',createdAt:expiresAt}
 const room={id:inviteId,title:'Jamie',manage:false,group:false,more:false,messages:[post],members:[]}
 const read=async()=> (await (await GET(new Request(path+'?room='+inviteId))).json()).room.messages[0]
 respond({code:'ok',room})
 respond({code:'ok',states:{}})
 expect(await read()).not.toHaveProperty('scoreCheck')
 respond({code:'ok',room})
 respond({code:'ok',states:{[id]:'pending'}})
 expect(await read()).toHaveProperty('scoreCheck','pending')
 const reply={action:'score_check_reply',room:inviteId,id,decision:'confirmed'}
 for(const invalid of [{...reply,text:'override'},{...reply,owner},{...reply,decision:'pending'},
  {...reply,decision:'questioned',text:' '},{...reply,decision:'questioned',text:'x'.repeat(201)}]){
   expect((await write(invalid)).status).toBe(400)
 }
 respond({code:'stale'})
 expect((await write(reply)).status).toBe(409)
 respond({code:'forbidden'})
 expect((await write(reply)).status).toBe(403)
 respond({code:'ok'})
 expect((await write({...reply,decision:'questioned',text:' Check court 3. '})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_captain_score_check',{p_owner:owner,p_action:'reply',
  p_input:{room:inviteId,id,decision:'questioned',text:'Check court 3.'}})
})

it('joins only the signed-in player on distinct, reviewed dates in a single call',async()=>{
 const dates=Array.from({length:6},()=>({id:crypto.randomUUID(),revision:crypto.randomUUID()}))
 const join={action:'practice_join_dates',room:inviteId,dates}
 for(const bad of [[],[...dates,dates[0]],[dates[0],{...dates[0],id:dates[0].id.toUpperCase()}],
     [{id:dates[0].id}],[null],[{...dates[0],player:owner}]]){
   expect((await write({...join,dates:bad})).status).toBe(400)
 }
 expect((await write({...join,owner:inviteId})).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'ok'})
 expect((await write(join)).status).toBe(200)
 expect(rpc).toHaveBeenCalledTimes(1)
 expect(rpc).toHaveBeenCalledWith('native_join_practice_dates',{
   p_owner:owner,p_room:inviteId,p_ids:dates.map(d=>d.id),p_revisions:dates.map(d=>d.revision),
 })
 for(const [code,status] of [['stale',409],['full',409],['forbidden',403],['invalid',400]] as const){
   respond({code})
   expect((await write(join)).status).toBe(status)
 }
})

it('checks series and attendance inputs before calling the organizer RPCs',async()=>{
 const id=crypto.randomUUID(),player=crypto.randomUUID()
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10)
 const starts=weeklyStarts(date,'16:00',3),zone=Intl.DateTimeFormat().resolvedOptions().timeZone
 expect(starts.map(start=>new Date(start).getHours())).toEqual([16,16,16])
 expect(()=>weeklyStarts(date,'16:00',7)).toThrow()
 const schedule={action:'practice_weeks',id,room:inviteId,court:'Court 3',capacity:6,zone,starts}
 const mark={action:'practice_attendance',id,room:inviteId,player,previous:null,attended:true}
 for(const extra of [{owner},{zone:' '},{starts:starts.slice(0,1)},{starts:[...starts,...starts,...starts]},{capacity:33}]){
  expect((await write({...schedule,...extra})).status).toBe(400)
 }
 for(const extra of [{owner},{player:null},{previous:true},{attended:'yes'}]){
  expect((await write({...mark,...extra})).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'ok'})
 expect((await write(schedule)).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_group_practice_weeks',{
  p_owner:owner,p_id:id,p_room:inviteId,p_starts:starts,p_zone:zone,p_capacity:6,p_court:'Court 3',
 })
 respond({code:'ok'})
 expect((await write(mark)).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_group_practice_attendance',{
  p_owner:owner,p_room:inviteId,p_id:id,p_player:player,p_previous:null,p_attended:true,
 })
 for(const input of [schedule,mark]){
  respond({code:'forbidden'})
  expect((await write(input)).status).toBe(403)
  respond({code:'stale'})
  expect((await write(input)).status).toBe(409)
 }
})

it('shows the weekly capability only when deployed and strips attendance for players',async()=>{
 const first={id:crypto.randomUUID(),revision:crypto.randomUUID(),startsAt:expiresAt,court:'Court 1',capacity:4,
  mine:null,inCount:0,players:[]}
 const later={...first,id:crypto.randomUUID(),startsAt:'2030-01-08T00:00:00Z'}
 const record={id:crypto.randomUUID(),startsAt:'2026-10-10T10:00:00Z',court:'Court 2',
  players:[{id:owner,name:'Avery',attended:true}]}
 const weekly={later:[later],attendance:[record]}
 expect(()=>readWeeklyPractice({...weekly,later:[later,later]},first,true)).toThrow()
 expect(()=>readWeeklyPractice(weekly,null,true)).toThrow()
 const room={id:inviteId,title:'Tennis',group:true,manage:true,more:false,messages:[],members:[],practice:first,exhibitions:[]}
 const get=async()=>GET(new Request(path+'?room='+inviteId,{headers:{[exhibitionHeader]:'1',[weeklyPracticeHeader]:'1'}}))
 rpc.mockReturnValueOnce({retry:async()=>({error:{code:'PGRST202'}})})
 respond({code:'ok',room})
 expect((await (await get()).json()).room.weekly).toBeUndefined()
 expect(rpc).toHaveBeenLastCalledWith('native_chat_with_exhibitions',expect.anything())
 for(const manage of [true,false]){
  respond({code:'ok',room:{...room,manage,weekly}})
  const data=await (await get()).json()
  expect(data.room.weekly.attendance).toEqual(manage?[record]:[])
  expect(data.room.weekly.later).toHaveLength(1)
  expect(rpc).toHaveBeenLastCalledWith('native_chat_with_practice_dates',{p_owner:owner,p_room:inviteId})
 }
})

it('checks only the affected practice after edits, passes or withdrawals succeed',async()=>{
 const id=crypto.randomUUID(),revision=crypto.randomUUID(),target={room:inviteId,id}
 for(const change of [
  {action:'practice_reply',response:'out'},
  {action:'practice_leave_queue',revision,ticket:crypto.randomUUID()},
  {action:'practice_edit',startsAt:expiresAt,court:'Court 6',capacity:6,revision,request:crypto.randomUUID()},
 ]){
  respond({code:'ok'})
  expect((await write({...target,...change})).status).toBe(200)
  expect(postResponse).toHaveBeenCalledTimes(1)
  expect(notifyOffers).not.toHaveBeenCalled()
  await postResponse.mock.calls[0][0]()
  expect(notifyOffers).toHaveBeenCalledExactlyOnceWith({rpc},id)
  postResponse.mockClear()
  notifyOffers.mockClear()
 }
 respond({code:'ok'})
 expect((await write({...target,action:'practice_reply',response:'in'})).status).toBe(200)
 respond({code:'forbidden'})
 expect((await write({...target,action:'practice_reply',response:'out'})).status).toBe(403)
 expect(postResponse).not.toHaveBeenCalled()
})

it('updates only the signed-in practice reminder with supported times and current versions',async()=>{
 const id=crypto.randomUUID(),revision=crypto.randomUUID(),version=crypto.randomUUID()
 const choice={action:'practice_reminder',room:inviteId,id,revision,version,minutes:60}
 for(const edit of [{owner},{revision:null},{version:'stale'},{minutes:'120'},{minutes:90},{minutes:-1}]){
   expect((await write({...choice,...edit})).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 for(const minutes of [0,30,60,120,1440]){
   respond({code:'ok'})
   expect((await write({...choice,minutes})).status).toBe(200)
   expect(rpc).toHaveBeenLastCalledWith('native_group_practice_reminder',{
     p_owner:owner,p_room:inviteId,p_id:id,p_revision:revision,p_version:version,p_minutes:minutes,
   })
 }
 respond({code:'stale'})
 expect((await write(choice)).status).toBe(409)
 respond({code:'forbidden'})
 expect((await write(choice)).status).toBe(403)
})

it('limits practice holds to the signed-in player, current revision and exact waitlist ticket',async()=>{
 const id=crypto.randomUUID(),revision=crypto.randomUUID(),ticket=crypto.randomUUID()
 const target={room:inviteId,id,revision}
 for(const bad of [{action:'practice_claim'},{action:'practice_leave_queue',ticket:'bad'},
   {action:'practice_wait',owner},{action:'practice_wait',revision:null},{action:'practice_wait',ticket}]){
   expect((await write({...target,...bad})).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 for(const action of ['practice_wait','practice_claim','practice_leave_queue']){
  respond({code:'ok'})
  expect((await write({...target,action,...(action==='practice_wait'?{}:{ticket})})).status).toBe(200)
  expect(rpc).toHaveBeenLastCalledWith('native_group_practice_waitlist',{
   p_owner:owner,p_room:inviteId,p_id:id,p_revision:revision,p_ticket:action==='practice_wait'?null:ticket,p_action:action,
  })
 }
 for(const code of ['forbidden','stale','full','open']){
   respond({code})
   expect((await write({...target,action:'practice_claim',ticket})).status).toBe(code==='forbidden'?403:409)
 }
})

it('routes practice polls to a verified group member without accepting names, private calendars or unlisted courts',async()=>{
 const id=crypto.randomUUID(),starts=['2030-01-01T22:00:00.000Z','2030-01-02T00:00:00.000Z']
 const proposal={action:'poll_create',room:inviteId,id,clubId:'vetta-west',capacity:4,starts}
 const vote={action:'poll_vote',room:inviteId,id,starts:[]}
 for(const change of [{capacity:1},{capacity:33},{capacity:2.5},{starts:[]},{starts:[...starts,...starts]},
   {starts:[starts[1],starts[1]]},{clubId:'unlisted'},{court:'Home'},{calendar:[]},{player:owner}]){
   expect((await write({...proposal,...change})).status).toBe(400)
 }
 expect((await write({...vote,player:owner})).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'ok'})
 expect((await write({...proposal,starts:[...starts].reverse()})).status).toBe(200)
 const target={p_owner:owner,p_room:inviteId,p_id:id}
 expect(rpc).toHaveBeenLastCalledWith('native_group_practice_poll',{
  ...target,p_action:'poll_create',p_starts:starts,p_court:'Vetta West Racquet Sports',p_capacity:4,
 })
 respond({code:'ok'})
 expect((await write(vote)).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_group_practice_poll',{
  ...target,p_action:'poll_vote',p_starts:[],p_court:null,p_capacity:null,
 })
 respond({code:'forbidden'})
 expect((await write({action:'poll_cancel',room:inviteId,id})).status).toBe(403)
 respond({code:'stale'})
 expect((await write({action:'poll_post',room:inviteId,id,choice:starts[0]})).status).toBe(409)
 expect(rpc).toHaveBeenLastCalledWith('native_group_practice_poll',{
  ...target,p_action:'poll_post',p_starts:[starts[0]],p_court:null,p_capacity:null,
 })
})

it('returns poll totals and my own choices only, with no poll controls on older services or direct chats',async()=>{
 const room={id:inviteId,title:'Friday',group:true,manage:true,more:false,messages:[],members:[],practice:null}
 const get=async(fields:object)=>{
   respond({code:'ok',room:{...room,...fields}})
   return (await (await GET(new Request(path+'?room='+inviteId))).json()).room
 }
 const startsAt='2030-01-01T22:00:00.000Z'
 const practicePoll={id:crypto.randomUUID(),court:'Vetta West',capacity:4,replies:2,voted:true,
   options:[{startsAt,count:2,mine:true}]}
 expect(await get({})).not.toHaveProperty('practicePoll')
 expect(await get({practicePoll:null})).toHaveProperty('practicePoll',null)
 expect(await get({practicePoll:{...practicePoll,players:['secret']}})).toHaveProperty('practicePoll',practicePoll)
 expect(await get({group:false,practicePoll})).not.toHaveProperty('practicePoll')
})

it('uses only saved calendar references and public catalog data for partner replies',async()=>{
 const room={id:inviteId,title:'Jamie',group:false,manage:false,more:false,messages:[],members:[]}
 const id='10000000-0000-4000-8000-000000000003',recipient='10000000-0000-4000-8000-000000000004'
 const practice={event:'player-calendar-'+id,recipient,updatedAt:expiresAt,cardId:'return-depth-lane',clubId:'vetta-west',date:'2030-01-04',time:'17:30'}
 const send={action:'send',id,room:inviteId,text:'Join me?',practice}
 for(const change of [{event:'team-schedule-test'},{cardId:'unknown'},{clubId:'home'},{date:'2030-02-31'},{time:'27:10'},{location:'Private'},{goal:'Private'}]){
  expect((await write({...send,practice:{...practice,...change}})).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'ok'})
 expect(await (await write(send)).json()).toMatchObject({messageId:id})
 expect(rpc).toHaveBeenLastCalledWith('native_partner_practice',{p_owner:owner,p_room:inviteId,p_id:id,
  p_input:{...practice,response:'invite',text:'Join me?',drill:'Return Depth Lane',goal:expect.any(String),location:expect.stringMatching(/^Vetta West Racquet Sports — /)}})
 const reply={action:'partner_reply',id:recipient,room:inviteId,offer:id,response:'accept'}
 expect((await write({...reply,time:'20:00'})).status).toBe(400)
 expect((await write({...reply,response:'suggest',date:practice.date,time:''})).status).toBe(400)
 respond({code:'stale'})
 expect((await write(reply)).status).toBe(409)
 respond({code:'ok'})
 expect((await write({...reply,response:'suggest',date:practice.date,time:'18:00'})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_partner_practice',{p_owner:owner,p_room:inviteId,p_id:recipient,
  p_input:{response:'suggest',offer:id,date:practice.date,time:'18:00'}})
 const offer={id,by:recipient,date:practice.date,time:practice.time,cardId:practice.cardId}
 respond({code:'ok',room})
 respond({hit:null,partnerOffer:{...offer,event:practice.event,goal:'private goal'}})
 const data=await (await GET(new Request(path+'?room='+inviteId,{headers:{[chatHitChangesHeader]:'1','X-TiQ-Partner-Practice':'1'}}))).json()
 expect(data.room.partnerOffer).toEqual(offer)
})

it('uses the public one-round goal and keeps new drill links compatible with older chat builds',async()=>{
 const room={id:inviteId,title:'Jamie',group:false,manage:false,more:false,messages:[],members:[]}
 const id=crypto.randomUUID(),recipient=crypto.randomUUID(),myEvent='player-calendar-'+crypto.randomUUID()
 const slot={cardId:'crosscourt-consistency',date:'2030-01-04',time:'17:30'}
 const practice={...slot,event:myEvent,recipient,updatedAt:expiresAt,oneRound:true}
 respond({code:'ok'})
 expect((await write({action:'send',id,room:inviteId,text:'Want to practice?',practice})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_partner_practice',expect.objectContaining({
  p_input:expect.objectContaining({goal:expect.stringMatching(/^5 min · /),drill:'Crosscourt Consistency'})
 }))
 const offer={id,by:recipient,...slot}
 const session={...slot,id:crypto.randomUUID(),phase:'playing',revision:id,phone:true,minutes:0,muted:false,shared:false,partnerShared:false}
 const original={...session,id:crypto.randomUUID(),cardId:'return-depth-lane'}
 const load=async(expanded:boolean)=>{
  respond({code:'ok',room})
  respond({hit:null,partnerOffer:offer,partnerSessions:[{...session,myEvent,privateNotes:'private'},{...original,myEvent:'player-calendar-'+id}]})
  const headers={[chatHitChangesHeader]:'1','X-TiQ-Partner-Practice':'1','X-TiQ-Partner-Formats':expanded?'1':'0'}
  return (await (await GET(new Request(path+'?room='+inviteId,{headers}))).json()).room
 }
 const old=await load(false),modern=await load(true)
 expect(old.partnerOffer).toBeNull()
 expect(old.partnerSessions).toEqual([original])
 expect(modern.partnerOffer).toEqual(offer)
 expect(modern.partnerSessions).toEqual([{...session,myEvent},{...original,myEvent:'player-calendar-'+id}])
})

it('only takes the verified caller and the allowed fields for an accepted session',async()=>{
 const room={id:inviteId,title:'Jamie',group:false,manage:false,more:false,messages:[],members:[]}
 const id='10000000-0000-4000-8000-000000000003',practice='10000000-0000-4000-8000-000000000004'
 const input={action:'partner_reminder',room:inviteId,id,practice,revision:practice,minutes:30}
 for(const change of [{minutes:5},{player:owner},{action:'partner_arrival',arrival:'here'},{revision:id},{action:'partner_recap',win:'Test',next:'This'}]){
  expect((await write({...input,...change})).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'ok'})
 expect(await (await write(input)).json()).toMatchObject({ok:true,revision:id})
 expect(rpc).toHaveBeenLastCalledWith('native_partner_session',{p_owner:owner,p_room:inviteId,p_id:id,
  p_input:{action:'partner_reminder',practice,revision:practice,minutes:30}})
 respond({code:'paused'})
 expect((await write(input)).status).toBe(409)
 const recap={action:'partner_recap',room:inviteId,id,practice,revision:practice,win:'Great returns',next:'Work on pace'}
 expect((await write({...recap,win:'  '})).status).toBe(400)
 expect((await write({...recap,next:'Retry\nlater'})).status).toBe(400)
 respond({code:'ok'})
 expect(await (await write(recap)).json()).toMatchObject({ok:true,messageId:id})
 const again={action:'partner_again',room:inviteId,id,practice,revision:practice,cardId:'return-depth-lane',date:'2030-01-04',time:'17:30',focus:' Deep returns ',clubId:'vetta-west'}
 for(const edit of [{location:'Private court'},{recipient:owner},{focus:'   '},{clubId:'unknown'},{date:'2030-02-30'},{time:'32:45'},{focus:'a'.repeat(161)}]){
  expect((await write({...again,...edit})).status).toBe(400)
 }
 respond({code:'ok'})
 expect(await (await write(again)).json()).toMatchObject({ok:true,messageId:id})
 expect(rpc).toHaveBeenLastCalledWith('native_partner_session',{p_owner:owner,p_room:inviteId,p_id:id,
  p_input:{action:'partner_again',practice,revision:practice,cardId:again.cardId,date:again.date,time:'17:30',
    focus:'Deep returns',clubId:'vetta-west',location:expect.stringContaining('Vetta West Racquet Sports — ')}})
 respond({code:'busy'})
 expect((await write(again)).status).toBe(409)
 const session={id:practice,cardId:'return-depth-lane',date:'2030-01-04',time:'17:30',phase:'playing',revision:id,phone:true,
  minutes:0,muted:false,shared:false,partnerShared:true,partnerArrival:'here'}
 respond({code:'ok',room})
 respond({hit:null,partnerSessions:[{...session,event:'private',partnerMinutes:120,personalNotes:'hidden'}]})
 const data=await (await GET(new Request(path+'?room='+inviteId,{headers:{[chatHitChangesHeader]:'1','X-TiQ-Partner-Practice':'1'}}))).json()
 expect(data.room.partnerSessions).toEqual([session])
})

it('offers times only with database support and shares just the offered starts and club',async()=>{
 const room={id:inviteId,title:'Jamie',group:false,manage:false,more:false,messages:[],members:[]}
 const read=async()=> (await GET(new Request(path+'?room='+inviteId,{headers:{[chatHitChangesHeader]:'1'}}))).json()
 respond({code:'ok',room})
 respond({hit:null})
 expect((await read()).room.canOfferTimes).toBe(false)
 const id=crypto.randomUUID()
 const offeredStarts=['2030-01-01T22:00:00.000Z','2030-01-02T00:00:00.000Z']
 const proposal={action:'hit_propose',room:inviteId,id,date:'2030-01-01',time:'18:00',clubId:'vetta-west',offeredStarts}
 respond({code:'ok',room})
 respond({hit:{...proposal,proposedBy:owner,status:'proposed',startsAt:offeredStarts[1]},canOfferTimes:true})
 expect((await read()).room).toMatchObject({canOfferTimes:true,hit:{offeredStarts}})
 expect((await write({...proposal,calendar:[]})).status).toBe(400)
 respond({code:'ok'})
 expect((await write(proposal)).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_chat_hit_options',{
  p_owner:owner,p_room:inviteId,p_hit:id,p_action:'hit_propose',p_club:'vetta-west',p_starts:offeredStarts,
 })
 const reply={action:'hit_reply',room:inviteId,id,response:'accepted',choice:offeredStarts[0]}
 respond({code:'hit_stale'})
 expect((await write(reply)).status).toBe(409)
 expect(rpc).toHaveBeenLastCalledWith('native_chat_hit_options',{
  p_owner:owner,p_room:inviteId,p_hit:id,p_action:'hit_reply',p_club:null,p_starts:[reply.choice],
 })
 respond({code:'ok'})
 expect((await write({action:'hit_reply',room:inviteId,id,response:'accepted'})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_write_chat_hit',expect.objectContaining({p_response:'accepted'}))
})

it('binds safety reports to the signed-in player and never trusts a supplied sender',async()=>{
 const report={action:'report_block',room:inviteId,id:'10000000-0000-4000-8000-000000000003',text:'youth_safety'}
 for(const invalid of [{...report,text:'unknown'},{...report,target:owner},{...report,owner:inviteId},{...report,body:'text'}]){
  expect((await write(invalid)).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'ok'})
 expect(await (await write(report)).json()).toEqual({ok:true,owner,releaseScope:'first-party'})
 expect(rpc).toHaveBeenCalledWith('native_player_message_safety',{p_owner:owner,p_room:report.room,p_message:report.id,p_reason:'youth_safety',p_block:true})
 respond({code:'forbidden'})
 expect((await write({...report,action:'report'})).status).toBe(403)
 expect(rpc).toHaveBeenLastCalledWith('native_player_message_safety',expect.objectContaining({p_block:false}))
 rpc.mockReturnValueOnce({retry:async()=>({error:{code:'PGRST202'}})})
 expect((await write(report)).status).toBe(503)
 expect(rpc).toHaveBeenCalledTimes(3)
})

it('keeps rematches on the same Central weekday across DST and starts with a new lineup',()=>{
 const game={id:inviteId,startsAt:'2027-03-06T00:00:00Z',upcoming:false,spots:2 as const,clubId:'vetta-concord',
  playing:true,players:[{id:owner,name:'You'},{id:inviteId,name:'Avery'}],count:2,result:{score:'6-4',partner:null,wins:1,losses:0}}
 expect(exhibitionRematch(game,Date.parse('2027-03-13T00:00:00Z'))).toEqual({
  kind:'plan',rematch:inviteId,date:'2027-03-19',time:'18:00',clubId:'vetta-concord',spots:2,
 })
 expect(exhibitionRematch(game,Date.parse('2027-03-19T21:00:00Z'))).toMatchObject({date:'2027-03-19',time:'18:00'})
 expect(exhibitionRematch({...game,startsAt:'2027-03-07T08:30:00Z'},Date.parse('2027-03-08T00:00:00Z')))
  .toMatchObject({date:'2027-03-14',time:''})
})

it('binds a private replacement request to one vacancy and accepts no recipient list',async()=>{
 const action={action:'exhibition_sub',id:crypto.randomUUID(),room:inviteId,opening:crypto.randomUUID()}
 for(const extra of [{owner},{opening:''},{target:owner},{recipients:[owner]},{message:'send this'}]){
  expect((await write({...action,...extra})).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 for(const [code,status] of [['ok',200],['none',409],['stale',409],['forbidden',403]]){
  respond({code})
  expect((await write(action)).status).toBe(status)
  expect(rpc).toHaveBeenLastCalledWith('native_request_exhibition_sub',{
   p_owner:owner,p_room:inviteId,p_id:action.id,p_opening:action.opening,
  })
 }
})

it('restricts exhibitions to the signed-in account, a listed club and two or four players',async()=>{
 const plan={action:'exhibition_create',room:inviteId,id:crypto.randomUUID(),spots:4,clubId:'vetta-concord',date:'2030-01-01',time:'18:00'}
 const result={action:'exhibition_score',room:inviteId,id:plan.id,score:'6–4  3-6 10-8',partner:inviteId}
 for (const extra of [{owner},{spots:6},{spots:3},{clubId:'my house'},{date:'2030-02-31'},{league:inviteId},{players:[owner]}]) {
  expect((await write({...plan,...extra})).status).toBe(400)
 }
 for (const extra of [{won:false},{score:'W-DEFAULT'},{score:'6-2, 3-6'},{score:'6-3,6-4,1-0'},{partner:'someone'}]) {
  expect((await write({...result,...extra})).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 respond({code:'ok'})
 expect((await write(plan)).status).toBe(200)
 expect(rpc).toHaveBeenCalledWith('native_chat_exhibition_action',expect.objectContaining({
  p_owner:owner,p_starts:'2030-01-02T00:00:00.000Z',p_club:'vetta-concord',p_spots:4,
 }))
 respond({code:'ok'})
 expect((await write(result)).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_chat_exhibition_action',expect.objectContaining({
  p_owner:owner,p_score:'6-4, 3-6, 10-8',p_won:true,p_partner:inviteId,
 }))
 respond({code:'full'})
 expect((await write({action:'exhibition_reply',room:inviteId,id:plan.id,playing:true})).status).toBe(409)
 expect(exhibitionScore('4-6')).toEqual({score:'4-6',won:false})
 expect(exhibitionScore('7-6')).toEqual({score:'7-6',won:true})
 expect(exhibitionScore('6-5')).toBeNull()
})

it('only returns exhibitions to supported group rooms and exports no roster or score',async()=>{
 const card={id:crypto.randomUUID(),startsAt:'2030-01-02T00:00:00Z',clubId:'vetta-concord',upcoming:true,
  spots:2,count:1,playing:true,players:[{id:owner,name:'Avery',phone:'secret'}],result:null}
 const room={id:inviteId,title:'Tennis',group:true,manage:true,more:false,messages:[],members:[],exhibitions:[card]}
 const query=path+'?room='+inviteId
 respond({code:'ok',room:{...room,exhibitions:undefined}})
 expect((await (await GET(new Request(query))).json()).room.exhibitions).toBeUndefined()
 expect(rpc).toHaveBeenLastCalledWith('native_player_chat_room_with_practice',expect.anything())
 const get=async()=>GET(new Request(query,{headers:{[exhibitionHeader]:'1'}}))
 rpc.mockReturnValueOnce({retry:async()=>({error:{code:'PGRST202'}})})
 respond({code:'ok',room:{...room,exhibitions:undefined}})
 expect((await (await get()).json()).room.id).toBe(inviteId)
 expect(rpc).toHaveBeenLastCalledWith('native_player_chat_room_with_practice',expect.anything())
 respond({code:'ok',room})
 const data=await (await get()).json()
 expect(rpc).toHaveBeenLastCalledWith('native_chat_with_exhibitions',expect.objectContaining({p_owner:owner,p_room:inviteId}))
 expect(data.room.exhibitions[0].players).toEqual([{id:owner,name:'Avery'}])
 const calendar=exhibitionCalendar(data.room.exhibitions[0])
 expect(calendar).toContain('DTSTART:20300102T000000Z')
 expect(calendar).toContain('Vetta Concord')
 expect(calendar).not.toMatch(/Avery|secret|score|URL:/i)
 respond({code:'ok',room:{...room,group:false}})
 expect((await (await get()).json()).room.exhibitions).toBeUndefined()
 for (const invalid of [[card,card],[{...card,count:3}],[{...card,upcoming:false}],[{...card,result:{score:'6-4'}}]]) {
  expect(()=>readExhibitions(invalid)).toThrow()
 }
})

it('rejects signed-out creation and refuses to receive a recipient, a room or another account',async()=>{
 auth.mockResolvedValueOnce(null)
 expect((await write(invite)).status).toBe(401)
 for(const extra of [{phone:'5551234567'},{email:'player@example.test'},{name:'Sam'},{room:inviteId},{owner}]){
  expect((await write({...invite,...extra})).status).toBe(400)
 }
 expect((await write({action:'revoke_personal',id:inviteId,token:invite.token})).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
})

it('exposes only revocable references to the sender and reuses the signed-in player for revocation',async()=>{
 respond({code:'ok',inviteId,expiresAt})
 const created=await write(invite)
 expect(created.headers.get('cache-control')).toContain('no-store')
 expect(await created.json()).toEqual({ok:true,owner,releaseScope:'first-party',inviteId,expiresAt})
 expect(rpc).toHaveBeenCalledWith('native_player_chats_action',expect.objectContaining({p_action:'personal_invite',p_owner:owner,p_token:invite.token,p_room:null}))
 respond({code:'ok',rooms:[],contacts:[],personalInvites:[{id:inviteId,expiresAt,token:invite.token,phone:'5551234567'}]})
 const inbox=await GET(new Request(path))
 expect(await inbox.json()).toEqual({ok:true,owner,releaseScope:'first-party',rooms:[],contacts:[],personalInvites:[{id:inviteId,expiresAt}]})
 respond({code:'ok'})
 expect((await write({action:'revoke_personal',id:inviteId})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_player_chats_action',expect.objectContaining({p_action:'revoke_personal',p_owner:owner,p_id:inviteId,p_token:null}))
})

it('does not prepare an invitation from an incomplete response or another session',async()=>{
 for (const data of [{owner,expiresAt},{owner,inviteId},{owner:inviteId,inviteId,expiresAt}]){
  const transport=playerChatTransport(owner,async()=>({status:200,data:{ok:true,releaseScope:'first-party',...data}}))
  await expect(transport.act(invite)).rejects.toThrow()
 }
})
