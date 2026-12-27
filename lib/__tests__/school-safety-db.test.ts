import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {expect,it} from 'vitest'

const id=(n:number)=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0')
const [staff,guardian,athlete,reviewer,other,office,link,report]=Array.from({length:8},(_,i)=>id(i+1))
async function seedSafety(db:PGlite){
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
}
it('separates private review from school access, records disclosures and paginates reports',async()=>{
 const db=new PGlite()
 try{
  await seedSafety(db)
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

it('stages historical mapping, limits coach rights, and counts only eligible independent reviewers',async()=>{
 const db=new PGlite()
 try{
  await seedSafety(db)
  const migrate=async(name:string)=>db.exec(await readFile('supabase/migrations/2026122700'+name+'.sql','utf8'))
  await migrate('1100_verified_school_ids')
  await migrate('1150_school_setup')
  type Row={revision:string;office:string;reviewer:string;label:string;rights:object;coverage:object;restricted:boolean}
  type Reply={code:string;ready:boolean;items:Row[];unassigned:number;coverage:object}
  const run=async(input:object,operator=reviewer)=>(await db.query<{v:Reply}>(
    'select public.native_school_setup($1,$2) v',[operator,JSON.stringify(input)])).rows[0].v
  const school='MO-11',label='North Ridge High',until=new Date(Date.now()+86400000*60).toISOString()
  const verified={method:'callback',confirmed:true}
  const register={action:'register',school,label,...verified}
  const catalog={action:'catalog'},program={action:'program',school},legacy={action:'legacy'}
  const read=async()=> (await run(program)).items
  const rights={coach:true,announce:false,matches:false,schedule:true}
  const appoint={action:'appoint',school,label:'Varsity',email:other+'@example.test',until,rights,...verified}
  await db.exec('set role authenticated')
  await expect(run(register)).rejects.toThrow(/permission denied/)
  await db.exec('reset role;set role service_role')
  await expect(db.exec('select * from private.school_setup_log')).rejects.toThrow(/permission denied/)
  expect((await run(register,athlete)).code).toBe('unavailable')
  expect((await run({...register,confirmed:false})).code).toBe('invalid')
  expect((await run(register)).code).toBe('ok')
  expect((await run(register)).code).toBe('conflict')
  const duplicate={...register,school:'MO-12'}
  expect((await run(duplicate)).code).toBe('same_name')
  expect((await run({...duplicate,distinctSchool:true})).code).toBe('ok')
  expect(await run({...catalog,search:'mo-12'})).toMatchObject({total:1,items:[{school:'MO-12'}]})
  expect((await run(appoint)).code).toBe('unavailable')
  const unmatched=await run(legacy)
  expect(unmatched).toMatchObject({ready:false,unassigned:1})
  const map={action:'map',school,office,revision:unmatched.items[0].revision,...verified}
  expect((await run(map,guardian)).code).toBe('unavailable')
  expect((await run(map,staff)).code).toBe('unavailable')
  expect((await run(map)).code).toBe('ok')
  expect((await run({...map,school:'MO-12'})).code).toBe('conflict')
  expect((await run(legacy)).unassigned).toBe(0)
  await db.exec('reset role')
  await migrate('1200_school_safety_escalation')
  await db.exec('set role service_role')
  expect((await run(program,guardian)).code).toBe('unavailable')
  expect((await run(program,staff)).code).toBe('unavailable')
  expect((await run(program)).coverage).toEqual({primary:0,backup:0})
  for(const who of [reviewer,athlete])expect((await run({...appoint,email:who+'@example.test'})).code).toBe('unavailable')
  expect((await run({...appoint,rights:{coach:true}})).code).toBe('invalid')
  expect((await run({...appoint,until:'2020-01-01T00:00:00Z'})).code).toBe('invalid')
  const assign={action:'assign',until,confirmed:true,method:'duty',duty:'primary'}
  expect((await run({...assign,email:reviewer+'@example.test'})).code).toBe('unavailable')
  expect((await run({...assign,email:other+'@example.test'})).code).toBe('ok')
  expect((await run(program)).coverage).toEqual({primary:1,backup:0})
  expect((await run(appoint)).code).toBe('ok')
  expect((await run(appoint)).code).toBe('conflict')
  expect((await run(program)).coverage).toEqual({primary:0,backup:0})
  const members=await read()
  const varsity=members.find(row=>row.label==='Varsity')!
  expect(varsity.rights).toEqual(rights)
  expect(JSON.stringify(members)).not.toContain(other+'@')
  const current=async()=>(await read()).find(row=>row.office===varsity.office)!
  const suspend={action:'suspend',office:varsity.office,school,revision:varsity.revision,confirmed:true}
  expect((await run(suspend,other)).code).toBe('unavailable')
  expect((await run(suspend)).code).toBe('ok')
  expect((await run(suspend)).code).toBe('conflict')
  const board=async()=>(await db.query<{v:{code:string}}>('select public.native_school_program($1,$2) v',
    [other,JSON.stringify({action:'school',scope:varsity.office,intent:'overview'})])).rows[0].v
  expect((await board()).code).toBe('unavailable')
  const change={...suspend,...verified,action:'change',until,rights:{...rights,announce:true}}
  expect((await run(change)).code).toBe('conflict')
  expect((await run({...change,revision:(await current()).revision})).code).toBe('ok')
  expect((await board()).code).toBe('ok')
  expect((await current()).rights).toEqual(change.rights)
  const duties=async()=>(await run({action:'duties'})).items[0]
  const renew={action:'renew',reviewer:other,revision:(await duties()).revision,confirmed:true,method:'duty',until,duty:'backup'}
  expect((await run(renew,other)).code).toBe('unavailable')
  expect((await run(renew)).code).toBe('ok')
  const end={action:'endDuty',reviewer:other,revision:renew.revision,confirmed:true}
  expect((await run(end)).code).toBe('conflict')
  expect((await run({...end,revision:(await duties()).revision})).code).toBe('ok')
  expect((await run({action:'duties'})).items).toHaveLength(0)
  await db.exec('reset role')
  await db.query("update public.profiles set role='player' where id=$1",[reviewer])
  expect((await run(catalog)).code).toBe('unavailable')
  const log=(await db.query('select * from private.school_setup_log')).rows
  expect(log).toHaveLength(9)
  expect(JSON.stringify(log)).not.toContain('@')
 }finally{await db.close()}
},30000)
it('enforces verified school IDs and escalates outstanding reports only to eligible independent adults',async()=>{
 const db=new PGlite()
 try{
  await seedSafety(db)
  const secondOffice=id(20),past=id(21),anotherReport=id(22)
  const migration=async(file:string)=>readFile('supabase/migrations/2026122700'+file+'.sql','utf8')
  await db.exec(await migration('1100_verified_school_ids'))
  const activate=await migration('1200_school_safety_escalation')
  await expect(db.exec(activate)).rejects.toThrow(/null/i)
  await db.exec('rollback')
  await db.exec("insert into private.verified_schools(school_id,name) values ('MO-11','North High'),('MO-22','North High')")
  await db.query("update private.native_school_offices set school_id='MO-11' where id=$1",[office])
  await db.exec(activate)
  await expect(db.query("update private.native_school_offices set school_id='MO-22' where id=$1",[office])).rejects.toThrow(/new verified office/)
  await expect(db.query("update private.native_school_offices set official=$1 where id=$2",[reviewer,office])).rejects.toThrow(/new verified office/)
  const addOffice=(code:string,owner:string,place:string,label:string)=>
   db.query("insert into private.native_school_offices(id,official,school,school_id,valid_until) values($1,$2,$3,$4,now()+interval '1 month')",[place,owner,label,code])
  await expect(addOffice('UNKNOWN',reviewer,id(31),'North')).rejects.toThrow(/foreign key/)
  await addOffice('MO-22',reviewer,secondOffice,'North')
  await addOffice('MO-11',other,past,'Totally Different Label')
  await db.query("update private.native_school_offices set valid_until=now()-interval '1 month' where id=$1",[past])
  const check=async(who:string,view='open',key:string|null=null)=>
   (await db.query<{v:{code:string;total:number;rows:Record<string,unknown>[]}}>('select public.native_school_safety($1,$2,0,$3) v',[who,view,key])).rows[0].v
  const call=async(action:string,token:string|null=null)=>
   (await db.query<{v:{code:string;token:string;delivery:string;recipient:string;uncovered:boolean}}>('select public.native_school_alerts($1,$2) v',[action,token])).rows[0].v
  expect((await check(other)).total).toBe(0)
  expect(await check(other,'contact',report)).toEqual({code:'conflict'})
  expect((await check(reviewer)).rows[0]).toMatchObject({school:'North High · MO-11',stage:'initial',alert:'uncovered'})
  await db.exec('set role authenticated')
  await expect(call('initial')).rejects.toThrow(/permission denied/)
  await db.exec('reset role;set role service_role')
  await expect(db.exec("select * from private.verified_schools")).rejects.toThrow(/permission denied/)
  await expect(db.exec('select * from private.school_safety_duty')).rejects.toThrow(/permission denied/)
  expect(await call('initial')).toEqual({code:'idle',uncovered:true})
  await db.exec('reset role')
  const duty=async(who:string,role:string)=>db.query("insert into private.school_safety_duty values($1,$2,now()+interval '1 day')",[who,role])
  await duty(other,'primary')
  await duty(staff,'backup')
  expect(await call('initial')).toEqual({code:'idle',uncovered:true})
  await duty(reviewer,'primary')
  await db.query("insert into private.school_guardian_concerns(id,family,topic) values($1,$2,'contact')",[anotherReport,link])
  const first=await call('initial')
  expect(first).toMatchObject({code:'send',recipient:reviewer+'@example.test',uncovered:false})
  expect(await call('initial')).toEqual({code:'idle',uncovered:false})
  expect(await call('accepted',id(88))).toEqual({code:'unavailable'})
  expect(await call('retry',first.token)).toEqual({code:'ok'})
  expect(await call('initial')).toEqual({code:'idle',uncovered:false})
  await db.exec("update private.school_safety_alerts set next_at=now()-interval '1 minute'")
  const retry=await call('initial')
  expect(retry.delivery).toEqual(first.delivery)
  expect(retry.token).not.toEqual(first.token)
  expect(await call('accepted',retry.token)).toEqual({code:'ok'})
  expect(await call('accepted',retry.token)).toEqual({code:'unavailable'})
  expect((await check(reviewer)).rows.map(r=>r.alert)).toEqual(['accepted','accepted'])
  expect((await check(reviewer,'review',anotherReport)).code).toBe('ok')
  await db.exec("update private.school_guardian_concerns set created_at=now()-interval '23 hours 59 minutes'")
  expect(await call('escalation')).toEqual({code:'idle',uncovered:false})
  await db.exec("update private.school_guardian_concerns set created_at=now()-interval '24 hours'")
  expect(await call('escalation')).toEqual({code:'idle',uncovered:true})
  const backup=id(33)
  await db.query("insert into auth.users values($1,'backup@example.test',now())",[backup])
  await db.query("insert into private.native_age_decisions(member,band) values($1,'adult')",[backup])
  await duty(backup,'backup')
  expect((await call('escalation')).uncovered).toBe(true)
  await db.query("insert into profiles values($1,'admin')",[backup])
  await db.query("update private.school_safety_duty set valid_until=now() where reviewer=$1",[backup])
  expect((await call('escalation')).uncovered).toBe(true)
  await db.query("update private.school_safety_duty set valid_until=now()+interval '1 day' where reviewer=$1",[backup])
  await db.query('update private.native_age_decisions set review_required=true where member=$1',[backup])
  expect((await call('escalation')).uncovered).toBe(true)
  await db.query('update private.native_age_decisions set review_required=false where member=$1',[backup])
  const urgent=await call('escalation')
  expect(urgent).toMatchObject({code:'send',recipient:'backup@example.test'})
  expect(await call('accepted',urgent.token)).toEqual({code:'ok'})
  expect(await call('escalation')).toEqual({code:'idle',uncovered:false})
  const log=(await check(reviewer,'history')).rows
  expect(log.filter(r=>r.event==='alert')).toHaveLength(2)
  expect(log.filter(r=>r.event==='escalated').map(r=>r.id)).toEqual([report])
  expect(JSON.stringify(log)).not.toContain('@')
  expect((await check(reviewer,'review',report)).code).toBe('ok')
  expect(await call('escalation')).toEqual({code:'idle',uncovered:false})
  await db.query('delete from private.native_school_families where id=$1',[link])
  expect((await db.query('select * from private.school_safety_alerts')).rows).toEqual([])
 }finally{await db.close()}
},30000)
