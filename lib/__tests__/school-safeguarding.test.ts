import {PGlite} from '@electric-sql/pglite'
import type {SupabaseClient} from '@supabase/supabase-js'
import {readFile} from 'node:fs/promises'
import {afterEach,expect,it,vi} from 'vitest'
import * as family from '../../app/api/mobile/family/route'
import * as deviceAlerts from '../../app/api/mobile/family/alerts/route'
import {createHash} from 'node:crypto'
import {after} from 'next/server'
import * as setup from '../../app/api/admin/schools/route'
import * as safety from '../../app/api/admin/team-chat/schools/route'
import {runSchoolAlerts} from '../school-safety-alerts'
import {schoolMigrations as migrations} from './fixtures/school-migrations'

// Only the sign-in boundary, Supabase transport and email provider are simulated.
// Each request runs the real route, response projection and SQL as service_role.
const auth=vi.hoisted(()=>({account:vi.fn(),admin:vi.fn(),rpc:vi.fn()}))
vi.mock('next/server',async actual=>({...await actual<object>(),after:vi.fn()}))
vi.mock('../mobile-account-auth',async actual=>({...await actual<object>(),
 verifiedAccount:auth.account,accountClient:()=>({rpc:auth.rpc})}))
vi.mock('../admin-api-auth',()=>({getAdminApiAuth:auth.admin}))
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks()})

const id=(n:number)=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0')
const [operator,coach,athlete,guardian,second,primary,backup,other,child]=Array.from({length:9},(_,i)=>id(i+1))
const email=(member:string)=>'player'+Number(member.slice(-3))+'@example.test'
const admins=[operator,primary,backup]
const school='MO-654'
const checked={method:'callback',confirmed:true}
const until=new Date(Date.now()+90*86400000).toISOString()
const rights={schedule:true,coach:true,announce:false,matches:false}
const program={action:'program',school,offset:0}

async function prepare(db:PGlite){
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture')
 vi.stubEnv('SCHOOL_SAFETY_ALERTS_ENABLED','false')
 await db.exec(`create schema private; create schema auth; create role anon; create role authenticated; create role service_role;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
   create table public.profiles(id uuid primary key, role text);
   create table public.team_chat_blocks(owner_user_id uuid,blocked_user_id uuid);
   create table public.coach_player_links(id text primary key,coach_user_id uuid,player_user_id uuid,status text);
   create table public.coach_student_invites(id text primary key,student_link_id text,coach_user_id uuid,accepted_by_user_id uuid,status text);
   create table public.account_deletion_requests(account_id uuid,status text);`)
 for(const file of migrations)await db.exec(await readFile('supabase/migrations/202612'+file+'.sql','utf8'))
 const users=[operator,coach,athlete,guardian,second,primary,backup,other,child]
 for(const member of users){
  await db.query('insert into auth.users values($1,$2,now())',[member,email(member)])
  await db.query('insert into public.profiles values($1,$2)',[member,admins.includes(member)?'admin':'player'])
 }
 await db.exec('set role service_role')
 const actor=(request:Request)=>users.find(person=>request.headers.get('authorization')==='Bearer '+person)
 auth.account.mockImplementation((request:Request)=>actor(request)?{user:{id:actor(request)}}:null)
 auth.admin.mockImplementation((request:Request)=>{
  const userId=actor(request)
  return userId&&admins.includes(userId)?{ok:true,userId,service:{rpc:auth.rpc}}:{ok:false,response:{status:403}}
 })
 const queries:Record<string,string>={
  native_family_access:'p_owner,p_action,p_input',native_school_setup:'p_operator,p_input',
  native_school_safety:'p_reviewer,p_view,p_offset,p_report',native_school_alerts:'p_action,p_token',
  native_school_program:'p_owner,p_input',native_school_lineup:'p_owner,p_input',
  native_guardian_activity:'p_owner,p_input',native_school_drills:'p_owner,p_input',
  native_lesson_setup:'p_operator,p_input',native_family_center:'p_owner,p_input',
  native_guardian_cancellation:'p_owner,p_input',
  native_guardian_device:'p_owner,p_installation,p_secret_hash,p_action,p_target',
  guardian_alert_controls:'p_owner,p_installation,p_secret_hash,p_action,p_target,p_choices',
 }
 auth.rpc.mockImplementation((name:string,params:Record<string,unknown>)=>{
  if(!Object.hasOwn(queries,name))throw Error('Unexpected RPC')
  const keys=queries[name].split(',')
  const args=keys.map(k=>k==='p_input'||k==='p_choices'&&params[k]?JSON.stringify(params[k]):params[k])
  const data=db.query<{data:unknown}>(`select public.${name}(${keys.map((_,i)=>'$'+(i+1))}) as data`,args)
    .then(r=>r.rows[0])
  return Object.assign(data,{retry:()=>data,abortSignal:()=>data})
 })
 for(const person of users){
  const band=person===athlete?'teen':person===child?'under13':'adult'
  expect((await account(person,{action:'declare',band})).band).toBe(band)
 }
 await admin({action:'register',school,label:'North Ridge High',...checked,distinctSchool:false})
 await admin({action:'appoint',school,label:'Spring varsity',email:email(coach),until,rights,...checked})
 for(const reviewer of [primary,backup]){
  await admin({action:'assign',email:email(reviewer),duty:reviewer===primary?'primary':'backup',method:'duty',confirmed:true,until})
 }
 const {page}=await admin(program)
 expect(page.coverage).toEqual({primary:1,backup:1})
 return page.items[0] as {office:string;revision:string}
}

