import {afterEach,describe,it,expect,vi} from 'vitest'
import type {SupabaseClient,SupabaseClientOptions} from '@supabase/supabase-js'
import {loadNativeCompetitions,reviewedSchedulingLeague} from '../native-competitions'
import {competitionInput,publicCompetitionOwner,readCompetitionSnapshot} from '../native-competitions-contract'
import {reviewedRevisionDigest} from '../first-party-revisions'
import {attestedLeagueSchedule,leagueScheduleService} from '../native-league-schedule'
import {loadNativeLeagueMatchDay} from '../native-league-match-day'
import {getSignedInPlayerApiAuth,loadPlayerAccess} from '../player-api-auth'
import {GET as firstPartyCompetitions} from '../../app/api/mobile/first-party/competitions/route'
import {GET as openScorecard,POST as changeScorecard} from '../../app/api/mobile/first-party/competitions/scores/route'
import {verifiedAccount} from '../mobile-account-auth'
import {competitionCardsHtml,competitionSeasonHtml} from '../../mobile/src/competitions-view'
import {loadCompetitions} from '../../mobile/src/competitions-data'
import {competitionOwner as owner,competitionSnapshot,competitionDetail} from '../../tests/fixtures/competitions-data'
vi.mock('../player-api-auth', () => ({ getSignedInPlayerApiAuth: vi.fn(), loadPlayerAccess: vi.fn() }))
vi.mock('../native-league-schedule', async importOriginal => ({
 ...await importOriginal<typeof import('../native-league-schedule')>(),
 attestedLeagueSchedule:vi.fn().mockResolvedValue([]),
 leagueScheduleService:vi.fn(),
}))
const publicClientFixture = vi.hoisted(() => vi.fn<() => SupabaseClient | undefined>())
const scoreService = vi.hoisted(()=>vi.fn())
vi.mock('../mobile-account-auth',async imports=>({
 ...await imports<typeof import('../mobile-account-auth')>(),
 accountClient:scoreService,
 verifiedAccount:vi.fn(),
}))
vi.mock('@supabase/supabase-js', async importOriginal => {
 const actual = await importOriginal<typeof import('@supabase/supabase-js')>()
 return {
  ...actual,
  createClient: (url:string,key:string,options?:SupabaseClientOptions<'public'>) =>
   publicClientFixture() ?? actual.createClient(url,key,options),
 }
})
afterEach(() => {
 vi.unstubAllEnvs()
 vi.clearAllMocks()
})
function fixture(){
 const l={id:'league-one',created_by_user_id:owner,league_name:'City League',league_format:'team',season_label:'Fall',season_status:'active',flight:'4.0',location_label:'Northside',starts_on:'2026-10-01',ends_on:'2026-12-01',schedule_time_zone:'America/Chicago',updated_at:'2026-10-30T02:00:00Z',scoring_system:'dynamic_points',competition_rules:{},is_public:true}
 const tables:Record<string,Record<string,unknown>[]>={
  profiles:[{id:owner,linked_player_id:'player-one'}],tiq_leagues:[l],
  tiq_player_league_entries:[{league_id:l.id,created_by_user_id:'director',player_id:'player-one',entry_status:'active',player_name:'Alex',phone:'private'}],
  tiq_team_league_entries:[{league_id:l.id,created_by_user_id:owner,entry_status:'pending',team_name:'Waiting'},{league_id:l.id,created_by_user_id:'other',entry_status:'active',team_name:'Aces'}],
  tiq_league_schedule_items:[{id:'scheduled',league_id:l.id,league_format:'team',participant_a_name:'Aces',participant_b_name:'Rallies',scheduled_date:'2026-11-06',scheduled_time:'18:00',facility:'Northside',status:'confirmed'}],
  tiq_team_league_match_events:[{id:'event-one',league_id:l.id,team_a_name:'Aces',team_b_name:'Rallies',match_date:'2026-10-23',winner_team_name:'Aces'}],
  tiq_team_league_match_lines:[{id:'line-one',event_id:'event-one',line_number:1,match_type:'doubles',side_a_player_1_name:'Alex',side_a_player_2_name:'Jordan',side_b_player_1_name:'Casey',side_b_player_2_name:'Drew',winner_side:'A',score:'6-4, 6-3'}],tiq_individual_league_results:[]}
 const calls:{table:string;ops:unknown[][]}[]=[],errors=new Set<string>()
 let leagueReads=0,profileReads=0,changePublic=false,changePlayer=false
 const db={from(table:string){const call={table,ops:[] as unknown[][]};calls.push(call);const filters:((r:Record<string,unknown>)=>boolean)[]=[];let limit=Infinity
  const get=()=>{if(table==='tiq_leagues'&&++leagueReads>1&&changePublic)return [];if(table==='profiles'&&++profileReads>1&&changePlayer)return [{id:owner,linked_player_id:'changed'}];return (tables[table]||[]).filter(r=>filters.every(f=>f(r))).slice(0,limit)}
  const q={or(filter:string){const actor=filter.match(/created_by_user_id\.eq\.([a-f0-9-]{36})/)?.[1];call.ops.push(['or',filter]);filters.push(row=>row.is_public===true||row.native_purchase_environment==='Sandbox'&&row.created_by_user_id===actor);return q},select(v:string){call.ops.push(['select',v]);return q},eq(k:string,v:unknown){call.ops.push(['eq',k,v]);filters.push(r=>r[k]===v);return q},neq(k:string,v:unknown){call.ops.push(['neq',k,v]);filters.push(r=>r[k]!==v);return q},in(k:string,v:unknown[]){call.ops.push(['in',k,v]);filters.push(r=>v.includes(r[k]));return q},like(k:string,v:string){call.ops.push(['like',k,v]);filters.push(r=>String(r[k]).startsWith(v.slice(0,-1)));return q},ilike(k:string,v:string){call.ops.push(['ilike',k,v]);filters.push(r=>String(r[k]).toLowerCase().includes(v.slice(1,-1).replace(/\\(.)/g,'$1').toLowerCase()));return q},order(...v:unknown[]){call.ops.push(['order',...v]);return q},limit(v:number){limit=v;call.ops.push(['limit',v]);return q},abortSignal(){return q},maybeSingle(){const found=get();return Promise.resolve({data:found[0]||null,error:errors.has(table)?{}:null})},then(resolve:(v:unknown)=>unknown){return Promise.resolve({data:get(),error:errors.has(table)?{}:null}).then(resolve)}};return q}} as unknown as SupabaseClient
 return {db,tables,calls,errors,changePublic:()=>{changePublic=true},changePlayer:()=>{changePlayer=true}}
}

