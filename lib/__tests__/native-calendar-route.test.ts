import {privatePracticesHeader,practicesWarning} from '../native-calendar-practices-contract'
import {groupPracticesHeader,groupPracticesWarning} from '../calendar-group-practices'
import {nativeCalendarPractices} from '../native-calendar-practices'
vi.mock('../native-calendar-practices',()=>({nativeCalendarPractices:vi.fn()}))
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
const state=vi.hoisted(()=>({verified:true,owner:'11111111-1111-4111-8111-111111111111',client:{}}))
vi.mock('../mobile-account-auth',async original=>({...await original<typeof import('../mobile-account-auth')>(),verifiedAccount:async()=>state.verified?{user:{id:state.owner},token:'test-token'}:null,accountClient:()=>state.client}))
vi.mock('../supabase-public-config',()=>({supabaseKey:'test-key'}))
vi.mock('../native-calendar',async original=>({...await original<typeof import('../native-calendar')>(),loadNativeCalendar:vi.fn(),calendarPersonal:vi.fn(),writeCalendarPersonal:vi.fn(),respondNativeCalendar:vi.fn()}))
vi.mock('../first-party-team-schedule',()=>({loadCalendarTeamMatches:vi.fn(),loadSeasonCalendar:vi.fn()}))
import {GET,POST} from '../../app/api/mobile/calendar/route'
import {GET as scopedGet,POST as scopedPost} from '../../app/api/mobile/first-party/calendar/route'
import {CalendarFault,loadNativeCalendar,calendarPersonal,writeCalendarPersonal,respondNativeCalendar} from '../native-calendar'
import {loadFirstPartyCalendarCompetitions} from '../first-party-calendar'
import {loadCalendarTeamMatches,loadSeasonCalendar} from '../first-party-team-schedule'
import {calendarTeamMatchesHeader,seasonHeader,matchDayHeader,TEAM_MATCH_DATES_UNAVAILABLE} from '../native-calendar-contract'
import {calendarPracticeFocusHeader,scorecardFocusOptions} from '../level-up/scorecard-practice'
import {tiqSkills} from '../tiq-assessment-skills'
import type {PlayerCalendarItem} from '../player-calendar-items'
const base='https://synthetic.invalid/api/mobile/calendar',window='?from=2026-10-26&to=2026-11-01'
const draft={id:'player-calendar-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Practice',date:'2026-10-31',time:'',location:'',kind:'practice',recurrenceRule:'',availabilityStatus:'',venueDirectoryId:'',venuePreferenceId:''}
const post=(body:unknown,query='',type='application/json')=>new Request(base+query,{method:'POST',headers:{'Content-Type':type},body:JSON.stringify(body)})
beforeEach(()=>{state.verified=true;vi.clearAllMocks();vi.mocked(loadNativeCalendar).mockResolvedValue({owner:state.owner,range:{from:'2026-10-26',to:'2026-11-01'},personal:[],competitions:[],coach:[],warnings:[]});vi.mocked(calendarPersonal).mockResolvedValue(null);vi.mocked(writeCalendarPersonal).mockResolvedValue({item:null})})
afterEach(()=>vi.unstubAllEnvs())

