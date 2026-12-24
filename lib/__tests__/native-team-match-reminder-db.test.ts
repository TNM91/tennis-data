import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {afterAll, beforeAll, expect, it} from 'vitest'
import {matchReminderQuery} from '../native-team-match-reminder-contract'
import {courtCheckInHref} from '../native-team-court-check-in'

const id = (number: number) => '11111111-1111-4111-8111-' + String(number).padStart(12, '0')
const [captain, awaiting, replied, lateReply, muted, optedOut, blocked, removed, newlyJoined, room, revision, request, retry] =
  Array.from({length:13}, (_, index) => id(index + 1))
const scope = {teamName: 'Aces', leagueName: 'City', flight: '4.0'}
const href = '/team-room?' + matchReminderQuery(scope, revision)
const lineupVersion = id(30)
const assignmentHref = '/team-room?' + matchReminderQuery(scope, revision, lineupVersion)
const db = new PGlite()

async function reminder(actor = captain, recipients: string[] | null = null, operation: string | null = null) {
  return (await db.query<{result: unknown}>(
    "select native_team_match_reminder($1,$2,'Aces','City','4.0',$3,$4,$5,$6) result",
    [actor, room, revision, href, operation, recipients],
  )).rows[0].result
}

async function assignmentReminder(actor = captain, version = lineupVersion, recipients: string[] | null = null, operation: string | null = null) {
  return (await db.query<{result: unknown}>(
    "select native_team_assignment_reminder($1,$2,'Aces','City','4.0',$3,$4,$5,$6,$7) result",
    [actor, room, revision, version, '/team-room?' + matchReminderQuery(scope, revision, version), operation, recipients],
  )).rows[0].result
}

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema private; create schema auth;
    create function account_erasure_catalog_ready() returns boolean language sql as $$ select true $$;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema private, auth to authenticated;
    create table profiles(id uuid primary key, message_display_name text);
    create table internal_conversations(id uuid primary key, status text, related_entity_type text, related_entity_id text);
    create table internal_conversation_participants(conversation_id uuid, profile_id uuid, muted boolean default false,
      primary key(conversation_id, profile_id));
    create table team_profile_links(profile_user_id uuid, team_name text, league_name text, flight text, status text,
      archived_at timestamptz, source_type text, team_roles text[], team_role text);
    create table team_room_member_removals(conversation_id uuid, profile_id uuid);
    create table team_chat_blocks(owner_user_id uuid, blocked_user_id uuid);
    create table internal_notification_preferences(profile_id uuid primary key, schedule_alerts_enabled boolean);
    create table internal_notifications(id uuid primary key default gen_random_uuid(), recipient_profile_id uuid,
      actor_user_id uuid, notification_type text, title text, body text, href text, conversation_id uuid,
      schedule_event_id uuid, read_at timestamptz, created_at timestamptz default now());
    create view native_first_party_updates with (security_invoker=true) as
      select id, recipient_profile_id, notification_type, title, body, href, conversation_id, schedule_event_id, read_at, created_at
      from internal_notifications where false;
    grant select on internal_notifications, native_first_party_updates to authenticated;
    grant select, update on internal_conversations to service_role;
    grant select on team_profile_links, internal_conversation_participants, team_room_member_removals to service_role;
  `)
  for (const migration of ['20261110000700_native_team_next_fixtures.sql','20261216000100_native_team_match_reminders.sql']) {
    await db.exec(readFileSync('supabase/migrations/' + migration, 'utf8'))
  }
  await db.exec(`
    alter table native_team_next_fixtures add column published_lineup jsonb;
    create table native_team_lineup_replies (
      room_id uuid not null references native_team_next_fixtures(room_id) on delete cascade,
      profile_id uuid not null references profiles(id) on delete cascade,
      fixture_revision uuid not null, lineup_version uuid not null, operation_id uuid not null,
      choice text not null check (choice in ('confirmed', 'needs_change')),
      primary key (room_id, profile_id)
    );
  `)
  await db.exec(readFileSync('supabase/migrations/20261216000200_native_team_assignment_reminders.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/20261216000300_native_team_court_check_in.sql', 'utf8'))
  await db.query("insert into internal_conversations values ($1,'open','team_room','aces__city__4 0')", [room])
  await db.query(`insert into native_team_next_fixtures(room_id,revision,fixture) values ($1,$2,
    '{"date":"2099-06-09","opponent":"Topspin Club","time":"18:00","timeZone":"America/Chicago"}')`, [room, revision])
  const teammates = [captain, awaiting, replied, lateReply, muted, optedOut, blocked, removed, newlyJoined]
  for (const [index, teammate] of teammates.entries()) {
    await db.query('insert into profiles values ($1,$2)', [teammate, 'Player ' + index])
    await db.query(`insert into team_profile_links values ($1,'Aces','City','4.0','accepted',null,'manual_invite',array[$2],$2)`,
      [teammate, teammate === captain ? 'captain' : 'player'])
    if (teammate !== newlyJoined) await db.query('insert into internal_conversation_participants values ($1,$2,$3)', [room, teammate, teammate === muted])
  }
  await db.query('insert into internal_notification_preferences values ($1,false)', [optedOut])
  await db.query('insert into team_chat_blocks values ($1,$2)', [blocked, captain])
  await db.query('insert into team_room_member_removals values ($1,$2)', [room, removed])
  await db.query("insert into native_team_fixture_replies values ($1,$2,$3,$4,'maybe')", [room, replied, revision, id(80)])
}, 30000)
afterAll(async () => { await db.close() })

it('isolates captain contacts from chat membership, atomically rejects conflicts and rechecks the captain',async()=>{
  await db.exec(readFileSync('supabase/migrations/20261222000100_captain_roster.sql','utf8'))
  const act=async (change:unknown,who=captain,team='Aces')=>(await db.query<{result:unknown}>(
    "select captain_roster_action($1,$2,$3,'City','4.0',$4) result",[who,room,team,JSON.stringify(change)])).rows[0].result
  const list={kind:'list'}
  const player={player:'Jamie Lane',role:'Singles',phone:'',email:'jamie@example.org'}
  const add={kind:'add',confirmed:true,players:[player]}
  expect(await act(list,awaiting)).toBe(403)
  expect(await act(list,captain,'Another')).toBe(403)
  expect(await act({...add,confirmed:false})).toBe(400)
  expect(await act({...add,players:[{...player,player:'Player 1'}]})).toBe(409)
  const before=await act(list) as {joined:string[]}
  expect(before.joined).toContain('Player 1')
  expect(before.joined).not.toContain('Player 7')
  expect(await db.query("select has_function_privilege('authenticated','public.captain_roster_action(uuid,uuid,text,text,text,jsonb)','execute') as allowed")).toMatchObject({rows:[{allowed:false}]})
  const saved=await act(add) as {contacts:{id:string}[]}
  expect(saved).toMatchObject({contacts:[player],joined:before.joined})
  expect(await act({...add,players:[{...player,player:'New player',email:''},{...player,player:'JAMIE  lane',email:''}]})).toBe(409)
  expect(await act({...add,players:[{...player,player:'Another',email:'JAMIE@example.org'}]})).toBe(409)
  expect(await act(list)).toEqual(saved)
  const remove={kind:'remove',id:saved.contacts[0].id}
  expect(await act(remove,awaiting)).toBe(403)
  await db.query('insert into team_room_member_removals values ($1,$2)',[room,captain])
  expect(await act(remove)).toBe(403)
  await db.query('delete from team_room_member_removals where conversation_id=$1 and profile_id=$2',[room,captain])
  expect(await act(remove)).toEqual({...before,contacts:[]})
  expect(await act(remove)).toBe(409)
})

it('adds reviewed matches to the team calendar in one batch without replacing existing replies',async()=>{
  await db.exec(readFileSync('supabase/migrations/20261221000100_team_season_schedule.sql','utf8'))
  await db.exec('begin')
  try{
    const act=async(change:unknown,who=captain)=>(await db.query<{result:unknown}>(
      "select team_season_action($1,$2,'Aces','City','4.0',$3,$4) result",[who,room,who===captain,JSON.stringify(change)])).rows[0].result
    const match={opponent:'North',date:'2099-06-12',time:'18:00',facility:'Park · Court 4',timeZone:'America/Chicago'}
    const next={...match,opponent:'South',date:'2099-06-13'}
    const batch={kind:'publish',matches:[match,next]}
    expect(await act(batch,awaiting)).toBe(403)
    expect(await act({kind:'publish',matches:[{...match,date:'2099-06-09'},next]})).toBe(409)
    expect(await act({kind:'list'})).toEqual([])
    const [first]=await act({kind:'publish',matches:[match]}) as {id:string}[]
    await act({kind:'reply',id:first.id,choice:'in'},awaiting)
    expect(await act({kind:'publish',matches:[{...match,opponent:'Changed'},next]})).toBe(409)
    expect(await act({kind:'list'})).toMatchObject([{match,counts:[1,0,0]}])
    for(let i=0;i<2;i++)expect(await act(batch)).toMatchObject([{match,counts:[1,0,0]},{match:next}])
    expect(await act({kind:'list'},awaiting)).toMatchObject([{match,choice:'in'},{match:next}])
  }finally{await db.exec('rollback')}
})

it('imports both lists atomically and moves a fixture without losing replies or alerting unrelated members',async()=>{
  for(const [table,file] of [['private.captain_roster','20261222000100_captain_roster'],['public.team_season_dates','20261221000100_team_season_schedule']]){
    if(!(await db.query('select 1 where to_regclass($1) is not null',[table])).rows.length)
      await db.exec(readFileSync('supabase/migrations/'+file+'.sql','utf8'))
  }
  await db.exec(readFileSync('supabase/migrations/20261223000100_captain_season_setup.sql','utf8'))
  await db.exec(readFileSync('supabase/migrations/20261224000100_captain_contact_completion.sql','utf8'))
  await db.exec('begin')
  try{
    const match={date:'2099-09-20',time:'19:00',timeZone:'America/Chicago',opponent:'Lions',side:'away',facility:'West'}
    const player={player:'Pat Green',email:'',phone:'',role:''}
    const initial={confirmed:true,notify:false,players:[player],fixtures:[{id:null,expected:null,match}]}
    const act=async(change:unknown,who=captain,links={})=>(await db.query<{result:unknown}>(
      "select captain_season_setup($1,$2,'Aces','City','4.0',$3,$4) result",[who,room,JSON.stringify(change),JSON.stringify(links)])).rows[0].result
    expect(await act(initial,awaiting)).toBe(403)
    expect(await act({...initial,confirmed:false})).toBe(400)
    const result=await act(initial) as {rows:{id:string}[]}
    expect(result).toMatchObject({notified:0,roster:{contacts:[player]},rows:[{match}]})
    const contact=(await db.query<{id:string}>('select id from private.captain_roster where room_id=$1',[room])).rows[0].id
    const fill={id:contact,player:player.player,email:'',phone:'555-555-0123'}
    const finish=async(fills:unknown[],players:unknown[]=[],who=captain)=>(await db.query<{result:unknown}>(
      "select captain_season_complete($1,$2,'Aces','City','4.0',$3,'{}') result",
      [who,room,JSON.stringify({confirmed:true,notify:false,players,fixtures:[],fills})])).rows[0].result
    expect(await finish([fill],[],awaiting)).toBe(403)
    expect(await finish([{...fill,player:'Changed'}])).toBe(409)
    expect(await finish([fill],[player])).toBe(409)
    expect(await finish([fill])).toMatchObject({roster:{contacts:[fill]}})
    expect(await finish([{...fill,phone:'555-555-0124'}])).toBe(409)
    expect(await finish([{...fill,phone:'',email:'pat@example.org'}])).toMatchObject({roster:{contacts:[{...fill,email:'pat@example.org'}]}})
    expect((await db.query("select has_function_privilege('authenticated','public.captain_season_complete(uuid,uuid,text,text,text,jsonb,jsonb)','execute') as allowed")).rows).toEqual([{allowed:false}])
    const key=result.rows[0].id
    const link='/team-room?'+matchReminderQuery(scope,key,undefined,true)
    for(const member of [replied,blocked,muted,optedOut])await db.query("insert into team_season_availability values ($1,$2,$3,'in')",[room,key,member])
    const changed={...match,date:'2099-09-27',time:'18:00',side:'home'}
    const move={confirmed:true,notify:true,players:[],fixtures:[{id:key,expected:match,match:changed}]}
    const links={[key]:link}
    expect(await act(move,captain,links)).toMatchObject({notified:1,rows:[{id:key,match:changed}]})
    expect(await act({...move,players:[{...player,player:'Stale update'}]},captain,links)).toBe(409)
    expect((await db.query('select player from private.captain_roster where room_id=$1',[room])).rows).toEqual([{player:player.player}])
    expect((await db.query('select choice from team_season_availability where match_id=$1',[key])).rows).toHaveLength(4)
    await db.query("select set_config('request.jwt.claim.sub',$1,true)",[replied])
    expect((await db.query('select title from native_first_party_updates where href=$1',[link])).rows).toEqual([{title:'Season match changed'}])
    expect((await db.query('select revision from native_team_next_fixtures where room_id=$1',[room])).rows).toEqual([{revision}])
  }finally{await db.exec('rollback')}
})

it('confirms unique roster links, saves availability atomically and revokes private calendars',async()=>{
 await db.exec(readFileSync('supabase/migrations/20261223000200_team_season_hub.sql','utf8'))
 await db.exec("create function private.native_age_matches(uuid,text) returns boolean language sql stable as $$ select $2='adult' and current_setting('test.restricted',true) is distinct from $1::text $$")
 await db.exec(readFileSync('supabase/migrations/20261224000800_native_family_calendar.sql','utf8'))
 await db.exec('begin')
 try{
  const hub=async(change:unknown,user=captain)=>(await db.query<{result:unknown}>(
   "select team_season_hub($1,$2,'Aces','City','4.0',$3) result",[user,room,JSON.stringify(change)])).rows[0].result
  const feed=async(hash:string)=>(await db.query<{result:unknown}>('select read_team_season_feed($1) result',[hash])).rows[0].result
  const contactId=id(810),other=id(811)
  for(const key of [contactId,other])await db.query(
   "insert into private.captain_roster values ($1,$2,$3,$4,'','private@example.'||$4,'')",[key,room,captain,key])
  expect(await hub({kind:'desk'},awaiting)).toBe(403)
  expect(await hub({kind:'feed'},removed)).toBe(403)
  expect(JSON.stringify(await hub({kind:'desk'}))).not.toContain('private@example')
  expect(await hub({kind:'invite-status',contactId,invited:true})).toMatchObject({contacts:expect.arrayContaining([expect.objectContaining({id:contactId,invited:true})])})
  const connect={kind:'connect',contactId,memberId:awaiting}
  expect(await hub({...connect,memberId:removed})).toBe(409)
  expect(await hub(connect)).toMatchObject({contacts:expect.arrayContaining([expect.objectContaining({memberId:awaiting})])})
  expect(await hub({...connect,contactId:other})).toBe(409)
  expect(await hub({...connect,kind:'disconnect',memberId:replied})).toBe(409)
  expect(await hub({...connect,kind:'disconnect'})).toMatchObject({contacts:expect.arrayContaining([expect.objectContaining({id:contactId,memberId:null})])})
  const answers=[1,2].map(n=>({id:id(820+n),choice:'in',previous:null,
   expected:{date:'2099-09-0'+n,time:'19:00',timeZone:'America/Chicago',opponent:'Lions',facility:'West'}}))
  for(const a of answers)await db.query('insert into team_season_dates(id,room_id,match_date,fixture) values ($1,$2,$3,$4)',
   [a.id,room,a.expected.date,JSON.stringify(a.expected)])
  expect(await hub({kind:'answers',answers:[answers[0],{...answers[1],previous:'out'}]},awaiting)).toBe(409)
  expect(await hub({kind:'desk'})).toMatchObject({replies:[]})
  expect(await hub({kind:'answers',answers},awaiting)).toEqual({saved:2})
  expect(await hub({kind:'answers',answers},awaiting)).toBe(409)
  const hash='a'.repeat(64)
  const {stamp}=await hub({kind:'rotate',stamp:null,hash},awaiting) as {stamp:string}
  expect(await feed(hash)).toMatchObject({team:'Aces',fixtures:expect.arrayContaining([expect.objectContaining({id:answers[0].id})])})
  await db.query("select set_config('test.restricted',$1,true)",[awaiting])
  expect(await feed(hash)).toBeNull()
  await db.exec("select set_config('test.restricted','',true)")
  expect(JSON.stringify(await feed(hash))).not.toContain(awaiting)
  const [first,second]=answers
  const moved={...first.expected,date:'2099-09-04',time:'15:00',facility:'East Court 2'}
  await db.query("select captain_season_setup($1,$2,'Aces','City','4.0',$3,'{}')",[captain,room,JSON.stringify({
   confirmed:true,notify:false,players:[],fixtures:[{id:first.id,match:moved,expected:first.expected}]
  })])
  expect(await feed(hash)).toMatchObject({fixtures:expect.arrayContaining([expect.objectContaining({id:first.id,match:moved})])})
  expect(await hub({kind:'answers',answers:[{...first,previous:'in',choice:'maybe'}]},awaiting)).toBe(409)
  await db.query("select team_season_action($1,$2,'Aces','City','4.0',true,$3)",[captain,room,JSON.stringify({kind:'cancel',id:second.id})])
  expect(JSON.stringify(await feed(hash))).not.toContain(second.id)
  expect(await hub({kind:'revoke',stamp},captain)).toBe(409)
  expect(await hub({kind:'revoke',stamp},awaiting)).toEqual({stamp:null})
  expect(await feed(hash)).toBeNull()
  await hub({kind:'rotate',stamp:null,hash},awaiting)
  await db.query('insert into team_room_member_removals values ($1,$2)',[room,awaiting])
  expect(await feed(hash)).toBeNull()
 }finally{await db.exec('rollback')}
})

it('privately reminds only outstanding season players and hides the alert after a reply',async()=>{
 if(!(await db.query("select 1 where to_regclass('public.team_season_dates') is not null")).rows.length)
  await db.exec(readFileSync('supabase/migrations/20261221000100_team_season_schedule.sql','utf8'))
 await db.exec(readFileSync('supabase/migrations/20261221000200_team_season_reminders.sql','utf8'))
 await db.exec('begin')
 try{
  const date=id(401),other=id(402)
  const link='/team-room?'+matchReminderQuery(scope,date,undefined,true)
  const send=async(actor:string,operation:string|null=null,ids:string[]|null=null)=>(await db.query<{result:unknown}>(
   "select native_team_season_reminder($1,$2,'Aces','City','4.0',$3,$4,$5,$6) result",[actor,room,date,link,operation,ids])).rows[0].result
  for(const key of [date,other]){
   const day=key===date?'2099-07-09':'2099-07-16'
   await db.query('insert into team_season_dates values ($1,$2,$3,$4)',[key,room,day,JSON.stringify({date:day,timeZone:'America/Chicago',time:'17:00',opponent:'City'})])
  }
  const respond=(who:string,key=date)=>db.query("insert into team_season_availability values ($1,$2,$3,'maybe')",[room,key,who])
  await respond(replied)
  await respond(awaiting,other)
  expect(await send(awaiting)).toEqual({status:403})
  expect(await send(captain)).toEqual({status:200,alreadySent:false,recipients:[{id:awaiting,name:'Player 1'},{id:lateReply,name:'Player 3'}]})
  await respond(lateReply)
  const recipients=[awaiting,lateReply,blocked,muted,removed,optedOut,replied]
  expect(await send(captain,request,recipients)).toEqual({status:200,count:1})
  expect(await send(captain,request,recipients)).toEqual({status:200,count:1})
  expect(await send(captain,retry,recipients)).toEqual({status:409})
  const visible=async(who:string)=>{
   await db.query("select set_config('request.jwt.claim.sub',$1,true)",[who])
   return (await db.query('select href from native_first_party_updates where href=$1',[link])).rows
  }
  expect(await visible(lateReply)).toEqual([])
  expect(await visible(awaiting)).toEqual([{href:link}])
  const move=async(day:string)=>db.query("update team_season_dates set match_date=$1::date,fixture=fixture||jsonb_build_object('date',$1::date) where id=$2",[day,date])
  await move('2000-01-01')
  expect(await visible(awaiting)).toEqual([])
  await move('2099-07-09')
  await respond(awaiting)
  expect(await visible(awaiting)).toEqual([])
  await db.query('delete from team_season_dates where id=$1',[date])
  expect(await send(captain)).toEqual({status:409})
 }finally{await db.exec('rollback')}
})

it('sends one captain-only warning, updates counts and clears covered or revoked matches',async()=>{
 await db.exec('begin; create table private.team_cover(room_id uuid,player uuid);')
 try{
  for(const file of ['20261217000200_team_match_alerts.sql','20261221000100_team_season_schedule.sql','20261221000300_captain_lineup_shortages.sql']){
   if(file.startsWith('202612210001')&&(await db.query("select 1 where to_regclass('public.team_season_dates') is not null")).rows.length)continue
   const sql=readFileSync('supabase/migrations/'+file,'utf8')
   await db.exec(sql.slice(sql.indexOf(';')+1,sql.lastIndexOf('commit;')))
  }
  const date=id(901),prefix='/team-room?team=Aces&league=City&flight=4.0&shortage='
  const set=async(actor:string,edit:object|null)=>(await db.query<{v:{status:number;stamp:string;hours:number}}>(
   "select lineup_watch_settings($1,$2,'Aces','City','4.0',$3,$4) v",[actor,room,prefix,edit?JSON.stringify(edit):null])).rows[0].v
  const fire=async()=> (await db.query<{n:number}>("select (deliver_team_alert_batch()->>'shortages')::int n")).rows[0].n
  const visible=async(actor=captain)=>{
   await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor])
   return (await db.query("select href,body from native_first_party_updates where title='Lineup shortage'")).rows
  }
  const fixture=async(hours:number)=> (await db.query<{f:object}>(`select jsonb_build_object('date',t::date,'time',to_char(t,'HH24:MI'),'timeZone','UTC','opponent','Volley') f
   from (select (now() at time zone 'UTC')+$1*interval '1 hour' as t) v`,[hours])).rows[0].f
  const match=await fixture(36)
  await db.query("insert into team_season_dates select $1,$2,($3::jsonb->>'date')::date,$3::jsonb",[date,room,JSON.stringify(match)])
  expect(await fire()).toBe(0)
  const edit={hours:24,needed:2,stamp:null}
  expect((await set(awaiting,edit)).status).toBe(403)
  const first=await set(captain,edit)
  expect(first.status).toBe(200)
  expect(await fire()).toBe(0)
  expect((await set(captain,edit)).status).toBe(409)
  const plan=await set(captain,{...edit,hours:48,stamp:first.stamp})
  await db.query('update internal_conversation_participants set muted=true where profile_id=$1',[captain])
  expect(await fire()).toBe(0)
  await db.query('update internal_conversation_participants set muted=false where profile_id=$1',[captain])
  await db.query("insert into team_season_availability values ($1,$2,$3,'in'),($1,$2,$4,'maybe'),($1,$2,$5,'in')",[room,date,awaiting,lateReply,removed])
  expect(await fire()).toBe(1)
  expect(await fire()).toBe(0)
  expect(await visible(awaiting)).toEqual([])
  expect(await visible()).toEqual([{href:prefix+date,body:expect.stringContaining('Need 1 more')}])
  await db.query("update team_season_availability set choice='in' where profile_id=$1",[lateReply])
  expect(await visible()).toEqual([])
  await db.query('delete from team_season_dates where id=$1',[date])
  await db.query('update native_team_next_fixtures set revision=$1,fixture=$2 where room_id=$3',[date,JSON.stringify(match),room])
  expect(await fire()).toBe(0)
  expect(await visible()).toEqual([{href:prefix+date,body:expect.stringContaining('Need 2 more')}])
  await db.query("update team_profile_links set status='removed' where profile_user_id=$1",[captain])
  expect(await visible()).toEqual([])
  await db.query("update team_profile_links set status='accepted' where profile_user_id=$1",[captain])
  expect((await set(captain,{...edit,hours:0,stamp:plan.stamp})).hours).toBe(0)
  expect(await visible()).toEqual([])
 }finally{await db.exec('rollback')}
})

it('schedules distinct private alerts, checks live replies and expires the plan on rescheduling',async()=>{
 const sql=readFileSync('supabase/migrations/20261217000200_team_match_alerts.sql','utf8')
 await db.exec("begin; create table private.team_cover(room_id uuid,player uuid);"+sql.slice(sql.indexOf(';')+1,sql.lastIndexOf('commit;')))
 try{
  const personal=readFileSync('supabase/migrations/20261218000200_personal_lineup_updates.sql','utf8')
  await db.exec(personal.slice(personal.indexOf(';')+1,personal.lastIndexOf('commit;')))
  const tracker=readFileSync('supabase/migrations/20261218000500_revised_lineup_courts.sql','utf8')
  await db.exec(tracker.slice(tracker.indexOf(';')+1,tracker.lastIndexOf('commit;')))
  const revised=async()=> (await db.query<{revised_courts:number[]|null}>("select published_lineup->'revisedCourts' as revised_courts from native_team_next_fixtures")).rows[0].revised_courts
  const configure=async(actor:string,edit:object)=>(await db.query<{v:{status:number;stamp:string}}>(
   "select team_alert_preferences($1,$2,'Aces','City','4.0',$3,$4,$5) v",[actor,room,revision,href,JSON.stringify(edit)])).rows[0].v
  const edit={stamp:null,hours:[48,24,2],changes:true}
  expect((await configure(awaiting,edit)).status).toBe(403)
  expect((await configure(captain,edit)).status).toBe(200)
  expect((await configure(captain,edit)).status).toBe(409)
  const fire=async()=>db.exec("update private.team_alert_plan set due=now();select deliver_team_match_alerts();")
  const sent=async()=> (await db.query<{recipient:string}>("select recipient from private.team_alert_receipts order by recipient")).rows.map(r=>r.recipient)
  await fire();await fire()
  expect(await sent()).toEqual([awaiting,lateReply])
  const lineup={version:lineupVersion,courts:[{format:'singles',players:[replied]}],names:{[replied]:'Casey'}}
  await db.query('update native_team_next_fixtures set published_lineup=$1',[JSON.stringify(lineup)])
  expect(await sent()).toEqual([awaiting,replied,lateReply])
  expect(await revised()).toBeNull()
  await db.query('update native_team_next_fixtures set published_lineup=$1',[JSON.stringify({...lineup,version:id(87)})])
  expect(await sent()).toHaveLength(3)
  const updates=async(person:string)=>{
   await db.exec('set local role authenticated')
   await db.query("select set_config('request.jwt.claim.sub',$1,true)",[person])
   const result=await db.query<{body:string;href:string}>("select body,href from native_first_party_updates where title='Your lineup changed'")
   await db.exec('reset role')
   return result.rows
  }
  const pair={version:id(91),courts:[{format:'singles',players:[lateReply]},{format:'doubles',players:[replied,awaiting]}],
   names:{[replied]:'Casey',[awaiting]:'Alex',[lateReply]:'Riley'}}
  const publish=async(value:object)=>db.query('update native_team_next_fixtures set published_lineup=$1',[JSON.stringify(value)])
  await publish(pair)
  const link='/team-room?'+matchReminderQuery(scope,revision,pair.version)
  expect(await updates(awaiting)).toEqual([{body:'Aces · Doubles 1 · Partner: Casey · Review your assignment',href:link}])
  expect(await updates(lateReply)).toEqual([{body:'Aces · Singles 1 · Review your assignment',href:link}])
  expect(await updates(muted)).toEqual([])
  expect((await db.query("select id from internal_notifications where body like '%Casey%'")).rows).toEqual([])
  await db.query("insert into native_team_lineup_replies values ($1,$2,$3,$4,$5,'confirmed')",[room,awaiting,revision,pair.version,id(92)])
  expect((await updates(awaiting))[0].body).toContain('Partner: Casey · Confirmed')
  const count=(await sent()).length
  await publish({...pair,version:id(93),courts:[...pair.courts].reverse()})
  expect(await revised()).toBeNull()
  expect(await sent()).toHaveLength(count)
  await publish({...pair,version:id(95),courts:[{format:'singles',players:[replied]},{format:'doubles',players:[lateReply,awaiting]}]})
  await db.query("update native_team_lineup_replies set lineup_version=$3,choice='needs_change' where room_id=$1 and profile_id=$2",[room,awaiting,id(95)])
  expect((await updates(awaiting)).map(row=>row.body).sort()).toEqual([
   'Aces · Doubles 1 · Partner: Riley · Change requested',
   'Aces · The lineup changed again. Check your latest assignment.',
  ])
  await publish({...lineup,version:id(94)})
  const removedAlerts=await updates(awaiting)
  expect(removedAlerts.some(row=>row.body.includes('no longer assigned'))).toBe(true)
  expect(removedAlerts.every(row=>!row.body.includes('Casey'))).toBe(true)
  // Isolate the publication hook from the lineup editor's separate save/validation suite.
  await db.exec(`create function public.save_native_team_match_plan(uuid,uuid,text,text,text,uuid,uuid,uuid,jsonb,boolean,jsonb,boolean)
   returns jsonb language plpgsql as $$
   begin
    update public.native_team_next_fixtures set published_lineup=$9 where room_id=$2 and revision=$6;
    return jsonb_build_object('status',200,'sharedLineup',$9);
   end $$;`)
  const once=readFileSync('supabase/migrations/20261218000400_notify_lineup_changes.sql','utf8')
  await db.exec(once.slice(once.indexOf(';')+1,once.lastIndexOf('commit;')))
  const notify=async(value:typeof pair)=>db.query(
   "select publish_team_lineup_with_alerts($1,$2,'Aces','City','4.0',$3,null,$4,$5,true,null,true,$6)",
   [captain,room,revision,value.version,JSON.stringify(value),href])
  const recipients=async(version:string)=>(await db.query<{recipient:string}>(
   'select recipient from private.team_alert_receipts where tag=$1 order by recipient',['change-'+version])).rows.map(r=>r.recipient)
  await notify({...pair,version:id(96)})
  expect(await recipients(id(96))).toEqual([awaiting,replied,lateReply])
  await db.exec('delete from private.team_alert_plan')
  const swap={...pair,version:id(97),courts:[pair.courts[0],{format:'doubles',players:[awaiting,muted]}]}
  await notify(swap);await notify(swap)
  expect(await revised()).toEqual([2])
  expect(await recipients(swap.version)).toEqual([awaiting,replied])
  expect(await updates(replied)).toContainEqual({body:'Aces · You’re no longer assigned to a court.',
   href:'/team-room?'+matchReminderQuery(scope,revision,swap.version)})
  await notify({...pair,version:id(98)})
  expect(await recipients(id(98))).toEqual([awaiting,replied])
  expect((await db.query('select * from private.team_alert_plan')).rows).toHaveLength(0)
  await db.query('update internal_conversation_participants set muted=true where profile_id=$1',[awaiting])
  expect(await updates(awaiting)).toEqual([])
  await db.query("update native_team_next_fixtures set revision=$1,fixture=fixture||'{\"time\":\"19:00\"}'::jsonb",[id(88)])
  expect(await revised()).toBeNull()
  expect((await db.query('select * from private.team_alert_plan')).rows).toHaveLength(0)
  await db.exec('set local role authenticated')
  await expect(db.query('select deliver_team_match_alerts()')).rejects.toThrow(/permission denied/)
 }finally{await db.exec('rollback')}
})

it('sends once to reviewed teammates who still owe a reply and keeps their Updates private', async () => {
  await db.exec('set role authenticated')
  await expect(reminder()).rejects.toThrow(/permission denied/)
  await db.exec('set role service_role')
  await expect(reminder(awaiting)).resolves.toEqual({status:403})
  await expect(reminder()).resolves.toEqual({status:200, alreadySent:false,
    recipients:[{id:awaiting,name:'Player 1'}, {id:lateReply,name:'Player 3'}]})

  await db.exec('reset role')
  await db.query("insert into native_team_fixture_replies values ($1,$2,$3,$4,'out')", [room, lateReply, revision, id(81)])
  await db.query('insert into internal_conversation_participants values ($1,$2,false)', [room, newlyJoined])
  await db.exec('set role service_role')
  const reviewed = [awaiting, lateReply, captain, replied, muted, optedOut, blocked, removed]
  await expect(reminder(captain, reviewed, request)).resolves.toEqual({status:200,count:1})
  await expect(reminder(captain, reviewed, request)).resolves.toEqual({status:200,count:1})
  await expect(reminder(captain, [newlyJoined], retry)).resolves.toEqual({status:409})
  await expect(reminder()).resolves.toEqual({status:200,alreadySent:true,recipients:[]})
  await db.exec('reset role')
  const alerts = await db.query('select recipient_profile_id, href from internal_notifications')
  expect(alerts.rows).toEqual([{recipient_profile_id:awaiting,href}])
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [replied])
  expect((await db.query('select id from native_first_party_updates')).rows).toEqual([])
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [awaiting])
  expect((await db.query('select href from native_first_party_updates')).rows).toEqual([{href}])
  await db.exec('reset role')
  await db.query('update native_team_next_fixtures set revision=$1', [id(90)])
  await db.exec('set role authenticated')
  expect((await db.query('select href from native_first_party_updates')).rows).toEqual([])
  await db.exec('reset role')
})

it('reminds the reviewed unconfirmed players for one published lineup and retains an honest link after republishing', async () => {
  const changedVersion = id(31)
  const publication = (version: string) => JSON.stringify({version, names: Object.fromEntries(
    [captain, awaiting, replied, lateReply, muted, optedOut, blocked, removed].map((player, index) => [player, 'Player ' + index]),
  )})
  await db.query('update native_team_next_fixtures set revision=$1, published_lineup=$2', [revision, publication(lineupVersion)])
  await db.exec('set role authenticated')
  await expect(assignmentReminder()).rejects.toThrow(/permission denied/)
  await db.exec('set role service_role')
  await expect(assignmentReminder(awaiting)).resolves.toEqual({status:403})
  await expect(assignmentReminder(captain, changedVersion)).resolves.toEqual({status:409})
  await expect(assignmentReminder()).resolves.toEqual({status:200,alreadySent:false,recipients:[
    {id:awaiting,name:'Player 1'}, {id:replied,name:'Player 2'},
  ]})

  await db.exec('reset role')
  await db.query("insert into native_team_lineup_replies values ($1,$2,$3,$4,$5,'confirmed')",
    [room, replied, revision, lineupVersion, id(40)])
  await db.exec('set role service_role')
  const reviewed = [awaiting, replied, lateReply, captain, newlyJoined]
  await expect(assignmentReminder(captain, lineupVersion, reviewed, request)).resolves.toEqual({status:200,count:1})
  await expect(assignmentReminder(captain, lineupVersion, reviewed, request)).resolves.toEqual({status:200,count:1})
  await expect(assignmentReminder(captain, lineupVersion, reviewed, retry)).resolves.toEqual({status:409})
  await expect(assignmentReminder()).resolves.toEqual({status:200,alreadySent:true,recipients:[]})

  await db.exec('reset role')
  expect((await db.query("select recipient_profile_id,href from internal_notifications where title='Court assignment reminder'")).rows)
    .toEqual([{recipient_profile_id:awaiting,href:assignmentHref}])
  await db.query('update native_team_next_fixtures set published_lineup=$1', [publication(changedVersion)])
  await db.exec('set role service_role')
  await expect(assignmentReminder()).resolves.toEqual({status:409})
  await expect(assignmentReminder(captain, changedVersion)).resolves.toMatchObject({status:200,alreadySent:false})
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [replied])
  expect((await db.query("select href from native_first_party_updates where title='Court assignment reminder'")).rows).toEqual([])
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [awaiting])
  expect((await db.query("select href from native_first_party_updates where title='Court assignment reminder'")).rows)
    .toEqual([{href:assignmentHref}])
  await db.exec('reset role')
  await db.query('update native_team_next_fixtures set revision=$1', [id(91)])
  await db.exec('set role authenticated')
  expect((await db.query("select href from native_first_party_updates where title='Court assignment reminder'")).rows).toEqual([])
  await db.exec('reset role')
})

it('checks arrivals against the exact court after start, sends one private late alert, and clears stale arrivals', async () => {
  const operation = id(93), arrived = id(94), nextVersion = id(95)
  const courts = [{format:'singles',players:[captain]}, {format:'doubles',players:[awaiting,replied]}]
  const names = {[captain]:'Captain',[awaiting]:'Alex',[replied]:'Casey'}
  const publication = (version:string) => JSON.stringify({version,courts,names})
  await db.query(`update native_team_next_fixtures set revision=$1,published_lineup=$2,fixture=
    jsonb_build_object('date',((now() at time zone 'Etc/UTC')::date)::text,'time','00:00', 'timeZone','Etc/UTC',
      'opponent','Topspin Club','facility','City Courts')`, [revision,publication(lineupVersion)])
  await db.query("update team_profile_links set team_roles=array['co_captain'] where profile_user_id in ($1,$2,$3,$4)", [muted,optedOut,blocked,removed])
  await db.query('insert into team_chat_blocks values ($1,$2)', [awaiting,blocked])
  const href = courtCheckInHref(scope,room,{revision,lineupVersion,player:awaiting})
  const checkIn = async (actor:string,isCaptain:boolean,op:string|null=null,expected:string|null=null,choice:string|null=null) => (await db.query<{result:unknown}>(
    "select native_team_court_check_in($1,$2,'Aces','City','4.0',$3,$4,$5,$6,$7,$8,$9) result",
    [actor,room,isCaptain,revision,lineupVersion,op,expected,choice,op?courtCheckInHref(scope,room,{revision,lineupVersion,player:actor}):null],
  )).rows[0].result

  await db.exec('set role authenticated')
  await expect(checkIn(awaiting,false)).rejects.toThrow(/permission denied/)
  await db.exec('set role service_role')
  await expect(checkIn(removed,true)).resolves.toEqual({status:403})
  await expect(checkIn(muted,false,operation,null,'here')).resolves.toEqual({status:409})
  const late = {status:200,snapshot:{arrivals:{own:{id:operation,status:'running_late'}}}}
  await expect(checkIn(awaiting,false,operation,null,'running_late')).resolves.toMatchObject(late)
  await expect(checkIn(awaiting,false,operation,null,'running_late')).resolves.toMatchObject(late)
  await expect(checkIn(awaiting,false,operation,null,'here')).resolves.toEqual({status:409})
  expect(await checkIn(awaiting,true)).toMatchObject(late)
  expect(await checkIn(awaiting,true)).not.toMatchObject({snapshot:{arrivals:{team:expect.anything()}}})
  await expect(checkIn(captain,true)).resolves.toMatchObject({status:200,snapshot:{arrivals:{own:null,team:[{player:awaiting,status:'running_late'}]}}})
  await db.exec('reset role')
  expect((await db.query("select recipient_profile_id,href,body from internal_notifications where title='Player running late'")).rows)
    .toEqual([{recipient_profile_id:captain,href,body:'Alex is running late for Doubles 1.'}])
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[captain])
  expect((await db.query("select href from native_first_party_updates where title='Player running late'")).rows).toEqual([{href}])
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[replied])
  expect((await db.query("select href from native_first_party_updates where title='Player running late'")).rows).toEqual([])

  await db.exec('set role service_role')
  await expect(checkIn(awaiting,false,arrived,operation,'here')).resolves.toMatchObject({status:200,snapshot:{arrivals:{own:{id:arrived,status:'here'}}}})
  await db.exec('reset role')
  await db.query('update native_team_next_fixtures set published_lineup=$1',[publication(nextVersion)])
  expect((await db.query('select profile_id from private.native_team_court_check_ins')).rows).toEqual([])
  await db.exec('set role service_role')
  await expect(checkIn(captain,true)).resolves.toEqual({status:409})
  await db.exec('reset role')
})

it('runs private substitution, protects court revisions and posts only reviewed winners with actual players',async()=>{
  await db.exec(readFileSync('supabase/migrations/20261110001000_native_team_result_players.sql','utf8').split('do $catalog$')[0]+'commit;')
  await db.exec(readFileSync('supabase/migrations/20261217000100_team_match_day.sql','utf8'))
  await db.exec(readFileSync('supabase/migrations/20261218000300_private_sub_invites.sql','utf8'))
  const plan={version:lineupVersion,courts:[{format:'singles',players:[captain]},{format:'doubles',players:[awaiting,replied]}],
    names:{[captain]:'Captain',[awaiting]:'Alex',[replied]:'Casey'}}
  await db.query("update native_team_next_fixtures set lineup=$1,published_lineup=$1,revision=$2,fixture=jsonb_build_object('date',((now() at time zone 'Etc/UTC')::date)::text,'time','00:00','timeZone','Etc/UTC','opponent','Topspin Club')",[JSON.stringify(plan),revision])
  await db.query("update native_team_fixture_replies set choice='in',fixture_revision=$1 where profile_id=$2",[revision,lateReply])
  await db.query("insert into native_team_fixture_replies values ($1,$2,$3,$4,'in') on conflict do nothing",[room,lateReply,revision,id(89)])
  const call=async(actor:string,change:object,version=lineupVersion)=>(await db.query<{v:{status:number;day:{requests:{stamp:string}[];progress:{stamp:string}[];reserves:{id:string}[]}}}>(
    "select native_team_match_day($1,$2,'Aces','City','4.0',true,$3,$4,$5,'/team-room?test') v",[actor,room,revision,version,JSON.stringify(change)])).rows[0].v
  const stage={kind:'stage',court:1,phase:'finished',score:'6-0, 6-1',won:true}
  const drop={kind:'withdraw',court:2,player:awaiting}
  const check=async(actor:string,change:object)=>(await db.query<{v:{status:number;day:{invitations:{stamp:string;state:string;mine:boolean}[]}}}>(
    "select native_team_match_day_v2($1,$2,'Aces','City','4.0',true,$3,$4,$5,'/team-room?test') v",[actor,room,revision,lineupVersion,JSON.stringify(change)])).rows[0].v
  await db.exec('set role service_role')
  const invite={...drop,kind:'invite',reserve:lateReply,expected:null}
  expect((await check(replied,invite)).status).toBe(403)
  expect((await check(captain,{...invite,reserve:blocked})).status).toBe(409)
  const sent=await check(captain,invite)
  expect(sent.status).toBe(200)
  expect((await check(captain,invite)).status).toBe(409)
  expect((await check(replied,{kind:'read'})).day.invitations).toEqual([])
  expect((await check(lateReply,{kind:'read'})).day.invitations[0].mine).toBe(true)
  const yes={...drop,kind:'available',expected:sent.day.invitations[0].stamp}
  expect((await check(replied,yes)).status).toBe(403)
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[lateReply])
  expect((await db.query("select title from native_first_party_updates where title='Available to substitute?'")).rows).toHaveLength(1)
  await db.exec('set role service_role')
  expect((await check(lateReply,yes)).status).toBe(200)
  expect((await check(lateReply,yes)).status).toBe(409)
  const agreed=(await check(captain,{kind:'read'})).day.invitations[0]
  expect(agreed).toMatchObject({state:'available',reserve:lateReply})
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[captain])
  expect((await db.query("select title from native_first_party_updates where title='Substitute replied'")).rows).toHaveLength(1)
  await db.exec('set role service_role')
  expect((await check(captain,{...drop,kind:'retract',expected:agreed.stamp})).day.invitations).toEqual([])
  const nextAsk=(await check(captain,invite)).day.invitations[0]
  expect((await check(lateReply,{...drop,kind:'unavailable',expected:nextAsk.stamp})).day.invitations[0].state).toBe('unavailable')
  await db.exec('reset role')
  expect((await db.query<{published_lineup:unknown}>('select published_lineup from native_team_next_fixtures')).rows[0].published_lineup).toEqual(plan)
  await db.exec('set role service_role')
  expect((await call(replied,stage)).status).toBe(403)
  expect((await call(replied,drop)).status).toBe(403)
  expect((await call(captain,stage)).status).toBe(200)
  expect((await call(captain,stage)).status).toBe(409)
  expect((await call(awaiting,drop)).status).toBe(200)
  expect((await call(replied,{kind:'read'})).day.requests).toEqual([])
  const state=(await call(captain,{kind:'read'})).day
  expect(state.reserves.map(r=>r.id)).toEqual([lateReply])
  const ask={...drop,kind:'offer',expected:state.requests[0].stamp,reserve:lateReply}
  expect((await call(captain,{...ask,reserve:blocked})).status).toBe(409)
  const offer=await call(captain,ask)
  expect(offer.status).toBe(200)
  expect((await call(captain,ask)).status).toBe(409)
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[lateReply])
  expect((await db.query("select title from native_first_party_updates where title like 'Can you cover%'")).rows).toHaveLength(1)
  await db.exec('set role service_role')
  const accept={...drop,kind:'accept',expected:offer.day.requests[0].stamp}
  expect((await call(replied,accept)).status).toBe(403)
  const declined=await call(lateReply,{...accept,kind:'decline'})
  expect(declined.status).toBe(200)
  expect((await call(lateReply,accept)).status).toBe(409)
  const unfilled=(await call(captain,{kind:'read'})).day.requests[0]
  const returned=await call(awaiting,{...drop,kind:'return',expected:unfilled.stamp})
  expect(returned.day.requests).toEqual([])
  expect((await call(awaiting,drop)).status).toBe(200)
  const again=(await call(captain,{kind:'read'})).day.requests[0]
  const reoffered=await call(captain,{...ask,expected:again.stamp})
  accept.expected=reoffered.day.requests[0].stamp
  expect(await call(lateReply,accept)).toEqual({status:200,accepted:true})
  expect((await call(lateReply,accept)).status).toBe(409)
  await db.exec('reset role')
  const next=(await db.query<{published_lineup:typeof plan}>('select published_lineup from native_team_next_fixtures')).rows[0].published_lineup
  expect(next.courts[1].players).toEqual([lateReply,replied])
  const post={kind:'post',scores:[stage.score,'6-1, 6-2']}
  expect((await call(captain,post,next.version)).status).toBe(409)
  expect((await call(captain,{...stage,court:2,score:post.scores[1]},next.version)).status).toBe(200)
  expect((await call(captain,{...post,scores:[stage.score,'6-2, 6-2']},next.version)).status).toBe(409)
  expect(await call(captain,post,next.version)).toEqual({status:200,posted:true})
  expect(await call(lateReply,{kind:'read'},next.version)).toEqual({status:200,posted:true})
  expect((await db.query('select won,lost from native_team_fixture_history where result_revision is not null')).rows).toEqual([{won:2,lost:0}])
  expect((await db.query<{profile_id:string}>('select profile_id from native_team_result_players order by court_number,seat')).rows.map(x=>x.profile_id)).toEqual([captain,lateReply,replied])
  await db.exec('reset role')
},20000)
