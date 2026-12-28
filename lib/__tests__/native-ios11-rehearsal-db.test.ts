import {PGlite} from '@electric-sql/pglite'
import {readdir,readFile} from 'node:fs/promises'
import {expect,it,vi} from 'vitest'
import {coachingRehearsal,upgrades} from '../../scripts/rehearse-coaching-upgrade.mjs'
import * as family from '../../app/api/mobile/family/route'
import {POST as emailPost} from '../../app/api/mobile/email/route'
import * as progress from '../../app/api/mobile/first-party/tiq-progress/route'
import * as performance from '../../app/api/mobile/first-party/tiq-performance/route'

// All data is synthetic. This stays in memory and never opens a network connection.
async function install(db:PGlite){
 const dir='supabase/migrations/'
 const migrations=(await readdir(dir)).filter(file=>file.endsWith('.sql')).sort()
 async function migration(id:string){
   const found=migrations.filter(file=>file.startsWith(id+'_'))
   expect(found,id).toHaveLength(1)
   const sql=(await readFile(dir+found[0],'utf8')).replaceAll('\r\n','\n')
   return sql
 }
 async function apply(...ids:string[]){
  for(const id of ids){
   try{await db.exec(await migration(id))}catch(e){throw Error(id+' '+(e as Error).message)}
  }
 }
 // Start with the same column and FK snapshot as the account erasure suite.
 await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql','utf8'))
 await db.exec(`create function auth.uid() returns uuid language sql stable as $$
   select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   alter table public.internal_conversation_participants add unique(conversation_id,profile_id);`)
 await apply('20261028000100','20261028000200','20261028000300','20261028000400','20261030000100','20261031000100',
  '20261110000100','20261110000200','20261110000300','20261110000400','20261110000700','20261110000800',
  '20261110000900','20261110001000','20261112000100','20261112000200','20261112000300','20261112000400','20261112000500')
 await db.exec(`create schema private;
  create function private.is_profile_team_member(uuid,text,text,text) returns boolean language sql as 'select false';
  create function private.named_room_unread(uuid,uuid) returns integer language sql as 'select 0';
  alter table public.team_chat_rooms add unique(parent_conversation_id,name_key);
  alter table auth.users add column raw_user_meta_data jsonb;
  alter table public.team_chat_blocks add unique(owner_user_id,blocked_user_id);
  alter table public.team_room_member_removals add unique(conversation_id,profile_id);
  alter table public.team_chat_reports add unique(reporter_user_id,message_id);`)
 await apply('20261114000200','20261114000600','20261113001100','20261113001200','20261114000300','20261114000400','20261114000800',
  '20261114000900','20261114001000','20261117000100','20261118000100','20261119000200','20261120000100','20261120000200','20261128000100')
 expect((await db.query('select account_erasure_catalog_ready() ok')).rows).toEqual([{ok:true}])
 // This snapshot predates the two public team season tables. Exercise the
 // report change on the audited snapshot before adding those dependencies.
 const youth=await readFile(dir+'20261224000500_player_youth_safety.sql','utf8')
 await db.exec(youth.replace(/commit;\s*$/i,''))
 expect((await db.query("select native_account_lifecycle_config()->'queueReady' ok")).rows).toEqual([{ok:true}])
 await db.exec('rollback')
 await apply('20260507174500','20261113000400','20261113000600','20261113000700','20261113000800',
  '20261113000900','20261113001000','20260902190000','20260902191500','20261115000800','20261115000900')
 await db.exec(`grant usage on schema private,auth to authenticated;
   grant select on public.team_chat_reports to service_role;
   grant select on public.native_first_party_updates,public.internal_notifications,public.team_chat_signals,
      public.internal_messages,public.internal_conversation_participants,public.coach_player_links to authenticated;
   create function private.mark_cover_expiry_read(uuid[]) returns void language sql as $$ select $$;`)
 await apply('20261216000100','20261216000200','20261221000100','20261222000100',
  '20261223000100','20261223000200','20261224000100','20261224000200',
  '20261224000300','20261224000400')
 for(const table of ['internal_notifications','team_chat_signals','internal_messages','internal_conversation_participants','coach_player_links']){
  await db.exec(`alter table public.${table} enable row level security;
    create policy fixture_prior_select on public.${table} for select to authenticated using(true);`)
 }
 const batch=Array.from({length:16},(_,i)=>'20261224'+String(i+5).padStart(4,'0')+'00')
 const columns=async()=>(await db.query(`select table_name,column_name,data_type,is_nullable
  from information_schema.columns where table_schema='public' order by table_name,column_name`)).rows
 const before=await columns()
 // Only for this in-memory fixture. Pin the pre-upgrade catalog to include
 // the eight columns of team_season_dates and team_season_availability.
 // Neither the live audit nor the 1.1 migrations should rewrite this guard.
 const definition=async()=>(await db.query<{source:string}>(`select pg_get_functiondef(
  'public.account_erasure_catalog_ready()'::regprocedure) source`)).rows[0].source
 const original=await definition()
 const previous='aca77f0e3f85bd0e768b45fa29204fc2'
 const withSeasons='ee5b356d44f64ce4c8764c1d3131bb81'
 expect(original.split(previous)).toHaveLength(2)
 await db.exec(original.replace(previous,withSeasons))
 const baseline=await definition()
 const ready=async()=>(await db.query("select native_account_lifecycle_config()->'queueReady' ok")).rows
 expect(await ready()).toEqual([{ok:true}])
 const installed=async()=>(await db.query(`select proname from pg_proc
  where pronamespace='public'::regnamespace and proname in
  ('native_family_access','native_tiq_private_progress','native_tiq_evidence','native_open_chat_reports')`)).rows
 expect(await installed()).toHaveLength(0)
 const verify=await readFile('supabase/operations/verify-ios11-backend.sql','utf8')
 await db.exec('begin')
 for(const version of batch){
  const sql=await migration(version)
  expect(sql.match(/^(begin|commit);/gmi)).toEqual(['begin;','commit;'])
  await db.exec(sql.replace(/^begin;/m,'').replace(/^commit;/m,''))
 }
 expect(await installed()).toHaveLength(4)
 await db.exec(verify)
 expect(await ready()).toEqual([{ok:true}])
 await db.exec('rollback')
 expect(await installed()).toHaveLength(0)
 expect(await ready()).toEqual([{ok:true}])
 await apply(...batch)
 await db.exec(verify)
 await db.exec('begin;grant execute on function public.native_tiq_evidence(uuid) to authenticated')
 await expect(db.exec(verify)).rejects.toThrow('incorrectly exposed function native_tiq_evidence')
 await db.exec('rollback')
 expect(await definition()).toBe(baseline)
 expect(await ready()).toEqual([{ok:true}])
 expect(await columns()).toEqual(before)
 await db.exec('begin;alter table public.team_chat_reports add column unexpected boolean')
 expect(await ready()).toEqual([{ok:false}])
 await db.exec('rollback')
}

