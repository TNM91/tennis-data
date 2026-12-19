import {readPracticeReminderDestination} from '../native-practice-reminder-contract'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {beforeAll,afterAll,beforeEach,it,expect} from 'vitest'
let db:PGlite
const owner='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',room='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444',rosterId='55555555-5555-4555-8555-555555555555'
const fields={date:'2026-10-30',time:'18:00',endTime:'19:30',facility:'Court 3',focus:'Return deep',recurrence:'weekly'}
type Result={ok:boolean;status:number;eventId:string;publicToken:string;roster:{id:string;playerId:string;name:string}[]}
const sql=(s:string)=>db.exec(s)
async function call(action='preview',changes:Record<string,unknown>={}){const a={owner,team:'Aces',league:'City',flight:'4.0',action,id,fields,capacity:2,roster:[{id:rosterId,playerId:player,name:'Jordan Sample'}],...changes};return (await db.query<{r:Result}>('select native_create_practice($1,$2,$3,$4,$5,$6,$7,$8,$9) r',[a.owner,a.team,a.league,a.flight,a.action,a.id,a.fields,a.capacity,a.roster])).rows[0].r}
beforeAll(async()=>{db=new PGlite();await sql(`create role anon;create role authenticated;create role service_role;
create table profiles(id uuid primary key,linked_player_id uuid,message_search_enabled boolean default true,message_display_name text);
create view internal_message_directory as select id,linked_player_id from profiles where message_search_enabled;
create table team_profile_links(id uuid primary key default gen_random_uuid(),profile_user_id uuid,normalized_team_name text,league_name text,flight text,status text,archived_at timestamptz,team_role text,team_roles text[],team_name text,source_type text);
create table team_roster_members(id uuid primary key,player_id uuid,player_name text,normalized_team_name text,league_name text,flight text);
create table internal_conversations(id uuid primary key default gen_random_uuid(),conversation_type text,subject text,status text default 'open',created_by_user_id uuid,related_entity_type text,related_entity_id text,metadata jsonb default '{}');
create table internal_conversation_participants(conversation_id uuid references internal_conversations,profile_id uuid references profiles,participant_role text,primary key(conversation_id,profile_id));
create table team_room_member_removals(conversation_id uuid,profile_id uuid);
create table native_private_teams(room_id uuid references internal_conversations,team_name text,league_label text,flight text);
create table internal_schedule_events(id uuid primary key default gen_random_uuid(),conversation_id uuid references internal_conversations,event_type text,title text,scheduled_date date,scheduled_time text,facility text,recurrence_rule text,status text,source_entity_type text,source_entity_id text,created_by_user_id uuid,metadata jsonb default '{}',updated_at timestamptz default now());
create table captain_practice_invites(id uuid primary key default gen_random_uuid(),event_id uuid unique references internal_schedule_events,public_token uuid default gen_random_uuid(),capacity smallint check(capacity between 1 and 100),created_by_user_id uuid);
create table captain_practice_invitees(id uuid primary key default gen_random_uuid(),invite_id uuid references captain_practice_invites,event_id uuid references internal_schedule_events,player_id text,profile_id uuid references profiles,player_name text,normalized_name text,response_status text,responded_at timestamptz,unique(invite_id,normalized_name));
create table internal_schedule_event_responses(event_id uuid references internal_schedule_events,profile_id uuid references profiles,response_status text,primary key(event_id,profile_id));
create table internal_messages(id uuid primary key default gen_random_uuid(),conversation_id uuid references internal_conversations,sender_user_id uuid,body text,message_kind text);
create table internal_notifications(id uuid primary key default gen_random_uuid());
create function normalize_team_membership_text(text) returns text language sql immutable as $$select lower(regexp_replace(regexp_replace(btrim($1),'[[:space:]]*/[[:space:]]*','/','g'),'[[:space:]]+',' ','g'))$$;
`);await sql(readFileSync('supabase/migrations/20261025000100_native_practice_create.sql','utf8'))
await sql(readFileSync('supabase/migrations/20261112000600_native_private_team_practice_roster.sql','utf8'))
await sql(`create schema auth;create function auth.uid() returns uuid language sql as $$select '${player}'::uuid$$;
 create schema private;
 alter table captain_practice_invitees add column note text default '',add column updated_at timestamptz default now(),add column captain_confirmed_at timestamptz,add column captain_confirmed_by_user_id uuid;
 alter table internal_schedule_event_responses add column note text default '',add column updated_at timestamptz default now();
 alter table internal_conversation_participants add column muted boolean default false;
 create table team_chat_blocks(owner_user_id uuid,blocked_user_id uuid);
 create table internal_notification_preferences(profile_id uuid,schedule_alerts_enabled boolean);
 alter table internal_notifications add column recipient_profile_id uuid,add column actor_user_id uuid,
 add column notification_type text,add column title text,add column body text,add column href text,
 add column conversation_id uuid,add column schedule_event_id uuid,add column read_at timestamptz,add column created_at timestamptz default now();
 create view native_first_party_updates as select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at from internal_notifications where false;`)
for(const file of ['20261112000700_native_practice_reminders','20261218000600_private_practice_attendance','20261218000800_private_practice_series','20261025000200_native_practice_reply','20261218000900_player_series_rsvp','20261218001000_practice_courts','20261218001100_practice_season'])await sql(readFileSync('supabase/migrations/'+file+'.sql','utf8').replace(/^\uFEFF/,''))
},30000)
beforeEach(async()=>{await sql(`truncate profiles,team_profile_links,team_roster_members,internal_conversations,internal_conversation_participants,team_room_member_removals,internal_schedule_events,captain_practice_invites,captain_practice_invitees,internal_schedule_event_responses,internal_messages,internal_notifications cascade;
insert into profiles(id,linked_player_id,message_search_enabled) values('${owner}',null,true),('${player}','${player}',true);
insert into internal_conversations(id,related_entity_type,related_entity_id,status) values('${room}','team_room','aces__city__4 0','open');
insert into team_profile_links(profile_user_id,normalized_team_name,league_name,flight,status,team_role,team_roles) values('${owner}','aces','City','4.0','accepted','captain',array['captain']);
insert into internal_conversation_participants values('${room}','${owner}','member');
insert into team_roster_members values('${rosterId}','${player}','Jordan Sample','aces','City','4.0');`)})
afterAll(async()=>{await db?.close()})
it('previews only exact scoped roster without any practice or message write',async()=>{const r=await call();expect(r.ok).toBe(true);expect(r.roster).toEqual([{id:rosterId,playerId:player,name:'Jordan Sample'}]);expect((await db.query('select * from internal_schedule_events')).rows).toHaveLength(0);expect((await db.query('select * from internal_messages')).rows).toHaveLength(0)})