describe.each([{name:'standard',get:GET,post:POST},{name:'first-party',get:scopedGet,post:scopedPost}])('$name practice calendar compatibility',api=>{
 const headers={[calendarPracticeFocusHeader]:'2'}
 const stamp='2026-10-31T12:00:00Z'
 it.each(tiqSkills)('keeps $skill practice usable on older builds without discarding its stored focus',async skill=>{
  const focus={cardId:skill.drill.id,target:skill.target}
  const item={...draft,kind:'practice',recurrenceRule:'',availabilityStatus:'',createdAt:stamp,updatedAt:stamp,practiceFocus:focus} as PlayerCalendarItem
  const original={owner:state.owner,range:{from:'2026-10-26',to:'2026-11-01'},personal:[item],competitions:[],coach:[],warnings:[]}
  vi.mocked(loadNativeCalendar).mockResolvedValue(original)
  vi.mocked(calendarPersonal).mockResolvedValue(item)
  vi.mocked(writeCalendarPersonal).mockResolvedValue({item})
  const legacyHasFocus=scorecardFocusOptions.some(option=>option.cardId===focus.cardId)
  for(const modern of [false,true]){
   const init=modern?{headers}:undefined
   const rangeReply=await api.get(new Request(base+window,init))
   expect(rangeReply.headers.get('Cache-Control')).toBe('private, no-store')
   const range=await rangeReply.json()
   const exact=await (await api.get(new Request(base+'?item='+draft.id,init))).json()
   const reschedule=post({action:'update',item:{...draft,date:'2026-11-01'},expectedUpdatedAt:stamp})
   if(modern)reschedule.headers.set(calendarPracticeFocusHeader,'2')
   const written=await (await api.post(reschedule)).json()
   for(const entry of [range.personal[0],exact.item,written.item]){
    expect(entry.title).toBe(draft.title)
    if(modern||legacyHasFocus)expect(entry.practiceFocus).toEqual(focus)
    else expect(entry).not.toHaveProperty('practiceFocus')
   }
   if(modern)expect(range.practiceFocusVersion).toBe(2)
   else expect(range).not.toHaveProperty('practiceFocusVersion')
  }
  expect(item.practiceFocus).toEqual(focus)
  expect(original.personal[0]).toBe(item)
 })
 it('requires the capability for new drill writes and rejects forged focus data before storage',async()=>{
  const item={...draft,practiceFocus:{cardId:'serve-target-call',target:'Call ten serve targets.'}}
  expect((await api.post(post({action:'create',item}))).status).toBe(400)
  expect(writeCalendarPersonal).not.toHaveBeenCalled()
  const request=post({action:'create',item});request.headers.set(calendarPracticeFocusHeader,'2')
  expect((await api.post(request)).status).toBe(200)
  expect(writeCalendarPersonal).toHaveBeenCalledWith(state.client,state.owner,expect.objectContaining({item}))
  vi.mocked(writeCalendarPersonal).mockClear()
  for(const practiceFocus of [{...item.practiceFocus,cardId:'unknown'},{...item.practiceFocus,target:' '},{...item.practiceFocus,owner:'other'}]){
   const invalid=post({action:'create',item:{...item,practiceFocus}});invalid.headers.set(calendarPracticeFocusHeader,'2')
   expect((await api.post(invalid)).status).toBe(400)
  }
  expect(writeCalendarPersonal).not.toHaveBeenCalled()
 })
})
describe('native calendar API boundaries',()=>{
 it('requires a verified account for reads and writes and makes private responses non-cacheable',async()=>{
  state.verified=false
  for(const r of [await GET(new Request(base+window)),await POST(post({action:'create',item:draft}))]){expect(r.status).toBe(401);expect(r.headers.get('Cache-Control')).toBe('private, no-store');expect(r.headers.get('Referrer-Policy')).toBe('no-referrer')}
  expect(loadNativeCalendar).not.toHaveBeenCalled();expect(writeCalendarPersonal).not.toHaveBeenCalled()
 })
 it('binds range and exact-record recovery to the verified owner',async()=>{
  const result=await GET(new Request(base+window));expect(result.status).toBe(200);expect(loadNativeCalendar).toHaveBeenCalledWith(state.client,state.owner,{from:'2026-10-26',to:'2026-11-01'})
  expect((await (await GET(new Request(base+'?item='+draft.id))).json()).item).toBeNull();expect(calendarPersonal).toHaveBeenCalledWith(state.client,state.owner,draft.id)
 })
 it('rejects duplicate, injected and excessive ranges, wrong content types and oversized writes',async()=>{
  for(const query of [window+'&from=2026-10-25',window+'&owner=other',window+'&item=x','?from=2026-01-01&to=2026-12-31','?item=x&to=2026-10-31','?from=2026-02-30&to=2026-03-01'])expect((await GET(new Request(base+query))).status).toBe(400)
  for(const r of [post({action:'create',item:draft},'', 'text/plain'),post({action:'create',item:draft},window),post({action:'create',item:{...draft,player_user_id:'foreign'}}),post({action:'create',item:{...draft,title:'x'.repeat(15000)}})])expect((await POST(r)).status).toBe(400)
  expect(writeCalendarPersonal).not.toHaveBeenCalled()
 })
 it('accepts strict reviewed intents and does not leak database diagnostics on failure',async()=>{
  const request={action:'create',item:draft,expectedUpdatedAt:''};expect((await POST(post(request))).status).toBe(200);expect(writeCalendarPersonal).toHaveBeenCalledWith(state.client,state.owner,request)
  vi.mocked(writeCalendarPersonal).mockRejectedValueOnce(new CalendarFault(409,'This date changed.'));expect((await POST(post(request))).status).toBe(409)
  vi.mocked(writeCalendarPersonal).mockRejectedValueOnce(Error('private SQL table password diagnostic'));const failed=await POST(post(request));expect(failed.status).toBe(503);expect(await failed.text()).not.toContain('password')
  expect(respondNativeCalendar).not.toHaveBeenCalled()
 })
})
it('uses the signed-in first-party calendar loader and blocks access to copied schedule items',async()=>{
 const scoped='https://synthetic.invalid/api/mobile/first-party/calendar'
 const result=await scopedGet(new Request(scoped+window))
 expect(await result.json()).toMatchObject({ok:true,owner:state.owner,releaseScope:'first-party'})
 expect(loadNativeCalendar).toHaveBeenCalledWith(state.client,state.owner,{from:'2026-10-26',to:'2026-11-01'},loadFirstPartyCalendarCompetitions)
 for(const id of ['team-schedule-owner-aces-match','message-calendar-conversation-1']){
  expect(await (await scopedGet(new Request(scoped+'?item='+id))).json()).toMatchObject({ok:true,item:null})
  expect((await scopedPost(post({action:'delete',id,expectedUpdatedAt:'2026-10-31T12:00:00Z'}))).status).toBe(404)
 }
 expect(calendarPersonal).not.toHaveBeenCalled()
 expect(writeCalendarPersonal).not.toHaveBeenCalled()
 const reply={action:'respond',eventId:'league:reviewed:match',response:'available',snapshot:{title:'Match',date:'2026-10-31',time:'18:00',location:'Court 2'},expectedResponseUpdatedAt:'',requestId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}
 expect((await scopedPost(post(reply))).status).toBe(200)
 expect(respondNativeCalendar).toHaveBeenCalledWith(state.client,state.owner,reply,loadFirstPartyCalendarCompetitions)
})