const id=(n:number)=>'aaaaaaaa-aaaa-4aaa-9aaa-'+String(n).padStart(12,'0')
const [staff,athlete,guardian,other,office]=[1,2,3,4,5].map(id)
const email=(user:string)=>user+'@example.test'

// Only the network boundary is simulated. Use the real route handlers,
// Supabase client, request validators, SQL roles, grants and functions.
function connect(db:PGlite){
 const key='synthetic-service'
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY',key)
 vi.stubEnv('ACCOUNT_ERASURE_ENABLED','true')
 vi.stubEnv('ACCOUNT_ERASURE_MAX_JWT_SECONDS','3600')
 vi.stubEnv('CRON_SECRET','synthetic-cron')
 vi.stubEnv('RESEND_API_KEY','synthetic-mail')
 const deliveries:string[]=[]
 const failures:string[]=[]
 const functions:Record<string,string[]>={
  native_account_lifecycle_config:[],
  consume_native_email_auth:['p_email_hash','p_ip_hash'],
  native_family_access:['p_owner','p_action','p_input'],
  native_school_lineup:['p_owner','p_input'],
  native_prior_chat_safety:['p_owner','p_action','p_message'],
  native_tiq_evidence:['p_owner'],
  native_tiq_private_progress:['p_owner','p_kind','p_expected','p_items'],
  native_tiq_skill_goals:['p_owner','p_kind','p_expected','p_items'],
  native_social_eligible:[],
  native_adult_eligible:[],
 }
 vi.stubGlobal('fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
  const request=new Request(input,init)
  const path=new URL(request.url).pathname
  const token=request.headers.get('authorization')?.slice(7)
  try{
   if(path==='/auth/v1/admin/generate_link'){
    expect(token).toBe(key)
    const who=deliveries.length?guardian:staff
    expect(await request.json()).toMatchObject({email:email(who),type:'magiclink'})
    deliveries.push(who)
    return Response.json({id:who,email:email(who),email_otp:'12345678'})
   }
   if(request.url==='https://api.resend.com/emails'){
    expect(await request.json()).toMatchObject({to:[email(deliveries.at(-1)!)],html:expect.stringContaining('12345678')})
    deliveries.push('code')
    return Response.json({})
   }
   if(path==='/auth/v1/user'){
    const user=(await db.query('select id,email,email_confirmed_at from auth.users where id=$1',[token])).rows[0]
    return user?Response.json(user):Response.json({message:'Unknown test identity'},{status:401})
   }
   const name=path.replace(/^\/rest\/v1\/rpc\//,'')
   if(!Object.hasOwn(functions,name)||path===name||!token)throw Error('Unexpected call '+path)
   const args=await request.json()
   const fields=functions[name]
   expect(Object.keys(args).sort()).toEqual([...fields].sort())
   const values=fields.map(field=>args[field]!==null&&typeof args[field]==='object'?JSON.stringify(args[field]):args[field])
   const result=await db.transaction(async tx=>{
    if(token===key)await tx.exec('set local role service_role')
    else{
     await tx.exec('set local role authenticated')
     await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[token])
    }
    const params=fields.map((field,i)=>field+'=> $'+(i+1)).join(',')
    return (await tx.query<{data:unknown}>(`select public.${name}(${params}) as data`,values)).rows[0].data
   })
   return Response.json(result)
  }catch(e){
   failures.push(path+' '+(e as Error).message)
   return Response.json({message:'Test transport error'},{status:400})
  }
 })
 const signIn=async()=>{
  for(const body of [{email:email(staff),acceptedTerms:true},{email:email(guardian),acceptedTerms:true,age:'adult'}]){
   const response=await emailPost(new Request('https://localhost/api/mobile/email',{
    method:'POST',headers:{'content-type':'application/json',origin:'capacitor://localhost'},body:JSON.stringify(body)
   }))
   expect(failures).toEqual([])
   expect(response.status).toBe(202)
   expect(await response.json()).toEqual({ok:true})
  }
  expect(deliveries).toEqual([staff,'code',guardian,'code'])
 }
 const call=async(path:'family'|'tiq-performance'|'tiq-progress'|'tiq-progress?collection=skill-goals',user:string,body?:object,status=200)=>{
  const url='https://localhost/api/mobile/'+(path==='family'?'':'first-party/')+path
  const headers=new Headers({'content-type':'application/json'})
  if(user)headers.set('authorization','Bearer '+user)
  const req=new Request(url,{headers,method:body?'POST':'GET',body:JSON.stringify(body)})
  const response=await (path==='tiq-performance'?performance.GET(req):(path==='family'?family:progress)[body?'POST':'GET'](req))
  expect(failures).toEqual([])
  expect(response.status,JSON.stringify([path,body])).toBe(status)
  expect(response.headers.get('cache-control')).toContain('no-store')
  return response.json()
 }
 return {call,signIn}
}

