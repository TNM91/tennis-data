import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {expect,it} from 'vitest'

it('serializes one active student, scopes access on expiry and never deletes another student',async()=>{
 const db=new PGlite()
 const me='b0000000-0000-4000-8000-000000000001'
 try{
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth; create schema private;
    create function auth.uid() returns uuid language sql as $$select '${me}'::uuid$$;
    create function private.native_age_matches(uuid,text) returns boolean language sql as $$select current_setting('test.adult')='yes'$$;
    create function public.native_adult_eligible() returns boolean language sql as $$select private.native_age_matches(auth.uid(),'adult')$$;
    create function public.native_private_coaching_allowed(uuid,uuid) returns boolean language sql as $$select true$$;
    create function public.native_store_purchase_access(uuid) returns jsonb language sql as $$select jsonb_build_object('proExpiresAt',now()+current_setting('test.plan')::interval)$$;
    create table profiles(id uuid,coach_subscription_active boolean,coach_access_expires_at timestamptz,
     captain_subscription_active boolean,captain_access_expires_at timestamptz,tiq_team_league_entry_enabled boolean,
     tiq_individual_league_creator_enabled boolean,league_access_expires_at timestamptz);
    create table coach_player_links(id text primary key,coach_user_id uuid default auth.uid(),player_user_id uuid,status text default 'active',created_at timestamptz default now());
    create table coach_assignments(coach_user_id uuid default auth.uid(),student_link_id text);
    create table coach_student_invites(coach_user_id uuid default auth.uid(),student_link_id text,status text default 'pending');
    create table private.native_coach_assessments(coach_id uuid default auth.uid(),student_link_id text);
    set test.adult='yes';set test.plan='-1 day';`)
  const sql=await readFile('supabase/migrations/20270101000200_free_coach_student.sql','utf8')
  await db.exec(sql.replace(/commit;\s*$/,'rollback;'))
  await db.exec(sql)
  const slot=async()=>(await db.query('select native_coach_slot() s')).rows[0]
  expect(await slot()).toEqual({s:{id:null,paused:false,more:false}})
  await db.exec("insert into coach_player_links(id) values ('alex')")
  await expect(db.exec("insert into coach_player_links(id) values ('pat')")).rejects.toMatchObject({code:'PT402'})
  await db.exec("set test.plan='1 day';insert into coach_player_links(id) values ('pat');set test.plan='-1 day'")
  expect(await slot()).toEqual({s:{id:'alex',paused:false,more:true}})
  for(const table of ['coach_assignments','coach_student_invites','private.native_coach_assessments']){
    await db.exec("insert into "+table+"(student_link_id) values ('alex')")
    await expect(db.exec("insert into "+table+"(student_link_id) values ('pat')")).rejects.toMatchObject({code:'PT402'})
  }
  await db.exec("update coach_player_links set status='paused' where id='alex'")
  expect(await slot()).toMatchObject({s:{id:'pat'}})
  await expect(db.exec("update coach_player_links set status='active' where id='alex'")).rejects.toMatchObject({code:'PT402'})
  await db.exec("set test.adult='no'")
  expect(await slot()).toEqual({s:null})
  expect((await db.query('select id from coach_player_links')).rows.length).toBe(2)
 }finally{await db.close()}
},30000)
