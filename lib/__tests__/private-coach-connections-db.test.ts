import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {expect,it} from 'vitest'

it('checks both people at preview, acceptance, account linking and reactivation without changing old records',async()=>{
 const db=new PGlite()
 const coach='00000000-0000-4000-8000-000000000001',player='00000000-0000-4000-8000-000000000002'
 const pair=[coach,player]
 const denied={code:'42501',message:'Private connection unavailable'}
 const permitted=async()=> (await db.query('select public.native_private_coaching_allowed($1,$2) ok',pair)).rows[0]
 const claim=()=>db.query("update coach_student_invites set accepted_by_user_id=$1,status='accepted' where id='invite'",[player])
 const link=()=>db.query("update coach_player_links set player_user_id=$1 where id='roster'",[player])
 try{
  await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql','utf8'))
  await db.exec(`
   create schema private;
   create function auth.uid() returns uuid language sql stable as $$
     select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
   $$;
   create table public.account_deletion_requests(account_id uuid,status text);
  `)
  const migration=(name:string)=>readFile('supabase/migrations/'+name+'.sql','utf8')
  await db.exec(await migration('20261224000600_native_family_access'))
  await db.query('insert into auth.users(id,email_confirmed_at) values($1,now()),($2,now())',pair)
  await db.query('insert into profiles(id) values($1),($2)',pair)
  await db.query("insert into coach_player_links(id,coach_user_id,player_user_id,status) values('legacy',$1,$2,'active')",pair)
  await db.exec(await migration('20261227000500_private_coach_connections'))
  expect((await db.query("select player_user_id from coach_player_links where id='legacy'")).rows).toEqual([{player_user_id:player}])
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role)
   await expect(permitted()).rejects.toMatchObject({code:'42501'})
   await db.exec('reset role')
  }
  await db.exec('set role service_role')
  expect(await permitted()).toEqual({ok:false})
  await db.exec('reset role')
  await db.query("insert into coach_player_links(id,coach_user_id,status) values('roster',$1,'active')",[coach])
  await db.query("insert into coach_student_invites(id,student_link_id,coach_user_id,status) values('invite','roster',$1,'pending')",[coach])
  await expect(claim()).rejects.toMatchObject(denied)
  await expect(link()).rejects.toMatchObject(denied)
  await expect(db.query("insert into coach_player_links(id,coach_user_id,player_user_id) values('other',$1,$2)",pair)).rejects.toMatchObject(denied)
  await db.query("insert into private.native_age_decisions(member,band) values($1,'adult')",[coach])
  expect(await permitted()).toEqual({ok:false})
  await db.query("insert into private.native_age_decisions(member,band) values($1,'adult')",[player])
  for(const member of pair){
   for(const band of ['under13','teen','unknown']){
    await db.query('update private.native_age_decisions set band=$1 where member=$2',[band,member])
    expect(await permitted()).toEqual({ok:false})
    await expect(claim()).rejects.toMatchObject(denied)
   }
   await db.query("update private.native_age_decisions set band='adult' where member=$1",[member])
   await db.query('update auth.users set email_confirmed_at=null where id=$1',[member])
   expect(await permitted()).toEqual({ok:false})
   await db.query('update auth.users set email_confirmed_at=now() where id=$1',[member])
   await db.query("insert into account_deletion_requests values($1,'pending')",[member])
   expect(await permitted()).toEqual({ok:false})
   await db.exec('delete from account_deletion_requests')
   await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',member===coach?pair:[player,coach])
   expect(await permitted()).toEqual({ok:false})
   await db.exec('delete from team_chat_blocks')
  }
  expect(await permitted()).toEqual({ok:true})
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[coach])
  await expect(claim()).rejects.toMatchObject(denied)
  await expect(link()).rejects.toMatchObject(denied)
  await db.exec("reset request.jwt.claim.sub")
  await claim()
  await db.query('update private.native_age_decisions set review_required=true where member=$1',[coach])
  await expect(link()).rejects.toMatchObject(denied)
  await db.exec('update private.native_age_decisions set review_required=false')
  await link()
  await db.exec("update private.native_age_decisions set review_required=true")
  await db.exec("update coach_player_links set status='paused' where id='roster'")
  await expect(db.exec("update coach_player_links set status='active' where id='roster'")).rejects.toMatchObject(denied)
  await db.exec("update coach_student_invites set status='revoked'")
  await db.query('delete from auth.users where id=$1',[player])
  expect((await db.query('select count(*)::int total from coach_player_links where player_user_id is not null')).rows).toEqual([{total:0}])
 }finally{await db.close()}
},30000)
