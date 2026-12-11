import { afterAll,afterEach,beforeAll,beforeEach,expect,it } from 'vitest'
import { sandboxCompetitionDb } from '../../tests/fixtures/sandbox-competition-db'
import { nativeTournamentPlan } from '../native-tournament-draw-plan'
import { tournamentEntryPublication } from '../native-tournament-approvals'
import { leagueScoreLine } from '../native-league-score-contract'

const id=(n:number)=>'70000000-0000-4000-8000-'+String(n).padStart(12,'0')
const owner=id(1),other=id(2),event=id(3),revision=id(4),token=id(5),venue=id(6)
let fixture:Awaited<ReturnType<typeof sandboxCompetitionDb>>
const rpc=async<T=Record<string,unknown>>(fn:string,args:unknown[]=[]) =>
  (await fixture.db.query<{result:T}>('select public.'+fn+' as result',args)).rows[0].result
const seed=(kind:string,resource:unknown,actor=owner)=>rpc('native_sandbox_add_sample_entries($1,$2,$3)',[actor,kind,resource])
const requestQueue=(actor:string,resource:unknown)=>rpc('native_schedule_requests($1,$2,$3,$4,$5,$6)',[actor,'league',resource,'queue','{}','{}'])

type RawPlan=Parameters<typeof nativeTournamentPlan>[0]
const plan=()=>rpc<RawPlan>('native_tournament_draw_plan($1,$2)',[owner,event])

beforeAll(async()=>{ fixture=await sandboxCompetitionDb();await fixture.migration('20261210000100_native_tournament_confirmations')
  for(const name of ['20261210000300_native_schedule_change_history','20261211000100_native_schedule_requests','20261211000200_native_schedule_request_sandbox_queue'])await fixture.migration(name)
},30000)
beforeEach(async()=>{
  await fixture.db.exec('begin')
  for(const actor of [owner,other]){
    await fixture.db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[actor,actor+'@example.test'])
    await fixture.db.query("insert into profiles(id,email,role) values($1,$2,'member')",[actor,actor+'@example.test'])
  }
  await fixture.db.exec('set role service_role')
})
afterEach(async()=>{await fixture.db.exec('rollback;reset role')})
afterAll(async()=>{await fixture.close()})

async function tournament(environment='Sandbox'){
  const draft={name:'Private test open',date:'2099-06-06',venue:'Sample Tennis Club',division:'Singles',discipline:'singles',format:'round_robin'}
  await rpc('save_native_tournament_draft($1,null,$2,$3)',[owner,event,JSON.stringify(draft)])
  await rpc('prepare_native_tournament($1,$2)',[owner,event])
  await rpc('save_native_tournament_settings($1,$2,null,$3,$4)',[owner,event,revision,JSON.stringify({
    timeZone:'UTC',registrationClosesOn:'2099-06-04',divisions:[
      {id:id(7),name:'Singles',discipline:'singles',format:'round_robin'},
      {id:id(8),name:'Doubles',discipline:'doubles',format:'single_elimination'},
    ],
  })])
  expect(await rpc('native_tournament_checkout($1,$2,$3,$4,$5,$6,$7)',[owner,event,environment,'prepare',token,revision,revision]))
    .toMatchObject({state:'pending',start:true})
  return rpc('complete_native_tournament_purchase($1,$2,$3,$4,$5,false,$6)',[owner,token,environment,'1001','2026-12-07T12:00:00Z',event])
}

