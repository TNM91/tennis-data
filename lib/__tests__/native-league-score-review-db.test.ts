import { PGlite } from '@electric-sql/pglite'
import { readFile as readSqlFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { beforeApprovedLeagueScores, standingsFromIndividualScores, standingsFromLeagueScores } from '../native-league-score-public'
import { leagueScoreLine } from '../native-league-score-contract'
import type { OfficeResult } from '../native-league-office-contract'

// PostgreSQL function-definition guards compare canonical LF SQL.
const readFile = async (file: Parameters<typeof readSqlFile>[0], encoding: 'utf8') =>
  (await readSqlFile(file, encoding)).replaceAll('\r\n', '\n')

const id = (n: number) => '33333333-3333-4333-8333-' + String(n).padStart(12, '0')
const [director, captain, stranger, entry, fixture, future, older, cancelled, posted, otherCaptain, otherEntry, today] =
  Array.from({ length: 12 }, (_, i) => id(i + 1))
const version = '2026-11-13T12:00:00Z'
const first = [leagueScoreLine('singles', '6-4, 6-3')]
const corrected = [leagueScoreLine('singles', '4-6, 3-6')]

it('keeps pending scores private, returns corrections, and posts one official result with updated standings', async () => {
  const db = new PGlite()
  try {
    await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql', 'utf8'))
    await db.exec(`
      create schema private;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create table public.account_deletion_requests(account_id uuid,status text);
      create table public.native_captain_court_results(fixture_id uuid,court_number smallint,revision uuid,league_id text,
        match_date date,room_a uuid,room_b uuid,a1 uuid,a2 uuid,b1 uuid,b2 uuid,posted_by uuid,format text,winner text,score text);
      create function private.native_age_matches(uuid,text) returns boolean language sql as $$ select $1 is not null and $2='adult' $$;
      create view public.native_first_party_updates as
        select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at
        from public.internal_notifications where false;
      grant usage on schema private to authenticated;
      grant select on public.native_first_party_updates, public.internal_notifications to authenticated;
    `)
    await db.exec(await readFile('supabase/migrations/20260507174500_link_tiq_schedule_items_to_results.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261113000400_native_first_party_league_schedule.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261113000600_native_league_score_review.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261113000700_native_league_score_outcomes.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261113000800_native_league_match_day.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261113000900_native_league_score_attention.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261113001000_native_league_postponement.sql', 'utf8'))
    for(const migration of ['20260902190000_archive_finished_team_seasons','20260902191500_reopen_tiq_league_when_schedule_changes',
      '20261115000800_native_published_league_operations','20261115000900_native_individual_league_scores',
      '20261113000200_native_first_party_league_entry','20261113000300_native_first_party_league_decisions',
      '20261115000700_native_league_registration','20261115001000_native_league_entry_updates',
      '20261115001100_native_league_entry_rehearsals','20261115001200_native_league_match_day_rehearsals',
      '20261115001300_native_league_paired_match_day']){
      await db.exec(await readFile('supabase/migrations/'+migration+'.sql','utf8'))
    }
    await db.exec(await readFile('supabase/migrations/20261224001900_native_tiq_evidence.sql','utf8'))
    expect((await db.query(`select has_function_privilege('anon','native_tiq_evidence(uuid)','execute') as anon,
       has_function_privilege('authenticated','native_tiq_evidence(uuid)','execute') as signed_in`)).rows).toEqual([{anon:false,signed_in:false}])
    for (const owner of [director, captain, stranger, otherCaptain]) {
      await db.query('insert into auth.users(id,email) values($1,$2)', [owner, owner+'@example.test'])
      await db.query('insert into profiles(id,email,role) values($1,$2,$3)', [owner, owner+'@example.test', owner===director?'admin':'member'])
    }
    await db.query(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,is_public,updated_at,max_match_events)
      values('demo',$1,'City League','team','active',true,$2,20)`, [director, version])
    await db.query(`insert into tiq_team_league_entries(id,league_id,team_name,entry_status,created_by_user_id)
      values($1,'demo','Aces','active',$2),($3,'demo','Rallies','active',$4)`, [entry,captain,otherEntry,otherCaptain])
    await db.query(`insert into team_profile_links(profile_user_id,team_name,league_name,source_type,source_record_id,status,team_roles)
      values($1,'Aces','City League','manual_invite',null,'accepted',array['captain'])`, [stranger])
    await db.query(`insert into tiq_league_schedule_items(id,league_id,league_format,participant_a_name,participant_b_name,
      participant_a_id,participant_b_id,scheduled_date,scheduled_time,status,updated_at)
      values($1,'demo','team','Aces','Rallies',$3,$5,(now() at time zone 'America/Chicago')::date-1,'18:00','coordinator_set',$4),
            ($2,'demo','team','Aces','Rallies',$3,$5,current_date+2,'18:00','coordinator_set',$4),
            ($6,'demo','team','Aces','Rallies',$3,$5,current_date-5,'18:00','coordinator_set',$4),
            ($7,'demo','team','Aces','Rallies',$3,$5,current_date-6,'18:00','cancelled',$4),
            ($8,'demo','team','Aces','Rallies',$3,$5,current_date-7,'18:00','coordinator_set',$4),
            ($9,'demo','team','Aces','Rallies',$3,$5,(now() at time zone 'America/Chicago')::date,'00:00','coordinator_set',$4)`,
      [fixture,future,entry,version,otherEntry,older,cancelled,posted,today])
    // A site-entered official match can predate schedule linkage.
    await db.exec(`insert into tiq_team_league_match_events(league_id,team_a_name,team_b_name,match_date)
      values('demo','Rallies','Aces',current_date-7)`)
    const save = async (actor:string, action:string, request:number, revision:string|null, lines:unknown = [], note='', match=fixture, canCaptain=actor!==director) => {
      const result = await db.query<{ result: unknown }>(`select native_league_save_score(
        $1,'demo',$2,$3,$2,$4,$5,$6,$7,$8,$9,null,null) as result`, [actor,version,match,revision,id(request),action,JSON.stringify(lines),note,canCaptain])
      return result.rows[0].result
    }
    const review = async (actor:string, match:string|null) => (await db.query<{ result: unknown }>(
      "select native_league_score_review($1,'demo',$2,$3,$4,null,null) as result", [actor,version,match,actor!==director])).rows[0].result
    const published = async () => (await db.query<{ result: OfficeResult[] }>(
      "select native_league_approved_results('demo',$1) as result", [version])).rows[0].result
    const matchDay=async(actor:string|null,access:boolean,matches=[fixture,future],league='demo')=>
      (await db.query<{result:unknown}>(
        "select native_league_match_day($1,$2,$3::uuid[],$4,$5,'{}') as result",
        [league,version,matches,actor,access],
      )).rows[0].result
    type AttentionRow = { id: string; fixture: object; fixtureDigest: string; revision: string | null; note: string }
    const attention = async (actor=director, league='demo', matches=[fixture,older,future,today,cancelled,posted]) =>
      (await db.query<{ result: AttentionRow[] | null }>(
        'select native_league_score_attention($1,$2,$3::uuid[],$4) as result', [league,version,matches,actor],
      )).rows[0].result
    const remind = async (actor:string, row:AttentionRow, league='demo') => (await db.query<{ result: unknown }>(
      'select native_league_remind_score($1,$2,$3,$4,$5,$6,null,null,$7) as result',
      [actor,league,version,row.id,row.fixtureDigest,row.revision,JSON.stringify(row.fixture)],
    )).rows[0].result
    const postpone = async (actor:string, row:AttentionRow, request:number, league='demo') => (await db.query<{result:unknown}>(
      'select native_first_party_postpone_league_match($1,$2,$3,$4,$5,$3,$6) as result',
      [actor,league,version,id(request),row.id,JSON.stringify(row.fixture)],
    )).rows[0].result
    const updates = async (actor:string) => {
      await db.exec('reset role; set role authenticated')
      try {
        await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor])
        return (await db.query('select title,href from native_first_party_updates')).rows
      } finally { await db.exec('reset role; set role service_role') }
    }
    const href = '/explore/leagues/tiq/demo?scoreMatch='+fixture+'#league-scores'
    const olderHref = '/explore/leagues/tiq/demo?scoreMatch='+older+'#league-scores'
    await db.exec('set role authenticated')
    await expect(review(captain,fixture)).rejects.toMatchObject({code:'42501'})
    await expect(matchDay(captain,true)).rejects.toMatchObject({code:'42501'})
    await expect(attention()).rejects.toMatchObject({code:'42501'})
    await expect(remind(director,{id:fixture,fixtureDigest:'a'.repeat(64),revision:null,note:'',fixture:{}})).rejects.toMatchObject({code:'42501'})
    await db.exec('reset role; set role service_role')
    expect(await matchDay(captain,true,[fixture])).toMatchObject({matches:[{id:fixture,action:'enter'}],canReview:false})
    expect(await matchDay(stranger,true)).toEqual({matches:[],canReview:false})
    expect(await review(stranger,fixture)).toBeNull()
    expect(await save(stranger,'submit',19,null,first)).toEqual({code:'forbidden'})
    expect(await save(captain,'submit',19,null,first,'',fixture,false)).toEqual({code:'forbidden'})
    expect(await save(captain,'submit',19,null,first,'',future)).toEqual({code:'early'})
    const [olderRow, missing] = (await attention())!
    expect([olderRow, missing]).toMatchObject([{id:older,revision:null},{id:fixture,revision:null}])
    expect(await attention(captain)).toBeNull()
    expect(await attention(stranger)).toBeNull()
    expect(await remind(captain,olderRow)).toEqual({code:'forbidden'})
    expect(await remind(director,{...olderRow,fixtureDigest:'a'.repeat(64)})).toEqual({code:'stale'})
    expect(await Promise.all([remind(director,olderRow),remind(director,olderRow)])).toMatchObject([
      {code:'sent',count:2},{code:'recent'},
    ])
    const missingNotice = {title:'League score reminder',href:olderHref}
    expect(await updates(captain)).toEqual([missingNotice])
    expect(await updates(otherCaptain)).toEqual([missingNotice])
    expect(await updates(stranger)).toEqual([])
    expect(await save(captain,'submit',20,null,first)).toMatchObject({code:'saved',card:{state:'pending'}})
    expect(await save(captain,'submit',21,id(20),first)).toEqual({code:'pending'})
    expect(await review(director,null)).toMatchObject({matches:[{id:fixture}]})
    expect(await matchDay(director,false)).toMatchObject({matches:[{id:fixture,action:'review'}],canReview:true})
    expect(await matchDay(captain,true,[fixture])).toMatchObject({matches:[{id:fixture,action:'pending'}],canReview:false})
    expect(await matchDay(null,false)).toEqual({matches:[],canReview:false})
    expect(await updates(director)).toEqual([{title:'League score ready for review',href}])
    expect(await updates(captain)).toEqual([missingNotice])
    expect(await attention()).toMatchObject([{id:older}])
    expect(await remind(director,missing)).toEqual({code:'stale'})
    expect(await published()).toEqual([])
    expect(await save(captain,'approve',21,id(20),first)).toEqual({code:'forbidden'})
    expect(await save(director,'return',21,id(20),[],'Check the score from court one.')).toMatchObject({code:'saved',card:{state:'changes_requested'}})
    expect(await review(captain,fixture)).toMatchObject({card:{note:'Check the score from court one.'}})
    expect(await matchDay(captain,true,[fixture])).toMatchObject({matches:[{id:fixture,action:'fix',official:null}]})
    expect(JSON.stringify(await matchDay(captain,true))).not.toContain('Check the score')
    expect(await matchDay(director,false)).toEqual({matches:[],canReview:true})
    const [stillOlder, correction] = (await attention())!
    expect([stillOlder, correction]).toMatchObject([{id:older}, {id:fixture,revision:id(21),note:'Check the score from court one.'}])
    expect(await remind(director,correction)).toMatchObject({code:'sent',count:1})
    expect(await postpone(director,correction,161)).toEqual({code:'played'})
    expect(await updates(captain)).toEqual(expect.arrayContaining([missingNotice,
      {title:'League score needs corrections',href},{title:'League score correction reminder',href}]))
    expect(await updates(otherCaptain)).toEqual([missingNotice])
    expect(await updates(director)).toEqual([])
    expect(await updates(stranger)).toEqual([])
    expect(await published()).toEqual([])
    expect(await save(captain,'submit',22,id(21),corrected)).toMatchObject({code:'saved',card:{state:'pending'}})
    expect(await updates(captain)).toEqual([missingNotice])
    expect(await remind(director,correction)).toEqual({code:'stale'})
    expect(await save(director,'approve',23,id(20),first)).toEqual({code:'stale'})
    const approved = await save(director,'approve',23,id(22),corrected)
    expect(approved).toMatchObject({code:'saved',card:{state:'approved',lines:corrected}})
    expect(await save(director,'approve',23,id(22),corrected)).toEqual(approved)
    expect(await review(director,null)).toEqual({matches:[]})
    expect(await updates(captain)).toEqual(expect.arrayContaining([missingNotice,{title:'League score approved',href}]))
    expect((await attention())?.map(row=>row.id)).toEqual([older])
    const scores = await published()
    expect(await matchDay(null,false)).toMatchObject({matches:[{id:fixture,action:null,official:scores[0]}],canReview:false})
    expect(await matchDay(null,false,[future])).toEqual({matches:[],canReview:false})
    expect(scores).toMatchObject([{a:'Aces',b:'Rallies',winner:'Rallies',courts:[{winner:'Side B',score:'4-6, 3-6'}]}])
    expect(standingsFromLeagueScores(scores,{})).toMatchObject([
      {teamName:'Rallies',wins:1,lineWins:1},{teamName:'Aces',losses:1,lineLosses:1},
    ])
    expect(beforeApprovedLeagueScores(scores,scores)).toEqual([])
    expect(await postpone(director,olderRow,162)).toMatchObject({code:'saved',match:{id:older,status:'postponed'}})
    expect(await attention()).toEqual([])
    expect(await remind(director,olderRow)).toEqual({code:'stale'})
    expect(await matchDay(captain,true,[older])).toEqual({matches:[],canReview:false})
    expect(await updates(otherCaptain)).toEqual([{title:'League match postponed',
      href:'/explore/leagues/tiq/demo?scheduledMatch='+older+'#league-schedule'}])
    await db.exec('reset role')
    await db.query("update tiq_league_schedule_items set scheduled_date=current_date+3 where id=$1",[older])
    expect(await remind(director,olderRow)).toEqual({code:'stale'})
    expect(await updates(otherCaptain)).toEqual([])
    await db.exec('reset role')
    await db.exec("update tiq_team_league_match_lines set score='0-6, 0-6'")
    expect(await published()).toEqual([])
    expect((await db.query('select count(*)::int as count from tiq_team_league_match_events where schedule_item_id is not null')).rows[0]).toEqual({count:1})

    const demo = 'tiq-testflight-scores-'+captain
    const demoMatch = id(41), demoEntry = id(42)
    await db.query(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,is_public,updated_at,max_match_events)
      values($1,$2,'TestFlight Score Review','team','active',false,$3,20)`, [demo,captain,version])
    await db.query(`insert into tiq_team_league_entries(id,league_id,team_name,entry_status,created_by_user_id)
      values($1,$2,'Aces','active',$3)`, [demoEntry,demo,captain])
    await db.query(`insert into tiq_league_schedule_items(id,league_id,league_format,participant_a_name,participant_b_name,
      participant_a_id,scheduled_date,scheduled_time,status,updated_at)
      values($1,$2,'team','Aces','Rallies',$3,current_date-3,'18:00','coordinator_set',$4)`, [demoMatch,demo,demoEntry,version])
    const demoLines = [leagueScoreLine('singles','','walkover','A'), leagueScoreLine('doubles','6-4, 2-1','retirement','B'),
      leagueScoreLine('doubles','','retirement','A')]
    const demoSave = async (actor:string, action:string, request:number, revision:string|null, lines:unknown, note='') =>
      (await db.query<{ result: unknown }>(`select native_league_save_score($1,$2,$3,$4,$3,$5,$6,$7,$8,$9,true,null,null) as result`,
        [actor,demo,version,demoMatch,revision,id(request),action,JSON.stringify(lines),note])).rows[0].result
    await db.exec('set role service_role')
    expect(await matchDay(null,false,[demoMatch],demo)).toEqual({matches:[],canReview:false})
    expect(await matchDay(captain,true,[demoMatch],demo)).toMatchObject({matches:[{id:demoMatch,action:'enter'}],canReview:true})
    expect(await attention(stranger,demo,[demoMatch])).toBeNull()
    const [demoMissing] = (await attention(captain,demo,[demoMatch]))!
    expect(await remind(captain,demoMissing,demo)).toMatchObject({code:'sent',count:1})
    expect(await updates(captain)).toContainEqual({title:'League score reminder',href:'/explore/leagues/tiq/'+demo+'?scoreMatch='+demoMatch+'#league-scores'})
    expect(await demoSave(stranger,'submit',44,null,demoLines)).toEqual({code:'stale'})
    expect(await demoSave(captain,'submit',44,null,[{...demoLines[0],score:'6-0, 6-0'}])).toEqual({code:'invalid'})
    expect(await demoSave(captain,'submit',44,null,demoLines)).toMatchObject({code:'saved',card:{state:'pending',lines:demoLines}})
    expect(await demoSave(captain,'return',45,id(44),[],'Check the court outcomes.')).toMatchObject({code:'saved',card:{state:'changes_requested'}})
    expect(await updates(captain)).toContainEqual({title:'League score needs corrections',href:'/explore/leagues/tiq/'+demo+'?scoreMatch='+demoMatch+'#league-scores'})
    expect(await demoSave(captain,'submit',46,id(45),demoLines)).toMatchObject({code:'saved',card:{state:'pending'}})
    expect(await demoSave(captain,'approve',47,id(46),demoLines)).toMatchObject({code:'saved',card:{state:'approved'}})
    const {rows:privateResults} = await db.query<{ result: OfficeResult[] }>('select native_league_approved_results($1,$2) as result',[demo,version])
    expect(privateResults[0].result).toEqual([])
    await db.exec('reset role')
    const {rows:official} = await db.query<{ result: OfficeResult }>(
      'select private.native_league_score_result(e) as result from tiq_team_league_match_events e where schedule_item_id=$1',[demoMatch])
    expect(official[0].result).toMatchObject({winner:'Aces',courts:[
      {winner:'Side A',score:'Walkover'},{winner:'Side B',score:'Retired · 6-4, 2-1'},{winner:'Side A',score:'Retired'},
    ]})
    expect(standingsFromLeagueScores([official[0].result],{})).toMatchObject([{teamName:'Aces',wins:1,lineWins:2},{teamName:'Rallies',losses:1,lineWins:1}])
    expect(standingsFromLeagueScores([official[0].result],{scoring_system:'dynamic_points'}).map(row=>row.points)).toEqual([0,0])
    await checkPublishedOperations(db)
    await checkIndividualOperations(db)
    await checkPrivateRehearsal(db)
  } finally { await db.close() }
}, 30000)

