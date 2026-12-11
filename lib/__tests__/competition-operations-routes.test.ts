import {afterEach,it,expect,vi} from 'vitest'
import nextConfig from '../../next.config'
import {GET as deskGet,POST as deskPost} from '../../app/api/mobile/first-party/tournaments/operations/route'
import {GET as ackGet,POST as ackPost} from '../../app/api/mobile/first-party/competitions/acknowledgement/route'
import {GET as delayGet,POST as delayPost} from '../../app/api/mobile/first-party/competitions/delay/route'
import {GET as requestGet,POST as requestPost} from '../../app/api/mobile/first-party/competitions/schedule-requests/route'

const {verified,auth,reviewed,rpc,from,contacts}=vi.hoisted(()=>({verified:vi.fn(),auth:vi.fn(),reviewed:vi.fn(),rpc:vi.fn(),from:vi.fn(),contacts:vi.fn()}))
vi.mock('../native-tournament-entry-contacts',()=>({loadTournamentEntryContacts:contacts}))
vi.mock('../mobile-account-auth',async original=>({...await original<typeof import('../mobile-account-auth')>(),verifiedAccount:verified,accountClient:()=>({rpc,from})}))
vi.mock('../player-api-auth',()=>({getSignedInPlayerApiAuth:auth,loadPlayerAccess:vi.fn()}))
vi.mock('../native-competitions',()=>({reviewedSchedulingLeague:reviewed}))
const owner='10000000-0000-4000-8000-000000000001',event='10000000-0000-4000-8000-000000000002',request='10000000-0000-4000-8000-000000000003'
const division='tiq-native-division-'+owner,league='tiq-native-league-'+event,revision='1'.repeat(32)
const matchA='20000000-0000-4000-8000-000000000001',matchB='20000000-0000-4000-8000-000000000002',venue='20000000-0000-4000-8000-000000000005'
const actorA='20000000-0000-4000-8000-000000000011',actorB='20000000-0000-4000-8000-000000000012',actorC='20000000-0000-4000-8000-000000000013',actorD='20000000-0000-4000-8000-000000000014'
const deskUrl='https://example.test/api/mobile/first-party/tournaments/operations?event='+event
const ackUrl='https://example.test/api/mobile/first-party/competitions/acknowledgement?source=practice&resource='+event
const delayUrl='https://example.test/api/mobile/first-party/competitions/delay?source=league&id='+league
const post=(url:string,body:unknown)=>new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
const result=(data:unknown)=>{const query={retry:()=>Promise.resolve({data,error:null}),abortSignal:()=>query};return query}
const raw=()=>({revision,delayRevision:revision,receipt:null,plan:{id:'tiq-native-event-'+event,name:'City Open',date:'2099-06-06',zone:'America/Chicago',revision,
 divisions:[{id:division,name:'Singles',status:'scheduled',format:'round_robin',entrants:['A','B'],pending:0,results:{},schedule:{'r1-m1':{date:'2099-06-06',time:'10:00',court:'1'}}}]},arrivals:[],calls:[],entries:[]})
const confirmation=()=>({owner,source:'practice',resource:event,title:'Team practice',revision,snapshot:{date:'2099-06-06',time:'10:00',endTime:'11:00',facility:'City Courts',status:'confirmed'},open:true,canAcknowledge:true,manager:false,acknowledged:false,previouslyAcknowledged:false,acknowledgedAt:null,groups:[]})
const review=()=>({revision,receipt:null,review:{name:'City League',format:'team',zone:'America/Chicago',startsOn:'2099-06-01',endsOn:'2099-07-01',defaultTime:'10:00',defaultVenueId:venue,
 entries:[{id:actorA,name:'A'},{id:actorB,name:'B'},{id:actorC,name:'C'},{id:actorD,name:'D'}],venues:[{id:venue,name:'City Courts',detail:'Club'}],matches:[
  {id:matchA,date:'2099-06-06',time:'10:00',facility:'City Courts · Court 1',court:'1',a:'A',b:'B',aId:actorA,bId:actorB,status:'coordinator_set',duration:60,version:'2099-05-01T00:00:00Z',venueId:venue},
  {id:matchB,date:'2099-06-06',time:'11:00',facility:'City Courts · Court 1',court:'1',a:'C',b:'D',aId:actorC,bId:actorD,status:'coordinator_set',duration:60,version:'2099-05-01T00:00:00Z',venueId:venue},
 ]}})
