import {randomBytes} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {afterEach,expect,it,vi} from 'vitest'
import {schoolMigrations} from './fixtures/school-migrations'
import {withSchoolServices,type Database} from './fixtures/isolated-school-services'
import {guardianJourney,installGuardianDevices,type Delivery} from './fixtures/guardian-device-journey'
import {accountClient} from '../mobile-account-auth'
import {supabaseKey} from '../supabase-public-config'
import * as family from '../../app/api/mobile/family/route'
import * as setup from '../../app/api/admin/schools/route'
import * as safety from '../../app/api/admin/team-chat/schools/route'

// Exercise the normal sign-in checks and RPC client. Never use deployed config or a shared role cache.
// Run after-response work deterministically and capture only at the two provider boundaries.
type AppleRequest={device:{profile_id:string};href:string}
const delivery=vi.hoisted(()=>({jobs:[] as Array<()=>Promise<void>>,apple:[] as Delivery[],android:[] as Delivery[]}))
vi.mock('server-only',()=>({}))
vi.mock('next/server',async original=>({...await original<object>(),after:(job:()=>Promise<void>)=>delivery.jobs.push(job)}))
vi.mock('../native-chat-push-server',()=>({
 nativePushConfiguration:()=>({}),
 deliverAppleNotifications:async(rows:AppleRequest[],_config:unknown,render:(recipient:string,href:string)=>Delivery)=>
  rows.map(({device,href})=>{
   delivery.apple.push(render(device.profile_id,href))
   return {device,result:{status:200},expired:false}
  })
}))
vi.mock('../android-push-server',()=>({
 androidPushConfiguration:()=>({}),
 deliverAndroidNotification:async(_config:unknown,{payload}:{payload:Delivery})=>{
  delivery.android.push(payload)
  return {status:200}
 }
}))
async function flush(){
 for(const job of delivery.jobs.splice(0))await job()
 return {apple:delivery.apple.splice(0),android:delivery.android.splice(0)}
}
vi.mock('../supabase-public-config',()=>({supabaseUrl:'https://family.invalid',supabaseKey:'sb_publishable_local'}))
vi.mock('../server-account-role-cache',()=>({readCachedServerAccountRole:async()=>null,cacheServerAccountRole:()=>{}}))
afterEach(()=>{
 delivery.apple.length=delivery.android.length=delivery.jobs.length=0
 vi.unstubAllGlobals();vi.unstubAllEnvs()
})

async function prepare(db:Database,key:string,send:typeof fetch){
  vi.stubGlobal('fetch',send)
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY',key)
  vi.stubEnv('SCHOOL_SAFETY_ALERTS_ENABLED','false')
  await db.query(`
   create table public.profiles(id uuid primary key,role text);
   alter table public.profiles enable row level security;
   create policy own_role on public.profiles for select to authenticated using (id=auth.uid());
   grant select on public.profiles to authenticated;
   create table public.team_chat_blocks(owner_user_id uuid,blocked_user_id uuid);
   create table public.coach_player_links(id text primary key,coach_user_id uuid,player_user_id uuid,status text);
   create table public.coach_student_invites(id text primary key,student_link_id text,coach_user_id uuid,accepted_by_user_id uuid,status text);
   create table public.account_deletion_requests(account_id uuid,status text);`)
  for(const migration of schoolMigrations)
   await db.query(await readFile('supabase/migrations/202612'+migration+'.sql','utf8'))
}

const members=['operator','coach','teen','guardian','reviewer','backup','other','child'] as const
type Member=typeof members[number]
const email=(role:string)=>role+'@example.test'