async function checkPublishedOperations(db:PGlite) {
  const league = 'tiq-native-league-' + id(50)
  const [a,b,room,venue] = [51,52,53,54].map(id)
  await db.query(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,
    is_public,updated_at,max_match_events,starts_on,ends_on)
    values($1,$2,'City League','team','active',true,$3,20,current_date-5,current_date+7)`, [league,otherCaptain,version])
  await db.query(`insert into tiq_team_league_entries(id,league_id,team_name,entry_status,created_by_user_id)
    values($1,$2,'Aces','active',$3),($4,$2,'Rallies','active',$5)`,[a,league,captain,b,director])
  await db.query(`insert into calendar_venue_directory(id,facility_name,name_keys,street_address,city,state_code)
    values($1,'Tennis Center',array['tennis center'],'1 Court Rd','St. Louis','MO')`,[venue])
  await db.query(`insert into internal_conversations(id,created_by_user_id,status,related_entity_type)
    values($1,$2,'open','team_room')`,[room,stranger])
  await db.query(`insert into internal_conversation_participants(conversation_id,profile_id) values($1,$2)`,[room,stranger])
  const schedule = async(actor:string) => (await db.query<{result:{code:string;match?:{id:string;time:string}}}>(`
    select native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,current_date+2,time '18:00',$7,'3',90,true) as result
  `,[actor,league,version,id(55),a,b,venue])).rows[0].result
  const attested = async() => (await db.query<{result:unknown}>(
    'select native_first_party_league_matches($1,$2) as result',[league,version])).rows[0].result
  await db.exec('set role service_role')
  expect(await schedule(stranger)).toEqual({code:'forbidden'})
  const savedMatch = await schedule(otherCaptain)
  expect(savedMatch).toMatchObject({code:'saved',match:{time:'18:00'}})
  expect(await schedule(otherCaptain)).toEqual(savedMatch)
  const match = savedMatch.match!.id
  expect(await attested()).toMatchObject([{match:{id:match}}])
  await db.exec('reset role')
  expect((await db.query('select recipient_profile_id,title from internal_notifications where href like $1',['%'+match+'%'])).rows)
    .toEqual(expect.arrayContaining([{recipient_profile_id:captain,title:'League match scheduled'}]))

  const {rows:[played]}=await db.query<{at:string}>(`update tiq_league_schedule_items
    set scheduled_date=current_date-1,updated_at=clock_timestamp() where id=$1 returning updated_at::text as at`, [match])
  expect(await attested()).toEqual([])
  const review=async(actor:string,target:string|null=match,roomId:string|null=null)=>(await db.query<{result:unknown}>(
    'select native_league_score_review($1,$2,$3,$4,true,$5,null) as result',[actor,league,version,target,roomId])).rows[0].result
  expect(await review(captain)).toBeNull()
  // Set the fixture and its attestation in the past for Match Day.
  await db.query(`update private.native_league_match_operations o set match_version=f.updated_at,
    match_digest=private.native_league_fixture_digest(f)
    from tiq_league_schedule_items f where f.id=$1 and o.match_id=f.id`,[match])
  await expect(db.query(`insert into tiq_team_league_match_events(league_id,schedule_item_id)
    values('demo',$1)`,[match])).rejects.toMatchObject({code:'23514'})
  await db.exec('set role service_role')
  expect(await review(stranger,match,room)).toBeNull()
  expect(await review(captain)).toMatchObject({canSubmit:true,canReview:false})
  const matchDay=async(actor:string|null)=>(await db.query<{result:unknown}>(
    "select native_league_match_day($1,$2,array[$3]::uuid[],$4,true,'{}') as result",[league,version,match,actor])).rows[0].result
  expect(await matchDay(captain)).toMatchObject({matches:[{action:'enter'}],canReview:false})
  const score=async(actor:string,action:string,revision:string|null,request:number,lines:unknown=[],note='')=>
    (await db.query<{result:unknown}>(`select native_league_save_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,null,null) as result`,
      [actor,league,version,match,played.at,revision,id(request),action,JSON.stringify(lines),note])).rows[0].result
  expect(await score(captain,'submit',null,56,first)).toMatchObject({code:'saved',card:{state:'pending'}})
  expect(await review(stranger,null)).toBeNull()
  expect(await review(otherCaptain,null)).toMatchObject({matches:[{id:match}]})
  expect(await score(captain,'approve',id(56),57,first)).toEqual({code:'forbidden'})
  expect(await score(otherCaptain,'return',id(56),57,[],'Check the first set.')).toMatchObject({code:'saved'})
  const doubles=[leagueScoreLine('doubles','4-6, 3-6')]
  expect(await score(captain,'submit',id(57),58,doubles)).toMatchObject({code:'saved',card:{state:'pending'}})
  await db.exec('reset role')
  await db.query(`insert into native_captain_court_results(fixture_id,court_number,revision,league_id,match_date,room_a,room_b,a1,b1,posted_by,format,winner,score,a2,b2)
    values($1,1,$2,$3,current_date-1,$4,$5,$6,$7,$6,'doubles','B','4-6 3-6',$8,$9)`,[match,id(92),league,room,id(93),captain,director,stranger,otherCaptain])
  await db.exec('set role service_role')
  expect(await score(otherCaptain,'approve',id(58),59,doubles)).toMatchObject({code:'saved',card:{state:'approved'}})
  const readCourts=async()=> (await db.query<{e:{rows:unknown[]}}>('select native_tiq_evidence($1) e',[captain])).rows[0].e.rows
  expect(await readCourts()).toMatchObject([{a:[captain,stranger],b:[director,otherCaptain],format:'doubles',winner:'B'}])
  await db.exec('reset role; begin')
  await db.query(`create or replace function private.native_age_matches(uuid,text) returns boolean language sql
    as $$ select $1 <> '${stranger}'::uuid $$`)
  await db.exec('set role service_role')
  expect(await readCourts()).toEqual([])
  await db.exec('rollback')
  await db.exec('reset role')
  await db.query('update native_captain_court_results set b1=$2 where fixture_id=$1',[match,id(94)])
  await db.exec('set role service_role')
  expect(await readCourts()).toEqual([])
  const results=(await db.query<{result:OfficeResult[]}>(
    'select native_league_approved_results($1,$2) as result',[league,version])).rows[0].result
  expect(results).toMatchObject([{a:'Aces',b:'Rallies',winner:'Rallies'}])
  expect(standingsFromLeagueScores(results,{})).toMatchObject([{teamName:'Rallies',wins:1},{teamName:'Aces',losses:1}])
  expect(await matchDay(null)).toMatchObject({matches:[{official:results[0]}]})
}

async function checkIndividualOperations(db:PGlite){
  await db.exec('reset role')
  const league='tiq-native-league-'+id(60)
  const a=id(61),b=id(62)
  await db.query(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,
    is_public,updated_at,max_match_events,starts_on,ends_on,schedule_time_zone)
    values($1,$2,'Night Singles','individual','active',true,$3,20,current_date-5,current_date+7,'America/Chicago')`,
    [league,otherCaptain,version])
  await db.query(`insert into tiq_player_league_entries(id,league_id,player_name,entry_status,created_by_user_id,
    eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source)
    values($1,$2,'Jamie','active',$3,'self','unknown','unknown'),($4,$2,'Morgan','active',$5,'unknown','unknown','unknown')`,
    [a,league,captain,b,director])
  await db.exec('set role service_role')
  const saved=(await db.query<{result:{match:{id:string}}}>(`
    select native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,current_date+2,time '23:30',$7,'2',60,true) as result
  `,[otherCaptain,league,version,id(63),a,b,id(54)])).rows[0].result
  const match=saved.match.id
  const desk=async(actor:string,target:string|null=match)=>(await db.query<{result:unknown}>(
    'select native_league_score_review($1,$2,$3,$4,true,null,null) as result',[actor,league,version,target])).rows[0].result
  const matchDay=async(actor:string|null)=>(await db.query<{result:unknown}>(
    'select native_individual_league_match_day($1,$2,array[$3]::uuid[],$4,true) as result',[league,version,match,actor])).rows[0].result
  const published=async()=>(await db.query<{result:OfficeResult[]}>(
    'select native_individual_league_approved_results($1,$2) as result',[league,version])).rows[0].result
  expect(await desk(captain)).toMatchObject({canSubmit:false})
  expect(await matchDay(captain)).toEqual({matches:[],canReview:false})

  await db.exec('reset role')
  const {rows:[played]}=await db.query<{at:string;local_day:string}>(`update tiq_league_schedule_items
    set scheduled_date=current_date-2,updated_at=clock_timestamp() where id=$1
    returning updated_at::text as at,scheduled_date::text as local_day`,[match])
  await db.query(`update private.native_league_match_operations o set match_version=f.updated_at,
    match_digest=private.native_league_fixture_digest(f)
    from tiq_league_schedule_items f where f.id=$1 and o.match_id=f.id`,[match])
  await db.exec('set role service_role')
  const score=async(actor:string,action:string,revision:string|null,request:number,lines:unknown=[],note='')=>
    (await db.query<{result:unknown}>(`select native_league_save_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,null,null) as result`,
      [actor,league,version,match,played.at,revision,id(request),action,JSON.stringify(lines),note])).rows[0].result
  expect(await desk(stranger)).toBeNull()
  expect(await score(stranger,'submit',null,64,first)).toEqual({code:'forbidden'})
  expect(await matchDay(captain)).toMatchObject({matches:[{id:match,action:'enter'}]})
  expect(await matchDay(director)).toMatchObject({matches:[{id:match,action:'enter'}]})
  expect(await score(captain,'submit',null,64,[...first,...first])).toEqual({code:'invalid'})
  expect(await score(captain,'submit',null,64,[{...first[0],format:'doubles'}])).toEqual({code:'invalid'})
  expect(await score(captain,'submit',null,64,first)).toMatchObject({code:'saved',card:{state:'pending'}})
  expect(await score(director,'submit',null,65,corrected)).toEqual({code:'stale'})
  expect(await matchDay(null)).toEqual({matches:[],canReview:false})
  expect(await published()).toEqual([])
  expect(await desk(otherCaptain,null)).toMatchObject({matches:[{id:match}]})
  expect(await score(captain,'approve',id(64),66,first)).toEqual({code:'forbidden'})
  const evidence=async()=> (await db.query<{e:{rows:unknown[]}}>('select native_tiq_evidence($1) e',[captain])).rows[0].e.rows
  expect(await evidence()).toEqual([])
  await db.exec('begin')
  expect(await score(otherCaptain,'approve',id(64),99,first)).toMatchObject({code:'saved'})
  expect(await evidence()).toMatchObject([{a:[captain],b:[director],winner:'A',format:'singles'}])
  await db.exec('rollback')
  expect(await score(otherCaptain,'return',id(64),66,[],'Please verify the last set.')).toMatchObject({code:'saved'})
  expect(await matchDay(captain)).toMatchObject({matches:[{id:match,action:'fix'}]})
  const retirement=[leagueScoreLine('singles','2-4','retirement','B')]
  expect(await score(captain,'submit',id(66),67,retirement)).toMatchObject({code:'saved',card:{state:'pending'}})
  const approved=await score(otherCaptain,'approve',id(67),68,retirement)
  expect(await evidence()).toEqual([])
  expect(approved).toMatchObject({code:'saved',card:{state:'approved'}})
  expect(await score(otherCaptain,'approve',id(67),68,retirement)).toEqual(approved)
  const results=await published()
  expect(results).toMatchObject([{date:played.local_day,a:'Jamie',b:'Morgan',winner:'Morgan',score:'Retired · 2-4',courts:[]}])
  expect(standingsFromIndividualScores(results)).toEqual([{name:'Morgan',wins:1,losses:0},{name:'Jamie',wins:0,losses:1}])
  expect(await matchDay(null)).toMatchObject({matches:[{id:match,official:results[0]}]})
  await db.exec('reset role')
  expect((await db.query(`select nullif(player_a_id,'') as directory_id from tiq_individual_league_results where schedule_item_id=$1`,[match])).rows)
    .toEqual([{directory_id:null}])
  await db.query(`update tiq_individual_league_results set score='6-0, 6-0' where schedule_item_id=$1`,[match])
  expect(await published()).toEqual([])
  expect(await matchDay(null)).toEqual({matches:[],canReview:false})
}