async function setupPrivateTeam(){
 const league='Private team '+room
 const removed='77777777-7777-4777-8777-777777777777'
 await sql(`update internal_conversations set related_entity_id='aces__private team ${room.replaceAll('-',' ')}__4 0';
  insert into native_private_teams values('${room}','Aces','Weekend Tennis','4.0');
  update profiles set message_display_name='Sam' where id='${owner}';
  update profiles set message_display_name='Alex' where id='${player}';
  insert into profiles(id,message_display_name) values('${removed}','Removed player');
  update team_profile_links set league_name='${league}',team_name='Aces',source_type='manual_invite';
  insert into team_profile_links(profile_user_id,normalized_team_name,league_name,flight,status,team_role,team_name,source_type)
    values('${player}','aces','${league}','4.0','accepted','player','Aces','manual_invite'),
      ('${removed}','aces','${league}','4.0','accepted','player','Aces','manual_invite');
  insert into internal_conversation_participants values('${room}','${player}','member'),('${room}','${removed}','member');
  insert into team_room_member_removals values('${room}','${removed}');
  insert into team_roster_members values(gen_random_uuid(),null,'Imported Player','aces','${league}','4.0');`)
 return league
}
it('creates the same RSVP list for a private team using active manual memberships',async()=>{
 const league=await setupPrivateTeam()
 const preview=await call('preview',{league})
 expect(preview.roster).toEqual([{id:owner,playerId:'',name:'Sam'},{id:player,playerId:'',name:'Alex'}])
 expect((await call('preview',{owner:player,league})).status).toBe(403)
 const first=await call('create',{league,roster:preview.roster})
 expect(first).toMatchObject({ok:true,eventId:id,publicToken:expect.any(String)})
 expect(await call('create',{league,roster:preview.roster})).toEqual(first)
 expect((await db.query('select profile_id,player_name,response_status from captain_practice_invitees order by profile_id')).rows)
  .toEqual([{profile_id:owner,player_name:'Sam',response_status:'in'},{profile_id:player,player_name:'Alex',response_status:'unanswered'}])
 expect((await db.query<{label:string}>(`select metadata->>'leagueLabel' label from internal_schedule_events`)).rows[0].label).toBe('Weekend Tennis')
})
it('creates the complete room/event/RSVP roster atomically and replays without duplicate writes or changed RSVPs',async()=>{const first=await call('create');expect(first.ok).toBe(true);expect(first.eventId).toBe(id);const message=(await db.query<{body:string}>('select body from internal_messages')).rows[0].body;for(const line of ['League: City','Flight: 4.0','Repeats: weekly','Spots: 2'])expect(message).toContain(line);expect(first.publicToken).toMatch(/^[0-9a-f-]{36}$/);await sql(`update captain_practice_invitees set response_status='in'`);expect(await call('create')).toEqual(first);expect(await call('lookup')).toEqual(first);for(const table of ['internal_schedule_events','captain_practice_invites','captain_practice_invitees','internal_messages'])expect((await db.query('select * from '+table)).rows).toHaveLength(1);expect((await db.query('select response_status from captain_practice_invitees')).rows[0]).toEqual({response_status:'in'});expect((await db.query('select * from internal_notifications')).rows).toHaveLength(0);expect((await db.query('select * from internal_schedule_event_responses')).rows).toHaveLength(2)})
it('never writes on lookup of an uncommitted operation',async()=>{expect((await call('lookup')).status).toBe(404);expect((await db.query('select * from internal_schedule_events')).rows).toHaveLength(0)})
it.each(['archived','player','removed','closed','missing participant'])('denies %s captain access before writes',async change=>{const commands:Record<string,string>={archived:'update team_profile_links set archived_at=now()',player:"update team_profile_links set team_roles=array['player']",removed:`insert into team_room_member_removals values('${room}','${owner}')`,closed:"update internal_conversations set status='closed'",'missing participant':'delete from internal_conversation_participants'};await sql(commands[change]);expect((await call('create')).status).toBe(403);expect((await db.query('select * from internal_schedule_events')).rows).toHaveLength(0)})
it('blocks roster drift, ambiguous duplicate names, wrong teams and reused identities with different fields',async()=>{expect((await call('create',{roster:[]})).status).toBe(400);expect((await call('create',{roster:[{id:rosterId,playerId:player,name:'Changed'}]})).status).toBe(409);expect((await call('create',{team:'Other'})).status).toBe(403);expect((await call('create')).ok).toBe(true);expect((await call('create',{fields:{...fields,facility:'Different'}})).status).toBe(409);await sql(`update internal_schedule_events set created_by_user_id='${player}'`);expect((await call('lookup')).status).toBe(409)})
it('replays a completed identity after later roster drift without rebuilding its RSVP rows',async()=>{const first=await call('create');await sql("update team_roster_members set player_name='Renamed'");expect(await call('create')).toEqual(first);expect((await db.query('select player_name from captain_practice_invitees')).rows[0]).toEqual({player_name:'Jordan Sample'})})
it.each(['captain_practice_invitees','internal_messages','internal_schedule_event_responses'])('rolls back the entire transaction on %s failure and retries the same identity',async table=>{await sql(`create function fail_creation() returns trigger language plpgsql as $$begin raise exception 'synthetic';end$$;create trigger fail_creation before insert on ${table} for each row execute function fail_creation()`);expect((await call('create')).status).toBe(503);for(const t of ['internal_schedule_events','captain_practice_invites','captain_practice_invitees','internal_messages'])expect((await db.query('select * from '+t)).rows).toHaveLength(0);expect((await db.query('select * from internal_conversations')).rows).toHaveLength(1);await sql(`drop trigger fail_creation on ${table};drop function fail_creation()`);expect((await call('create')).ok).toBe(true)})
it('rejects invalid schedule data and keeps the routine invoker-only and server-only',async()=>{for(const change of [{fields:null},{roster:null},{fields:{...fields,date:'2026-02-30'}},{fields:{...fields,endTime:'17:00'}},{capacity:101}])expect((await call('create',change)).status).toBe(400);for(const role of ['anon','authenticated','service_role'])expect((await db.query<{allowed:boolean}>("select has_function_privilege($1,'native_create_practice(uuid,text,text,text,text,uuid,jsonb,integer,jsonb)','execute') allowed",[role])).rows[0].allowed).toBe(role==='service_role');expect((await db.query<{definer:boolean}>("select prosecdef definer from pg_proc where proname='native_create_practice'")).rows[0].definer).toBe(false)})