async function league(format:string,environment='Sandbox'){
  const {date,start}= (await fixture.db.query<{date:string;start:string}>("select (current_date+1)::text as date,(current_date-7)::text as start")).rows[0]
  await rpc('save_native_league_draft($1,null,$2,$3)',[owner,event,JSON.stringify({
    name:'Private test season',format,startsOn:start,weeks:4,location:'Sample Tennis Club',timeZone:'UTC',
  })])
  expect(await rpc('native_league_checkout($1,$2,$3,$4,$5,$6)',[owner,event,environment,'prepare',token,revision]))
    .toMatchObject({state:'pending',start:true})
  const paid=await rpc('complete_native_league_purchase($1,$2,$3,$4,$5,$6,false)',[owner,event,token,environment,'1001','2026-12-07T12:00:00Z'])
  await fixture.db.exec('reset role')
  const row=(await fixture.db.query<{id:string;version:string}>('select id,updated_at::text as version from public.tiq_leagues where id=$1',[paid.privateId??paid.publicId])).rows[0]
  await fixture.db.query("insert into calendar_venue_directory(id,facility_name,name_keys,city,state_code,street_address) values($1,'Sample Tennis Club',array['sample tennis club'],'St. Louis','MO','100 Sample Court')",[venue])
  await fixture.db.exec('set role service_role')
  return { ...row,date }
}