async function checkPrivateRehearsal(db: PGlite) {
  const league = 'tiq-native-league-e79ec308-8b38-4bf8-aac9-000000000001'
  const a = id(81), b = id(82)
  await db.query('update auth.users set email_confirmed_at=now() where id=$1', [captain])
  await db.query(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,is_public,
    updated_at,max_match_events,starts_on,ends_on,schedule_time_zone)
    values($1,$2,'TestFlight Singles Practice','individual','active',false,$3,8,current_date-2,current_date+7,'America/Chicago')`,
    [league,captain,version])
  await db.query(`insert into private.native_league_entry_rehearsals values($1,$2,now()+interval '1 day')`, [league,captain])
  await db.query(`insert into tiq_player_league_entries(id,league_id,player_name,entry_status,created_by_user_id,
    eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source)
    values($1,$2,'Jamie','active',$3,'self','unknown','unknown'),
    ($4,$2,'Practice Opponent','active',null,'unknown','unknown','unknown')`, [a,league,captain,b])
  const noticeCount = async () => (await db.query('select count(*) from internal_notifications')).rows
  const notices = await noticeCount()
  const query = async <T>(sql: string, args: unknown[]) =>
    (await db.query<{result:T}>(sql+' as result',args)).rows[0].result
  const schedule = (actor: string) => query('select native_first_party_league_schedule_review($1,$2,$3)',
    [actor,league,version])
  const save = (actor: string, request: number, match: string|null = null, at: string|null = null) =>
    query<{code:string;match:{id:string};notified:number}>(`select native_first_party_save_league_match(
      $1,$2,$3,$4,$5,$6,$7,$8,current_date+2,time '19:30',$9,$10,60,true)`,
    [actor,league,version,id(request),match,at,a,b,id(54),match?'2':'1'])
  await db.exec('set role service_role')
  expect(await schedule(stranger)).toBeNull()
  expect(await save(stranger,83)).toMatchObject({code:'forbidden'})
  expect(await schedule(captain)).toMatchObject({entries:[{id:a,name:'Jamie'},{id:b,name:'Practice Opponent'}]})
  const saved = await save(captain,83)
  expect(saved).toMatchObject({code:'saved',notified:0})
  const match = saved.match.id
  const desk = (actor: string, target: string|null = match) => query<{fixtureVersion:string}>(
    'select native_league_score_review($1,$2,$3,$4,true,null,null)', [actor,league,version,target])
  const matchDay = (actor: string|null) => query(
    'select native_individual_league_match_day($1,$2,array[$3]::uuid[],$4,true)', [league,version,match,actor])
  expect(await desk(stranger)).toBeNull()
  expect(await matchDay(null)).toEqual({matches:[],canReview:false})
  expect(await matchDay(stranger)).toEqual({matches:[],canReview:false})
  const initialDesk = await desk(captain)
  expect(await save(captain,89,match,initialDesk.fixtureVersion)).toMatchObject({code:'saved',match:{id:match,court:'2'},notified:0})
  const scoreDesk = await desk(captain)
  expect(scoreDesk).toMatchObject({canSubmit:true,canReview:true})
  expect(await matchDay(captain)).toMatchObject({matches:[{id:match,action:'enter'}]})
  expect(await schedule(captain)).toMatchObject({matches:[{id:match,canPostpone:false}]})
  const change = (actor: string, action: string, revision: number|null, request: number, lines: unknown = [], note = '') =>
    query('select native_league_save_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,null,null)',
      [actor,league,version,match,scoreDesk.fixtureVersion,revision === null ? null : id(revision),id(request),action,JSON.stringify(lines),note])
  expect(await change(stranger,'submit',null,84,first)).toEqual({code:'stale'})
  expect(await change(captain,'submit',null,84,first)).toMatchObject({code:'saved',card:{state:'pending'}})
  expect(await schedule(captain)).toMatchObject({matches:[]})
  expect(await save(captain,85,match,scoreDesk.fixtureVersion)).toMatchObject({code:'stale'})
  expect(await matchDay(captain)).toMatchObject({matches:[{id:match,action:'review'}]})
  expect(await desk(captain,null)).toMatchObject({matches:[{id:match}]})
  expect(await change(captain,'return',84,86,[],'Check the score.')).toMatchObject({code:'saved'})
  expect(await matchDay(captain)).toMatchObject({matches:[{id:match,action:'fix'}]})
  expect(await change(captain,'submit',86,87,corrected)).toMatchObject({code:'saved',card:{state:'pending'}})
  expect(await change(captain,'approve',87,88,corrected)).toMatchObject({code:'saved',card:{state:'approved'}})
  expect(await query('select native_first_party_league_matches($1,$2)',[league,version])).toEqual([])
  expect(await query('select native_individual_league_approved_results($1,$2)',[league,version])).toEqual([])
  expect(await matchDay(captain)).toMatchObject({matches:[{id:match,official:{winner:'Practice Opponent'}}]})

  const readPrivate = async (actor: string) => {
    await db.exec('reset role; set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
    return query<{match_day:{results:OfficeResult[]}}|null>('select native_league_entry_rehearsal($1)',[league])
  }
  expect(await readPrivate(stranger)).toBeNull()
  const detail = await readPrivate(captain)
  expect(detail?.match_day).toMatchObject({fixtures:[{match:{id:match}}],results:[{winner:'Practice Opponent'}]})
  expect(standingsFromIndividualScores(detail!.match_day.results)).toEqual([
    {name:'Practice Opponent',wins:1,losses:0},{name:'Jamie',wins:0,losses:1},
  ])
  await db.exec('reset role')
  expect(await noticeCount()).toEqual(notices)
  await checkPairedRehearsal(db,league,a,match)
  await db.query("update private.native_league_entry_rehearsals set expires_at=now()-interval '1 day' where league_id=$1", [league])
  expect(await readPrivate(captain)).toBeNull()
  await db.exec('reset role; set role service_role')
  expect(await schedule(captain)).toBeNull()
  expect(await matchDay(captain)).toEqual({matches:[],canReview:false})
  await db.exec('reset role')
}

async function checkPairedRehearsal(db: PGlite, league: string, organizerEntry: string, soloMatch: string) {
  const player = otherCaptain, playerEntry = id(91)
  const query = async <T>(sql: string, args: unknown[]) =>
    (await db.query<{result:T}>(sql+' as result',args)).rows[0].result
  const readPlayer = async (actor: string) => {
    await db.exec('reset role; set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
    return query('select native_league_entry_rehearsal($1)',[league])
  }
  const updates = async (actor: string) => {
    await readPlayer(actor)
    return (await db.query<{title:string;href:string}>(`select title,href from native_first_party_updates where href like $1`,
      ['/explore/leagues/tiq/'+league+'?%'])).rows
  }
  await db.query('update auth.users set email_confirmed_at=now() where id=$1',[player])
  await db.query('update private.native_league_entry_rehearsals set player_id=$1 where league_id=$2',[player,league])
  expect(await readPlayer(stranger)).toBeNull()
  expect(await readPlayer(player)).toMatchObject({viewer_id:player,viewer_entry_status:null,match_day:{fixtures:[],results:[]}})
  const submit = (actor: string) => query(
    "select native_first_party_league_entry($1,$2,'individual',$3,$4)", [actor,league,version,JSON.stringify({
      id:playerEntry,player_name:'Taylor',eligibility_status:'needs_confirmation',
      eligibility_review_note:'Submitted for organizer review.',eligibility_mixed_pair_role:'unknown',
    })])
  await db.exec('reset role; set role service_role')
  expect(await submit(stranger)).toBe(false)
  expect(await submit(player)).toBe(true)
  await db.exec('reset role')
  const entryVersion = await query('select (select updated_at from tiq_player_league_entries where id=$1)',[playerEntry])
  const decide = (actor: string) => query(`select native_first_party_league_decision(
    $1,$2,'individual',$3,$4,$5,'active','','verified')`, [actor,league,version,playerEntry,entryVersion])
  await db.exec('set role service_role')
  expect(await decide(player)).toBeNull()
  expect(await decide(captain)).toMatchObject({notified:true,entry_status:'active'})
  expect(await updates(player)).toEqual([expect.objectContaining({title:'League entry approved'})])

  await db.exec('reset role; set role service_role')
  const schedule = (actor: string) => query<{match:{id:string}}>(`select native_first_party_save_league_match(
    $1,$2,$3,$4,null,null,$5,$6,current_date+3,time '19:30',$7,'1',60,true)`,
  [actor,league,version,id(92),organizerEntry,playerEntry,id(54)])
  expect(await schedule(player)).toMatchObject({code:'forbidden'})
  const saved = await schedule(captain)
  expect(saved).toMatchObject({code:'saved',notified:1})
  const match = saved.match.id
  expect(await schedule(captain)).toEqual(saved)
  expect((await updates(player)).filter(r=>r.title==='League match scheduled')).toEqual([
    {title:'League match scheduled',href:'/explore/leagues/tiq/'+league+'?scheduledMatch='+match+'#league-schedule'},
  ])
  expect(await updates(stranger)).toEqual([])

  await db.exec('reset role; set role service_role')
  const matchDay = (actor: string) => query(`select native_individual_league_match_day(
    $1,$2,array[$3,$4]::uuid[],$5,true)`, [league,version,soloMatch,match,actor])
  expect(await matchDay(player)).toEqual({
    matches:[expect.objectContaining({id:match,action:'enter'})],canReview:false,
  })
  const desk = (actor: string, target: string|null) => query<{fixtureVersion:string}>(
    'select native_league_score_review($1,$2,$3,$4,true,null,null)',[actor,league,version,target])
  expect(await desk(player,soloMatch)).toBeNull()
  expect(await desk(player,null)).toBeNull()
  const fixtureVersion = (await desk(player,match)).fixtureVersion
  const score = (actor: string, action: string, revision: number|null, request: number, lines: unknown = [], note = '') =>
    query('select native_league_save_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,null,null)',
      [actor,league,version,match,fixtureVersion,revision === null ? null : id(revision),id(request),action,JSON.stringify(lines),note])
  expect(await score(player,'submit',null,93,first)).toMatchObject({code:'saved',card:{state:'pending'}})
  expect(await updates(captain)).toContainEqual(expect.objectContaining({title:'League score ready for review'}))
  await db.exec('reset role; set role service_role')
  expect(await score(player,'approve',93,94,first)).toEqual({code:'forbidden'})
  expect(await score(captain,'return',93,94,[],'Confirm the second set.')).toMatchObject({code:'saved'})
  expect(await updates(player)).toContainEqual(expect.objectContaining({title:'League score needs corrections'}))
  await db.exec('reset role; set role service_role')
  expect(await matchDay(player)).toMatchObject({matches:[{id:match,action:'fix'}]})
  expect(await score(player,'submit',94,95,corrected)).toMatchObject({code:'saved'})
  expect(await score(captain,'approve',95,96,corrected)).toMatchObject({code:'saved'})
  expect(await matchDay(captain)).toMatchObject({matches:expect.arrayContaining([
    expect.objectContaining({id:match,official:expect.objectContaining({winner:'Taylor'})}),
  ]),canReview:true})
  expect(await updates(player)).toContainEqual(expect.objectContaining({title:'League score approved'}))
  expect(await readPlayer(player)).toMatchObject({
    viewer_entry_status:'active',match_day:{fixtures:[{match:{id:match}}],results:[{winner:'Taylor'}]},
  })
  await db.exec('reset role')
  await db.query('update private.native_league_entry_rehearsals set player_id=null where league_id=$1',[league])
  expect(await readPlayer(player)).toBeNull()
  expect(await updates(player)).toEqual([])
  await db.exec('reset role')
}

it('preserves partial retirement scores without inferring a winner or accepting an impossible score', () => {
  expect(leagueScoreLine('doubles','6-4 2-1','retirement','B')).toEqual({format:'doubles',score:'6-4, 2-1',winner:'B',outcome:'retirement'})
  expect(()=>leagueScoreLine('doubles','','walkover')).toThrow('Choose the winner')
  expect(()=>leagueScoreLine('doubles','6-0, 6-0','walkover','A')).toThrow('Leave the set score blank')
  for (const score of ['6-4, 6-0','2-1, 6-3','8-1','6-4, 2-1, 0-0','6-4, 4-6, 10-8']) {
    expect(()=>leagueScoreLine('singles',score,'retirement','A')).toThrow()
  }
})