function signedIn(){vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic');verified.mockResolvedValue({user:{id:owner}});auth.mockResolvedValue({ok:true,userId:owner,emailVerified:true,supabase:{}});reviewed.mockResolvedValue({id:league,updatedAt:'2099-05-01T00:00:00Z'})}
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks();vi.restoreAllMocks()})

it('requires authentication and exact selections without reaching the privileged RPC',async()=>{
 verified.mockResolvedValue(null)
 expect((await deskGet(new Request(deskUrl))).status).toBe(401)
 expect((await ackGet(new Request(ackUrl))).status).toBe(401)
 signedIn()
 expect((await deskGet(new Request(deskUrl+'&owner=other'))).status).toBe(400)
 expect((await ackGet(new Request(ackUrl+'&owner=other'))).status).toBe(400)
 expect((await delayGet(new Request(delayUrl+'&owner=other'))).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
})
it('binds a reviewed arrival to the remotely verified event owner and keeps responses private',async()=>{
 signedIn();rpc.mockReturnValueOnce(result(raw())).mockReturnValueOnce(result({...raw(),receipt:request,arrivals:[{division,name:'A',checkedIn:true}]}))
 const write={request,revision,division,action:'arrival',name:'A',checkedIn:true}
 const response=await deskPost(post(deskUrl,write))
 expect(response.status).toBe(200)
 expect(response.headers.get('Cache-Control')).toBe('private, no-store')
 expect(response.headers.get('Referrer-Policy')).toBe('no-referrer')
 expect(rpc).toHaveBeenLastCalledWith('native_tournament_operations',expect.objectContaining({p_owner:owner,p_event:event,p_action:'arrival',p_request:request,p_expected:revision,p_data:expect.objectContaining({intent:write})}))
})
it('loads every division from one authorized read and projects no private entry notes',async()=>{
 signedIn();const data=raw(),second='tiq-native-division-'+event
 data.plan.divisions.push({...data.plan.divisions[0],id:second,name:'Doubles'})
 data.plan.divisions[0].pending=2
 rpc.mockReturnValue(result(data))
 const response=await deskGet(new Request(deskUrl+'&overview=1'))
 expect(response.status).toBe(200)
 const body=await response.json()
 expect(body.overview.divisions.map((d:{id:string})=>d.id)).toEqual([division,second])
 expect(body.overview.divisions[0].pendingEntries).toBe(2)
 expect(body).not.toHaveProperty('day');expect(rpc).toHaveBeenCalledTimes(1)
 expect(rpc).toHaveBeenCalledWith('native_tournament_operations',expect.objectContaining({p_owner:owner,p_event:event}))
 expect(response.headers.get('Cache-Control')).toBe('private, no-store')
})
it.each(['&overview=0','&overview=1&division='+division,'&overview=1&request='+request,'&overview=1&overview=1'])('rejects ambiguous overview reads %s',async suffix=>{
 signedIn();expect((await deskGet(new Request(deskUrl+suffix))).status).toBe(400);expect(rpc).not.toHaveBeenCalled()
})
it('does not allow overview writes or bypass an owner rejection',async()=>{
 signedIn();expect((await deskPost(post(deskUrl+'&overview=1',{}))).status).toBe(400);expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue(result({code:'missing'}));expect((await deskGet(new Request(deskUrl+'&overview=1'))).status).toBe(404)
})
it('adds entry readiness only to opted-in authorized overview reads and rechecks the event after contacts',async()=>{
 signedIn();const data=raw();rpc.mockReturnValue(result(data));contacts.mockResolvedValue(new Map())
 const legacy=await (await deskGet(new Request(deskUrl+'&overview=1'))).json()
 expect(legacy.overview).not.toHaveProperty('entryReadiness');expect(contacts).not.toHaveBeenCalled();expect(rpc).toHaveBeenCalledTimes(1)
 rpc.mockClear()
 const response=await deskGet(new Request(deskUrl+'&overview=1',{headers:{'X-TenAceIQ-Tournament-Entries':'1'}}))
 expect(response.status).toBe(200);expect((await response.json()).overview.entryReadiness).toMatchObject({contactsAvailable:true,entries:[]})
 expect(contacts).toHaveBeenCalledWith(expect.anything(),data,owner,event,expect.any(AbortSignal));expect(rpc).toHaveBeenCalledTimes(2)
 expect(response.headers.get('Cache-Control')).toBe('private, no-store')
})
it('withholds stale or revoked entry readiness and preserves unknown contacts on a failed contact lookup',async()=>{
 signedIn();const url=()=>new Request(deskUrl+'&overview=1',{headers:{'X-TenAceIQ-Tournament-Entries':'1'}})
 contacts.mockRejectedValue(Error('Unavailable'));rpc.mockReturnValue(result(raw()))
 const response=await deskGet(url());expect(response.status).toBe(200)
 expect((await response.json()).overview.entryReadiness.contactsAvailable).toBe(false)
 rpc.mockReset();rpc.mockReturnValueOnce(result(raw())).mockReturnValueOnce(result({...raw(),revision:'2'.repeat(32)}))
 expect((await deskGet(url())).status).toBe(409)
 rpc.mockReset();rpc.mockReturnValueOnce(result(raw())).mockReturnValueOnce(result({code:'missing'}))
 const denied=await deskGet(url());expect(denied.status).toBe(503);expect(await denied.text()).not.toContain('entryReadiness')
 rpc.mockReset();contacts.mockClear();rpc.mockReturnValueOnce(result({code:'missing'}))
 expect((await deskGet(url())).status).toBe(404);expect(contacts).not.toHaveBeenCalled()
})
it('adds confirmations only on an opted-in owner overview, in one batch, with a shared freshness check',async()=>{
 signedIn();contacts.mockResolvedValue(new Map())
 const matches=[{division,match:'r1-m1',groups:[{name:'A',state:'changed'},{name:'B',state:'unlinked'}]}]
 rpc.mockImplementation((name:string)=>result(name==='native_tournament_confirmations'?{revision,matches}:raw()))
 const response=await deskGet(new Request(deskUrl+'&overview=1',{headers:{'X-TenAceIQ-Tournament-Entries':'1','X-TenAceIQ-Tournament-Confirmations':'1'}}))
 expect(response.status).toBe(200);expect((await response.json()).overview.confirmations).toEqual({available:true,matches})
 expect(rpc).toHaveBeenCalledTimes(3)
 expect(rpc).toHaveBeenCalledWith('native_tournament_confirmations',{p_owner:owner,p_event:event,p_expected:revision,p_matches:[{division,match:'r1-m1',sides:['A','B']}]})
 expect(response.headers.get('Cache-Control')).toBe('private, no-store')
 rpc.mockClear();await deskGet(new Request(deskUrl+'&overview=1'));expect(rpc).toHaveBeenCalledTimes(1)
})
it('keeps failed confirmations unknown and withholds the complete overview after changes or access loss',async()=>{
 signedIn();const read=()=>deskGet(new Request(deskUrl+'&overview=1',{headers:{'X-TenAceIQ-Tournament-Confirmations':'1'}}))
 rpc.mockImplementation((name:string)=>result(name==='native_tournament_confirmations'?{code:'unavailable'}:raw()))
 const response=await read();expect(response.status).toBe(200);expect((await response.json()).overview.confirmations).toEqual({available:false,matches:[]})
 rpc.mockReset();rpc.mockReturnValueOnce(result(raw())).mockReturnValueOnce(result({code:'stale'})).mockReturnValueOnce(result({...raw(),revision:'2'.repeat(32)}))
 expect((await read()).status).toBe(409)
 rpc.mockReset();rpc.mockReturnValueOnce(result(raw())).mockReturnValueOnce(result({code:'missing'})).mockReturnValueOnce(result({code:'missing'}))
 const denied=await read();expect(denied.status).toBe(503);expect(await denied.text()).not.toContain('confirmations')
})
it('rejects forged action fields, unknown entrants and stale desk revisions before writing',async()=>{
 signedIn()
 const write={request,revision,division,action:'arrival',name:'A',checkedIn:true}
 expect((await deskPost(post(deskUrl,{...write,owner:'other'}))).status).toBe(400)
 expect((await deskPost(post(deskUrl+'&division=tiq-native-division-'+request,write))).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValueOnce(result(raw()))
 expect((await deskPost(post(deskUrl,{...write,name:'Not entered'}))).status).toBe(400)
 rpc.mockReturnValueOnce(result(raw()))
 expect((await deskPost(post(deskUrl,{...write,revision:'2'.repeat(32)}))).status).toBe(409)
 expect(rpc).toHaveBeenCalledTimes(2)
})
it('checks a prior receipt with the identical client intent instead of reapplying a desk action',async()=>{
 signedIn();rpc.mockReturnValue(result({...raw(),receipt:request,revision:'2'.repeat(32)}))
 const write={request,revision,division,action:'arrival',name:'A',checkedIn:true}
 expect((await deskPost(post(deskUrl,write))).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_tournament_operations',expect.objectContaining({p_data:{intent:write}}))
})
it('does not allow actor or scope overrides in a schedule acknowledgement',async()=>{
 signedIn()
 expect((await ackPost(post(ackUrl,{revision,owner:'other'}))).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue(result({...confirmation(),acknowledged:true,previouslyAcknowledged:true,acknowledgedAt:'2099-06-01T12:00:00Z'}))
 const response=await ackPost(post(ackUrl,{revision}))
 expect(response.status).toBe(200)
 expect(rpc).toHaveBeenCalledWith('native_schedule_acknowledgement',{p_actor:owner,p_source:'practice',p_resource:event,p_action:'ack',p_expected:revision,p_scope:{}})
})
it('keeps manager-only confirmation groups out of a member response if the backend shape is inconsistent',async()=>{
 signedIn();vi.spyOn(console,'error').mockImplementation(()=>{})
 rpc.mockReturnValue(result({...confirmation(),groups:[{name:'Private roster name',linked:true,acknowledged:true}]}))
 const response=await ackGet(new Request(ackUrl))
 expect(response.status).toBe(503)
 expect(await response.text()).not.toContain('Private roster name')
})
it('opts into saved changes with the verified actor and projects no private evidence',async()=>{
 signedIn();const confirmationRow={...confirmation(),source:'league',resource:matchA,snapshot:{...confirmation().snapshot,court:'1',zone:'America/Chicago'}}
 const before={...confirmationRow.snapshot,time:'09:00'}
 rpc.mockReturnValue(result({...confirmationRow,_changes:{available:true,owner,source:'league',resource:matchA,revision,lineage:'a'.repeat(32),ackRevision:'2'.repeat(32),contexts:{},limited:false,
  records:[{id:'1',changedAt:'2099-06-01T10:00:00Z',reason:'Rain delay',before,after:confirmationRow.snapshot,beforeLineage:'a'.repeat(32),afterLineage:'a'.repeat(32),beforeRevision:'2'.repeat(32),afterRevision:revision}]}}))
 const url=ackUrl.replace('source=practice&resource='+event,'source=league&resource='+matchA)
 const response=await ackGet(new Request(url,{headers:{'X-TenAceIQ-Schedule-Changes':'1'}})),body=await response.json()
 expect(body.confirmation.changes).toMatchObject({available:true,baseline:'confirmed',comparison:{reason:'Rain delay',before:{time:'09:00'},after:{time:'10:00'}}})
 expect(JSON.stringify(body)).not.toMatch(/_changes|Lineage|contexts|ackRevision/)
 expect(rpc).toHaveBeenCalledWith('native_schedule_acknowledgement_changes',expect.objectContaining({p_actor:owner,p_source:'league',p_resource:matchA,p_action:'read'}))
 rpc.mockClear();const legacy=await(await ackGet(new Request(url))).json()
 expect(legacy.confirmation).not.toHaveProperty('changes');expect(rpc).toHaveBeenCalledTimes(1)
 expect(rpc).toHaveBeenCalledWith('native_schedule_acknowledgement',expect.anything())
})
it('falls back only for read transport failures and never replays an uncertain confirmation',async()=>{
 signedIn();vi.spyOn(console,'error').mockImplementation(()=>{})
 const url=ackUrl.replace('source=practice&resource='+event,'source=league&resource='+matchA),headers={'X-TenAceIQ-Schedule-Changes':'1'}
 rpc.mockReturnValueOnce({retry:async()=>({data:null,error:{code:'PGRST202'}})}).mockReturnValueOnce(result({...confirmation(),source:'league',resource:matchA}))
 expect((await(await ackGet(new Request(url,{headers}))).json()).confirmation.changes).toEqual({available:false});expect(rpc).toHaveBeenCalledTimes(2)
 rpc.mockReset();rpc.mockReturnValue({retry:async()=>({data:null,error:{code:'timeout'}})})
 expect((await ackPost(new Request(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({revision})}))).status).toBe(503)
 expect(rpc).toHaveBeenCalledTimes(1)
 rpc.mockReset();rpc.mockReturnValue(result({code:'forbidden'}))
 expect((await ackGet(new Request(url,{headers}))).status).toBe(403);expect(rpc).toHaveBeenCalledTimes(1)
})
it('resolves tournament sides from the actual draw and refuses client-provided sides',async()=>{
 signedIn()
 const url='https://example.test/api/mobile/first-party/competitions/acknowledgement?source=tournament&resource='+division+':r1-m1'
 expect((await ackGet(new Request(url+'&sides=forged'))).status).toBe(400)
 const data={...raw().plan.divisions[0],event_id:'tiq-native-event-'+event,is_public:true,updated_at:'2099-06-01T12:00:00Z'}
 const query={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:()=>result(data)}
 from.mockReturnValue(query)
 rpc.mockReturnValue(result({...confirmation(),source:'tournament',resource:division+':r1-m1'}))
 expect((await ackGet(new Request(url))).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_schedule_acknowledgement',expect.objectContaining({p_actor:owner,p_scope:{version:data.updated_at,sides:['A','B']}}))
})
it('opens the verified owner private Sandbox confirmation and preserves the SQL access decision',async()=>{
 signedIn()
 const url='https://example.test/api/mobile/first-party/competitions/acknowledgement?source=tournament&resource='+division+':r1-m1'
 const data={...raw().plan.divisions[0],event_id:'tiq-native-event-'+event,is_public:false,native_purchase_environment:'Sandbox',created_by_user_id:owner,updated_at:'2099-06-01T12:00:00Z'}
 const query={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:()=>result(data)}
 from.mockReturnValue(query)
 rpc.mockReturnValueOnce(result({...confirmation(),source:'tournament',resource:division+':r1-m1',manager:true,canAcknowledge:false}))
 expect((await ackGet(new Request(url))).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_schedule_acknowledgement',expect.objectContaining({p_actor:owner,p_scope:{version:data.updated_at,sides:['A','B']}}))
 rpc.mockReturnValueOnce(result({code:'missing'}))
 const denied=await ackGet(new Request(url));expect(denied.status).toBe(404);expect(await denied.text()).not.toContain('groups')
})
for(const [environment,actor] of [['Sandbox',event],['Production',owner]])it('keeps inaccessible private tournament confirmations closed: '+environment,async()=>{
 signedIn()
 const url='https://example.test/api/mobile/first-party/competitions/acknowledgement?source=tournament&resource='+division+':r1-m1'
 const data={...raw().plan.divisions[0],event_id:'tiq-native-event-'+event,is_public:false,native_purchase_environment:environment,created_by_user_id:actor,updated_at:'2099-06-01T12:00:00Z'}
 from.mockReturnValue({select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),maybeSingle:()=>result(data)})
 expect((await ackGet(new Request(url))).status).toBe(404);expect(rpc).not.toHaveBeenCalled()
})
it('allows paid native league owners without requiring a Pro subscription, while checking actual ownership',async()=>{
 signedIn();reviewed.mockResolvedValueOnce(null)
 expect((await delayGet(new Request(delayUrl))).status).toBe(403)
 expect(rpc).not.toHaveBeenCalled()
 reviewed.mockResolvedValue({id:league,updatedAt:'2099-05-01T00:00:00Z'});rpc.mockReturnValue(result(review()))
 expect((await delayGet(new Request(delayUrl))).status).toBe(200)
})
it('reviews all selected league moves against the final schedule and sends one atomic delay intent',async()=>{
 signedIn();const before=review(),after=review();after.review.matches[0].time='10:30';after.review.matches[1].time='11:30'
 rpc.mockReturnValueOnce(result(before)).mockReturnValueOnce(result({...after,revision:'2'.repeat(32),receipt:request}))
 const write={source:'league',id:league,revision,request,minutes:30,matches:[matchA,matchB],notify:true}
 const response=await delayPost(post(delayUrl,write))
 expect(response.status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_league_weather_delay',expect.objectContaining({p_actor:owner,p_league:league,p_action:'delay',p_request:request,p_data:{intent:write}}))
})
it('blocks an overlapping delay before any mutation RPC is called',async()=>{
 signedIn();rpc.mockReturnValue(result(review()))
 const response=await delayPost(post(delayUrl,{source:'league',id:league,revision,request,minutes:30,matches:[matchA],notify:true}))
 expect(response.status).toBe(409)
 expect(rpc).toHaveBeenCalledTimes(1)
 expect(await response.text()).toContain('court')
})
it('saves an optional weather reason atomically with the same reviewed intent',async()=>{
 signedIn();rpc.mockReturnValueOnce(result(review())).mockReturnValueOnce(result({...review(),receipt:request}))
 const write={source:'league',id:league,revision,request,minutes:30,matches:[matchA,matchB],notify:true,reason:'Rain delay'}
 expect((await delayPost(post(delayUrl,write))).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_schedule_delay_with_reason',expect.objectContaining({p_actor:owner,p_source:'league',p_id:league,p_request:request,p_reason:'Rain delay',p_data:{intent:write}}))
 rpc.mockClear();expect((await delayPost(post(delayUrl,{...write,reason:'x'.repeat(201)}))).status).toBe(400);expect(rpc).not.toHaveBeenCalled()
})

const requestUrl='https://example.test/api/mobile/first-party/competitions/schedule-requests?source=league&resource='+matchA
const requestView=()=>({owner,source:'league',resource:matchA,queue:false,requests:[],more:false,next:null,receipt:null,canRequest:true,confirmation:{...confirmation(),source:'league',resource:matchA}})
it('requires a verified account and exact selections for schedule requests',async()=>{
 verified.mockResolvedValue(null);expect((await requestGet(new Request(requestUrl))).status).toBe(401)
 signedIn();for(const suffix of ['&owner=other','&queue=0','&receipt=not-a-receipt','&resource='+matchB])expect((await requestGet(new Request(requestUrl+suffix))).status).toBe(400)
 expect((await requestPost(post(requestUrl+'&queue=1',{}))).status).toBe(400);expect(rpc).not.toHaveBeenCalled()
})
it('binds request writes and receipt checks to the server verified account and prevents retries',async()=>{
 signedIn();const intent={action:'create',request,revision,reason:'Work conflict',availability:'After 6 pm'}
 rpc.mockReturnValue(result({...requestView(),receipt:request}))
 const response=await requestPost(post(requestUrl,intent));expect(response.status).toBe(200)
 expect(rpc).toHaveBeenCalledExactlyOnceWith('native_schedule_requests',{p_actor:owner,p_source:'league',p_resource:matchA,p_action:'create',p_scope:{},p_data:intent})
 expect(response.headers.get('Cache-Control')).toBe('private, no-store');expect(response.headers.get('Referrer-Policy')).toBe('no-referrer')
 rpc.mockClear();expect((await requestGet(new Request(requestUrl+'&receipt='+request))).status).toBe(200)
 expect(rpc).toHaveBeenCalledExactlyOnceWith('native_schedule_requests',expect.objectContaining({p_action:'read',p_data:{request}}))
 rpc.mockClear();expect((await requestPost(post(requestUrl,{...intent,owner:'other'}))).status).toBe(400);expect(rpc).not.toHaveBeenCalled()
})
it('preserves stale, unchanged and rate limits and withholds private or malformed request replies',async()=>{
 signedIn();for(const [code,status] of [['stale',409],['unchanged',409],['rate_limited',429],['forbidden',403]]){
  rpc.mockReturnValue(result({code}));expect((await requestGet(new Request(requestUrl))).status).toBe(status)
 }
 rpc.mockReturnValue(result({...requestView(),owner:'other'}));expect((await requestGet(new Request(requestUrl))).status).toBe(503)
 const view=requestView();rpc.mockReturnValue(result({...view,privateRequesterId:'never return',confirmation:{...view.confirmation,privateContact:'never return'}}))
 const response=await requestGet(new Request(requestUrl));expect(response.status).toBe(200);expect(await response.text()).not.toContain('never return')
})
it('projects only requests still bound to the current tournament draw and strips raw evidence',async()=>{
 signedIn();const resource=division+':r1-m1',row={id:request,version:'2099-06-01T00:00:00Z',resource,title:'A vs B',name:'A',requestedAt:'2099-06-01T00:00:00Z',state:'pending',reason:'Work conflict',availability:'',reply:'',changed:false,own:false,_sides:['A','B']}
 const view={owner,source:'tournament',resource:event,queue:true,requests:[row],more:false,next:null,receipt:null,canRequest:false,_draws:{[division]:{format:'round_robin',entrants:['A','B'],results:{},schedule:{}}}}
 rpc.mockReturnValue(result(view));const response=await requestGet(new Request('https://example.test/api/mobile/first-party/competitions/schedule-requests?source=tournament&resource='+event+'&queue=1'))
 expect(response.status).toBe(200);const body=await response.json();expect(body.view.requests).toHaveLength(1);expect(JSON.stringify(body)).not.toMatch(/_draws|_sides/)
 rpc.mockReturnValue(result({...view,requests:[{...row,_sides:['A','Different entrant']}]}));expect((await (await requestGet(new Request('https://example.test/api/mobile/first-party/competitions/schedule-requests?source=tournament&resource='+event+'&queue=1'))).json()).view.requests).toEqual([])
})
it('keeps a later-page cursor after filtering stale assignments and binds it to the verified organizer read',async()=>{
 signedIn();rpc.mockReturnValue(result({owner,source:'tournament',resource:event,queue:true,requests:[],more:true,next:request,receipt:null,canRequest:false,_draws:{}}))
 const url='https://example.test/api/mobile/first-party/competitions/schedule-requests?source=tournament&resource='+event+'&queue=1&after='+request
 const response=await requestGet(new Request(url));expect(response.status).toBe(200);expect((await response.json()).view).toMatchObject({requests:[],more:true,next:request})
 expect(rpc).toHaveBeenCalledExactlyOnceWith('native_schedule_requests',expect.objectContaining({p_actor:owner,p_action:'queue',p_resource:event,p_data:{after:request}}))
 rpc.mockClear();expect((await requestGet(new Request(requestUrl+'&after='+request))).status).toBe(400);expect(rpc).not.toHaveBeenCalled()
})
for(const source of ['/api/mobile/first-party/tournaments/operations','/api/mobile/first-party/competitions/delay','/api/mobile/first-party/competitions/acknowledgement','/api/mobile/first-party/competitions/schedule-requests'])it('preserves private referrer policy through production headers: '+source,async()=>{
 const rules=await nextConfig.headers!()
 const privacyRule=rules.findLast(rule=>rule.source===source)
 expect(privacyRule?.headers).toContainEqual({key:'Referrer-Policy',value:'no-referrer'})
 expect(rules.indexOf(privacyRule!)).toBeGreaterThan(rules.findIndex(rule=>rule.source==='/:path*'))
})