describe('first-party league route', () => {
 const request=(query='',headers?:HeadersInit)=>new Request('https://example.test/api/mobile/first-party/competitions'+query,{headers})
 const account=(db:SupabaseClient)=>vi.mocked(getSignedInPlayerApiAuth).mockResolvedValue({ok:true,supabase:db,userId:owner,emailVerified:true})
 it('keeps the rehearsal out of discovery and enables Match Day only when the private database capability is available',async()=>{
  const f=fixture(),id='tiq-native-league-e79ec308-8b38-4bf8-aac9-000000000001'
  const practice={...f.tables.tiq_leagues[0],id,league_format:'individual',league_name:'TestFlight Singles Practice',is_public:false}
  f.tables.tiq_leagues.push(practice)
  let data:(typeof practice & {match_day?:unknown})|null=practice
  const rpc=vi.fn(()=>({abortSignal:()=>({retry:async()=>({data,error:null})})}))
  Object.assign(f.db,{rpc})
  account(f.db)
  vi.stubEnv('TIQ_FIRST_PARTY_LEAGUE_APPROVALS','{}')
  publicClientFixture.mockReturnValueOnce(f.db)

  const publicList=await (await firstPartyCompetitions(request('?audience=public'))).json()
  const signedInBrowse=await (await firstPartyCompetitions(request('?scope=discover'))).json()
  expect(publicList.leagues).toEqual([])
  expect(signedInBrowse.leagues).toEqual([])
  expect(rpc).not.toHaveBeenCalled()
  const mine=await (await firstPartyCompetitions(request('?scope=mine'))).json()
  expect(readCompetitionSnapshot(mine,owner,'mine','','')).toMatchObject({
   leagues:[{id,name:'TestFlight Singles Practice'}],connections:[{leagueId:id,kind:'organizer',status:'active'}],
  })
  const detail=await (await firstPartyCompetitions(request('?scope=mine&league='+id))).json()
  expect(readCompetitionSnapshot(detail,owner,'mine','',id)).toMatchObject({
   canReviewEntries:true,detail:{fixtures:[],results:[]},
  })
  expect(detail.canScheduleMatches).toBeUndefined()
  expect(detail.canOpenLeagueScores).toBeUndefined()
  data={...practice,match_day:{fixtures:[],results:[]}}
  const ready=await (await firstPartyCompetitions(request('?scope=mine&league='+id))).json()
  expect(readCompetitionSnapshot(ready,owner,'mine','',id)).toMatchObject({
   canReviewEntries:true,canScheduleMatches:true,canOpenLeagueScores:true,
   detail:{fixtures:[],results:[],playerStandings:[]},
  })
  data=null
  expect((await firstPartyCompetitions(request('?scope=mine&league='+id))).status).toBe(503)
 })
 it('opens a rehearsal scorecard only for its owner and attested match',async()=>{
  const f=fixture(),leagueId='tiq-native-league-e79ec308-8b38-4bf8-aac9-000000000001'
  const id='22222222-2222-4222-8222-222222222222'
  const fixtureVersion='2026-11-15T10:00:00Z'
  const match={ id,a:'Alex',b:'Practice Opponent',date:'2026-11-16',time:'19:00',facility:'Northside',status:'coordinator_set' }
  const practice={...f.tables.tiq_leagues[0],id:leagueId,league_format:'individual',is_public:false,
   match_day:{fixtures:[{match:{...match,court:'1',duration:60},original:null}],results:[]}}
  f.tables.tiq_leagues.push(practice)
  let visible=true
  Object.assign(f.db,{rpc:()=>({abortSignal:()=>({retry:async()=>({error:null,data:visible?practice:null})})})})
  const rpc=vi.fn(()=>({retry:async()=>({error:null,data:{match,fixtureVersion,card:null,canReview:true,canSubmit:true}})}))
  scoreService.mockImplementation((key:string)=>key==='synthetic'?{rpc}:f.db)
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic')
  vi.mocked(verifiedAccount).mockResolvedValue({user:{id:owner},token:'verified',recent:false} as
   NonNullable<Awaited<ReturnType<typeof verifiedAccount>>>)
  const open=(matchId:string,modern=true)=>openScorecard(new Request(
   'https://example.test/api/mobile/first-party/competitions/scores?league='+leagueId+'&match='+matchId,{
    headers:modern?{'X-TenAceIQ-League-Score':'2'}:{},
   }))
  expect((await open(id,false)).status).toBe(403)
  expect((await open('33333333-3333-4333-8333-333333333333')).status).toBe(403)
  visible=false
  expect((await open(id)).status).toBe(403)
  expect(rpc).not.toHaveBeenCalled()
  visible=true
  const response=await open(id)
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  expect(await response.json()).toMatchObject({ok:true,owner,leagueId,desk:{
   leagueFormat:'individual',canSubmit:true,canReview:true,match:{id},
  }})
  expect(rpc).toHaveBeenCalledExactlyOnceWith('native_league_score_review',expect.objectContaining({
   p_actor:owner,p_league:leagueId,p_match:id,
  }))
 })

 it('gives the invited rehearsal player their entry and score tools without coordinator access',async()=>{
  const f=fixture(),id='tiq-native-league-e79ec308-8b38-4bf8-aac9-000000000001'
  const player='4a000000-0000-4000-8000-000000000001'
  const rehearsal={...f.tables.tiq_leagues[0],id,league_format:'individual',is_public:false,
   viewer_id:player,viewer_entry_status:'active',match_day:{fixtures:[],results:[]}}
  f.tables.tiq_leagues.push(rehearsal)
  Object.assign(f.db,{rpc:()=>({abortSignal:()=>({retry:async()=>({data:rehearsal,error:null})})})})
  vi.mocked(getSignedInPlayerApiAuth).mockResolvedValue({ok:true,supabase:f.db,userId:player,emailVerified:true})

  const opened=await (await firstPartyCompetitions(request('?scope=mine&league='+id))).json()
  expect(opened.canReviewEntries).toBeUndefined()
  expect(opened.canScheduleMatches).toBeUndefined()
  expect(readCompetitionSnapshot(opened,player,'mine','',id)).toMatchObject({
   connections:[{leagueId:id,kind:'player',status:'active'}],
   canOpenLeagueScores:true,
  })
  expect(await reviewedSchedulingLeague(f.db,player,id)).toBeNull()

  account(f.db)
  expect((await firstPartyCompetitions(request('?scope=mine&league='+id))).status).toBe(503)
 })
 async function approve(f:ReturnType<typeof fixture>) {
  const {detail}=await loadNativeCompetitions(f.db,owner,'discover','','league-one')
  vi.stubEnv('TIQ_FIRST_PARTY_LEAGUE_APPROVALS',JSON.stringify({
   'league-one': {summary:reviewedRevisionDigest(detail!.league),detail:reviewedRevisionDigest(detail)},
  }))
  f.calls.length=0
 }

 it('shows only attested dates and approved results for a published season with scoped owner tools',async()=>{
  const f=fixture(),id='tiq-native-league-12345678-1234-4234-8234-123456789012'
  f.tables.tiq_leagues.push({...f.tables.tiq_leagues[0],id,league_name:'Winter Doubles',ends_on:'2099-01-25'})
  f.tables.tiq_leagues.push({...f.tables.tiq_leagues[0],id:'tiq-native-league-spoof',league_name:'Copied league'})
  f.tables.tiq_team_league_entries.push(
   {id:'active-entry',league_id:id,created_by_user_id:'guest-owner',entry_status:'active',team_name:'Baseline Aces'},
   {id:'pending-entry',league_id:id,created_by_user_id:owner,entry_status:'pending',team_name:'Pending Team'},
  )
  vi.stubEnv('TIQ_FIRST_PARTY_LEAGUE_APPROVALS','{}')
  publicClientFixture.mockReturnValueOnce(f.db).mockReturnValueOnce(f.db)
  const found=await (await firstPartyCompetitions(request('?audience=public'))).json()
  expect(found.leagues.map((league:{id:string})=>league.id)).toEqual([id])
  const result=competitionDetail().results[0]
  expect(result).toBeDefined()
  const attestation={match:{id:'33333333-3333-4333-8333-000000000001',a:'Baseline Aces',b:'Rallies',date:'2026-11-06',time:'18:30',
   facility:'Northside',court:'2',duration:90,status:'coordinator_set'},original:null}
  vi.mocked(attestedLeagueSchedule).mockResolvedValueOnce([attestation]).mockResolvedValueOnce([attestation])
  const rpc=vi.fn(()=>({retry:async()=>({data:[result],error:null})}))
  vi.mocked(leagueScheduleService).mockReturnValueOnce({rpc} as unknown as SupabaseClient)
   .mockReturnValueOnce({rpc} as unknown as SupabaseClient)
  f.tables.tiq_league_schedule_items.push({...f.tables.tiq_league_schedule_items[0],id:'unattested',league_id:id})
  const publicView=await (await firstPartyCompetitions(request('?audience=public&league='+id))).json()
  expect(publicView.detail?.participants).toEqual([{name:'Baseline Aces',status:'active'}])
  expect(publicView.detail?.fixtures).toMatchObject([{id:attestation.match.id,time:'18:30'}])
  expect(publicView.detail?.results).toEqual([result])
  expect(publicView.detail?.standings.length).toBeGreaterThan(0)
  expect(publicView).not.toHaveProperty('canReviewEntries')
  account(f.db)
  const mine=await (await firstPartyCompetitions(request('?scope=mine'))).json()
  expect(mine.connections).toEqual(expect.arrayContaining([{leagueId:id,kind:'organizer',status:'active'}]))
  const owned=await (await firstPartyCompetitions(request('?league='+id+'&overview=1'))).json()
  expect(owned).toMatchObject({canReviewEntries:true,canScheduleMatches:true,canOpenLeagueScores:true,detail:{league:{id}}})
  expect(await reviewedSchedulingLeague(f.db,owner,id)).toMatchObject({id})
  expect(await reviewedSchedulingLeague(f.db,'foreign',id)).toBeNull()
  expect(loadPlayerAccess).not.toHaveBeenCalled()
  f.tables.tiq_leagues.find(league=>league.id===id)!.is_public=false
  expect((await firstPartyCompetitions(request('?league='+id))).status).toBe(503)
 })

 it('uses only reviewed seasons for guest search and returns reviewed schedules, results and standings',async()=>{
  const f=fixture()
  await approve(f)
  f.tables.tiq_leagues.push({...f.tables.tiq_leagues[0],id:'unreviewed',league_name:'Unreviewed City'})
  publicClientFixture.mockReturnValueOnce(f.db).mockReturnValueOnce(f.db)
  const response=await firstPartyCompetitions(request('?audience=public&q=City'))
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  const list=await response.json()
  expect(list.releaseScope).toBe('first-party')
  expect(readCompetitionSnapshot(list,publicCompetitionOwner,'discover','City','').leagues.map(l=>l.id)).toEqual(['league-one'])
  expect(f.calls[0].ops).toContainEqual(['in','id',['league-one']])
  const selected=await firstPartyCompetitions(request('?audience=public&league=league-one'))
  const {detail}=readCompetitionSnapshot(await selected.json(),publicCompetitionOwner,'discover','','league-one')
  expect(detail?.fixtures[0]).toMatchObject({facility:'Northside',status:'confirmed'})
  expect(detail?.results[0].courts[0].score).toBe('6-4, 6-3')
  expect(detail?.standings[0]).toMatchObject({teamName:'Aces',wins:1})
  expect(getSignedInPlayerApiAuth).not.toHaveBeenCalled()
  expect(f.calls.some(c=>c.table==='profiles')).toBe(false)
 })

 it('keeps personal entries account-scoped without consulting a linked player',async()=>{
  const f=fixture()
  await approve(f)
  account(f.db)
  const response=await firstPartyCompetitions(request('?scope=mine'))
  const snapshot=readCompetitionSnapshot(await response.json(),owner,'mine','','')
  expect(snapshot.connections).toEqual([
   {leagueId:'league-one',kind:'team',status:'pending'},
   {leagueId:'league-one',kind:'organizer',status:'active'},
  ])
  expect(f.calls.some(c=>c.table==='profiles')).toBe(false)
  expect(f.calls.find(c=>c.table==='tiq_team_league_entries')?.ops).toContainEqual(['in','league_id',['league-one']])
 })

 it('keeps the test league in the invited account’s entries and grants review only on that private season',async()=>{
  const f=fixture()
  await approve(f)
  const id='tiq-testflight-scores-'+owner
  f.tables.tiq_leagues.push({...f.tables.tiq_leagues[0],id,is_public:false,league_name:'TestFlight Score Review'})
  f.tables.tiq_league_schedule_items.push({...f.tables.tiq_league_schedule_items[0],id:'private-match',league_id:id})
  account(f.db)
  const header={'X-TenAceIQ-League-Score':'2'}
  const mine=await firstPartyCompetitions(request('?scope=mine',header))
  expect((await mine.json()).leagues.map((league:{id:string})=>league.id)).toEqual([id,'league-one'])
  const legacy=await firstPartyCompetitions(request('?scope=mine'))
  expect((await legacy.json()).leagues.map((league:{id:string})=>league.id)).toEqual(['league-one'])
  const ownDemo=await firstPartyCompetitions(request('?league='+id,header))
  expect(readCompetitionSnapshot(await ownDemo.json(),owner,'discover','',id)).toMatchObject({
   scoreReviewDemo:true,canOpenLeagueScores:true,detail:{fixtures:[{id:'private-match'}]},
  })
  f.tables.tiq_league_schedule_items.find(match=>match.id==='private-match')!.status='postponed'
  const previousBuild=await firstPartyCompetitions(request('?league='+id,header))
  expect(readCompetitionSnapshot(await previousBuild.json(),owner,'discover','',id).detail?.fixtures).toEqual([])
  const currentBuild=await firstPartyCompetitions(request('?league='+id,{...header,'X-TenAceIQ-League-Postpone':'1'}))
  expect(readCompetitionSnapshot(await currentBuild.json(),owner,'discover','',id)).toMatchObject({
   canPostponeMatches:true,detail:{fixtures:[{id:'private-match',status:'postponed'}]},
  })
  expect(loadPlayerAccess).not.toHaveBeenCalled()
  publicClientFixture.mockReturnValueOnce(f.db).mockReturnValueOnce(f.db)
  const guests=await firstPartyCompetitions(request('?audience=public',header))
  expect((await guests.json()).leagues.map((league:{id:string})=>league.id)).toEqual(['league-one'])
  expect((await firstPartyCompetitions(request('?audience=public&league='+id,header))).status).toBe(503)
  vi.mocked(getSignedInPlayerApiAuth).mockResolvedValue({ok:true,supabase:f.db,userId:'22222222-2222-4222-8222-222222222222'})
  expect((await firstPartyCompetitions(request('?league='+id,header))).status).toBe(503)
 })

 it('withholds unreviewed and changed data even if the season id and timestamp stay the same',async()=>{
  const f=fixture()
  await approve(f)
  account(f.db)
  expect((await firstPartyCompetitions(request('?league=unreviewed'))).status).toBe(503)
  expect(f.calls).toHaveLength(0)
  f.tables.tiq_team_league_match_lines[0].score='6-0 6-0'
  const changed=await firstPartyCompetitions(request('?league=league-one'))
  expect(changed.status).toBe(503)
  expect(await changed.text()).not.toContain('6-0')
  f.tables.tiq_leagues[0].league_name='Unreviewed title'
  const list=await firstPartyCompetitions(request())
  expect(readCompetitionSnapshot(await list.json(),owner,'discover','','').leagues).toEqual([])
 })

 it('keeps a reviewed overview and the coordinator queue available when an approval changes the roster',async()=>{
  const f=fixture()
  await approve(f)
  account(f.db)
  vi.mocked(loadPlayerAccess).mockResolvedValue({canUseLeagueTools:true} as Awaited<ReturnType<typeof loadPlayerAccess>>)
  f.tables.tiq_team_league_entries[0].entry_status='active'
  const url='?league=league-one&overview=1'
  const response=await firstPartyCompetitions(request(url))
  expect(response.status).toBe(200)
  const snapshot=readCompetitionSnapshot(await response.json(),owner,'discover','','league-one')
  expect(snapshot).toMatchObject({canReviewEntries:true,detailsUnderReview:true,detail:{
   league:{name:'City League'},participants:[],fixtures:[],results:[],standings:[],
  }})
  expect(JSON.stringify(snapshot)).not.toContain('Waiting')
  expect((await firstPartyCompetitions(request('?league=league-one'))).status).toBe(503)
  publicClientFixture.mockReturnValueOnce(f.db)
  const guest=await firstPartyCompetitions(request(url+'&audience=public'))
  expect(await guest.json()).toMatchObject({detailsUnderReview:true,connections:[]})
 })

 it('updates public standings from attested approvals while withholding unrelated edits',async()=>{
  const f=fixture()
  const scheduled={id:'22222222-2222-4222-8222-222222222222',date:'2026-11-07',time:'18:00',
   facility:'Northside',a:'Aces',b:'Rallies',status:'coordinator_set'}
  const approved={id:'22222222-2222-4222-8222-222222222223',date:scheduled.date,
   a:scheduled.a,b:scheduled.b,winner:'Rallies',score:'',
   courts:[{label:'Line 1 · Singles',a:'',b:'',winner:'Side B',score:'0-6, 0-6'}]}
  await approve(f)
  f.tables.tiq_league_schedule_items.unshift({id:scheduled.id,league_id:'league-one',league_format:'team',
   participant_a_name:scheduled.a,participant_b_name:scheduled.b,scheduled_date:scheduled.date,
   scheduled_time:scheduled.time,facility:scheduled.facility,status:scheduled.status})
  f.tables.tiq_team_league_match_events.unshift({id:approved.id,league_id:'league-one',team_a_name:approved.a,
   team_b_name:approved.b,match_date:approved.date,winner_team_name:approved.winner})
  f.tables.tiq_team_league_match_lines.push({id:'new-line',event_id:approved.id,line_number:1,match_type:'singles',
   winner_side:'B',score:approved.courts[0].score})
  const rpc=vi.fn(() => ({retry:async()=>({data:[approved],error:null})}))
  vi.mocked(leagueScheduleService).mockReturnValue({rpc} as unknown as SupabaseClient)
  vi.mocked(attestedLeagueSchedule).mockResolvedValueOnce([{match:{...scheduled,court:'',duration:null},original:null}])
   .mockResolvedValueOnce([{match:{...scheduled,court:'',duration:null},original:null}])
  publicClientFixture.mockReturnValueOnce(f.db).mockReturnValueOnce(f.db)
  const publicView=()=>firstPartyCompetitions(request('?audience=public&league=league-one&overview=1'))
  const merged=readCompetitionSnapshot(await (await publicView()).json(),publicCompetitionOwner,'discover','','league-one')
  expect(merged.detailsUnderReview).toBeUndefined()
  expect(merged.detail?.standings[0]).toMatchObject({teamName:'Rallies',wins:1,losses:1})
  expect(merged.detail?.results).toHaveLength(2)
  expect(rpc).toHaveBeenCalledWith('native_league_approved_results',{p_league:'league-one',p_version:merged.detail?.league.updatedAt})
  f.tables.tiq_team_league_match_lines.find(line=>line.id==='line-one')!.score='7-5, 7-5'
  const filtered=readCompetitionSnapshot(await (await publicView()).json(),publicCompetitionOwner,'discover','','league-one')
  expect(filtered).toMatchObject({detailsUnderReview:true,publishedSchedule:[scheduled],detail:{results:[],standings:[]},
   approvedScores:{results:[approved],standings:[{teamName:'Rallies',wins:1},{teamName:'Aces',losses:1}]}})
  expect(JSON.stringify(filtered)).not.toContain('7-5')
 })

 it('exposes only exact, currently published result links and keeps captain actions out of the public snapshot',async()=>{
  const detail=competitionDetail(),snapshot={...competitionSnapshot(),detail}
  const id='22222222-2222-4222-8222-222222222222', second='22222222-2222-4222-8222-222222222223'
  const first={...detail.fixtures[0],id}, result={...detail.results[0],date:first.date}
  detail.fixtures=[first,{...first,id:second}]
  detail.results=[result]
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic')
  const rpc=vi.fn(()=>({retry:async()=>({error:null,data:{canReview:true,matches:[
   {id,fixture:first,official:result,action:null},
   {id:second,fixture:{...first,id:second},official:null,action:'fix'},
  ]}})}))
  scoreService.mockReturnValue({rpc})
  expect(await loadNativeLeagueMatchDay(snapshot,null,false,false)).toEqual({matches:[{id,action:'result',resultId:result.id}]})
  expect(rpc).toHaveBeenCalledWith('native_league_match_day',expect.objectContaining({p_matches:[id,second],p_actor:null,p_captain_access:false}))
  detail.results=[{...result,courts:[]}]
  expect(await loadNativeLeagueMatchDay(snapshot,null,false,false)).toEqual({matches:[]})
 })

 it('requests private Match Day actions only for a verified account, without sending a body per fixture',async()=>{
  const f=fixture(),id='22222222-2222-4222-8222-222222222222'
  f.tables.tiq_league_schedule_items[0].id=id
  await approve(f)
  account(f.db)
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic')
  vi.mocked(loadPlayerAccess).mockResolvedValue({canUseCaptainWorkflow:true,canUseLeagueTools:true} as Awaited<ReturnType<typeof loadPlayerAccess>>)
  const rpc=vi.fn(()=>({retry:async()=>({error:null,data:{canReview:true,matches:[{
   id,fixture:{id,a:'Aces',b:'Rallies',date:'2026-11-06',time:'18:00',facility:'Northside',status:'confirmed'},
   official:null,action:'review',
  }]}})}))
  scoreService.mockReturnValue({rpc})
  const open=()=>firstPartyCompetitions(request('?league=league-one&overview=1',{'X-TenAceIQ-Match-Day':'1'}))
  const verified=readCompetitionSnapshot(await (await open()).json(),owner,'discover','','league-one')
  expect(verified.matchDay).toEqual({matches:[{id,action:'review'}],pendingReviews:1})
  expect(rpc).toHaveBeenCalledTimes(1)
  vi.mocked(getSignedInPlayerApiAuth).mockResolvedValue({ok:true,supabase:f.db,userId:owner,emailVerified:false})
  const unverified=readCompetitionSnapshot(await (await open()).json(),owner,'discover','','league-one')
  expect(unverified.matchDay).toEqual({matches:[]})
  expect(rpc).toHaveBeenLastCalledWith('native_league_match_day',expect.objectContaining({p_actor:null,p_captain_access:false}))
 })

 it('returns score follow-ups only for a verified coordinator and the exact published fixtures',async()=>{
  const f=fixture(),id='22222222-2222-4222-8222-222222222222'
  f.tables.tiq_league_schedule_items[0].id=id
  await approve(f)
  account(f.db)
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic')
  const access = (canUseLeagueTools:boolean) => vi.mocked(loadPlayerAccess).mockResolvedValue({
   canUseLeagueTools,canUseCaptainWorkflow:true,
  } as Awaited<ReturnType<typeof loadPlayerAccess>>)
  const row={id,fixtureDigest:'a'.repeat(64),revision:null,note:'',since:'2026-11-07T06:00:00Z',nextReminderAt:null}
  const match={id,a:'Aces',b:'Rallies',date:'2026-11-06',time:'18:00',facility:'Northside',status:'confirmed'}
  const rpc=vi.fn(()=>({retry:async()=>({error:null,data:[{...row,fixture:match}]})}))
  scoreService.mockReturnValue({rpc})
  const open=async()=>readCompetitionSnapshot(await (await firstPartyCompetitions(
   request('?league=league-one&overview=1',{'X-TenAceIQ-League-Attention':'1'}))).json(),owner,'discover','','league-one')
  access(false)
  expect((await open()).attention).toBeUndefined()
  expect(rpc).not.toHaveBeenCalled()
  access(true)
  expect((await open()).attention).toEqual([row])
  expect(rpc).toHaveBeenLastCalledWith('native_league_score_attention',expect.objectContaining({p_actor:owner,p_matches:[id]}))
  match.facility='Different court'
  expect((await open()).attention).toEqual([])
  vi.mocked(getSignedInPlayerApiAuth).mockResolvedValue({ok:true,supabase:f.db,userId:owner,emailVerified:false})
  expect((await open()).attention).toBeUndefined()
  expect(rpc).toHaveBeenCalledTimes(2)
 })

 it('sends reminders through the coordinator route bound to the exact published fixture',async()=>{
  const f=fixture(),id='22222222-2222-4222-8222-222222222222'
  f.tables.tiq_league_schedule_items[0].id=id
  await approve(f)
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic')
  vi.mocked(verifiedAccount).mockResolvedValue({user:{id:owner},token:'verified',recent:false} as
   NonNullable<Awaited<ReturnType<typeof verifiedAccount>>>)
  const rpc=vi.fn(() => ({retry:async()=>({error:null,data:{code:'sent',count:2,nextReminderAt:'2026-11-14T15:00:00Z'}})}))
  scoreService.mockImplementation((key:string)=>key==='synthetic'?{rpc}:f.db)
  const send=(matchId=id)=>changeScorecard(new Request('https://example.test/api/mobile/first-party/competitions/scores',{
   method:'POST',headers:{'Content-Type':'application/json','X-TenAceIQ-League-Score':'2'},
   body:JSON.stringify({action:'remind',leagueId:'league-one',matchId,revision:null,fixtureDigest:'a'.repeat(64)}),
  }))
  const setAccess=(allowed:boolean)=>vi.mocked(loadPlayerAccess).mockResolvedValue({
   canUseLeagueTools:allowed,canUseCaptainWorkflow:!allowed,
  } as Awaited<ReturnType<typeof loadPlayerAccess>>)
  setAccess(false)
  expect((await send()).status).toBe(403)
  setAccess(true)
  expect((await send('33333333-3333-4333-8333-333333333333')).status).toBe(403)
  expect(rpc).not.toHaveBeenCalled()
  const result=await send()
  expect(result.headers.get('Cache-Control')).toBe('private, no-store')
  expect(await result.json()).toMatchObject({ok:true,owner,matchId:id,code:'sent',count:2})
  expect(rpc).toHaveBeenCalledExactlyOnceWith('native_league_remind_score',expect.objectContaining({
   p_actor:owner,p_match:id,p_fixture_digest:'a'.repeat(64),p_revision:null,p_room_a:null,p_room_b:null,
   p_fixture:{id,a:'Aces',b:'Rallies',date:'2026-11-06',time:'18:00',facility:'Northside',status:'confirmed'},
  }))
 })

 it('rejects private guest scopes and defaults to an empty catalog when no approval is configured',async()=>{
  const f=fixture()
  account(f.db)
  vi.stubEnv('TIQ_FIRST_PARTY_LEAGUE_APPROVALS','')
  expect((await firstPartyCompetitions(request('?audience=public&scope=mine'))).status).toBe(400)
  expect((await firstPartyCompetitions(request('?audience=public',{Authorization:'Bearer synthetic'}))).status).toBe(400)
  expect(publicClientFixture).not.toHaveBeenCalled()
  const empty=await firstPartyCompetitions(request())
  expect(readCompetitionSnapshot(await empty.json(),owner,'discover','','').leagues).toEqual([])
  expect(f.calls).toHaveLength(1)
  expect(f.calls[0].ops).toContainEqual(['like','id','tiq-native-league-%'])
  f.calls.length=0
  vi.stubEnv('TIQ_FIRST_PARTY_LEAGUE_APPROVALS','{"league-one":{"summary":"invalid"}}')
  expect((await firstPartyCompetitions(request())).status).toBe(503)
  expect(f.calls).toHaveLength(0)
 })
})