it.each(['empty','duplicate names','oversized','unusable name'])('withholds %s roster previews before any write',async kind=>{if(kind==='empty')await sql('delete from team_roster_members');else if(kind==='duplicate names')await sql(`insert into team_roster_members values(gen_random_uuid(),null,'Jordan Sample','aces','City','4.0')`);else if(kind==='unusable name')await sql("update team_roster_members set player_name='---'");else await sql(`insert into team_roster_members select gen_random_uuid(),null,'Player '||n,'aces','City','4.0' from generate_series(1,200) n`);expect((await call('preview')).status).toBe(409);expect((await db.query('select * from internal_schedule_events')).rows).toHaveLength(0)})

it('leaves ambiguous profile links unassigned instead of granting a room to the wrong account',async()=>{await sql(`update profiles set linked_player_id='${player}' where id='${owner}'`);expect((await call('create')).ok).toBe(true);expect((await db.query('select profile_id from captain_practice_invitees')).rows[0]).toEqual({profile_id:null});expect((await db.query('select * from internal_schedule_event_responses')).rows).toHaveLength(1)})

it('reviews a private series, rejects roster changes, invites once and cancels only later dates',async()=>{
 const league=await setupPrivateTeam()
 const roster=(await call('preview',{league})).roster
 const request=crypto.randomUUID()
 const href='/team-room?practiceReminder='+request+'&team=Aces&request='+request
 const create=await call('create',{league,roster,fields:{...fields,date:'2098-01-01'}})
 expect(create.ok).toBe(true)
 await sql("update captain_practice_invitees set response_status='out' where profile_id='"+player+"'")
 const run=async(action='preview',stamp:string|null=null,user=owner)=>(await db.query<{r:{mode:string;status:number;snapshot:string;dates:{date:string}[]}}>(
  "select native_practice_series($1,$2,'Aces','4.0',$3,14,2,$4,$5,$6,$7) r",[user,room,id,action,stamp,request,href])).rows[0].r
 expect((await run('preview',null,player)).status).toBe(403)
 const preview=await run()
 expect(preview.dates.map(d=>d.date)).toEqual(['2098-01-15','2098-01-29'])
 await db.query('insert into team_room_member_removals values($1,$2)',[room,player])
 expect((await run('create',preview.snapshot)).status).toBe(409)
 await db.query('delete from team_room_member_removals where profile_id=$1',[player])
 await db.query("insert into internal_schedule_events(id,event_type,scheduled_date,scheduled_time,status,metadata) select gen_random_uuid(),event_type,scheduled_date+14,scheduled_time,status,metadata from internal_schedule_events where id=$1",[id])
 expect((await run('create',preview.snapshot)).status).toBe(409)
 await db.query("delete from internal_schedule_events where id<>$1",[id])
 expect(await run('create',preview.snapshot)).toMatchObject({mode:'created',count:2,alerts:1})
 expect((await run('create',preview.snapshot)).mode).toBe('existing')
 expect((await db.query("select * from captain_practice_invitees where profile_id=$1 and response_status='unanswered'",[player])).rows).toHaveLength(2)
 expect((await db.query('select * from native_first_party_updates')).rows).toHaveLength(1)
 expect((await db.query('select * from internal_schedule_events')).rows).toHaveLength(3)
 await db.query('insert into team_room_member_removals values($1,$2)',[room,player])
 expect((await db.query('select * from native_first_party_updates')).rows).toHaveLength(0)
 await db.query('delete from team_room_member_removals where profile_id=$1',[player])
 const batch=async(changes:unknown,user=player)=>(await db.query<{r:{status:number;ids:string[]}}>("select native_player_series($1,'Aces',$2,'4.0',$3,$4) r",[user,league,request,changes?JSON.stringify(changes):null])).rows[0].r
 expect((await batch(null)).ids).toHaveLength(2)
 expect((await batch(null,room)).status).toBe(403)
 const choices=(await db.query<Record<string,string>>("select e.id as \"eventId\",e.updated_at::text as \"eventUpdatedAt\",i.id as \"personId\",i.updated_at::text as \"updatedAt\",'in' as response,'Existing note' as note from internal_schedule_events e join captain_practice_invitees i on i.event_id=e.id where e.id<>$1 and i.profile_id=$2 order by e.id",[id,player])).rows
 expect((await batch([choices[0],{...choices[1],updatedAt:'2001-01-01'}])).status).toBe(409)
 expect((await db.query("select * from captain_practice_invitees where profile_id=$1 and response_status='unanswered'",[player])).rows).toHaveLength(2)
 expect((await batch(choices)).status).toBe(200)
 expect((await batch(choices)).status).toBe(200)
 expect((await db.query("select * from captain_practice_invitees where profile_id=$1 and response_status='in' and note='Existing note'",[player])).rows).toHaveLength(2)
 await db.query('update captain_practice_invites set capacity=1 where event_id=$1',[request])
 const limited=await run()
 expect(limited.dates).toHaveLength(3)
 expect(limited.dates[0]).toMatchObject({original:true,upcoming:false,expected:1,waiting:0})
 expect(limited.dates[1]).toMatchObject({original:false,expected:1,waiting:1,confirmed:0,capacity:1})
 const target=choices.find(x=>x.eventId!==request)!
 await db.query("update captain_practice_invitees set response_status='unanswered' where id=$1",[target.personId])
 await db.query("update captain_practice_invites set capacity=2 where event_id=$1",[target.eventId])
 const reviewed=await run()
 const offer=async(action:string,person=target.personId,stamp=reviewed.snapshot)=>(await db.query<{r:{status:number;people:{id:string}[]}}>(
  "select native_practice_series($1,$2,'Aces','4.0',$3,14,2,$4,$5,$6,$7) r",[owner,room,target.eventId,action,stamp,person,'/team-room?practiceReminder='+target.eventId+'&team=Aces&request='+request])).rows[0].r
 expect((await offer('offers')).people.map(p=>p.id)).toEqual([target.personId])
 expect((await offer('offer',id)).status).toBe(409)
 expect((await offer('offer',target.personId,limited.snapshot)).status).toBe(409)
 await db.query('update internal_conversation_participants set muted=true where profile_id=$1',[player])
 expect((await offer('offer')).status).toBe(409)
 await db.query('update internal_conversation_participants set muted=false where profile_id=$1',[player])
 expect((await offer('offer')).status).toBe(200)
 expect((await run()).dates[2]).toMatchObject({invitations:[{name:'Alex',reply:'unanswered'}]})
 expect((await offer('offer')).status).toBe(409)
 expect((await db.query("select schedule_event_id from native_first_party_updates where title='Practice opening'")).rows).toEqual([{schedule_event_id:target.eventId}])
 expect((await db.query("select response_status from captain_practice_invitees where id=$1",[target.personId])).rows).toEqual([{response_status:'unanswered'}])
 await db.query("update captain_practice_invitees set response_status='in' where id=$1",[target.personId])
 await db.query("update captain_practice_invitees set captain_confirmed_at=now() where event_id=$1",[request])
 await db.query("update captain_practice_invites set capacity=null where event_id<>$1 and event_id<>$2",[request,id])
 const existing=await run()
 expect(existing.dates[1]).toMatchObject({expected:2,waiting:0,confirmed:2})
 expect(existing.dates[2]).toMatchObject({invitations:[{name:'Alex',reply:'in'}],expected:2,capacity:null,waiting:0})
 expect((await run('stop',limited.snapshot)).status).toBe(409)
 expect((await run('stop',preview.snapshot)).status).toBe(409)
 expect(await run('stop',existing.snapshot)).toMatchObject({mode:'stopped',count:2})
 expect((await db.query("select id from internal_schedule_events where status<>'cancelled'")).rows).toEqual([{id}])
 expect((await db.query('select * from native_first_party_updates')).rows).toHaveLength(0)
})