it('opens the paid private tournament, approves an entry and saves its draw, court, results and private trophy',async()=>{
  const paid=await tournament()
  const resource=paid.privateId
  expect(paid).toMatchObject({state:'paid',publicId:null,privateId:expect.any(String)})
  expect(await rpc('native_tournament_setup($1,$2)',[owner,event])).toMatchObject({publicId:resource})
  expect(await rpc('native_tournament_draw_plan($1,$2)',[other,event])).toEqual({code:'missing'})
  expect(await seed('tournament',resource,other)).toEqual({code:'missing'})
  expect(await seed('tournament',resource)).toEqual({seeded:true})
  expect(await seed('tournament',resource)).toEqual({seeded:true})
  let raw=await plan()
  expect(raw).toMatchObject({testMode:true,divisions:expect.arrayContaining([
    expect.objectContaining({entrants:['Sample Avery','Sample Casey'],pending:1}),
  ])})
  const division=raw.divisions.find(row=>row.name==='Singles')!
  await fixture.db.exec('reset role')
  const records=(await fixture.db.query<Record<string,unknown>>('select * from public.tiq_tournaments where id=$1 or id=$2',[resource,division.id])).rows
  const publication=Object.fromEntries(records.map(row=>[row.id,tournamentEntryPublication(row)]))
  await fixture.db.exec('set role service_role')
  const context=await rpc<{context:{revision:string};queue:{id:string;updatedAt:string}[]}>(
    'native_first_party_tournament_registration($1,$2,$3,$4,$5,$6)',
    [owner,'queue',resource,division.id,JSON.stringify(publication),'{}'])
  expect(context.queue).toHaveLength(1)
  expect(await rpc('native_first_party_tournament_registration($1,$2,$3,$4,$5,$6)',[owner,'decide',resource,division.id,
    JSON.stringify(publication),JSON.stringify({revision:context.context.revision,entryId:context.queue[0].id,
      updatedAt:context.queue[0].updatedAt,decision:'approve',note:'Confirmed sample entry for this private test.',confirmed:true})]))
    .toMatchObject({ok:true,receipt:{status:'approved',inDraw:true}})
  raw=await plan()
  expect(raw.divisions.find(row=>row.id===division.id)).toMatchObject({pending:0,entrants:['Sample Avery','Sample Casey','Sample Jordan']})
  raw=await rpc<RawPlan>('native_tournament_draw_plan($1,$2,$3,$4,$5)',[owner,event,'publish',raw.revision,division.id])
  const match=nativeTournamentPlan(raw,division.id).plan!.matches[0]
  const slot={date:'2099-06-06',time:'10:00',court:'Sample Court 1'}
  raw=await rpc<RawPlan>('native_tournament_save_slot($1,$2,$3,$4,$5,$6,$7,false)',
    [owner,event,raw.revision,division.id,match.id,JSON.stringify(slot),[match.a,match.b]])
  expect(nativeTournamentPlan(raw,division.id).plan?.matches[0]).toMatchObject(slot)
  const overview=await rpc<{revision:string}>('native_tournament_operations($1,$2)',[owner,event])
  const selection=JSON.stringify([{division:division.id,match:match.id,sides:[match.a,match.b]}])
  expect(await rpc('native_tournament_confirmations($1,$2,$3,$4)',[owner,event,overview.revision,selection]))
    .toMatchObject({revision:overview.revision,matches:[{division:division.id,match:match.id,groups:[{name:match.a},{name:match.b}]}]})
  expect(await rpc('native_tournament_confirmations($1,$2,$3,$4)',[other,event,overview.revision,selection])).toEqual({code:'missing'})
  const write={action:'result' as const,division:division.id,revision:raw.revision,match:match.id,
    sides:[match.a,match.b] as [string,string],result:{outcome:'played' as const,score:'6-4, 6-3',side:'A' as const}}
  const change=nativeTournamentPlan(raw,division.id,write).change!
  raw=await rpc<RawPlan>('native_tournament_save_result($1,$2,$3,$4,$5,$6,$7)',
    [owner,event,raw.revision,division.id,match.id,JSON.stringify(change.result),change.complete])
  expect(nativeTournamentPlan(raw,division.id).plan?.matches[0]).toMatchObject({winner:match.a,score:'6-4, 6-3'})
  for(const remaining of nativeTournamentPlan(raw,division.id).plan!.matches.filter(row=>!row.winner)){
    const next=nativeTournamentPlan(raw,division.id,{
      action:'result',division:division.id,revision:raw.revision,match:remaining.id,sides:[remaining.a,remaining.b],
      result:{outcome:'played',score:'6-4, 6-3',side:remaining.a==='Sample Jordan'?'A':'B'},
    }).change!
    raw=await rpc<RawPlan>('native_tournament_save_result($1,$2,$3,$4,$5,$6,$7)',
      [owner,event,raw.revision,division.id,remaining.id,JSON.stringify(next.result),next.complete])
  }
  await fixture.db.exec('reset role')
  expect((await fixture.db.query('select status from public.tiq_tournaments where id=$1',[resource])).rows)
    .toEqual([{status:'open'}]) // The other private division still accepts entries.
  await fixture.db.exec('set role service_role')
  expect(await rpc('native_tournament_title($1,$2,$3,$4,$5,$6)',[owner,event,division.id,'award',raw.revision,'Sample Jordan']))
    .toMatchObject({award:{id:expect.any(String),champion:'Sample Jordan'}})
  expect(await rpc('native_tournament_account_trophies($1)',[owner])).toEqual([])
  expect(await rpc('native_tournament_operations($1,$2)',[owner,event])).toMatchObject({plan:{testMode:true}})
  await fixture.db.exec('reset role')
  expect((await fixture.db.query('select id from public.tiq_tournaments where is_public')).rows).toEqual([])
  expect((await fixture.db.query('select id from public.matches')).rows).toEqual([])
  expect((await fixture.db.query('select id from public.internal_notifications')).rows).toEqual([])
  for(const actor of [owner,other]){
    await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
    await fixture.db.exec('set role authenticated')
    expect((await fixture.db.query('select id from public.tiq_tournaments')).rows).toHaveLength(actor===owner?3:0)
    await fixture.db.exec('reset role')
  }
  await fixture.db.exec("select set_config('request.jwt.claim.sub','',false);set role anon")
  expect((await fixture.db.query('select id from public.tiq_tournaments')).rows).toEqual([])
})

