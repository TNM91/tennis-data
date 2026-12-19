import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {it,expect} from 'vitest'

it('records private attendance atomically without changing replies and rolls up only linked, marked players',async()=>{
 const db=new PGlite()
 const [owner,room,event,previous,person,other,profile]=Array.from({length:7},()=>crypto.randomUUID())
 const league='Private team '+room
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create table internal_schedule_events(id uuid primary key,created_by_user_id uuid,event_type text,metadata jsonb,status text,updated_at timestamptz,scheduled_date date,scheduled_time text);
 create table native_private_teams(room_id uuid,team_name text,flight text);
 create table captain_practice_invites(id uuid primary key,event_id uuid,created_by_user_id uuid);
 create table captain_practice_invitees(id uuid primary key,event_id uuid,invite_id uuid,profile_id uuid,response_status text default 'in');
 insert into native_private_teams values('${room}','Aces','');
 insert into internal_schedule_events select id,'${owner}','captain_practice','{"teamName":"Aces","leagueName":"${league}","flight":""}','confirmed','2026-01-01Z',day,'10:00' from (values ('${event}'::uuid,current_date),('${previous}'::uuid,current_date-1)) v(id,day);
 insert into captain_practice_invites select id,id,created_by_user_id from internal_schedule_events;
 insert into captain_practice_invitees(id,event_id,invite_id,profile_id) values
 ('${person}','${event}','${event}','${profile}'),('${other}','${previous}','${previous}','${profile}');`)
 await db.exec(readFileSync('supabase/migrations/20261218000600_private_practice_attendance.sql','utf8').replace(/^\uFEFF/,''))
 const roll=async(changes:unknown=null,id=event,who=owner)=>(await db.query<{r:unknown}>("select native_practice_roll($1,'Aces',$2,'',$3,'2026-01-01Z',$4) r",[who,league,id,changes?JSON.stringify(changes):null])).rows[0].r
 expect(await roll(null,event,profile)).toBeNull()
 expect(await roll([{id:other,expected:null,present:true}],previous)).toEqual([{id:other,present:true,marked:0,attended:0}])
 const mark={id:person,expected:null,present:false}
 expect(await roll([mark,{...mark,id:other}])).toBeNull()
 expect(await roll()).toEqual([{id:person,present:null,marked:1,attended:1}])
 expect(await roll([mark])).toEqual([{id:person,present:false,marked:1,attended:1}])
 expect(await roll([{...mark,present:true}])).toBeNull()
 expect(await roll([{...mark,present:null,expected:false}])).toEqual([{id:person,present:null,marked:1,attended:1}])
 await db.exec("update internal_schedule_events set status='cancelled' where id='"+previous+"'")
 expect(await roll(null,previous)).toBeNull()
 expect(await roll()).toEqual([{id:person,present:null,marked:0,attended:0}])
 expect((await db.query("select response_status from captain_practice_invitees where response_status='in'")).rows).toHaveLength(2)
 await db.exec('update internal_schedule_events set created_by_user_id=null')
 expect((await db.query('select * from native_practice_attendance')).rows).toHaveLength(0)
 }finally{await db.close()}
},30000)