it('alerts a waitlisted player only when they move up and hides obsolete alerts',async()=>{
 const league=await setupPrivateTeam()
 const roster=(await call('preview',{league})).roster
 expect((await call('create',{league,roster,capacity:1,fields:{...fields,date:'2098-01-01'}})).ok).toBe(true)
 const alerts=async()=>(await db.query<{href:string}>("select href from native_first_party_updates where title='Off the waitlist'")).rows
 await db.query("update captain_practice_invitees set response_status='in',responded_at=now()+interval '1 hour' where profile_id=$1",[player])
 expect(await alerts()).toHaveLength(0)
 await db.query("update captain_practice_invitees set response_status='out' where profile_id=$1",[owner])
 const result=await alerts()
 expect(result).toHaveLength(1)
 expect(readPracticeReminderDestination(new URL(result[0].href,'https://www.tenaceiq.com'),id,room)).toEqual({eventId:id,scope:{teamName:'Aces',leagueName:league,flight:'4.0'}})
 await db.query("update captain_practice_invitees set response_status='in' where profile_id=$1",[owner])
 expect(await alerts()).toHaveLength(0)
 await db.query("update internal_conversation_participants set muted=true where profile_id=$1",[player])
 await sql('update captain_practice_invites set capacity=2')
 expect(await alerts()).toHaveLength(0)
 expect((await db.query("select * from internal_notifications where title='Off the waitlist'")).rows).toHaveLength(1)
 await sql('update captain_practice_invites set capacity=1;update internal_conversation_participants set muted=false;update captain_practice_invites set capacity=2')
 expect(await alerts()).toHaveLength(1)
 await db.query("update captain_practice_invitees set response_status='out' where profile_id=$1",[player])
 expect(await alerts()).toHaveLength(0)
})

