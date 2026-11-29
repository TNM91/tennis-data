import {it,expect} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
it('uses the existing owner-only notebook key for one receipt and cascades account erasure',async()=>{
 const db=new PGlite(),a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222'
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select current_setting('test.owner',true)::uuid$$;grant usage on schema auth,public to authenticated;insert into auth.users values('${a}'),('${b}');`)
  await db.exec(await readFile(new URL('../../supabase/migrations/20261009000100_create_my_lab_goals.sql',import.meta.url),'utf8'))
  await db.exec(`set role authenticated;select set_config('test.owner','${a}',false);`)
  const insert="insert into my_lab_goals(user_id,player_id,goal_id,payload,edited_at) values($1,'practice-completion:v1','one',$2,now()) on conflict(user_id,player_id,goal_id) do nothing"
  await db.query(insert,[a,JSON.stringify({sessionId:'first'})]);await db.query(insert,[a,JSON.stringify({sessionId:'second'})])
  expect((await db.query<{payload:unknown}>('select payload from my_lab_goals')).rows).toEqual([{payload:{sessionId:'first'}}])
  await expect(db.query(insert,[b,JSON.stringify({sessionId:'foreign'})])).rejects.toThrow(/row-level security/)
  await db.exec(`select set_config('test.owner','${b}',false)`);expect((await db.query('select * from my_lab_goals')).rows).toEqual([])
  await db.exec(`reset role;delete from auth.users where id='${a}'`);expect((await db.query('select * from my_lab_goals')).rows).toEqual([])
 }finally{await db.close()}
})