for(const format of ['team','individual'])it('schedules a paid private '+format+' league and reviews its sample entry',async()=>{
  const season=await league(format)
  expect(await requestQueue(owner,season.id)).toMatchObject({owner,source:'league',resource:season.id,queue:true,requests:[],canRequest:false})
  expect(await requestQueue(other,season.id)).toEqual({code:'forbidden'})
  expect(await seed('league',season.id,other)).toEqual({code:'missing'})
  expect(await seed('league',season.id)).toEqual({seeded:true})
  expect(await seed('league',season.id)).toEqual({seeded:true})
  const table=format==='team'?'tiq_team_league_entries':'tiq_player_league_entries'
  await fixture.db.exec('reset role')
  const entries=(await fixture.db.query<{id:string;entry_status:string;version:string}>(
    'select id,entry_status,updated_at::text as version from public.'+table+' where league_id=$1 order by id',[season.id])).rows
  await fixture.db.exec('set role service_role')
  const applicant=entries.find(row=>row.entry_status==='pending')!
  expect(await rpc('native_first_party_league_decision($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [owner,season.id,format,season.version,applicant.id,applicant.version,'active','Confirmed sample entry for this private test.','needs_confirmation']))
    .toMatchObject({entry_status:'active',notified:false})
  const schedule=await rpc('native_first_party_league_schedule_review($1,$2,$3)',[owner,season.id,season.version])
  expect(schedule).toMatchObject({entries:expect.arrayContaining([expect.objectContaining({id:applicant.id})])})
  const opponent=entries.find(row=>row.entry_status==='active')!
  const saved=await rpc('native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,$7,$8,$9,$10,60,false)',
    [owner,season.id,season.version,id(10),applicant.id,opponent.id,season.date,'10:00',venue,'1'])
  expect(saved).toMatchObject({code:'saved',match:{id:expect.any(String)}})
  expect(await rpc('native_first_party_league_matches($1,$2)',[season.id,season.version]))
    .toEqual(expect.arrayContaining([expect.objectContaining({match:expect.objectContaining({date:season.date})})]))
  // Advance only this local fixture to the post-match state. Production
  // scheduling still rejects times in the past; no clock bypass ships.
  await fixture.db.exec('reset role')
  await fixture.db.query('update public.tiq_league_schedule_items set scheduled_date=current_date-1,updated_at=clock_timestamp() where league_id=$1',[season.id])
  await fixture.db.query('update private.native_league_match_operations op set match_version=f.updated_at,match_digest=private.native_league_fixture_digest(f) from public.tiq_league_schedule_items f where op.match_id=f.id and f.league_id=$1',[season.id])
  const match=(await fixture.db.query<{id:string;version:string}>('select id,updated_at::text as version from public.tiq_league_schedule_items where league_id=$1',[season.id])).rows[0]
  await fixture.db.exec('set role service_role')
  const lines=[leagueScoreLine('singles','6-4, 6-3')]
  const submitted=await rpc<{code:string;card:{revision:string;state:string}}>(
    'native_league_save_score($1,$2,$3,$4,$5,null,$6,$7,$8,$9,true,null,null)',
    [owner,season.id,season.version,match.id,match.version,id(20),'submit',JSON.stringify(lines),''])
  expect(submitted).toMatchObject({code:'saved',card:{state:'pending'}})
  const approved=await rpc('native_league_save_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,null,null)',
    [owner,season.id,season.version,match.id,match.version,submitted.card.revision,id(21),'approve',JSON.stringify(lines),''])
  expect(approved).toMatchObject({code:'saved',card:{state:'approved'}})
  const results=await rpc<unknown[]>((format==='team'?'native_league_approved_results':'native_individual_league_approved_results')+'($1,$2)',[season.id,season.version])
  expect(results).toHaveLength(1)
  expect(results[0]).toMatchObject({a:format==='team'?'Sample Your Team':'Sample Your Player',winner:format==='team'?'Sample Your Team':'Sample Your Player'})
  if(format==='individual'){
    expect(await rpc('native_individual_league_match_day($1,$2,array[$3]::uuid[],$4,true)',[season.id,season.version,match.id,owner]))
      .toMatchObject({matches:[{id:match.id,official:{winner:'Sample Your Player'}}],canReview:true})
    expect(await rpc('native_individual_league_match_day($1,$2,array[$3]::uuid[],$4,true)',[season.id,season.version,match.id,other]))
      .toEqual({matches:[],canReview:false})
  }
  await fixture.db.exec('reset role')
  expect((await fixture.db.query('select id from public.tiq_leagues where is_public')).rows).toEqual([])
  expect((await fixture.db.query('select id from public.matches')).rows).toEqual([])
  const notices=(await fixture.db.query<{recipient_profile_id:string}>('select recipient_profile_id from public.internal_notifications')).rows
  expect(notices.every(row=>row.recipient_profile_id===owner)).toBe(true)
  // Exercise actual root/child read policies and a deliberately permissive
  // legacy writer. Restrictive Sandbox policies must still refuse that writer.
  await fixture.db.exec('grant insert,update,delete on public.tiq_league_schedule_items to authenticated;'+
    'create policy "Fixture legacy schedule insert" on public.tiq_league_schedule_items for insert to authenticated with check(true);'+
    'create policy "Fixture legacy schedule update" on public.tiq_league_schedule_items for update to authenticated using(true) with check(true);'+
    'create policy "Fixture legacy schedule delete" on public.tiq_league_schedule_items for delete to authenticated using(true)')
  await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner])
  await fixture.db.exec('set role authenticated')
  expect((await fixture.db.query('select id from public.tiq_leagues')).rows).toHaveLength(1)
  expect((await fixture.db.query('update public.tiq_league_schedule_items set notes=notes where id=$1 returning id',[match.id])).rows).toEqual([])
  expect((await fixture.db.query('delete from public.tiq_league_schedule_items where id=$1 returning id',[match.id])).rows).toEqual([])
  await fixture.db.exec('savepoint blocked_client_write')
  await expect(fixture.db.query('insert into public.tiq_league_schedule_items select (jsonb_populate_record(null::public.tiq_league_schedule_items,to_jsonb(f)||jsonb_build_object(\'id\',$2::text))).* from public.tiq_league_schedule_items f where id=$1',[match.id,id(99)]))
    .rejects.toThrow(/row-level security/)
  await fixture.db.exec('rollback to savepoint blocked_client_write;reset role')
  for(const actor of [owner,other]){
    await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
    await fixture.db.exec('set role authenticated')
    expect((await fixture.db.query('select id from public.tiq_leagues')).rows).toHaveLength(actor===owner?1:0)
    expect((await fixture.db.query('select id from public.'+table)).rows).toHaveLength(actor===owner?3:0)
    expect((await fixture.db.query('select id from public.tiq_league_schedule_items')).rows).toHaveLength(actor===owner?1:0)
    const resultTable=format==='team'?'tiq_team_league_match_events':'tiq_individual_league_results'
    expect((await fixture.db.query('select id from public.'+resultTable)).rows).toHaveLength(actor===owner?1:0)
    await fixture.db.exec('reset role')
  }
  await fixture.db.exec("select set_config('request.jwt.claim.sub','',false);set role anon")
  expect((await fixture.db.query('select id from public.tiq_leagues')).rows).toEqual([])
})