it('publishes only eligible practice courts, rejects stale edits and delivers personal alerts',async()=>{
 const league=await setupPrivateTeam()
 const roster=(await call('preview',{league})).roster
 expect((await call('create',{league,roster,capacity:2,fields:{...fields,date:'2098-01-01'}})).ok).toBe(true)
 const courts=async(plan?:unknown,snapshot?:string,actor=owner)=>(await db.query<{r:{players:{id:string}[],snapshot:string,sent:number}}>(
  "select practice_courts($1,$2,'Aces','4.0',$3,updated_at,$4,$5,$6) r from internal_schedule_events where id=$3",
  [actor,room,id,snapshot??null,plan?JSON.stringify(plan):null,'/team-room?practiceReminder='+id+'&team=Aces'])).rows[0].r
 expect(await courts(undefined,undefined,player)).toBeNull()
 const before=await courts()
 await db.query("update captain_practice_invitees set response_status='in',responded_at=now() where profile_id=$1",[player])
 const view=await courts()
 const plan=view.players.map((p,i)=>({id:p.id,court:3,seat:i+1}))
 expect(await courts(plan,before.snapshot)).toBeNull()
 expect(await courts([plan[0],plan[0]],view.snapshot)).toBeNull()
 expect(await courts(plan,view.snapshot)).toEqual({sent:1})
 expect(await courts(plan,(await courts()).snapshot)).toEqual({sent:0})
 expect((await db.query("select title from native_first_party_updates")).rows).toEqual([{title:'Practice court'}])
 const mine=async()=>(await db.query('select court from my_practice_courts($1,array[$2::uuid])',[player,id])).rows
 expect(await mine()).toEqual([{court:3}])
 const second=plan.map(x=>({...x,seat:3-x.seat,round:2}))
 const stamp=(await courts()).snapshot
 for(const invalid of [second.slice(1),second.map(x=>({...x,round:3})),second.map(x=>({...x,court:4})),[second[0],second[0]]]){
  expect(await courts([...plan,...invalid],stamp)).toBeNull()
 }
 expect(await courts([...plan,...second],stamp)).toEqual({sent:1})
 expect(await mine()).toEqual([{court:3},{court:3}])
 expect((await db.query('select * from native_first_party_updates')).rows).toHaveLength(1)
 expect(await courts([...plan,...second],(await courts()).snapshot)).toEqual({sent:0})
 const control=async(action:string,stamp:string,who=owner)=>(await db.query<{r:{snapshot:string;live:{round:number;finished:boolean;pausedMs:number;endsAt:number}}}>(
  "select practice_courts($1,$2,'Aces','4.0',$3,updated_at,$4,null,null,$5,15) r from internal_schedule_events where id=$3",
  [who,room,id,stamp,action])).rows[0].r
 const startStamp=(await courts()).snapshot
 expect(await control('start',startStamp)).toBeNull()
 await sql("update internal_schedule_events set scheduled_date=(now() at time zone 'America/Chicago')::date")
 expect(await control('start',startStamp,player)).toBeNull()
 const started=await control('start',startStamp)
 expect(started.live.round).toBe(1)
 expect(await control('start',startStamp)).toBeNull()
 expect(await courts(plan,started.snapshot)).toBeNull()
 const paused=await control('pause',started.snapshot)
 expect(paused.live.pausedMs).toBeGreaterThan(0)
 expect(await courts()).toMatchObject({live:paused.live})
 const resumed=await control('resume',paused.snapshot)
 expect(resumed.live.endsAt).toBeGreaterThan(0)
 const next=await control('next',resumed.snapshot)
 expect(next.live.round).toBe(2)
 expect(await control('next',resumed.snapshot)).toBeNull()
 expect(await control('next',next.snapshot)).toBeNull()
 expect((await db.query("select live->>'round' as current from my_practice_courts($1,array[$2::uuid])",[player,id])).rows).toEqual([{current:'2'},{current:'2'}])
 const finished=await control('finish',next.snapshot)
 expect(finished.live.finished).toBe(true)
 expect(await control('start',finished.snapshot)).toBeNull()
 const score=async(value:object,revision:string,actor=owner)=>(await db.query<{r:{snapshot:string;scores:Record<string,unknown>;attendance:{present:number};archive:boolean}}>(
  "select practice_courts($1,$2,'Aces','4.0',$3,updated_at,$4,null,null,'score',null,$5) r from internal_schedule_events where id=$3",
  [actor,room,id,revision,JSON.stringify(value)])).rows[0].r
 const result={round:1,court:3,a:6,b:3}
 expect(await score(result,finished.snapshot,player)).toBeNull()
 for(const change of [{round:3},{court:9},{a:-1},{a:0,b:0}]){
  expect(await score({...result,...change},finished.snapshot)).toBeNull()
 }
 await db.query('insert into native_practice_attendance values($1,true)',[plan[0].id])
 const saved=await score(result,finished.snapshot)
 expect(saved.scores).toEqual({'1-3':{a:6,b:3}})
 expect(saved.attendance.present).toBe(1)
 const season=async(actor=owner,start:string|null=null)=>(await db.query<{r:unknown}>(
  "select practice_season($1,$2,'Aces','4.0',$3) r",[actor,room,start])).rows[0].r
 const linked=await db.query<{seats:number[]}>("select practice_season($1,$2,'Aces','4.0',null,null,array[$3::uuid,$1::uuid])#>'{sessions,0,games,0,seats}' seats",[owner,room,player])
 expect(linked.rows[0].seats).toEqual([2,1])
 expect(await season(player)).toBeNull()
 expect(await season(owner,'2000-01-01')).toBeNull()
 expect(await season()).toMatchObject({sessions:[{players:expect.arrayContaining([{key:expect.any(Number),name:expect.any(String),present:true},{key:expect.any(Number),name:expect.any(String),present:null}]),games:[{a:6,b:3,seats:[expect.any(Number),expect.any(Number)]}]}]})
 for(const who of [owner,player]){
  const rows=(await db.query('select won,lost from my_practice_courts($1,array[$2::uuid])',[who,id])).rows
  expect(rows).toEqual([who===owner?{won:6,lost:3}:{won:3,lost:6},{won:null,lost:null}])
 }
 expect(await score({...result,b:4},finished.snapshot)).toBeNull()
 expect((await db.query("select live from my_practice_courts($1,array[$2::uuid])",[player,id])).rows[0]).not.toHaveProperty('live.scores')
 await sql("update internal_schedule_events set scheduled_date=current_date-2")
 const fixed=await score({...result,b:4},saved.snapshot)
 expect(fixed.archive).toBe(true)
 expect(fixed.scores).toEqual({'1-3':{a:6,b:4}})
 expect((await score({...result,clear:true},fixed.snapshot)).scores).toEqual({})
 await sql("update internal_schedule_events set scheduled_date=(now() at time zone 'America/Chicago')::date")

 await sql("update captain_practice_invites set capacity=1")
 expect((await courts()).players).toHaveLength(1)
 expect(await courts(plan,(await courts()).snapshot)).toBeNull()
 await db.query("update captain_practice_invitees set response_status='out' where profile_id=$1",[player])
 expect(await mine()).toHaveLength(0)
 expect((await db.query("select * from native_first_party_updates")).rows).toHaveLength(0)
})