it.runIf(process.env.TIQ_SCHOOL_SERVICE_DIR&&process.env.TIQ_GOAL_BUNDLE_DIR)(
 'syncs private monthly goals across two isolated iOS sessions with real local sign-ins',async()=>{
  const {checkGoalDevices}=await import('./fixtures/skill-goal-devices')
  await withSchoolServices(async(db,key,send)=>{
   await prepare(db,key,send)
   await db.query(await readFile('supabase/migrations/20261228000300_native_tiq_skill_goals.sql','utf8'))
   const admin=accountClient(key)
   async function create(role:string){
    const login={email:email(role),password:randomBytes(24).toString('hex')}
    const created=await admin.auth.admin.createUser({...login,email_confirm:true})
    if(created.error)throw Error('Local player setup failed')
    const id=created.data.user.id
    await db.query("insert into public.profiles values($1,'player')",[id])
    const player=accountClient(supabaseKey)
    const auth=await player.auth.signInWithPassword(login)
    if(!auth.data.session)throw Error('Local player sign-in failed')
    const response=await family.POST(new Request('https://tennis.invalid/api/mobile/family',{
     method:'POST',headers:{Authorization:'Bearer '+auth.data.session.access_token,'Content-Type':'application/json'},
     body:JSON.stringify({action:'declare',band:'adult'})}))
    expect((await response.json()).band).toBe('adult')
    return {...login,id}
   }
   const first=await create('player-one'),second=await create('player-two')
   await checkGoalDevices(process.env.TIQ_GOAL_BUNDLE_DIR!,send,first,second)
  })
 },240000)