it('preserves paired rehearsal entry decisions, player scores and coordinator review after Sandbox activation',async()=>{
  const resource='tiq-native-league-e79ec308-8b38-4bf8-aac9-000000000001',a=id(80),b=id(81),stranger=id(82)
  await fixture.db.exec('reset role')
  await fixture.db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'outsider@example.test',now());",[stranger])
  await fixture.db.query("insert into profiles(id,email,role) values($1,'outsider@example.test','member')",[stranger])
  const season=(await fixture.db.query<{version:string}>(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,is_public,
    max_match_events,starts_on,ends_on,schedule_time_zone,players)
    values($1,$2,'Private paired practice','individual','active',false,8,current_date-2,current_date+7,'UTC',array['Avery','Blair'])
    returning updated_at::text as version`,[resource,owner])).rows[0]
  await fixture.db.query("insert into private.native_league_entry_rehearsals(league_id,owner_id,expires_at,player_id) values($1,$2,now()+interval '1 day',$3)",[resource,owner,other])
  await fixture.db.query("insert into calendar_venue_directory(id,facility_name,name_keys,city,state_code,street_address) values($1,'Sample Tennis Club',array['sample tennis club'],'St. Louis','MO','100 Sample Court')",[venue])
  await fixture.db.query(`insert into tiq_player_league_entries(id,league_id,player_name,entry_status,created_by_user_id,
    eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source)
    values($1,$2,'Avery','active',$3,'self','unknown','unknown')`,[a,resource,owner])
  await fixture.db.exec('set role service_role')
  const entry={id:b,player_name:'Blair',eligibility_status:'needs_confirmation',eligibility_review_note:'For organizer review.',eligibility_mixed_pair_role:'unknown'}
  expect(await rpc('native_first_party_league_entry($1,$2,$3,$4,$5)',[other,resource,'individual',season.version,JSON.stringify(entry)])).toBe(true)
  await fixture.db.exec('reset role')
  const entryVersion=(await fixture.db.query<{version:string}>('select updated_at::text as version from tiq_player_league_entries where id=$1',[b])).rows[0].version
  await fixture.db.exec('set role service_role')
  expect(await rpc('native_first_party_league_decision($1,$2,$3,$4,$5,$6,$7,$8,$9)',[owner,resource,'individual',season.version,b,entryVersion,'active','','verified']))
    .toMatchObject({entry_status:'active',notified:true})
  const saved=await rpc<{match:{id:string}}>('native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,current_date+2,time \'10:00\',$7,\'1\',60,true)',
    [owner,resource,season.version,id(83),a,b,venue])
  expect(saved).toMatchObject({code:'saved',notified:1})
  const match=saved.match.id
  const matchDay=(actor:string)=>rpc('native_individual_league_match_day($1,$2,array[$3]::uuid[],$4,true)',[resource,season.version,match,actor])
  expect(await matchDay(other)).toMatchObject({matches:[{id:match,action:'enter'}],canReview:false})
  expect(await matchDay(stranger)).toEqual({matches:[],canReview:false})
  const desk=await rpc<{fixtureVersion:string}>('native_league_score_review($1,$2,$3,$4,true,null,null)',[other,resource,season.version,match])
  const lines=[leagueScoreLine('singles','6-4, 6-3')]
  const score=(actor:string,action:string,card:string|null,attempt:string)=>rpc('native_league_save_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,null,null)',
    [actor,resource,season.version,match,desk.fixtureVersion,card,attempt,action,JSON.stringify(lines),''])
  const submitted=await score(other,'submit',null,id(84))
  expect(submitted).toMatchObject({code:'saved',card:{state:'pending'}})
  expect(await score(other,'approve',id(84),id(85))).toEqual({code:'forbidden'})
  expect(await score(owner,'approve',id(84),id(86))).toMatchObject({code:'saved',card:{state:'approved'}})
  expect(await matchDay(other)).toMatchObject({matches:[{id:match,official:{winner:'Avery'}}],canReview:false})
  expect(await rpc('native_individual_league_approved_results($1,$2)',[resource,season.version])).toEqual([])
  await fixture.db.exec('reset role')
  const notices=(await fixture.db.query<{recipient_profile_id:string}>('select recipient_profile_id from internal_notifications')).rows
  expect(notices.some(row=>row.recipient_profile_id===other)).toBe(true)
  expect(notices.every(row=>[owner,other].includes(row.recipient_profile_id))).toBe(true)
  await fixture.db.query('update private.native_league_entry_rehearsals set player_id=null where league_id=$1',[resource])
  await fixture.db.exec('set role service_role')
  expect(await matchDay(other)).toEqual({matches:[],canReview:false})
})

for(const kind of ['league','tournament'])it('refuses sample entries in Production '+kind+' competitions',async()=>{
  const paid=kind==='league'?await league('team','Production'):await tournament('Production')
  const resource=kind==='league'?(paid as {id:string}).id:(paid as Record<string,unknown>).publicId
  expect(await seed(kind,resource)).toEqual({code:'missing'})
})