type Handler=(request:Request)=>Promise<Response>
async function call(handler:Handler,path:string,person:string,body?:object,status=200){
 const response=await handler(new Request('https://tennis.invalid/api/'+path,{
  method:body?'POST':'GET',headers:{Authorization:'Bearer '+person,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined,
 }))
 expect(response.headers.get('cache-control')).toMatch(/private.*no-store/)
 const result=await response.json()
 expect(response.status,path+' '+JSON.stringify(body)).toBe(status)
 expect(result.ok).toBe(status===200)
 return result
}
const account=(who:string,body?:object,status?:number)=>call(body?family.POST:family.GET,'mobile/family',who,body,status)
const board=async(who:string,scope:string,values:object={},status?:number)=>
 (await account(who,{action:'school',scope,intent:'overview',...values},status)).board
const admin=(body:object,status?:number,who=operator)=>call(setup.POST,'admin/schools',who,body,status)
const review=(who:string,body?:object,status?:number,view='open')=>call(body?safety.POST:safety.GET,
 'admin/team-chat/schools'+(body?'':'?view='+view),who,body,status)

// Move only fixture dates. All changes to school access, consent, records and cases use API requests.
async function advance(db:PGlite,clock:'practice'|'report'){
 await db.exec('reset role')
 try{
  await db.exec(clock==='practice'?
   "update private.native_school_updates set starts=now()-interval '40 minutes' where topic='practice'":
   "update private.school_guardian_concerns set created_at=now()-interval '25 hours'")
  if(clock==='practice')await db.exec("update private.native_school_families set requested_at=now()-interval '2 hours',athlete_at=now()-interval '90 minutes',guardian_at=now()-interval '1 hour' where guardian_at is not null")
 }finally{await db.exec('set role service_role')}
}

const lesson=()=>({action:'lesson',school:'IC-TOPSPIN',label:'Topspin Tennis',email:email(coach),guardian:email(guardian),
 athlete:email(athlete),method:'verifiedRecords',ages:true,relationship:true,confirmed:true,until})
const center={intent:'center'}

it('limits phone alerts to current guardian devices, deduplicates changes and revokes old routes',async()=>{
 const db=new PGlite()
 try{
  await prepare(db)
  const secret='a'.repeat(64),installationId=id(201)
  await db.exec(`reset role;create table private.native_hit_push_devices(
    installation_id uuid primary key,secret_hash text,profile_id uuid,device_token text,
    enabled boolean default true,updated_at timestamptz default now(),expires_at timestamptz default now()+interval '1 day');`)
  await db.exec(await readFile('supabase/migrations/20261228000100_guardian_device_alerts.sql','utf8'))
  await db.exec(await readFile('supabase/migrations/20261228000200_guardian_alert_controls.sql','utf8'))
  await db.query('insert into private.native_hit_push_devices(installation_id,secret_hash,profile_id,device_token) values($1,$2,$3,$4)',
   [installationId,createHash('sha256').update(secret).digest('hex'),guardian,'b'.repeat(64)])
  expect((await db.query(`select has_function_privilege('authenticated','public.claim_guardian_alert(uuid,jsonb)','execute') allowed`)).rows).toEqual([{allowed:false}])
  await db.exec('set role service_role')
  await admin(lesson())
  const link=(await account(athlete)).links.find((l:{lesson:boolean})=>l.lesson).id
  const prefs=(action:string,target=link,status=200,who=guardian,extra={})=>call(deviceAlerts.POST,'mobile/family/alerts',who,
   {action,target,installationId,secret,...extra},status)
  await prefs('enable',link,403)
  await account(athlete,{action:'approve',id:link})
  await account(guardian,{action:'approve',id:link})
  const office=(await account(coach)).offices.find((o:{lesson:boolean})=>o.lesson).id
  await prefs('enable',link,403,athlete)
  await prefs('enable',link,403,guardian,{secret:'d'.repeat(64)})
  await prefs('enable',link,400,guardian,{recipient:guardian})
  expect((await prefs('read')).enabled).toBe(false)
  const claim=async(event:object,actor=coach)=>(await db.query<{routing:string;profile_id:string}>(
   'select * from public.claim_guardian_alert($1,$2)',[actor,JSON.stringify({scope:office,...event})])).rows
  const publish=(n:number)=>({intent:'publish',topic:'practice',request:id(n),starts:new Date(Date.now()+n*3600000).toISOString()})
  const first=publish(41)
  expect(after).not.toHaveBeenCalled()
  await board(guardian,link,first,403)
  expect(after).not.toHaveBeenCalled()
  await board(coach,office,first)
  expect(after).toHaveBeenCalledTimes(1)
  expect(await claim(first)).toEqual([])
  expect((await prefs('enable')).enabled).toBe(true)
  const settings={schedule:false,news:true,coaching:true,quiet:false,start:1260,end:420,zone:'America/Chicago'}
  await prefs('save',link,400,guardian,{choices:{...settings,zone:'invalid'}})
  await prefs('settings',link,403,other)
  expect((await prefs('save',link,200,guardian,{choices:settings})).choices).toEqual(settings)
  const silent=publish(40)
  await board(coach,office,silent)
  expect(await claim(silent)).toEqual([])
  expect((await prefs('settings')).choices).toEqual(settings)
  await prefs('save',link,200,guardian,{choices:{...settings,schedule:true}})
  const event=publish(42)
  const post=(await board(coach,office,event)).posts.find((p:{starts:string})=>Date.parse(p.starts)===Date.parse(event.starts)).id
  expect(await claim(event,other)).toEqual([])
  const rows=await claim(event)
  expect(rows).toMatchObject([{profile_id:guardian}])
  const key=rows[0].routing
  const selfTest=()=>db.query<{code:string}>("select public.guardian_alert_controls($1,$2,$3,'test',$4,null)->>'code' as code",
   [guardian,installationId,createHash('sha256').update(secret).digest('hex'),link])
  expect((await selfTest()).rows[0].code).toBe('ok')
  expect((await selfTest()).rows[0].code).toBe('limited')
  expect(await claim({...event,retryRoutes:[key]})).toMatchObject([{routing:key}])
  expect(await claim({...event,retryRoutes:[id(671)]})).toEqual([])
  const utc=new Date()
  const minute=utc.getUTCHours()*60+utc.getUTCMinutes()
  await prefs('save',link,200,guardian,{choices:{...settings,schedule:true,quiet:true,zone:'UTC',start:(minute+1410)%1440,end:(minute+30)%1440}})
  expect(await claim({...event,retryRoutes:[key]})).toEqual([])
  await prefs('save',link,200,guardian,{choices:{...settings,schedule:true}})
  expect(key).not.toBe(link)
  expect(await claim(event)).toEqual([])
  expect(await prefs('open',key)).toEqual({ok:true,enabled:true,scope:link,owner:guardian})
  await prefs('open',key,403,second)
  await prefs('open',link,403)
  const cancel={intent:'withdraw',post}
  await board(coach,office,cancel)
  expect(await claim(cancel)).toMatchObject([{routing:key}])
  expect(await claim(cancel)).toEqual([])
  await prefs('disable')
  await prefs('open',key,403)
  await prefs('enable')
  await prefs('open',key,403)
  const practice=(await board(coach,office,publish(43))).posts.find((p:{id:string})=>p.id!==post).id
  await board(guardian,link,{intent:'sharing',enabled:true})
  await advance(db,'practice')
  const handle=(await board(coach,office,{intent:'practice',post:practice})).coaching.detail.members[0].handle
  const record={intent:'record',post:practice,handle,revision:0,attendance:'present',medal:'effort',cue:'recover',drill:'wall-rally-rhythm'}
  await board(coach,office,record)
  expect(await claim({...record,handle:other})).toEqual([])
  expect(await claim({...record,revision:1})).toEqual([])
  const feedback=await claim(record)
  expect(feedback).toMatchObject([{profile_id:guardian}])
  const count=vi.mocked(after).mock.calls.length
  await board(guardian,link,{intent:'guardianDecision',enabled:true,post:practice,revision:1})
  await board(athlete,link,{intent:'drillReport',report:'help',post:practice,revision:2})
  expect(after).toHaveBeenCalledTimes(count)
  const reply={intent:'drillReply',response:'demo',post:practice,handle,revision:3}
  await board(coach,office,reply)
  expect(await claim(reply)).toMatchObject([{profile_id:guardian}])
  await db.exec('reset role;update private.native_hit_push_devices set enabled=false;update private.native_hit_push_devices set enabled=true;set role service_role')
  expect((await prefs('read')).enabled).toBe(false)
  await prefs('open',feedback[0].routing,403)
  await prefs('enable')
  await db.exec(`reset role;update private.native_hit_push_devices set profile_id='${other}';
    update private.native_hit_push_devices set profile_id='${guardian}';set role service_role`)
  expect((await prefs('read')).enabled).toBe(false)
  await prefs('enable')
  const last=publish(45)
  await board(coach,office,last)
  await account(guardian,{action:'end',id:link})
  expect(await claim(last)).toEqual([])
  await prefs('enable',link,403)
 }finally{await db.close()}
},60000)

it('requires separate age and family checks and limits independent practice to one family',async()=>{
 const db=new PGlite()
 try{
  await prepare(db)
  await admin(lesson(),403,coach)
  await admin({...lesson(),ages:false},400)
  await admin({...lesson(),relationship:false},400)
  await admin({...lesson(),athlete:email(child)},403)
  await admin({...lesson(),guardian:email(operator)},403)
  await admin({...lesson(),guardian:email(backup)},403)
  await admin({...lesson(),guardian:email(athlete)},400)
  await admin(lesson())
  await admin(lesson(),403)
  const catalog=await admin({action:'catalog',offset:0,search:'IC-TOPSPIN'})
  expect(catalog.page.items[0].instructor).toBe(true)
  await admin({action:'appoint',school:'IC-TOPSPIN',label:'Another coach',email:email(other),until,rights,...checked},403)
  const pending=(await account(athlete)).links.find((l:{lesson:boolean})=>l.lesson)
  expect(pending).toMatchObject({role:'athlete',status:'athlete',feedback:0})
  const link=pending.id
  expect((await account(coach)).offices).toHaveLength(1)
  await account(guardian,{action:'approve',id:link},403)
  await account(athlete,{action:'approve',id:link})
  await board(athlete,link,center,403)
  await account(guardian,{action:'approve',id:link})
  const office=(await account(coach)).offices.find((o:{lesson:boolean})=>o.lesson).id
  const details=await board(coach,office,center)
  expect(details).toMatchObject({role:'staff',students:1,guardians:1,announce:false,center:{lesson:true}})
  await board(other,link,center,403)
  await account(coach,{action:'request',office,checked:true,athlete:email(athlete),guardian:email(second)},403)
  await board(coach,office,{intent:'openQuestion',topic:'focus'},403)
  expect((await db.query('select public.native_private_coaching_allowed($1,$2) ok',[coach,athlete])).rows).toEqual([{ok:false}])
  const posted=await board(coach,office,{intent:'publish',topic:'practice',request:id(40),starts:new Date(Date.now()+86400000).toISOString()})
  const post=posted.posts[0].id
  await board(guardian,link,{intent:'sharing',enabled:true})
  await advance(db,'practice')
  const practice={intent:'practice',post}
  const handle=(await board(coach,office,practice)).coaching.detail.members[0].handle
  const record={intent:'record',post,handle,revision:0,attendance:'present',medal:'effort',cue:'recover',drill:'wall-rally-rhythm'}
  await board(coach,office,record)
  const read={intent:'feedbackSeen',post,revision:1}
  expect((await account(guardian)).links[0].feedback).toBe(1)
  expect((await board(guardian,link,center)).center.feedback).toMatchObject([{post,revision:1,reply:false}])
  expect((await board(athlete,link,center)).center.feedback).toEqual([])
  await board(athlete,link,read,403)
  await board(guardian,link,{...read,revision:99},409)
  expect((await board(guardian,link,read)).center.feedback).toEqual([])
  await board(guardian,link,{intent:'guardianDecision',enabled:true,post,revision:1})
  await board(athlete,link,{intent:'drillReport',report:'help',post,revision:2})
  expect((await account(guardian)).links[0].feedback).toBe(0)
  await board(coach,office,{intent:'drillReply',response:'demo',post,handle,revision:3})
  expect((await board(guardian,link,center)).center.feedback).toMatchObject([{post,revision:2,reply:true}])
  await board(guardian,link,read,409)
  await board(guardian,link,{intent:'sharing',enabled:false})
  expect((await account(guardian)).links[0].feedback).toBe(0)
  await account(guardian,{action:'end',id:link})
  await board(guardian,link,center,403)
  await board(coach,office,center,403)
  await board(coach,office,practice,403)
 }finally{await db.close()}
},60000)

it('closes expired instructor access and requires fresh approvals for a new term',async()=>{
 const db=new PGlite()
 try{
  await prepare(db)
  await admin({...lesson(),until:new Date(Date.now()+181*86400000).toISOString()},400)
  await admin(lesson())
  const link=(await account(athlete)).links[0].id
  await account(athlete,{action:'approve',id:link})
  await account(guardian,{action:'approve',id:link})
  const office=(await account(coach)).offices.find((o:{lesson:boolean})=>o.lesson).id
  await db.exec('reset role')
  await db.query("update private.native_school_offices set valid_until=now()-interval '1 minute' where id=$1",[office])
  await db.exec('set role service_role')
  await board(athlete,link,center,403)
  await board(guardian,link,center,403)
  await board(coach,office,center,403)
  await admin(lesson())
  const next=(await account(athlete)).links.find((l:{id:string})=>l.id!==link)
  expect(next).toMatchObject({status:'athlete',lesson:true})
  await board(guardian,next.id,center,403)
  expect((await account(coach)).offices.some((o:{lesson:boolean})=>o.lesson)).toBe(false)
 }finally{await db.close()}
},60000)

it('suspends a blocked lesson without restoring access on unblock or affecting the school',async()=>{
 const db=new PGlite()
 try{
  const schoolTeam=await prepare(db)
  await admin(lesson())
  const link=(await account(athlete)).links[0].id
  await account(athlete,{action:'approve',id:link})
  await account(guardian,{action:'approve',id:link})
  const office=(await account(coach)).offices.find((o:{lesson:boolean})=>o.lesson).id
  await db.exec('reset role')
  await db.query('insert into public.team_chat_blocks values($1,$2)',[guardian,coach])
  await db.exec('set role service_role')
  await board(guardian,link,center,403)
  await board(coach,office,center,403)
  await admin(lesson(),403)
  await db.exec('reset role;delete from public.team_chat_blocks;set role service_role')
  await board(coach,office,center,403)
  expect((await board(coach,schoolTeam.office,center)).center.lesson).toBe(false)
 }finally{await db.close()}
},60000)

it('collects one structured team vote per family only after all guardians allow athlete replies',async()=>{
 const db=new PGlite()
 try{
  const {office,revision}=await prepare(db)
  await board(coach,office,{intent:'openQuestion',topic:'demo'},403)
  await admin({action:'change',office,revision,school,until,rights:{...rights,announce:true},...checked})
  for(const parent of [guardian,second]){
   const request={action:'request',office,checked:true,guardian:email(parent),athlete:email(athlete)}
   await account(coach,request)
   const id=(await account(athlete)).links.find((l:{status:string})=>l.status==='athlete').id
   await account(athlete,{action:'approve',id})
   await account(parent,{action:'approve',id})
  }
  const link=(await account(guardian)).links[0].id
  const link2=(await account(second)).links[0].id
  const publish={intent:'openQuestion',topic:'demo'}
  await board(coach,office,{...publish,text:'call me'},400)
  const {ticket}=(await board(coach,office,publish)).center.question
  await board(coach,office,publish,409)
  const submit={intent:'teamAnswer',ticket,choice:'serve'}
  const allow={intent:'teamPermission',enabled:true}
  await board(athlete,link,allow,403)
  await board(guardian,link,allow)
  await board(athlete,link,submit,403)
  await board(second,link2,allow)
  await board(athlete,link,{...submit,choice:'hello'},400)
  await board(athlete,link,submit)
  await board(guardian,link,submit,409)
  expect((await board(second,link2,center)).center.question).toMatchObject({choice:'serve',counts:null})
  expect((await board(coach,office,center)).center.question).toMatchObject({counts:{serve:1,return:0,net:0},choice:null})
  await board(second,link2,{...allow,enabled:false})
  expect((await board(coach,office,center)).center.question.counts.serve).toBe(0)
  await board(guardian,link,{...submit,choice:'return'})
  await board(coach,office,{intent:'closeQuestion',ticket})
  await board(coach,office,publish)
  await board(guardian,link,submit,409)
  await board(other,link,center,403)
 }finally{await db.close()}
},60000)

it('scopes supervised schedule alerts and cancellation receipts to active guardians',async()=>{
 const db=new PGlite()
 try{
  const {office}=await prepare(db)
  const ids:string[]=[]
  for(const person of [guardian,second]){
   const link=(await account(coach,{action:'request',office,checked:true,athlete:email(athlete),guardian:email(person)}))
    .links.find((row:{id:string})=>!ids.includes(row.id))
   expect(link.officeId).toBe(office)
   ids.push(link.id)
   await account(athlete,{action:'approve',id:link.id})
   expect((await account(person)).links[0].calendarCount).toBeUndefined()
   await account(person,{action:'approve',id:link.id})
  }
  const [a,b]=ids
  const count=async(who:string)=>(await account(who)).links[0].calendarCount
  const future=await board(coach,office,{intent:'publish',topic:'practice',request:id(37),starts:new Date(Date.now()+86400000).toISOString()})
  const post=future.posts[0].id
  const receipt={intent:'cancelSeen',post}
  expect(await count(guardian)).toBe(1)
  expect(await count(athlete)).toBeUndefined()
  expect(await count(coach)).toBeUndefined()
  await board(guardian,a,receipt,403)
  await board(guardian,a,{intent:'reply',post,answer:'going',revision:0})
  expect(await count(second)).toBe(0)
  await board(coach,office,{intent:'withdraw',post})
  expect(await count(guardian)).toBe(1)
  for(const caller of [coach,athlete,other,second])await board(caller,a,receipt,403)
  await board(guardian,a,{...receipt,actor:other},400)
  await board(guardian,a,{...receipt,post:id(98)},403)
  for(let i=0;i<2;i++)expect((await board(guardian,a,receipt)).posts[0].seen).toBe(true)
  expect(await count(guardian)).toBe(0)
  expect(await count(second)).toBe(1)
  await account(second,{action:'end',id:b})
  await board(second,b,receipt,403)
 }finally{await db.close()}
},60000)

it('keeps a teen’s coaching supervised from school appointment through private review and revocation',async()=>{
 const db=new PGlite()
 try{
  const {office,revision}=await prepare(db)
  const request={action:'request',office,checked:true,athlete:email(athlete),guardian:email(guardian)}
  await account(athlete,{action:'declare',band:'adult'},403)
  await account(coach,{...request,athlete:email(child)},403)
  await account(other,request,403)
  await admin(program,403,coach)
  const link=(await account(coach,request)).links[0].id
  expect((await account(guardian)).links).toEqual([])
  await account(guardian,{action:'approve',id:link},403)
  await account(athlete,{action:'approve',id:link})
  await board(athlete,link,{},403)
  await account(guardian,{action:'approve',id:link})
  const secondLink=(await account(coach,{...request,guardian:email(second)})).links
    .find((row:{id:string})=>row.id!==link).id
  for(const who of [athlete,second])await account(who,{action:'approve',id:secondLink})
  await board(other,link,{},403)
  await board(guardian,secondLink,{},403)
  await board(coach,office,{intent:'publish',topic:'weather',request:id(35)},403)
  const scheduled=await board(coach,office,{intent:'publish',topic:'practice',request:id(36),
   starts:new Date(Date.now()+86400000).toISOString()})
  const post=scheduled.posts[0].id
  const sharing={intent:'sharing',enabled:true}
  expect((await board(guardian,link,sharing)).coaching.shared).toBe(false)
  expect((await board(second,secondLink,sharing)).coaching.shared).toBe(true)
  await advance(db,'practice')
  const practice={intent:'practice',post}
  const handle=(await board(coach,office,practice)).coaching.detail.members[0].handle
  const record={intent:'record',post,handle,revision:0,attendance:'present',medal:'effort',cue:'recover',drill:'wall-rally-rhythm'}
  await board(coach,office,record)
  const consent={intent:'guardianDecision',enabled:true,post,revision:1}
  await board(guardian,link,consent)
  const help={intent:'drillReport',post,report:'help',revision:2}
  await board(athlete,link,help,403)
  await board(second,secondLink,consent,409)
  await board(second,secondLink,{...consent,revision:2})
  await board(athlete,link,{...help,revision:3})
  // Both guardians approved this athlete's record sharing and check-in.
  // Exercise private invite and roster writes against those same accounts.
  const permitted=async(player:string)=>(await db.query(
   'select public.native_private_coaching_allowed($1,$2) ok',[coach,player])).rows[0]
  expect(await permitted(other)).toEqual({ok:true})
  expect(await permitted(athlete)).toEqual({ok:false})
  await db.exec('reset role')
  try{
   await db.query("insert into coach_player_links values ('school',$1,null,'active')",[coach])
   await db.query("insert into coach_student_invites values ('inv','school',$1,null,'pending')",[coach])
   const denied={code:'42501',message:'Private connection unavailable'}
   await expect(db.query("update coach_student_invites set accepted_by_user_id=$1,status='accepted' where id='inv'",[athlete])).rejects.toMatchObject(denied)
   await expect(db.query("update coach_player_links set player_user_id=$1 where id='school'",[athlete])).rejects.toMatchObject(denied)
  }finally{await db.exec('set role service_role')}
  const reply={intent:'drillReply',post,handle,response:'demo',revision:4}
  await board(coach,office,{...reply,message:'free text'},400)
  await board(coach,office,{...reply,response:'credit'},403)
  await board(coach,office,reply)
  for(const [person,scope] of [[guardian,link],[second,secondLink],[athlete,link]]){
   const result=await board(person,scope,practice)
   expect(result.coaching.detail.members).toMatchObject([{hint:null,handle:null,followUp:{report:'help',response:'demo'}}])
   expect(JSON.stringify(result)).not.toContain('@example.test')
  }
  await board(second,secondLink,{...consent,revision:5,enabled:false})
  expect(await permitted(athlete)).toEqual({ok:false})
  for(const [person,scope] of [[coach,office],[guardian,link],[athlete,link]]){
   const current=(await board(person,scope,practice)).coaching.detail.members[0]
   expect(current.followUp).toMatchObject({allowed:false,report:null,response:null})
  }
  await board(guardian,link,{...sharing,enabled:false})
  expect((await board(coach,office,practice)).coaching.detail.members).toEqual([])
  const concern={intent:'guardianReport',topic:'conduct'}
  for(const who of [athlete,coach,other])await board(who,link,concern,403)
  for(let i=0;i<2;i++){
   const activity=await board(guardian,link,concern)
   expect(activity.guardianActivity).toEqual({items:[],pending:['conduct']})
  }
  expect((await board(second,secondLink,{intent:'guardianActivity'})).guardianActivity.pending).toEqual([])
  const pending=(await review(primary)).page
  expect(pending.total).toBe(1)
  expect(JSON.stringify(pending)).not.toContain('@')
  const report=pending.rows[0].id
  await review(coach,{action:'contact',id:report},403)
  const sent:string[]=[]
  const notify=async()=>{
   const summary=await runSchoolAlerts({rpc:auth.rpc} as unknown as SupabaseClient,'offline',async(_,init)=>{
    const {to,subject,text}=JSON.parse(String(init?.body))
    expect(subject+text).not.toMatch(/North Ridge|conduct|@example\.test/)
    expect(text).not.toContain(report)
    sent.push(to[0])
    return Response.json({id:'fake-provider'})
   })
   expect(summary.failed).toBe(0)
  }
  await notify()
  await notify()
  expect(sent).toEqual([email(primary)])
  await admin({action:'suspend',school,office,revision,confirmed:true})
  expect((await account(coach)).offices).toEqual([])
  for(const [person,scope] of [[coach,office],[guardian,link],[athlete,link],[second,secondLink]]){
   await board(person,scope,practice,403)
  }
  await board(coach,office,{...record,revision:6},403)
  await advance(db,'report')
  await notify()
  expect(sent).toEqual([email(primary),email(backup)])
  expect((await review(backup,{action:'contact',id:report})).email).toBe(email(guardian))
  await review(backup,{action:'review',id:report})
  expect((await review(primary)).page.total).toBe(0)
  await notify()
  expect(sent).toHaveLength(2)
  const history=(await review(primary,undefined,200,'history')).page
  expect(history.rows.map((r:{event:string})=>r.event).sort()).toEqual(['alert','contact','escalated','received','reviewed'])
  expect(JSON.stringify(history)).not.toContain('@')
 }finally{await db.close()}
},60000)

it.runIf(process.env.SCHOOLS_WEBKIT==='1')('rehearses mobile approvals, drill feedback, unlinking and admin follow-up on separate devices',async()=>{
 const {rehearseScreens}=await import('./fixtures/school-safeguarding-browser')
 const db=new PGlite()
 try{
  const {office,revision}=await prepare(db)
  await admin({action:'change',office,revision,school,until,rights:{...rights,announce:true},...checked})
  await rehearseScreens({coach,guardian,athlete,primary,email,startPractice:()=>advance(db,'practice')})
 }finally{await db.close()}
},process.env.SCHOOLS_TEST_EMULATOR?150000:90000)

it.runIf(process.env.SCHOOLS_WEBKIT==='1')('walks an independent lesson through approval, feedback, safety and unlinking',async()=>{
 const {rehearseScreens}=await import('./fixtures/school-safeguarding-browser')
 const db=new PGlite()
 try{
  await prepare(db)
  await rehearseScreens({operator,coach,guardian,athlete,primary,email,startPractice:()=>advance(db,'practice')})
 }finally{await db.close()}
},process.env.SCHOOLS_TEST_EMULATOR?150000:90000)