async function moderation(db:PGlite){
 await db.exec(`insert into public.profiles(id) select id from auth.users;
  insert into public.internal_conversations(id,created_by_user_id,related_entity_type,status)
   values('${id(6)}','${staff}','team_room','open');
  insert into public.internal_conversation_participants(conversation_id,profile_id)
   values('${id(6)}','${staff}'),('${id(6)}','${athlete}');
  insert into public.internal_messages(conversation_id,sender_user_id,body)
   select '${id(6)}','${staff}',n::text from generate_series(1,53) n;
  insert into public.team_chat_reports(reporter_user_id,reported_user_id,conversation_id,message_id,reason,message_body,status,created_at)
   select '${guardian}',sender_user_id,conversation_id,id,
    case when body::int>51 then 'youth_safety' else 'spam' end,body,
    case when body='53' then 'resolved' else 'open' end,now()+body::int*interval '1 second'
   from public.internal_messages where conversation_id='${id(6)}'`)
 await expect(db.query('insert into public.internal_messages(conversation_id,sender_user_id) values($1,$2)',[id(6),athlete])).rejects.toThrow('Communication restricted')
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role)
  await expect(db.query('select public.native_open_chat_reports()')).rejects.toThrow('permission denied')
  await expect(db.query('select public.native_tiq_evidence($1)',[staff])).rejects.toThrow('permission denied')
  await expect(db.query('select public.native_tiq_private_progress($1,$2,null,null)',[staff,'read'])).rejects.toThrow('permission denied')
  await expect(db.query('select public.native_family_access($1,$2,null)',[staff,'read'])).rejects.toThrow('permission denied')
  await db.exec('reset role')
 }
 await db.exec('set role authenticated')
 for(const user of [athlete,staff]){
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
  const rows=(await db.query('select body from public.internal_messages')).rows
  expect(rows).toHaveLength(user===staff?53:0)
 }
 await db.exec('reset role;set role service_role')
 const reports=(await db.query<{queue:{message_body:string}[]}>('select public.native_open_chat_reports() queue')).rows[0].queue
 expect(reports.map(row=>row.message_body)).toEqual(['52',...Array.from({length:49},(_,i)=>String(i+1))])
 expect(Object.keys(reports[0]).sort()).toEqual(['conversation_id','created_at','id','message_body','message_id','reason'])
 await db.exec('reset role')
}