describe('public TiQ competitions through caller RLS',()=>{
 it('bounds discovery and excludes private and draft seasons',async()=>{const f=fixture();f.tables.tiq_leagues.push({...f.tables.tiq_leagues[0],id:'private',is_public:false},{...f.tables.tiq_leagues[0],id:'draft',season_status:'draft'});const r=await loadNativeCompetitions(f.db,owner);expect(r.leagues.map(l=>l.id)).toEqual(['league-one']);expect(f.calls).toHaveLength(1);expect(f.calls[0].ops).toContainEqual(['eq','is_public',true]);expect(f.calls[0].ops).toContainEqual(['neq','season_status','draft']);expect(f.calls[0].ops).toContainEqual(['limit',21]);expect(JSON.stringify(r.leagues)).not.toContain('created_by_user_id');expect(r.detail).toBeNull()})
 it('shows only caller submissions, exact linked-player entries and public created seasons',async()=>{const f=fixture(),r=await loadNativeCompetitions(f.db,owner,'mine');expect(r.connections).toEqual(expect.arrayContaining([{leagueId:'league-one',kind:'player',status:'active'},{leagueId:'league-one',kind:'team',status:'pending'},{leagueId:'league-one',kind:'organizer',status:'active'}]));expect(JSON.stringify(r)).not.toContain('phone');expect(f.calls.filter(c=>c.table==='profiles')).toHaveLength(2);expect(r.leagues).toHaveLength(1)})
 it('does not use names to infer participation and rejects a changing linked player',async()=>{const f=fixture();f.tables.tiq_leagues[0].created_by_user_id='director';f.tables.tiq_player_league_entries[0].player_id='different';f.tables.tiq_team_league_entries=[];expect((await loadNativeCompetitions(f.db,owner,'mine')).leagues).toEqual([]);const changed=fixture();changed.changePlayer();await expect(loadNativeCompetitions(changed.db,owner,'mine')).rejects.toThrow('changed')})
 it('rejects private or withdrawn seasons and rechecks public visibility after dependent reads',async()=>{for(const change of [{is_public:false},{season_status:'draft'}]){const f=fixture();Object.assign(f.tables.tiq_leagues[0],change);await expect(loadNativeCompetitions(f.db,owner,'discover','','league-one')).rejects.toThrow();expect(f.calls).toHaveLength(1)}const f=fixture();f.changePublic();await expect(loadNativeCompetitions(f.db,owner,'discover','','league-one')).rejects.toThrow('changed')})
 it('returns approved public roster only and the unchanged website team calculation',async()=>{const f=fixture(),r=await loadNativeCompetitions(f.db,owner,'discover','','league-one');expect(r.detail?.participants).toEqual([{name:'Aces',status:'active'}]);expect(r.detail?.standings[0]).toMatchObject({teamName:'Aces',wins:1,lineWins:1,points:14});expect(r.detail?.results[0].courts[0].score).toBe('6-4, 6-3');expect(readCompetitionSnapshot({ok:true,...r},owner,'discover','','league-one')).toEqual(r)})
 it('withholds full standings for incomplete results instead of inventing a season total',async()=>{const f=fixture();f.tables.tiq_team_league_match_events=Array.from({length:101},(_,i)=>({...f.tables.tiq_team_league_match_events[0],id:i?'event-'+i:'event-one'}));const r=await loadNativeCompetitions(f.db,owner,'discover','','league-one');expect(r.detail).toMatchObject({moreResults:true,standingsAvailable:false,standings:[]})})
 it('keeps individual results distinct from team wins',async()=>{const f=fixture();f.tables.tiq_leagues[0].league_format='individual';f.tables.tiq_league_schedule_items=[];f.tables.tiq_individual_league_results=[{id:'single',league_id:'league-one',player_a_name:'Alex',player_b_name:'Casey',winner_player_name:'Alex',score:'6-4, 6-3',result_date:'2026-10-23'}];const r=await loadNativeCompetitions(f.db,owner,'discover','','league-one');expect(r.detail).toMatchObject({standingsAvailable:false,standings:[],results:[{a:'Alex',winner:'Alex'}]});expect(f.calls.some(c=>c.table==='tiq_team_league_match_lines')).toBe(false)})
 it('fails closed on an unavailable entry source and discloses discovery/entry limits',async()=>{const f=fixture();f.errors.add('tiq_team_league_entries');await expect(loadNativeCompetitions(f.db,owner,'mine')).rejects.toThrow();const limited=fixture();limited.tables.tiq_leagues=Array.from({length:21},(_,i)=>({...limited.tables.tiq_leagues[0],id:'league-'+i}));expect(await loadNativeCompetitions(limited.db,owner)).toMatchObject({moreLeagues:true,leagues:expect.any(Array)});const e=fixture();e.tables.tiq_team_league_entries=Array.from({length:51},()=>({...e.tables.tiq_team_league_entries[0]}));expect((await loadNativeCompetitions(e.db,owner,'mine')).moreConnections).toBe(true)})
 it('searches league names literally and rejects malformed context before data reads',async()=>{const f=fixture();expect((await loadNativeCompetitions(f.db,owner,'discover','City')).leagues).toHaveLength(1);expect(f.calls[0].ops).toContainEqual(['ilike','league_name','%City%']);expect(()=>competitionInput('other','','')).toThrow();expect(()=>competitionInput('mine','x'.repeat(81),'')).toThrow();const bad=fixture();await expect(loadNativeCompetitions(bad.db,owner,'discover','','../secret')).rejects.toThrow();expect(bad.calls).toHaveLength(0)})
})
describe('native competition boundary and copy',()=>{
 it('rejects wrong owners, stale selections, bad zones and unapproved public rosters',()=>{const base=competitionSnapshot();for(const data of [{...base,owner:'other'},{...base,scope:'discover'},{...base,leagues:[{...base.leagues[0],timeZone:'invalid/zone'}]},{...base,connections:[{leagueId:'foreign',kind:'team',status:'active'}]}])expect(()=>readCompetitionSnapshot({ok:true,...data},owner,'mine','','')).toThrow();const detail=competitionDetail();detail.participants[0].status='pending';expect(()=>readCompetitionSnapshot({ok:true,...base,detail},owner,'mine','','league-one')).toThrow()})
 it('escapes records, keeps pending approval visible and separates canceled dates',()=>{const s=competitionSnapshot();s.leagues[0].name='<League>';expect(competitionCardsHtml(s)).toContain('&lt;League&gt;');expect(competitionCardsHtml(s)).toContain('Awaiting approval');const d=competitionDetail();expect(competitionSeasonHtml(d,'home','2026-11-01')).not.toContain('Cancelled');expect(competitionSeasonHtml(d,'fixtures')).toContain('Cancelled');expect(competitionSeasonHtml({...d,moreResults:true,standingsAvailable:false,standings:[]},'standings')).toContain('withheld')})
 it('checks owner before and after native transport and keeps the URL/cache policy exact',async()=>{let current=true;const client={auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'synthetic'}}})}} as unknown as SupabaseClient;const s=competitionSnapshot();const send=async(o:{url:string;headers?:Record<string,string>;disableRedirects?:boolean})=>{expect(o.url).toBe('https://www.tenaceiq.com/api/mobile/competitions?scope=mine&q=');expect(o.disableRedirects).toBe(true);expect(o.headers?.['Cache-Control']).toBe('no-store');return {status:200,data:{ok:true,...s},headers:{},url:o.url}};expect(await loadCompetitions(client,owner,()=>current,'mine','','',send)).toEqual(s);await expect(loadCompetitions(client,owner,()=>current,'mine','','',async o=>{current=false;return {status:200,data:{ok:true,...s},headers:{},url:o.url}})).rejects.toThrow();await expect(loadCompetitions(client,'other',()=>true,'mine','','',send)).rejects.toThrow()})
})
