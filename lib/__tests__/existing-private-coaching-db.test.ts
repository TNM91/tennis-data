import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {expect,it,vi} from 'vitest'
import {coachConversationId} from '../native-coach-chat-unread'
vi.mock('server-only',()=>({}))

const coach='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222'
const room=coachConversationId('student-one')
const sql=(name:string)=>readFileSync('supabase/migrations/'+name+'.sql','utf8')

it('rechecks historical chats, assignments, inbox, badge and a claimed alert when either person loses access',async()=>{
 const db=new PGlite()
 const rows=async<T=Record<string,unknown>>(statement:string)=>(await db.query<T>(statement)).rows
 const asMember=async(id:string)=>{
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${id}',false); set role authenticated;`)
 }
 const admin=()=>db.exec("reset role; select set_config('request.jwt.claim.sub','',false)")
 const post=()=>db.exec(`insert into internal_messages(conversation_id,sender_user_id,body,message_kind)
    values('${room}','${coach}','Practice the return','message')`)
 const badge=()=>rows(`select unread from native_chat_badge_counts(array['${player}']::uuid[])`)
 const checkVisible=async(visible:boolean)=>{
  const n=visible?1:0
  await asMember(player)
  expect(await rows('select id,coach_user_id,player_user_id,player_name,status from coach_player_links')).toHaveLength(n)
  expect(await rows('select * from coach_owned_roster()')).toHaveLength(0)
  for(const table of ['coach_assignments','internal_conversations','internal_messages','native_first_party_updates']){
   expect(await rows('select * from '+table),table).toHaveLength(n)
  }
  expect(await rows('select * from internal_notifications')).toHaveLength(2*n)
  expect(await rows('select * from internal_conversation_participants')).toHaveLength(2*n)
  await asMember(coach)
  expect(await rows("select notes from coach_owned_roster() where status <> 'paused'")).toHaveLength(n)
  expect(await rows('select * from coach_assignments')).toHaveLength(n)
  expect(await rows('select * from internal_messages')).toHaveLength(n)
  await admin()
  await db.exec('set role service_role')
  expect(await rows(`select * from native_active_coach_pairs('${player}',null)`)).toHaveLength(n)
  expect(await rows(`select * from native_coach_calendar_assignments('${player}',array['student-one'])`)).toHaveLength(n)
  expect(await badge()).toEqual([{unread:n}])
  await admin()
 }
 try{
  await db.exec(readFileSync('lib/__tests__/fixtures/account-erasure-audited-schema.sql','utf8'))
  await db.exec(`
   create schema private;
   create function public.account_erasure_catalog_ready() returns boolean language sql as $$ select true $$;
   create function auth.uid() returns uuid language sql stable as $$
     select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
   $$;
   create table public.account_deletion_requests(account_id uuid,status text);
   alter table auth.users add column raw_user_meta_data jsonb;
   alter table internal_conversation_participants add unique(conversation_id,profile_id);
   alter table team_chat_blocks add unique(owner_user_id,blocked_user_id);
   alter table team_chat_reports add unique(reporter_user_id,message_id);
   alter table internal_notification_preferences add column native_coach_alerts_enabled boolean default false;
   create table private.native_hit_push_devices(installation_id uuid primary key,profile_id uuid,device_token text,
    enabled boolean default true,updated_at timestamptz default now(),expires_at timestamptz default now()+interval '1 day',coach_activity_enabled boolean default true);
   create view native_first_party_updates with(security_invoker=true) as
    select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at
    from internal_notifications where false;
   grant usage on schema auth,private to authenticated,service_role;
   grant select,insert,update on all tables in schema public to authenticated,service_role;
   insert into auth.users(id,email_confirmed_at) values('${coach}',now()),('${player}',now());
   insert into profiles(id) values('${coach}'),('${player}');
   insert into coach_player_links(id,coach_user_id,player_user_id,status) values('student-one','${coach}','${player}','active');
   insert into internal_conversations(id,created_by_user_id,conversation_type,related_entity_type,related_entity_id,status)
    values('${room}','${coach}','direct','coach_student','student-one','open');
   insert into internal_conversation_participants(conversation_id,profile_id) values('${room}','${coach}'),('${room}','${player}');
   insert into internal_notification_preferences(profile_id,message_alerts_enabled,native_coach_alerts_enabled) values('${player}',true,true);
   insert into private.native_hit_push_devices(installation_id,profile_id,device_token) values(gen_random_uuid(),'${player}','synthetic');
  `)
  for(const table of ['internal_messages','internal_conversations','internal_conversation_participants','internal_notifications','coach_assignments','coach_player_links']){
   await db.exec(`alter table ${table} enable row level security; create policy fixture on ${table} for all to authenticated using(true) with check(true);`)
  }
  const activity=sql('20261119000100_native_coach_activity')
  await db.exec(activity.slice(activity.indexOf('create table private.native_coach_activity_notices'),activity.indexOf('create function public.expire_native_coach_activity_device')))
  await db.exec(sql('20261101000100_native_chat_badge_counts'))
  await db.exec(sql('20261113001100_native_player_chats'))
  await db.exec(sql('20261224000500_player_youth_safety'))
  await db.exec(sql('20261224000600_native_family_access'))
  await db.exec(sql('20261224000700_native_social_permissions'))
  await post()
  await db.exec(sql('20261224000900_native_prior_chat_safety'))
  await db.exec(sql('20261227000500_private_coach_connections'))
  await db.exec(`insert into internal_notifications(recipient_profile_id,actor_user_id,conversation_id,notification_type)
   values('${player}','${coach}','${room}','message')`)
  await asMember(coach)
  await db.exec(`insert into coach_assignments(id,coach_user_id,student_link_id,status) values('practice-one','${coach}','student-one','assigned')`)
  await admin()
  await db.exec(sql('20261227000600_existing_private_coaching'))
  await db.exec(sql('20261228000600_coach_owned_roster'))
  await db.exec(sql('20261228000700_coach_private_columns'))
  await checkVisible(false)
  await db.exec(`insert into private.native_age_decisions(member,band) values('${player}','adult'),('${coach}','adult')`)
  await checkVisible(true)
  const rosterRow={id:'student-one',coach_user_id:coach,player_user_id:player,player_name:'Test player',
   identity_slug:'test',level_label:'Club',contact_preference:'in_app',setup_status:'linked',status:'active',
   notes:'Staff only',player_email:'player@example.test',player_phone:'555-0100',updated_at:new Date().toISOString()}
  const save=async(...entries:unknown[])=>(await db.query(
   'select notes,player_email,player_phone from save_owned_coach_roster($1::jsonb)',[JSON.stringify(entries)])).rows
  await asMember(coach)
  await expect(save({...rosterRow,id:'unconfirmed'})).rejects.toMatchObject({code:'42501'})
  expect(await save(rosterRow)).toEqual([{notes:'Staff only',player_email:'player@example.test',player_phone:'555-0100'}])
  await db.exec("update coach_player_links set notes='Edited' where id='student-one' returning id")
  expect(await rows('select notes from coach_owned_roster()')).toEqual([{notes:'Edited'}])
  const club = {...rosterRow,player_user_id:null,notes:'Imported',status:'needs_assignment',player_phone:'555-0123'}
  const resync=await db.query('select player_user_id,notes,player_phone,status from save_owned_coach_roster($1::jsonb,true)',[JSON.stringify([club])])
  expect(resync.rows).toEqual([{player_user_id:player,notes:'Edited',player_phone:'555-0123',status:'active'}])
  await asMember(player)
  for(const col of ['notes','player_phone','player_email']){
   await expect(rows('select '+col+' from coach_player_links')).rejects.toMatchObject({code:'42501'})
  }
  expect(await rows("select * from private.coach_roster_details('student-one')")).toEqual([])
  await expect(save(rosterRow)).rejects.toMatchObject({code:'22023'})
  await expect(save({...rosterRow,id:'a-first',player_user_id:null,coach_user_id:player},
    {...rosterRow,coach_user_id:player,player_user_id:null})).rejects.toMatchObject({code:'42501'})
  expect(await rows('select id from coach_owned_roster()')).toEqual([])
  await admin()
  await db.exec('begin')
  await asMember(coach)
  expect(await save({...rosterRow,id:'second',player_user_id:null},rosterRow)).toHaveLength(2)
  await db.exec('rollback')
  await db.exec('begin')
  await asMember(coach)
  await post()
  await db.exec("update coach_assignments set title='Returns' where id='practice-one'")
  await asMember(player)
  expect(await rows('select id from internal_messages')).toHaveLength(2)
  expect(await rows('select title from coach_assignments')).toEqual([{title:'Returns'}])
  await db.exec('rollback')
  const claimed=await rows<{notification_id:string}>(`select * from claim_native_coach_activity_push('${coach}','practice-one','assignment')`)
  expect(claimed).toHaveLength(1)
  const devices=()=>rows(`select * from native_coach_activity_push_devices('${claimed[0].notification_id}')`)
  expect(await devices()).toHaveLength(1)
  for(const member of [coach,player]){
   for(const change of [
    `delete from private.native_age_decisions where member='${member}'`,
    `update private.native_age_decisions set band='teen' where member='${member}'`,
    `update private.native_age_decisions set review_required=true where member='${member}'`,
    `insert into team_chat_blocks(owner_user_id,blocked_user_id) values('${member}','${member===coach?player:coach}')`,
    `insert into account_deletion_requests values('${member}','pending')`,
    "update coach_player_links set status='paused'",
   ]){
    await db.exec('begin;'+change)
    await checkVisible(false)
    expect(await devices()).toHaveLength(0)
    for(const write of [post,()=>db.exec("update coach_assignments set status='completed'")]){
     await db.exec('savepoint blocked')
     await expect(write()).rejects.toMatchObject({code:'42501'})
     await db.exec('rollback to blocked;release blocked')
    }
    await db.exec('rollback')
   }
  }
  await checkVisible(true)
  await asMember(player)
  await expect(rows('select * from private.native_active_coach_pairs')).rejects.toMatchObject({code:'42501'})
  await admin()
  await db.exec(`update private.native_age_decisions set band='teen' where member='${player}'`)
  // Prior safety reports stay available without reopening the conversation.
  const [{id}]=await rows<{id:string}>('select id from internal_messages')
  await db.exec('set role service_role')
  const [{safety}]=await rows<{safety:unknown}>(`select native_prior_chat_safety('${player}','read',null) as safety`)
  expect(safety).toMatchObject({code:'ok',items:[{id,canLeave:false}]})
  expect(JSON.stringify(safety)).not.toContain('Practice the return')
  expect(await rows(`select native_prior_chat_safety('${player}','report_block','${id}') as result`)).toEqual([{result:{code:'ok'}}])
  await admin()
  expect(await rows('select reason,reported_user_id from team_chat_reports')).toEqual([{reason:'youth_safety',reported_user_id:coach}])
  expect(await rows('select owner_user_id,blocked_user_id from team_chat_blocks')).toEqual([{owner_user_id:player,blocked_user_id:coach}])
  await asMember(coach)
  await db.exec(`insert into coach_player_links(id,coach_user_id,status) values('solo','${coach}','active');
   insert into coach_assignments(id,student_link_id,coach_user_id,status) values('local','solo','${coach}','draft');`)
  expect(await rows('select id from coach_assignments')).toEqual([{id:'local'}])
 }finally{await db.close()}
},60000)