it('rehearses the 1.1 rollout on one database with the existing app schema',async()=>{
 const db=new PGlite()
 try{
  await install(db)
  await db.exec(await readFile('supabase/migrations/20261228000300_native_tiq_skill_goals.sql','utf8'))
  for(const user of [staff,athlete,guardian,other])
   await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[user,email(user)])
  const {call,signIn}=connect(db)
  await signIn()
  for(const path of ['family','tiq-performance','tiq-progress'] as const)await call(path,'',undefined,401)
  expect(await call('family',staff)).toMatchObject({band:'unknown',links:[]})
  const goals='tiq-progress?collection=skill-goals'
  const december={kind:'save',expected:null,items:{'2024-12':{skill:'net',target:2,days:['2024-12-02']}}}
  await call(goals,staff,december,401)
  await call('tiq-performance',staff,undefined,401)
  const access=async(user:string)=>(await db.query(`select private.native_communication_allowed($1) chat,
    private.native_age_matches($1,'adult') adult`,[user])).rows[0]
  expect(await access(staff)).toEqual({chat:true,adult:false})
  await call('family',staff,{action:'screen',owner:other},400)
  expect(await call('family',staff,{action:'screen'})).toMatchObject({band:'unknown'})
  expect(await access(staff)).toEqual({chat:false,adult:false})
  expect(await access(other)).toEqual({chat:true,adult:false})
  for(const user of [staff,athlete,guardian,other]){
   const band=user===athlete?'teen':'adult'
   expect(await call('family',user,{action:'declare',band})).toMatchObject({owner:user,band})
  }
  await call('tiq-progress',athlete,undefined,401)
  await call(goals,athlete,undefined,401)
  await call(goals,athlete,december,401)
  expect((await call(goals,staff,december)).copy.items).toEqual(december.items)
  expect((await call(goals,guardian)).copy).toBeNull()
  await call('family',athlete,{action:'declare',band:'adult'},403)
  await call('family',athlete,{action:'screen'})
  expect(await access(athlete)).toEqual({chat:false,adult:false})
  await call('family',staff,{action:'screen'})
  expect(await access(staff)).toEqual({chat:true,adult:true})
  await moderation(db)
  await db.query(`insert into private.native_school_offices(id,official,school,valid_until)
    values($1,$2,'North',now()+interval '6 months')`,[office,staff])
  const request={action:'request',office,athlete:email(athlete),guardian:email(guardian),checked:true}
  await call('family',other,request,403)
  const link=(await call('family',staff,request)).links[0].id
  const view={action:'school',scope:link,intent:'overview'}
  const approve={action:'approve',id:link}
  await call('family',athlete,approve)
  await call('family',guardian,view,403)
  await call('family',guardian,approve)
  await call('family',other,view,403)
  expect(await call('family',guardian,view)).toMatchObject({ok:true,board:{}})
  await call('family',athlete,view)
  await call('family',guardian,{action:'end',id:link})
  await call('family',athlete,view,403)
  expect(await call('tiq-performance',staff)).toMatchObject({owner:staff,report:{version:2,limited:false}})
  const save={kind:'save',expected:null,items:{'focus:2026-12-21:singles':'serve'}}
  const {copy}=await call('tiq-progress',staff,save)
  expect(copy.items).toEqual(save.items)
  expect((await call('tiq-progress',other)).copy).toBeNull()
  await call('tiq-progress',staff,save,409)
  expect((await call('tiq-progress',staff)).copy).toEqual(copy)
  await call('tiq-progress',staff,{kind:'remove',expected:copy.revision})
  expect((await call('tiq-progress',staff)).copy).toBeNull()
  await call('tiq-progress',other,save)
  await db.query('delete from auth.users where id=$1',[other])
  expect((await db.query('select 1 from private.native_tiq_private_progress where owner_id=$1',[other])).rows).toEqual([])
  expect((await db.query('select 1 from private.native_age_decisions where member=$1',[other])).rows).toEqual([])
 }finally{
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await db.close()
 }
},80000)

