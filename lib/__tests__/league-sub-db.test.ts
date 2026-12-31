import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'

const id = (n:number) => '33333333-3333-4333-8333-'+String(n).padStart(12,'0')
const [manager,player,opponent,contact,member,unknown,minor]=Array.from({length:7},(_,i)=>id(i+1))
const league='tiq-native-league-'+id(60)
const version='2026-12-31T12:00:00Z'

async function seed(db:PGlite) {
  await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql','utf8'))
  await db.exec(`
    create schema private;
    grant usage on schema private to authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.account_deletion_requests(account_id uuid,status text);
    create table public.native_captain_court_results(fixture_id uuid,court_number smallint,revision uuid,league_id text,
      match_date date,room_a uuid,room_b uuid,a1 uuid,a2 uuid,b1 uuid,b2 uuid,posted_by uuid,format text,winner text,score text);
    create view public.native_first_party_updates as select id,recipient_profile_id,notification_type,title,body,href,
      conversation_id,schedule_event_id,read_at,created_at from public.internal_notifications where false;
    grant select on public.native_first_party_updates, public.internal_notifications to authenticated;
    create table private.native_player_contacts(owner_id uuid,player_id uuid);
    create table private.test_people(member uuid, name text, adult boolean);
    create table private.test_blocks(a uuid,b uuid);
    create function private.native_age_matches(uuid,text) returns boolean language sql as $$select exists(select from private.test_people where member=$1 and adult and $2='adult')$$;
    create function private.native_player_chat_account(uuid) returns boolean language sql as $$ select $1 is not null $$;
    create function private.native_player_chat_name(uuid) returns text language sql as $$ select name from private.test_people where member=$1 $$;
    create function private.native_player_chat_unblocked(uuid,uuid) returns boolean language sql as $$ select not exists(select from private.test_blocks where a in ($1,$2) and b in ($1,$2)) $$;
    create unique index weekly_response_test on public.tiq_league_weekly_responses(session_id,player_name);
  `)
  for(const file of ['20260507174500_link_tiq_schedule_items_to_results','20261113000400_native_first_party_league_schedule',
    '20261113000600_native_league_score_review','20261113000700_native_league_score_outcomes','20261113000800_native_league_match_day',
    '20261113000900_native_league_score_attention','20261113001000_native_league_postponement','20260902190000_archive_finished_team_seasons',
    '20260902191500_reopen_tiq_league_when_schedule_changes','20261115000800_native_published_league_operations',
    '20261115000900_native_individual_league_scores','20261231000200_league_substitutes']){
    await db.exec((await readFile('supabase/migrations/'+file+'.sql','utf8')).replaceAll('\r\n','\n'))
  }
  for(const [i,name] of ['Jules','Jamie','Sam','Morgan','Alex','Taylor','Minor'].entries()){
    const actor=id(i+1)
    await db.query('insert into auth.users(id,email) values($1,$2)',[actor,actor+'@example.test'])
    await db.query("insert into profiles(id,email,role) values($1,$2,'member')",[actor,actor+'@example.test'])
    await db.query('insert into private.test_people values($1,$2,$3)',[actor,name,actor!==minor])
  }
  await db.query('insert into private.native_player_contacts values($1,$2),($1,$3)',[player,contact,minor])
  await db.query(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,
    is_public,updated_at,max_match_events,starts_on,ends_on,schedule_time_zone,default_facility)
    values($1,$2,'City Singles','individual','active',true,$3,20,current_date-5,current_date+7,'America/Chicago','Central Tennis Club')`,[league,manager,version])
  await db.query(`insert into tiq_player_league_entries(id,league_id,player_name,entry_status,created_by_user_id,
    eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source)
    values($1,$2,'Jamie','active',$3,'self','unknown','unknown'),($4,$2,'Sam','active',$5,'unknown','unknown','unknown'),
    ($6,$2,'Alex','active',$7,'self','unknown','unknown')`,[id(61),league,player,id(62),opponent,id(63),member])
  const saved=(await db.query<{result:{match:{id:string}}}>(`
    select native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,current_date+2,time '18:30','league-venue','2',60,false) as result
  `,[manager,league,version,id(64),id(61),id(62)])).rows[0].result
  return saved.match.id
}

it('ties consent, the player picker and coordinator approval to one unscored match',async()=>{
  const db=new PGlite()
  try {
    const fixture=await seed(db)
    const call=async(actor:string,action:string,body:object={})=>(await db.query<{result:{
      code:string;slots:Record<string,string>[];requests:Record<string,string>[];people:Record<string,string>[];pool:object[];id:string
    }}>('select public.native_league_subs($1,$2) as result',[actor,{action,...body}])).rows[0].result
    const rights=await db.query("select has_function_privilege('authenticated','native_league_subs(uuid,jsonb)','execute') signed,has_function_privilege('service_role','native_league_subs(uuid,jsonb)','execute') backend")
    expect(rights.rows).toEqual([{signed:false,backend:true}])
    expect(await call(minor,'inbox')).toEqual({code:'adult'})
    async function mine(actor:string){
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
      await db.exec('set role authenticated')
      try{
        return {
          dates:(await db.query('select * from native_my_league_sub_dates()')).rows,
          alerts:(await db.query("select title from native_first_party_updates where href='/explore/leagues/tiq/sub-invite'")).rows,
        }
      }finally{ await db.exec('reset role') }
    }
    const [spot]=(await call(player,'inbox')).slots
    expect(spot).toMatchObject({match:fixture,player:'Jamie',seat:'a'})
    expect((await call(manager,'inbox')).slots).toHaveLength(2)
    expect((await call(unknown,'inbox')).slots).toEqual([])
    expect((await call(player,'options',spot)).people).toEqual([
      {id:member,name:'Alex',channel:'league'},{id:contact,name:'Morgan',channel:'contact'}])
    const ask={...spot,channel:'contact',target:contact}
    expect((await call(opponent,'ask',ask)).code).toBe('stale')
    expect((await call(player,'ask',{...ask,target:unknown})).code).toBe('unavailable')
    const direct=await call(player,'ask',ask)
    expect(direct.code).toBe('ok')
    expect((await mine(contact)).alerts).toEqual([{title:'Can you sub?'}])
    expect((await mine(unknown)).alerts).toEqual([])
    expect((await call(player,'ask',ask)).code).toBe('pending')
    expect((await call(unknown,'inbox')).requests).toEqual([])
    expect((await call(unknown,'reply',{id:direct.id,yes:true})).code).toBe('missing')
    await db.query('insert into private.test_blocks values($1,$2)',[contact,player])
    expect((await call(contact,'inbox')).requests).toEqual([])
    expect((await call(contact,'reply',{id:direct.id,yes:true})).code).toBe('missing')
    await db.exec('truncate private.test_blocks')
    expect((await call(contact,'reply',{id:direct.id,yes:false})).code).toBe('ok')
    const digest='a'.repeat(64)
    const shared=await call(player,'ask',{...spot,channel:'link',digest})
    expect((await call(unknown,'preview',{digest:'b'.repeat(64)})).code).toBe('missing')
    expect((await call(unknown,'preview',{digest})).code).toBe('ok')
    expect((await call(unknown,'reply',{digest,yes:true,volunteer:true})).code).toBe('ok')
    expect((await call(contact,'reply',{digest,yes:true})).code).toBe('missing')
    expect((await mine(unknown)).dates).toEqual([])
    const approve={id:shared.id,yes:true,pool:true}
    expect((await call(player,'decide',approve)).code).toBe('missing')
    expect((await call(player,'inbox')).slots[0].player).toBe('Jamie')
    expect((await call(manager,'decide',approve)).code).toBe('ok')
    expect((await call(manager,'decide',approve)).code).toBe('stale')
    expect((await call(player,'inbox')).slots).toEqual([])
    expect((await call(unknown,'inbox')).slots[0].player).toBe('Taylor')
    expect((await call(unknown,'inbox')).pool).toHaveLength(1)
    expect((await mine(unknown)).dates).toMatchObject([{match:fixture,league,at_time:'18:30',opponent:'Sam'}])
    expect((await mine(player)).dates).toEqual([])
    expect((await call(contact,'remove',{member:unknown,league})).code).toBe('missing')
    expect((await call(unknown,'remove',{member:unknown,league})).code).toBe('ok')
    expect((await call(manager,'inbox')).pool).toHaveLength(0)
    expect((await db.query('select player_name from tiq_player_league_entries')).rows).toHaveLength(3)
    expect((await db.query(`select private.native_league_score_participant($1,l,f,null,null) incoming,
      private.native_league_score_participant($2,l,f,null,null) outgoing from tiq_league_schedule_items f join tiq_leagues l on l.id=f.league_id`,[unknown,player])).rows).toEqual([{incoming:true,outgoing:false}])
    expect(JSON.stringify((await db.query('select native_first_party_league_matches($1,$2)',[league,version])).rows)).toContain('Taylor')
    const swap=await call(manager,'ask',{...(await call(manager,'inbox')).slots[1],channel:'league',target:member})
    expect((await call(member,'reply',{id:swap.id,yes:true})).code).toBe('ok')
    await db.query("update tiq_league_schedule_items set scheduled_time='19:00' where id=$1",[fixture])
    expect((await call(manager,'decide',{id:swap.id,yes:true})).code).toBe('stale')
    expect((await call(member,'inbox')).requests[0].state).toBe('changed')
    expect((await mine(unknown)).dates).toEqual([])
  } finally { await db.close() }
},30000)

it('updates the weekly roster and all three partnerships together, keeping other courts intact',async()=>{
  const db=new PGlite()
  try {
    await seed(db)
    const audit=await readFile('supabase/migrations/20261002000100_weekly_changes_and_score_history.sql','utf8')
    await db.exec(audit.slice(audit.indexOf('create function public.audit_weekly_plan_change()'),audit.indexOf('execute function public.audit_weekly_plan_change();')+'execute function public.audit_weekly_plan_change();'.length))
    const week=id(321),season='city-doubles'
    const court=(num:number,[a,b,c,d]:string[])=>({courtNumber:num,startTime:'18:00',players:[a,b,c,d],sets:[
      {setNumber:1,sideA:[a,b],sideB:[c,d]},{setNumber:2,sideA:[a,c],sideB:[b,d]},{setNumber:3,sideA:[a,d],sideB:[b,c]}]})
    const first=court(1,['Jamie','Sam','Riley','Casey']),second=court(2,['Chris','Jess','Jordan','Shane'])
    await db.query(`insert into tiq_leagues(id,created_by_user_id,league_name,league_format,season_status,
      individual_competition_format,schedule_time_zone,default_facility)
      values($1,$2,'City Doubles','individual','active','weekly_rotating_doubles','America/Chicago','Park Courts')`,[season,manager])
    await db.query(`insert into tiq_player_league_entries(league_id,player_name,entry_status,created_by_user_id,
      eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source)
      values($1,'Jamie','active',$2,'self','unknown','unknown'),($1,'Alex','active',$3,'self','unknown','unknown'),
        ($1,'Sam','active',$4,'self','unknown','unknown')`,[season,player,member,opponent])
    await db.query(`insert into tiq_league_weekly_sessions(id,league_id,created_by_user_id,play_on,status,roster,assignments)
      values($1,$2,$3,current_date+5,'published',$4,$5)`,[week,season,manager,JSON.stringify([...first.players,...second.players]),JSON.stringify([first,second])])
    const call=async(actor:string,action:string,body:object={})=>(await db.query<{result:{
      code:string;id:string;slots:Record<string,string>[];requests:{state:string}[];pool:object[]
    }}>('select native_league_subs($1,$2) as result',[actor,{league:season,action,...body}])).rows[0].result
    const place=(await call(player,'inbox')).slots[0]
    expect(place).toMatchObject({weekly:true,court:'1',player:'Jamie'})
    const invite=await call(manager,'ask',{...place,channel:'league',target:member})
    expect(invite.code).toBe('ok')
    expect((await call(member,'reply',{id:invite.id,yes:true,volunteer:false})).code).toBe('ok')
    expect((await call(manager,'decide',{id:invite.id,yes:true,pool:true})).code).toBe('ok')
    expect((await call(manager,'inbox')).pool).toEqual([])
    expect((await db.query('select assignments,roster from tiq_league_weekly_sessions')).rows).toEqual([{
      assignments:[court(1,['Alex','Sam','Riley','Casey']),second],roster:['Alex','Sam','Riley','Casey',...second.players]}])
    expect((await db.query('select actor_user_id from tiq_league_weekly_plan_revisions')).rows).toEqual([{actor_user_id:manager}])
    const next=(await call(member,'inbox')).slots[0]
    const link=await call(member,'ask',{...next,channel:'link',digest:'d'.repeat(64)})
    await db.query("insert into tiq_league_weekly_score_submissions(session_id,court_number) values($1,1)",[week])
    expect((await call(unknown,'reply',{digest:'d'.repeat(64),yes:true})).code).toBe('stale')
    expect((await call(member,'inbox')).requests[0].state).toBe('changed')
    expect((await call(member,'cancel',{id:link.id})).code).toBe('ok')
    expect((await call(unknown,'preview',{digest:'d'.repeat(64)})).code).toBe('missing')
    expect((await call(manager,'inbox')).slots.map(s=>s.court)).toEqual(['2','2','2','2'])
  }finally{ await db.close() }
},30000)
