import {PGlite} from '@electric-sql/pglite'
import type {SupabaseClient} from '@supabase/supabase-js'
import {readFile} from 'node:fs/promises'
import {afterEach,expect,it,vi} from 'vitest'
import * as family from '../../app/api/mobile/family/route'
import * as setup from '../../app/api/admin/schools/route'
import * as safety from '../../app/api/admin/team-chat/schools/route'
import {runSchoolAlerts} from '../school-safety-alerts'

// Only the sign-in boundary, Supabase transport and email provider are simulated.
// Each request runs the real route, response projection and SQL as service_role.
const auth=vi.hoisted(()=>({account:vi.fn(),admin:vi.fn(),rpc:vi.fn()}))
vi.mock('../mobile-account-auth',async actual=>({...await actual<object>(),
 verifiedAccount:auth.account,accountClient:()=>({rpc:auth.rpc})}))
vi.mock('../admin-api-auth',()=>({getAdminApiAuth:auth.admin}))
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks()})

const migrations=[
 '24000600_native_family_access','24001000_native_school_dashboard','24001100_native_school_practices',
 '24001200_native_school_match_day','24001300_native_school_season','24001400_native_school_week',
 '24001500_native_school_lineup','24001600_native_school_squads','24001700_native_school_courts',
 '24001800_native_school_arrivals','27000800_supervised_school_drills','27000900_school_guardian_activity',
 '27001000_school_safety_dashboard','27001100_verified_school_ids','27001150_school_setup','27001200_school_safety_escalation',
]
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
 }
 auth.rpc.mockImplementation((name:string,params:Record<string,unknown>)=>{
  if(!Object.hasOwn(queries,name))throw Error('Unexpected RPC')
  const keys=queries[name].split(',')
  const args=keys.map(k=>k==='p_input'?JSON.stringify(params[k]):params[k])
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
 }finally{await db.exec('set role service_role')}
}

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
  await prepare(db)
  await rehearseScreens({coach,guardian,athlete,primary,email,startPractice:()=>advance(db,'practice')})
 }finally{await db.close()}
},90000)