// Accounts created on the pre-screening clients have no age row. Preserve the
// old pair and its assignment, but release neither until both people qualify.
it('upgrades the same legacy coaching pair in either order and keeps undecided and teen accounts private',async()=>{
 const db=new PGlite()
 try{
  await install(db)
  for(const user of [staff,athlete,other]){
   await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[user,email(user)])
   await db.query('insert into public.profiles(id) values($1)',[user])
  }
  // This account-erasure snapshot predates the coach notification table.
  const migration=(name:string)=>readFile('supabase/migrations/'+name+'.sql','utf8')
  const activity=await migration('20261119000100_native_coach_activity')
  await db.exec(activity.slice(activity.indexOf('create table private.native_coach_activity_notices'),
    activity.indexOf('create function private.record_native_coach_activity')))
  await db.exec(await migration('20261218000100_coach_player_priorities'))
  await db.exec(`insert into public.coach_player_links(id,coach_user_id,player_user_id,status)
    values('legacy','${staff}','${athlete}','active');
    insert into public.internal_conversations(id,created_by_user_id,conversation_type,related_entity_type,related_entity_id,status)
      values('${id(10)}','${staff}','direct','coach_student','legacy','open'),
            ('${id(11)}','${staff}','group','team_room','team','open');
    insert into public.internal_conversation_participants(conversation_id,profile_id)
      values('${id(10)}','${staff}'),('${id(10)}','${athlete}'),('${id(11)}','${athlete}');
    insert into public.internal_messages(id,conversation_id,sender_user_id,body,message_kind)
      values('${id(12)}','${id(10)}','${staff}','Private coaching text','message'),
            ('${id(13)}','${id(11)}','${staff}','Unrelated team text','message');
    insert into public.coach_assignments(id,coach_user_id,student_link_id,status)
    values('legacy-assignment','${staff}','legacy','assigned');
    grant usage on schema private to service_role;
    grant select on public.coach_player_links,public.coach_assignments to service_role;`)
  const changes=await Promise.all(['000500_private_coach_connections','000600_existing_private_coaching','000700_private_coach_insights','001300_prior_coaching_safety']
   .map(suffix=>migration('20261227'+suffix)))
  const checkAccount=async(step:string)=>{
   expect((await db.query("select native_account_lifecycle_config()->'queueReady' ok")).rows,step).toEqual([{ok:true}])
  }
  await checkAccount('legacy account')
  await db.exec('begin')
  for(const [i,change] of changes.entries()){
   expect(change.match(/^(begin|commit);/gmi)).toEqual(['begin;','commit;'])
   await db.exec(change.replace(/^begin;/m,'').replace(/^commit;/m,''))
   await checkAccount('after coaching change '+(i+1))
  }
  const installed=async()=>(await db.query("select to_regclass('private.native_active_coach_pairs') is not null as ready")).rows[0]
  expect(await installed()).toEqual({ready:true})
  await db.exec('rollback')
  expect(await installed()).toEqual({ready:false})
  await checkAccount('after rollback')
  for(const change of changes)await db.exec(change)
  const {call}=connect(db)
  const screen=(who:string)=>call('family',who,{action:'screen'})
  const declare=(who:string,band:string,status=200)=>call('family',who,{action:'declare',band},status)
  const visible=async(open:boolean)=>{
   await db.exec('set role service_role')
   try{
    const count=open?1:0
    expect((await db.query('select id from public.native_active_coach_pairs($1,null)',[athlete])).rows).toHaveLength(count)
    expect((await db.query("select id from public.native_active_coach_pairs(null,'legacy')")).rows).toHaveLength(count)
    expect((await db.query("select id from public.native_coach_calendar_assignments($1,array['legacy'])",[athlete])).rows).toHaveLength(count)
    expect((await db.query("select id from public.native_coach_calendar_assignments($1,array['legacy'])",[other])).rows).toEqual([])
   }finally{await db.exec('reset role')}
  }
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role)
   await expect(db.query('select native_private_coaching_allowed($1,$2)',[staff,athlete])).rejects.toMatchObject({code:'42501'})
   await expect(db.query('select * from native_active_coach_pairs($1,null)',[athlete])).rejects.toMatchObject({code:'42501'})
   await expect(db.query("select * from native_coach_calendar_assignments($1,array['legacy'])",[athlete])).rejects.toMatchObject({code:'42501'})
   await db.exec('reset role')
  }
  await visible(false)
  expect((await call('family',athlete,{action:'safety',intent:'read'})).items).toEqual([])
  if(process.env.COACH_PAIR_BROWSERS==='1'){
   const {verifyPairedSessions}=await import('./fixtures/coach-upgrade-browser')
   await verifyPairedSessions({
    coach:staff,player:athlete,visible,
    family:(owner,body)=>call('family',owner,body),
    reset:async()=>{await db.query('delete from private.native_age_decisions where member in ($1,$2)',[staff,athlete])},
   })
  }
  for(const [first,last] of [[staff,athlete],[athlete,staff]]){
   expect(await screen(first)).toMatchObject({band:'unknown'})
   await visible(false)
   await declare(first,'adult')
   await visible(false)
   expect(await screen(last)).toMatchObject({band:'unknown'})
   await visible(false)
   await declare(last,'adult')
   await visible(true)
   if(first===staff){
    await db.query(`insert into public.internal_messages(id,conversation_id,sender_user_id,body,message_kind)
      values($1,$2,$3,'After both adults upgraded','message')`,[id(14),id(10),staff])
   }
   expect(await screen(first)).toMatchObject({band:'adult'})
   await visible(true)
   // Reset just these fictional decisions between the two upgrade orders.
   await db.query('delete from private.native_age_decisions where member in ($1,$2)',[first,last])
  }
  await declare(staff,'adult')
  await screen(athlete)
  expect((await call('family',athlete,{action:'safety',intent:'read'})).items).toMatchObject([{id:id(12)}])
  await declare(athlete,'teen')
  await declare(athlete,'adult',403)
  expect(await screen(athlete)).toMatchObject({band:'teen'})
  await visible(false)
  // A coaching message received after the original chat cutoff, while the
  // old client still permitted it, must remain reportable without a chat.
  const earlier=async()=>call('family',athlete,{action:'safety',intent:'read'})
  const history=await earlier()
  expect(history.items).toMatchObject([{id:id(12),blocked:false,reported:false,canLeave:false}])
  expect(JSON.stringify(history)).not.toContain('Private coaching text')
  const report={action:'safety',intent:'report_block',id:id(12)}
  if(process.env.COACH_PAIR_BROWSERS==='1'){
   const {verifyPlayerSafety}=await import('./fixtures/coach-upgrade-browser')
   await verifyPlayerSafety(athlete,(member,body)=>call('family',member,body))
   expect((await earlier()).items).toMatchObject([{id:id(12),reported:true,blocked:true}])
  }
  await call('family',other,report,403)
  await call('family',athlete,{...report,id:id(13)},403)
  await call('family',athlete,{...report,id:id(14)},403)
  await call('family',athlete,report)
  expect((await earlier()).items).toMatchObject([{id:id(12),reported:true,blocked:true}])
  await visible(false)
  expect((await db.query("select id from public.coach_assignments where id='legacy-assignment'")).rows).toHaveLength(1)
  expect((await db.query('select member from private.native_age_decisions where member=$1',[other])).rows).toEqual([])
  await checkAccount('after upgrade')
 }finally{
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await db.close()
 }
},process.env.COACH_PAIR_BROWSERS==='1'?180000:80000)

