import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {expect,it} from 'vitest'

it('restricts match strengths to the current reply, owner and active adult team captains',async()=>{
 const db=new PGlite()
 const [room,revision,member,captain,child,reply,version,stop]=Array.from({length:8},()=>crypto.randomUUID())
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create schema private;
   create table internal_conversations(id uuid,status text,related_entity_type text,related_entity_id text);
   create table native_team_next_fixtures(room_id uuid, revision uuid, fixture jsonb);
   create table internal_conversation_participants(profile_id uuid, conversation_id uuid);
   create table team_profile_links(profile_user_id uuid, team_name text,league_name text,flight text,team_roles text[],team_role text,status text,source_type text,archived_at timestamptz);
   create table team_room_member_removals(profile_id uuid, conversation_id uuid);
   create table native_team_fixture_replies(room_id uuid,profile_id uuid,fixture_revision uuid,operation_id uuid,choice text,primary key(room_id,profile_id));
   create function private.native_age_matches(uid uuid,kind text) returns boolean language sql as $$
    select kind='adult' and uid<>'${child}'::uuid $$;
   insert into internal_conversations values ('${room}','open','team_room','aces__city__4 0');
   insert into native_team_next_fixtures values ('${room}','${revision}','{}');
   insert into internal_conversation_participants values ('${member}','${room}'),('${captain}','${room}'),('${child}','${room}');
   insert into team_profile_links select profile_id,'Aces','City','4.0',null,
    case when profile_id='${member}' then 'player' else 'co_captain' end,'accepted','manual_invite',null from internal_conversation_participants;
   insert into native_team_fixture_replies values ('${room}','${member}','${revision}','${reply}','in');`)
  await db.exec(await readFile('supabase/migrations/20261231000100_match_strengths.sql','utf8'))
  const call=async(user:string,manager=true,change:object|null=null,rev:string=revision)=>{
   const result=await db.query<{v:{status:number;shared:unknown[];mine:unknown}}>(
    `select public.native_match_strengths($1,$2,'Aces','City','4.0',$3,$4,$5) v`,
    [user,room,rev,manager,change?JSON.stringify(change):null])
   return result.rows[0].v
  }
  const pick={reply,id:version,skill:'net',expected:null}
  await db.exec('set role authenticated')
  await expect(call(member)).rejects.toThrow(/permission denied/)
  await db.exec('reset role;set role service_role')
  expect((await call(child)).status).toBe(403)
  expect((await call(crypto.randomUUID())).status).toBe(403)
  expect((await call(captain,false,pick)).status).toBe(409)
  expect((await call(member,false,{...pick,skill:'unknown'})).status).toBe(400)
  expect((await call(member,false,{...pick,reply:crypto.randomUUID()})).status).toBe(409)
  expect((await call(member,false,pick)).status).toBe(200)
  expect((await call(member,false,pick)).status).toBe(200)
  expect((await call(member)).mine).toEqual({reply,skill:'net',version})
  expect((await call(member)).shared).toEqual([])
  expect((await call(captain,false)).shared).toEqual([])
  expect((await call(captain,true,null,crypto.randomUUID())).status).toBe(409)
  expect((await call(captain)).shared).toEqual([{id:member,skill:'net',reply}])
  await db.exec(`reset role;insert into team_room_member_removals values ('${member}','${room}');`)
  expect((await call(captain)).shared).toEqual([])
  expect((await call(member)).status).toBe(403)
  await db.exec('delete from team_room_member_removals')
  expect((await call(member,false,{...pick,id:stop,expected:version,skill:null})).status).toBe(200)
  expect((await call(member,false,pick)).status).toBe(409)
  expect((await call(captain)).shared).toEqual([])
  expect((await call(member,false,{...pick,id:crypto.randomUUID(),expected:stop})).status).toBe(200)
  await db.exec(`update team_profile_links set team_role='player' where profile_user_id='${captain}'`)
  expect((await call(captain)).shared).toEqual([])
  await db.exec("update native_team_fixture_replies set choice='out'")
  expect((await call(member,false,pick)).status).toBe(409)
  expect((await db.query('select * from private.native_fixture_strengths')).rows).toEqual([])
 }finally{await db.close()}
},60000)