const scenarios=['school','lesson',...(process.env.TIQ_SCHOOL_IOS_BUNDLE==='1'?['iOS bundle']:[])]
it.runIf(process.env.TIQ_SCHOOL_SERVICE_DIR).each(scenarios)('checks real local sign-ins and supervised %s access',async mode=>{
 await withSchoolServices(async(db,key,send)=>{
  await prepare(db,key,send)
  if(mode!=='iOS bundle')await installGuardianDevices(db)
  const admin=accountClient(key)
  const sessions=new Map<string,string>()
  const credentials=new Map<Member,{email:string;password:string}>()
  const ids={} as Record<Member,string>
  for(const role of members){
   const profile={email:email(role),password:randomBytes(24).toString('hex')}
   if(mode==='iOS bundle'&&(role==='teen'||role==='child'))credentials.set(role,profile)
   const created=await admin.auth.admin.createUser({...profile,email_confirm:true})
   if(created.error)throw Error('Fixture account creation failed for '+role+' '+created.error.code)
   const id=created.data.user.id
   const login=await accountClient(supabaseKey).auth.signInWithPassword(profile)
   if(login.error||!login.data.session||login.data.user.id!==id)throw Error('Sign-in failed for '+role)
   ids[role]=id
   sessions.set(id,login.data.session.access_token)
   const isAdmin=['operator','reviewer','backup'].includes(role)
   await db.query('insert into public.profiles values($1,$2)',[id,isAdmin?'admin':'player'])
  }
  const accessToken=(who:string)=>{
   const value=sessions.get(who)
   if(!value)throw Error('Unknown test member')
   return value
  }
  async function call(token:string,path:string,body?:object,status=200){
   const request=new Request('https://tennis.invalid/api/'+path,{
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    method:body?'POST':'GET',body:body?JSON.stringify(body):undefined})
   const handler=path==='admin/schools'?setup.POST:path==='admin/team-chat/schools'?safety.GET:body?family.POST:family.GET
   const result=await handler(request)
   expect(result.headers.get('cache-control')).toMatch(/private.*no-store/)
   expect(result.status,path+' '+(body&&'action' in body?body.action:'read')).toBe(status)
   const value=await result.json()
   expect(value.ok).toBe(status===200)
   return value
  }
  const member=(role:Member,body?:object,status=200)=>call(accessToken(ids[role]),'mobile/family',body,status)
  const manage=(body:object)=>call(accessToken(ids.operator),'admin/schools',body)
  await call(ids.teen,'mobile/family',undefined,401)
  await call(accessToken(ids.coach),'admin/schools',{action:'catalog'},403)
  await call(accessToken(ids.coach),'admin/team-chat/schools',undefined,403)
  const direct=await accountClient(supabaseKey,accessToken(ids.teen)).rpc('native_family_access',{
   p_owner:ids.guardian,p_action:'read',p_input:{}
  }).retry(false)
  expect(direct.status).toBe(403)
  expect(direct.data).toBeNull()
  for(const role of members){
   const band=role==='teen'?'teen':role==='child'?'under13':'adult'
   expect((await member(role,{action:'declare',band})).band).toBe(band)
  }
  await member('teen',{action:'declare',band:'adult'},403)
  const until=new Date(Date.now()+60*86400000).toISOString()
  const school='MO-654',checked={method:'callback',confirmed:true}
  await manage({action:'register',school,label:'North Ridge High',...checked,distinctSchool:false})
  await manage({action:'appoint',school,label:'Spring varsity',email:email('coach'),until,
   rights:{schedule:true,coach:true,announce:true,matches:false},...checked})
  for(const duty of ['primary','backup']){
   await manage({action:'assign',email:email(duty==='primary'?'reviewer':'backup'),duty,method:'duty',confirmed:true,until})
  }
  const office=(await manage({action:'program',school,offset:0})).page.items[0].office
  const request={action:'request',office,guardian:email('guardian'),checked:true}
  await member('coach',{...request,athlete:email('child')},403)
  await member('other',{...request,athlete:email('teen')},403)
  const pair=await admin.rpc('native_private_coaching_allowed',{p_coach:ids.coach,p_player:ids.teen}).retry(false)
  expect(pair.data).toBe(false)
  if(mode==='iOS bundle'){
   const {checkFamilySignIn}=await import('./fixtures/school-ios-signin')
   await member('coach',{...request,athlete:email('teen')})
   expect((await member('guardian')).links).toHaveLength(0)
   await checkFamilySignIn(send,credentials.get('teen')!,credentials.get('child')!,async()=>{
    const state=await member('guardian')
    expect(state.links).toHaveLength(1)
    const id=state.links[0].id
    await member('guardian',{action:'approve',id})
    return async()=>{await member('guardian',{action:'end',id})}
   })
   expect((await member('guardian')).links).toHaveLength(0)
   return
  }
  {
   const {rehearseScreens}=await import('./fixtures/school-safeguarding-browser')
   const {localReviewerMailbox}=await import('./fixtures/school-reviewer-mailbox')
   const mailbox=localReviewerMailbox(db,send,email('reviewer'),email('backup'))
   const phone=await guardianJourney(admin,ids.guardian,accessToken(ids.guardian),accessToken(ids.other),flush)
   await rehearseScreens({phone,operator:mode==='lesson'?ids.operator:undefined,coach:ids.coach,athlete:ids.teen,
    guardian:ids.guardian,primary:ids.reviewer,backup:ids.backup,accessToken,beforeReview:mailbox.checkOpenReport,
    email:id=>email(members.find(role=>ids[role]===id)!),
    startPractice:async()=>{
     await db.query(`update private.native_school_updates set starts=now()-interval '40 minutes' where topic='practice';
      update private.native_school_families set requested_at=now()-interval '2 hours',
       athlete_at=now()-interval '90 minutes',guardian_at=now()-interval '1 hour' where guardian_at is not null`)
    }})
   await mailbox.checkReviewed()
  }
  const revoked=accessToken(ids.other)
  const {error}=await admin.auth.admin.signOut(revoked,'local')
  expect(error).toBeNull()
  await call(revoked,'mobile/family',undefined,401)
  expect((await member('guardian')).band).toBe('adult')
 })
},process.env.TIQ_SCHOOL_IOS_NATIVE==='1'?480000:process.env.TIQ_COACH_COMPLETED==='1'?300000:200000)

it.runIf(process.env.TIQ_SCHOOL_SERVICE_DIR&&(process.env.TIQ_OFFLINE_UPGRADE_DIR||process.env.TIQ_HTTPS_UPGRADE_DIR))(
 'keeps an Android teen private through install, interrupted upgrade, restored access and logout',async()=>{
  const {rehearseFamilyUpgrade}=await import('./fixtures/school-android-upgrade')
  await withSchoolServices(async(db,key,send)=>{
   await prepare(db,key,send)
   const profile={email:'upgrade@example.test',password:randomBytes(24).toString('hex')}
   const created=await accountClient(key).auth.admin.createUser({...profile,email_confirm:true})
   if(created.error)throw Error('Could not create local upgrade member')
   const owner=created.data.user.id
   await db.query("insert into public.profiles values($1,'player')",[owner])
   await rehearseFamilyUpgrade(profile,owner,send)
  })
 },240000)