// Rehearse from the last released API. A school with no permanent ID must
// block activation; limiting access to the new dashboards is not enough.
it('rehearses partner practice, coaching and supervised Schools from the 478 baseline without changing account erasure',async()=>{
 const db=new PGlite()
 try{
  await install(db)
  const dir='supabase/migrations/'
  const files=(await readdir(dir)).filter(file=>file.endsWith('.sql')).sort()
  const read=async(id:string)=>{
   const match=files.filter(file=>file.startsWith(id+'_'))
   expect(match,id).toHaveLength(1)
   return (await readFile(dir+match[0],'utf8')).replaceAll('\r\n','\n')
  }
  const exec=async(id:string)=>{
   try{await db.exec(await read(id))}catch(error){throw Error(id+' '+(error as Error).message)}
  }
  for(const id of ['20261218000100','20261225000900','20261217000100','20261218000300',
   '20261226000100','20261226000200','20261226000300','20261226000400','20261227000100'])await exec(id)
  await db.exec(`grant usage on schema private to service_role;
   create table if not exists private.native_chat_hit_reminders(id uuid primary key,due_at timestamptz);`)
  for(const [id,stop] of [['20261114000700','create function public.claim_native_hit_push'],
   ['20261119000100','create function private.record_native_coach_activity']]){
   const sql=await read(id)
   expect(sql).toContain(stop)
   await db.exec(sql.split(stop)[0]+'commit;')
  }
  await exec('20261127000100')
  const group=await read('20261225000500')
  await db.exec(group.slice(group.indexOf('alter table private.native_hit_push_devices'),group.indexOf('create or replace function private.sync_group_practice_alerts')))
  await exec('20261225000200')
  await exec('20261227000200')
  const inventory=async()=>(await db.query(`select
   pg_get_functiondef('public.account_erasure_catalog_ready()'::regprocedure) guard,
   native_account_lifecycle_config()->'queueReady' ready,
   account_erasure_catalog_ready() safe`)).rows[0]
  const before=await inventory()
  expect(before).toMatchObject({ready:true,safe:true})
  await db.exec(`create schema supabase_migrations;
   create table supabase_migrations.schema_migrations(version text primary key);
   insert into supabase_migrations.schema_migrations values('20261227000200');`)
  // The audited column snapshot does not carry these existing table policies
  // and service grants. Reproduce them only inside this disposable database.
  await db.exec(`alter table public.coach_assignments enable row level security;
    alter table public.internal_conversations enable row level security;
    grant select on public.coach_player_links, public.coach_assignments to service_role;`)
  const baseline=await readFile('supabase/operations/verify-coaching-upgrade-baseline.sql','utf8')
  const release=await readFile('supabase/operations/verify-coaching-release.sql','utf8')
  const releaseState=async()=>(await db.query(release)).rows[0]
  expect(await releaseState()).toMatchObject({ready_for_devices:false})
  const preflight=async()=>(await db.query(baseline)).rows[0]
  expect(await preflight()).toMatchObject({ready_for_rehearsal:true})
  for(const change of [
   'alter table public.coach_assignments disable row level security',
   'grant execute on function public.native_coach_assessments(uuid,text) to authenticated',
   'grant execute on function public.native_prior_chat_safety(uuid,text,uuid) to authenticated',
   'alter table private.native_safety_cutoff add column coach_before_at timestamptz',
   'revoke select on public.coach_assignments from service_role',
   "insert into supabase_migrations.schema_migrations values('20261227000300')",
  ]){
   await db.exec('begin')
   await db.exec(change)
   expect(await preflight(),change).toMatchObject({ready_for_rehearsal:false})
   await db.exec('rollback')
  }
  const check=async(installed:boolean)=>{
   const routines=(await db.query(`select proname,has_function_privilege('service_role',oid,'execute') as server,
     has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute') as exposed
    from pg_proc where pronamespace='public'::regnamespace and proname=any($1::text[]) order by proname`,
    [['native_partner_chat_state','native_partner_practice','native_partner_day_state','native_partner_session',
      'bind_native_partner_push','claim_partner_practice_push','finish_partner_practice_push','partner_practice_push_current',
      'native_private_coaching_allowed','native_active_coach_pairs','native_coach_calendar_assignments',
      'native_school_drills','native_guardian_activity','native_school_safety','native_school_setup','native_school_alerts']])).rows
   expect(routines).toHaveLength(installed?16:0)
   for(const row of routines)expect(row).toMatchObject({server:true,exposed:false})
   expect(await inventory()).toEqual(before)
   if(installed)expect((await db.query("select has_function_privilege('service_role','public.native_school_concerns(uuid,uuid)','execute') old")).rows).toEqual([{old:false}])
  }
  await check(false)
  const rehearsal=coachingRehearsal()
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[staff,email(staff)])
  await db.query(`insert into private.native_school_offices(id,official,school,valid_until)
    values($1,$2,'North',now()+interval '6 months')`,[office,staff])
  expect(await preflight()).toMatchObject({ready_for_rehearsal:false,mapping_needed:true})
  await expect(db.exec(rehearsal)).rejects.toThrow(/school offices need verified IDs/)
  await db.exec('rollback')
  await check(false)
  expect((await db.query('select id from private.native_school_offices')).rows).toEqual([{id:office}])
  await db.query('delete from private.native_school_offices where id=$1',[office])
  const result=await db.exec(rehearsal)
  expect(result.at(-1)?.rows).toEqual([{outcome:'TIQ_480_ROLLED_BACK',latest:'20261227000200',erasure_ready:true,queue_ready:'true'}])
  expect(await preflight()).toMatchObject({ready_for_rehearsal:true})
  await check(false)
  // A standalone install here exists only in this disposable PGlite instance.
  for(const name of upgrades){
   await exec(name.slice(0,14))
   expect(await inventory(),name).toEqual(before)
   if(name!==upgrades.at(-1))expect(await releaseState(),name).toMatchObject({ready_for_devices:false})
  }
  await check(true)
  const installed=await releaseState()
  expect(installed,JSON.stringify(installed)).toMatchObject({ready_for_devices:true})
  for(const change of [
   'alter table public.internal_messages disable trigger private_coach_message_write',
   'alter table public.coach_assignments disable row level security',
   'drop policy private_coach_room_access on public.internal_conversations',
   'grant execute on function public.native_school_setup(uuid,jsonb) to authenticated',
   'revoke execute on function public.native_partner_day_state(uuid,uuid) from service_role',
   'grant select on private.native_active_coach_pairs to authenticated',
   'grant execute on function public.native_school_concerns(uuid,uuid) to service_role',
   'alter table private.native_safety_cutoff alter column coach_before_at drop not null',
  ]){
   await db.exec('begin')
   try{
    await db.exec(change)
    expect(await releaseState(),change).toMatchObject({ready_for_devices:false})
   }finally{await db.exec('rollback')}
  }
  expect(await releaseState()).toEqual(installed)
  expect(await preflight()).toMatchObject({ready_for_rehearsal:false,pending:false})
  await expect(db.exec(rehearsal)).rejects.toThrow(/Unexpected starting schema/)
  await db.exec('rollback')
  await check(true)
  // Keep the prior 12-migration rehearsal unchanged. Exercise the next step
  // with its real DDL inside a disposable transaction before installing it.
  const verifyFamily=await readFile('supabase/operations/verify-supervised-lessons.sql','utf8')
  const familyState=async()=>(await db.query(verifyFamily)).rows[0]
  const originals=async()=>(await db.query(`select p.oid::text,pg_get_functiondef(p.oid) definition,p.proacl::text acl
    from pg_proc p where p.oid in ('public.native_family_access(uuid,text,jsonb)'::regprocedure,
     'public.native_school_setup(uuid,jsonb)'::regprocedure) order by p.oid`)).rows
  const initial=await originals()
  const pending=await familyState()
  expect(pending).toMatchObject({family_ready:false,erasure_ok:true})
  const migration=(await read('20261227001400')).trim()
  expect(migration.match(/^(?:begin|commit|rollback);/gim)).toEqual(['begin;','commit;'])
  expect(migration.endsWith('commit;')).toBe(true)
  try{
   await db.exec(migration.slice(0,-'commit;'.length))
   const flags=await familyState()
   expect(flags,JSON.stringify(flags)).toMatchObject({family_ready:true})
   expect(await releaseState()).toEqual(installed)
   expect(await inventory()).toEqual(before)
   for(const drift of [
    'alter table private.native_school_families disable trigger bind_lesson_consent',
    'alter table public.team_chat_blocks disable trigger stop_blocked_lessons',
    'grant execute on function private.native_family_access(uuid,text,jsonb) to service_role',
    'grant execute on function public.native_lesson_setup(uuid,jsonb) to authenticated',
    'revoke execute on function public.native_family_center(uuid,jsonb) from service_role',
    'grant select(choice) on private.team_choices to anon',
    'grant select on private.family_feedback_receipts to authenticated'
   ]){
    await db.exec('savepoint before_change')
    await db.exec(drift)
    expect(await familyState(),drift).toMatchObject({family_ready:false})
    await db.exec('rollback to before_change; release before_change')
    expect(await familyState()).toEqual(flags)
   }
  }finally{await db.exec('rollback')}
  expect(await originals()).toEqual(initial)
  expect(await familyState()).toEqual(pending)
  expect(await inventory()).toEqual(before)
  expect(await releaseState()).toEqual(installed)
  expect((await db.query(`select count(*)::int n from pg_class where relnamespace='private'::regnamespace
   and relname in ('family_feedback_receipts','team_choices','team_questions')`)).rows).toEqual([{n:0}])
  await exec('20261227001400')
  expect(await familyState()).toMatchObject({family_ready:true})
  await check(true)
  expect(await releaseState()).toMatchObject({ready_for_devices:true})
  for(const routine of ['native_lesson_setup(uuid,jsonb)','native_family_center(uuid,jsonb)']){
   const permissions=await db.query(`select has_function_privilege('service_role',$1,'execute') as backend,
    has_function_privilege('anon',$1,'execute') as guest,has_function_privilege('authenticated',$1,'execute') as member`,['public.'+routine])
   expect(permissions.rows).toEqual([{backend:true,guest:false,member:false}])
  }
  // Rehearse the 482 step on top of 481, including removal of the new triggers
  // on rollback. Keep the existing registration and erasure contracts intact.
  await exec('20261227001500')
  const alertCheck=await readFile('supabase/operations/verify-guardian-device-alerts.sql','utf8')
  const ready=async()=>(await db.query(alertCheck)).rows[0]
  const beforeAlerts=await ready()
  expect(beforeAlerts).toMatchObject({guardian_alerts_ready:false})
  const upgrade=(await read('20261228000100')).trim()
  expect(upgrade.match(/^(?:begin|commit|rollback);/gim)).toEqual(['begin;','commit;'])
  expect(upgrade.endsWith('commit;')).toBe(true)
  try{
   await db.exec(upgrade.slice(0,-'commit;'.length))
   expect(await ready()).toMatchObject({guardian_alerts_ready:true})
   expect(await inventory()).toEqual(before)
   for(const change of [
    'grant execute on function public.native_guardian_device(uuid,uuid,text,text,uuid) to authenticated',
    'grant select(routing) on private.guardian_devices to anon',
    'alter table private.native_hit_push_devices disable trigger guardian_registration_reset',
    'alter table private.native_school_families disable trigger guardian_link_reset'
   ]){
    await db.exec('savepoint drift')
    await db.exec(change)
    expect(await ready(),change).toMatchObject({guardian_alerts_ready:false})
    await db.exec('rollback to drift; release drift')
   }
  }finally{await db.exec('rollback')}
  expect(await ready()).toEqual(beforeAlerts)
  expect(await inventory()).toEqual(before)
  await exec('20261228000100')
  expect(await ready()).toMatchObject({guardian_alerts_ready:true})
  expect(await inventory()).toEqual(before)
  expect(await familyState()).toMatchObject({family_ready:true})
  await check(true)
 }finally{await db.close()}
},90000)
