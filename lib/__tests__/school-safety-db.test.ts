import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {expect,it} from 'vitest'

const id=(n:number)=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0')
const [staff,guardian,athlete,reviewer,other,office,link,report]=Array.from({length:8},(_,i)=>id(i+1))
it('separates private review from school access, records disclosures and paginates reports',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create schema private; create schema auth; create role anon; create role authenticated; create role service_role;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
   create table public.profiles(id uuid primary key, role text);
   create table public.account_deletion_requests(account_id uuid,status text);`)
  for(const file of ['24000600_native_family_access','24001000_native_school_dashboard','24001100_native_school_practices',
   '24001200_native_school_match_day','27000800_supervised_school_drills','27000900_school_guardian_activity','27001000_school_safety_dashboard'])
   await db.exec(await readFile('supabase/migrations/202612'+file+'.sql','utf8'))
  for(const member of [staff,guardian,athlete,reviewer,other]){
   await db.query('insert into auth.users values($1,$2,now())',[member,member+'@example.test'])
   await db.query("insert into profiles values($1,'admin')",[member])
   await db.query('insert into private.native_age_decisions(member,band) values($1,$2)',[member,member===athlete?'teen':'adult'])
  }
  await db.query("insert into private.native_school_offices(id,official,school,valid_until) values($1,$2,'North',now()+interval '6 months')",[office,staff])
  await db.query('insert into private.native_school_families(id,office,athlete,guardian,athlete_at,guardian_at) values($1,$2,$3,$4,now(),now())',[link,office,athlete,guardian])
  await db.query("insert into private.school_guardian_concerns(id,family,topic) values($1,$2,'link')",[report,link])
  type Result={code:string;total:number;rows:Record<string,unknown>[]}
  const run=async(who:string,view:string,caseId:string|null=null,offset=0)=>
    (await db.query<{v:Result}>('select public.native_school_safety($1,$2,$3,$4) v',[who,view,offset,caseId])).rows[0].v
  await db.exec('set role authenticated')
  await expect(run(reviewer,'open')).rejects.toThrow(/permission denied/)
  await db.exec('reset role;set role service_role')
  await expect(db.query('select public.native_school_concerns($1,null)',[reviewer])).rejects.toThrow(/permission denied/)
  await expect(db.query('select * from private.school_concern_disclosures')).rejects.toThrow(/permission denied/)
  const denied={code:'unavailable'},stale={code:'conflict'}
  expect(await run(athlete,'open')).toEqual(denied)
  expect(await run(reviewer,'links',null,7)).toEqual(denied)
  for(const member of [guardian,staff]){
   for(const view of ['open','history','links'])expect(await run(member,view)).toEqual({code:'ok',total:0,rows:[]})
   for(const action of ['contact','review'])expect(await run(member,action,report)).toEqual(stale)
  }
  const open=await run(reviewer,'open')
  expect(open.rows).toEqual([{id:report,topic:'link',school:'North',created_at:expect.any(String)}])
  expect(await run(reviewer,'links')).toEqual({code:'ok',total:0,rows:[]}) // all optional sharing is off
  expect(await run(reviewer,'contact',report)).toEqual({code:'ok',email:guardian+'@example.test'})
  await db.exec('reset role')
  await db.query('update private.native_age_decisions set review_required=true where member in ($1,$2)',[guardian,other])
  expect(await run(other,'review',report)).toEqual(denied)
  expect((await run(reviewer,'links')).rows).toEqual([{school:'North',paused:1,expired:0,athlete:0,guardian:0}])
  await db.query('update private.native_school_families set ended_at=now() where id=$1',[link])
  expect(await run(guardian,'open')).toEqual(denied)
  await db.query('update private.native_age_decisions set review_required=false where member=$1',[guardian])
  expect((await run(guardian,'open')).rows).toEqual([])
  expect(await run(reviewer,'review',report)).toEqual({code:'ok'})
  expect(await run(reviewer,'contact',report)).toEqual(stale)
  expect(await run(reviewer,'review',report)).toEqual(stale)
  const history=await run(reviewer,'history')
  expect(history.rows.map(r=>r.event)).toEqual(['reviewed','contact','received'])
  expect(history.rows.map(r=>r.mine)).toEqual([true,true,false])
  for(const secret of [guardian,athlete,reviewer,'@example.test'])expect(JSON.stringify(history)).not.toContain(secret)
  expect((await run(staff,'history')).total).toBe(0)
  await db.query("update public.profiles set role='player' where id=$1",[reviewer])
  expect(await run(reviewer,'history')).toEqual(denied)
  await db.query("update public.profiles set role='admin' where id=$1",[reviewer])
  await db.query("insert into private.native_school_offices(official,school,valid_until) values($1,' NORTH ',now()+interval '1 month')",[reviewer])
  expect((await run(reviewer,'history')).total).toBe(0)
  await db.query('delete from private.native_school_offices where official=$1',[reviewer])
  await db.query('delete from private.native_school_families where id=$1',[link])
  expect((await run(reviewer,'history')).total).toBe(0)
  expect((await db.query('select * from private.school_concern_disclosures')).rows).toHaveLength(0)
  await db.query('insert into private.native_school_families(id,office,athlete,guardian) values($1,$2,$3,$4)',[link,office,athlete,guardian])
  expect((await run(reviewer,'links')).rows[0]).toMatchObject({athlete:1,guardian:0})
  await db.query('update private.native_school_families set athlete_at=now() where id=$1',[link])
  expect((await run(reviewer,'links')).rows[0]).toMatchObject({athlete:0,guardian:1})
  await db.query("update private.native_school_families set requested_at=now()-interval '9 days' where id=$1",[link])
  expect((await run(reviewer,'links')).rows[0]).toMatchObject({guardian:0,expired:1})
  await db.query("update private.native_school_families set requested_at=now()-interval '22 days' where id=$1",[link])
  expect((await run(reviewer,'links')).total).toBe(0)
  await db.query(`with former as (
   insert into private.native_school_families(office,athlete,guardian,ended_at)
   select $1,$2,$3,now() from generate_series(1,21) returning id)
   insert into private.school_guardian_concerns(family,topic) select id,'conduct' from former`,[office,athlete,guardian])
  const first=await run(reviewer,'open'),last=await run(reviewer,'open',null,20)
  expect(first.total).toBe(21)
  expect(first.rows).toHaveLength(20)
  expect(last.rows).toHaveLength(1)
  expect(new Set([...first.rows,...last.rows].map(r=>r.id)).size).toBe(21)
 }finally{await db.close()}
},30000)
