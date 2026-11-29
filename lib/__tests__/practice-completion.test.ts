import {beforeEach,describe,it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {GET,POST} from '../../app/api/mobile/first-party/practice-completion/route'
import {confirmPracticeCompletion,enrichPracticeCompletions,practiceCompletionView,practiceCompletionNamespace} from '../practice-completion'
import {readPracticeCompletionWrite,readPracticeSession} from '../practice-completion-contract'
import type {PlayerCalendarItem} from '../player-calendar-items'
import nextConfig from '../../next.config'
const state=vi.hoisted(()=>({verified:true,client:null as unknown,item:null as unknown,goals:[] as Record<string,unknown>[],sessions:[] as Record<string,unknown>[],queries:[] as string[],fail:false,changeAfterInsert:false,writes:0}))
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',eventId='player-calendar-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId='level-up-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
vi.mock('../mobile-account-auth',async original=>({...await original<typeof import('../mobile-account-auth')>(),verifiedAccount:vi.fn(async()=>state.verified?{user:{id:owner},token:'synthetic'}:null),accountClient:vi.fn(()=>state.client)}))
vi.mock('../native-calendar',async original=>({...await original<typeof import('../native-calendar')>(),calendarPersonal:vi.fn(async(_client,account,id)=>account===owner&&(state.item as PlayerCalendarItem)?.id===id?structuredClone(state.item):null)}))
const item=():PlayerCalendarItem=>({id:eventId,title:'Serve practice',date:'2026-11-29',time:'18:00',location:'Home courts',kind:'practice',recurrenceRule:'',availabilityStatus:'',createdAt:'2026-11-20T12:00:00Z',updatedAt:'2026-11-24T12:00:00Z',practiceFocus:{cardId:'serve-target-call',target:'Seven of ten serves in.'}})
const row=(id=sessionId)=>({id,player_user_id:owner,focus_id:'serve-target-call',session_json:{cardId:'serve-target-call'},drill_title:'Serve Target Call',rating:4,note:'Practice target: Seven of ten serves in.\nI made eight.',elapsed_seconds:180,completed_at:'2026-11-25T12:00:00Z',shared_with_coach:false,access_mode:'player_plus'})
class Query{
 filters:((r:Record<string,unknown>)=>boolean)[]=[];maximum=Infinity;sort='';insert:Record<string,unknown>|null=null
 constructor(readonly table:string){state.queries.push(table)}
 select(){return this} eq(key:string,value:unknown){this.filters.push(r=>r[key]===value);return this} in(key:string,values:unknown[]){this.filters.push(r=>values.includes(r[key]));return this} gte(key:string,value:string){this.filters.push(r=>String(r[key])>=value);return this} limit(value:number){this.maximum=value;return this} order(key:string){this.sort=key;return this}
 upsert(value:Record<string,unknown>,options:Record<string,unknown>){expect(options).toEqual({onConflict:'user_id,player_id,goal_id',ignoreDuplicates:true});this.insert=value;return this}
 async result(){
  if(state.fail)return {data:null,error:Error('Synthetic unavailable')}
  if(this.insert){state.writes++;const value=this.insert;if(!state.goals.some(r=>r.user_id===value.user_id&&r.player_id===value.player_id&&r.goal_id===value.goal_id))state.goals.push(structuredClone(value));if(state.changeAfterInsert)(state.item as PlayerCalendarItem).date='2026-12-02';return {data:null,error:null}}
  const rows=(this.table==='my_lab_goals'?state.goals:state.sessions).filter(r=>this.filters.every(test=>test(r))).sort((a,b)=>String(b[this.sort]).localeCompare(String(a[this.sort]))).slice(0,this.maximum)
  return {data:structuredClone(rows),error:null}
 }
 then<T=unknown,U=never>(resolve?:((v:Awaited<ReturnType<Query['result']>>)=>T|PromiseLike<T>)|null,reject?:((e:unknown)=>U|PromiseLike<U>)|null){return this.result().then(resolve,reject)}
}
beforeEach(()=>{state.verified=true;state.item=item();state.goals=[];state.sessions=[row()];state.queries=[];state.writes=0;state.fail=false;state.changeAfterInsert=false;state.client={from:(table:string)=>new Query(table)}})
const client=()=>state.client as SupabaseClient
const write=()=>({eventId,sessionId,expectedUpdatedAt:item().updatedAt})
const request=(body:unknown)=>new Request('https://synthetic.invalid/api/mobile/first-party/practice-completion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
describe('private practice completion',()=>{
 it('keeps private calendar responses from inheriting the public referrer policy',async()=>{
  const rules=await nextConfig.headers!()
  const policy=(path:string)=>rules.filter(rule=>rule.source===path||rule.source.startsWith('/((')&&new RegExp('^'+rule.source+'$').test(path)).flatMap(rule=>rule.headers.filter(header=>header.key.toLowerCase()==='referrer-policy').map(header=>header.value)).at(-1)
  expect(policy('/api/mobile/first-party/calendar')).toBe('no-referrer')
  expect(policy('/api/mobile/first-party/practice-completion')).toBe('no-referrer')
  expect(policy('/')).toBe('strict-origin-when-cross-origin')
 })
 it('requires review-bound exact IDs and rejects forged owners and malformed session proof',()=>{
  expect(readPracticeCompletionWrite(write())).toEqual(write())
  for(const bad of [{...write(),owner:other},{...write(),eventId:'team-schedule-one'},{...write(),sessionId:'title-match'},{...write(),expectedUpdatedAt:''}])expect(()=>readPracticeCompletionWrite(bad)).toThrow()
  expect(()=>readPracticeSession({id:sessionId,cardId:'serve-target-call',drillTitle:'Serve',rating:6,note:'',elapsedSeconds:0,completedAt:item().updatedAt})).toThrow()
 })
 it('reads candidates without a write, confirms once and reuses the immutable receipt on retry',async()=>{
  const before=await practiceCompletionView(client(),owner,eventId)
  expect(before.completion).toBeNull();expect(before.candidates).toHaveLength(1);expect(state.writes).toBe(0)
  const first=await confirmPracticeCompletion(client(),owner,write()),again=await confirmPracticeCompletion(client(),owner,write())
  expect(first.completion).toMatchObject({state:'completed',sessionId});expect(again.completion).toEqual(first.completion)
  expect(state.goals).toHaveLength(1);expect(state.writes).toBe(1);expect(state.sessions).toHaveLength(1)
  expect(state.goals[0]).toMatchObject({user_id:owner,player_id:practiceCompletionNamespace,goal_id:eventId})
  expect(JSON.stringify(state.goals[0])).not.toContain('I made eight')
 })
 it('returns at most ten candidates and cannot use another owner, another drill or a shared session',async()=>{
  state.sessions=Array.from({length:12},(_,n)=>row('level-up-aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0')))
  expect((await practiceCompletionView(client(),owner,eventId)).candidates).toHaveLength(10)
  for(const patch of [{player_user_id:other},{focus_id:'return-depth-lane',session_json:{cardId:'return-depth-lane'}},{shared_with_coach:true}]){
   state.sessions=[{...row(),...patch}];await expect(confirmPracticeCompletion(client(),owner,write())).rejects.toThrow();expect(state.goals).toHaveLength(0)
  }
 })
 it('allows an explicitly reviewed historical session without guessing from its date',async()=>{
  state.sessions=[{...row(),completed_at:'2026-10-01T12:00:00Z'}]
  expect((await confirmPracticeCompletion(client(),owner,write())).completion?.state).toBe('completed')
 })
 it('rejects stale schedule review and does not claim a changed or missing session is current completion',async()=>{
  await expect(confirmPracticeCompletion(client(),owner,{...write(),expectedUpdatedAt:'2026-11-23T12:00:00Z'})).rejects.toThrow(/changed/)
  await confirmPracticeCompletion(client(),owner,write());(state.item as PlayerCalendarItem).location='Different courts'
  expect((await practiceCompletionView(client(),owner,eventId)).completion?.state).toBe('changed')
  state.sessions=[];expect((await practiceCompletionView(client(),owner,eventId)).completion).toEqual({state:'unavailable'})
 })
 it('keeps a schedule change during confirmation separate from its earlier saved receipt',async()=>{
  state.changeAfterInsert=true
  expect((await confirmPracticeCompletion(client(),owner,write())).completion?.state).toBe('changed')
  expect(state.goals).toHaveLength(1)
 })
 it('has one winner for competing session confirmations and never writes a training session',async()=>{
  const next='level-up-cccccccc-cccc-4ccc-8ccc-cccccccccccc';state.sessions.push(row(next))
  const results=await Promise.allSettled([confirmPracticeCompletion(client(),owner,write()),confirmPracticeCompletion(client(),owner,{...write(),sessionId:next})])
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);expect(state.goals).toHaveLength(1);expect(state.sessions).toHaveLength(2)
 })
 it('enriches eligible practices in batches, skips unused data and labels failed reads unavailable',async()=>{
  expect(await enrichPracticeCompletions(client(),owner,[{...item(),kind:'match',practiceFocus:undefined}])).toHaveLength(1);expect(state.queries).toHaveLength(0)
  await confirmPracticeCompletion(client(),owner,write());state.queries=[]
  const marked=await enrichPracticeCompletions(client(),owner,[item()]);expect(marked[0].practiceCompletion?.state).toBe('completed');expect(state.queries).toEqual(['my_lab_goals','level_up_sessions'])
  state.fail=true;expect((await enrichPracticeCompletions(client(),owner,[item()]))[0].practiceCompletion).toEqual({state:'unavailable'})
 })
 it('requires verified authentication and returns only private, noncached first-party results',async()=>{
  state.verified=false;expect((await POST(request(write()))).status).toBe(401);expect(state.queries).toHaveLength(0)
  state.verified=true
  const invalid=await POST(request({...write(),owner:other}));expect(invalid.status).toBe(400)
  const result=await GET(new Request('https://synthetic.invalid/api/mobile/first-party/practice-completion?event='+eventId))
  expect(result.headers.get('Cache-Control')).toBe('private, no-store');expect(result.headers.get('Referrer-Policy')).toBe('no-referrer')
  expect(await result.json()).toMatchObject({ok:true,owner,releaseScope:'first-party',completion:null})
  expect((await POST(request(write()))).status).toBe(200)
 })
})