it('loads private team dates only for opted-in first-party range reads and keeps other dates on failure',async()=>{
 const scoped='https://synthetic.invalid/api/mobile/first-party/calendar'
 const headers={[calendarTeamMatchesHeader]:'1'}
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test-service-role')
 vi.mocked(loadCalendarTeamMatches).mockResolvedValueOnce([])
 expect((await GET(new Request(base+window,{headers}))).status).toBe(200)
 expect((await scopedGet(new Request(scoped+window))).status).toBe(200)
 expect(loadCalendarTeamMatches).not.toHaveBeenCalled()
 expect(await (await scopedGet(new Request(scoped+window,{headers}))).json()).toMatchObject({owner:state.owner,teamMatches:[]})
 expect(loadCalendarTeamMatches).toHaveBeenCalledWith(state.client,state.owner,{from:'2026-10-26',to:'2026-11-01'})
 vi.mocked(loadCalendarTeamMatches).mockRejectedValueOnce(Error('private fixture data'))
 expect(await (await scopedGet(new Request(scoped+window,{headers}))).json()).toMatchObject({ok:true,personal:[],warnings:[TEAM_MATCH_DATES_UNAVAILABLE]})
})

it('only returns started fixtures for opted-in first-party team calendar reads',async()=>{
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test-service-role')
 const url='https://synthetic.invalid/api/mobile/first-party/calendar'+window
 const headers={[calendarTeamMatchesHeader]:'1',[seasonHeader]:'1'}
 const started=[{roomId:crypto.randomUUID(),revision:crypto.randomUUID(),
  scope:{teamName:'Aces',leagueName:'City',flight:'4.0'},
  match:{opponent:'Spinners',date:'2026-10-27',time:'08:00',timeZone:'America/Chicago',facility:'Park'}}]
 vi.mocked(loadSeasonCalendar).mockResolvedValue({live:[],season:[],started})
 const modern={...headers,[matchDayHeader]:'1'}
 for(const request of [new Request(url,{headers:{[matchDayHeader]:'1'}}),new Request(url,{headers})]){
  expect(await (await scopedGet(request)).json()).not.toHaveProperty('startedTeamMatches')
 }
 expect(await (await GET(new Request(base+window,{headers:modern}))).json()).not.toHaveProperty('startedTeamMatches')
 expect(await (await scopedGet(new Request(url,{headers:modern}))).json()).toMatchObject({startedTeamMatches:started,teamMatches:[],seasonMatches:[]})
 expect(vi.mocked(loadSeasonCalendar).mock.calls.map(args=>args[4])).toEqual([false,true])
})

it('returns only confirmed practice details to compatible calendar requests and isolates outages',async()=>{
 const scoped='https://synthetic.invalid/api/mobile/first-party/calendar'
 const headers={[groupPracticesHeader]:'1'}
 const date={id:crypto.randomUUID(),room:crypto.randomUUID(),title:'Doubles',startsAt:'2026-11-01T17:00:00Z',court:'Court 2'}
 const rpc=vi.fn().mockReturnValue({retry:async()=>({data:[{...date,players:['private']}],error:null})})
 state.client={rpc}
 try{
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test-service-role')
  await GET(new Request(base+window,{headers}))
  await scopedGet(new Request(scoped+window))
  expect(rpc).not.toHaveBeenCalled()
  const load=async()=>await (await scopedGet(new Request(scoped+window,{headers}))).json()
  expect((await load()).groupPractices).toEqual([date])
  expect(rpc).toHaveBeenCalledWith('native_group_practices_for_calendar',{
   p_owner:state.owner,p_from:'2026-10-26',p_to:'2026-11-01',
  })
  for(const data of [[date,date],[{...date,startsAt:'2026-11-03T00:00:00Z'}],[{...date,room:'bad'}],null]){
   rpc.mockReturnValueOnce({retry:async()=>({data,error:data?null:Error('internal')})})
   const partial=await load()
   expect(partial).toMatchObject({ok:true,personal:[],warnings:[groupPracticesWarning]})
   expect(partial).not.toHaveProperty('groupPractices')
  }
 }finally{state.client={}}
})

it('adds private invitations only on supported first-party range reads and isolates failures',async()=>{
 const scoped='https://synthetic.invalid/api/mobile/first-party/calendar'
 const headers={[privatePracticesHeader]:'1'}
 const range={from:'2026-10-26',to:'2026-11-01'}
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test-service-role')
 vi.mocked(nativeCalendarPractices).mockResolvedValueOnce({owner:state.owner,range,practices:[]})
 await GET(new Request(base+window,{headers}))
 await scopedGet(new Request(scoped+window))
 expect(nativeCalendarPractices).not.toHaveBeenCalled()
 expect(await (await scopedGet(new Request(scoped+window,{headers}))).json()).toMatchObject({practices:[]})
 expect(nativeCalendarPractices).toHaveBeenCalledWith(state.client,state.owner,range,true)
 vi.mocked(nativeCalendarPractices).mockRejectedValueOnce(Error('sensitive'))
 const partial=await (await scopedGet(new Request(scoped+window,{headers}))).json()
 expect(partial).toMatchObject({ok:true,personal:[],warnings:[practicesWarning]})
 expect(partial).not.toHaveProperty('practices')
})
