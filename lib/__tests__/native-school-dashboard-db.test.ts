import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {it,expect} from 'vitest'
import {schoolBoard} from '../school-dashboard'

const id=(n:number)=>'aaaaaaaa-aaaa-4aaa-9aaa-'+String(n).padStart(12,'0')
const [staff,child,parent,second,other,otherChild,otherStaff,program,away]=Array.from({length:9},(_,i)=>id(i+1))
it('schools supervise a season, with one shared reply per athlete and no cross-family contact',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create schema private; create schema auth; create role anon; create role authenticated; create role service_role;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
   create table public.account_deletion_requests(account_id uuid,status text);`)
  for(const file of ['00600_native_family_access','01000_native_school_dashboard','01100_native_school_practices','01200_native_school_match_day'])
   await db.exec(await readFile('supabase/migrations/202612240'+file+'.sql','utf8'))
  await db.exec(await readFile('supabase/migrations/20261227000800_supervised_school_drills.sql','utf8'))
  await db.exec('create table public.profiles(id uuid primary key,role text)')
  await db.exec(await readFile('supabase/migrations/20261227000900_school_guardian_activity.sql','utf8'))
  for(const user of [staff,child,parent,second,other,otherChild,otherStaff]){
   await db.query('insert into auth.users values($1,$2,now())',[user,user+'@example.test'])
   await db.query('insert into private.native_age_decisions(member,band) values($1,$2)',[user,[child,otherChild].includes(user)?'teen':'adult'])
  }
  await db.query("insert into private.native_school_offices(id,official,school,valid_until) values($1,$2,'North',now()+interval '6 months'),($3,$4,'West',now()+interval '2 months')",[program,staff,away,otherStaff])
  const family=async(who:string,op:string,input:object)=>(await db.query<{result:{links:{id:string}[]}}>('select public.native_family_access($1,$2,$3) result',[who,op,JSON.stringify(input)])).rows[0].result
  async function request(athlete:string,guardian:string){
   const links=(await family(staff,'request',{office:program,athlete:athlete+'@example.test',guardian:guardian+'@example.test',checked:true})).links
   await family(athlete,'approve',{id:links[0].id})
   return links[0].id
  }
  const get=async(who:string,scope:string,action:object={})=>(await db.query<{result:{code:string;posts:Array<{id:string;topic:string;answer:string|null;totals:object|null;revision:number}>}}>(
   'select public.native_school_program($1,$2) result',[who,JSON.stringify({scope,intent:'overview',...action})])).rows[0].result
  const deny={code:'unavailable'}
  const first=await request(child,parent)
  expect(await get(parent,first)).toEqual(deny)
  expect(await get(child,first)).toEqual(deny)
  await family(parent,'approve',{id:first})
  const otherLink=await request(otherChild,other)
  await family(other,'approve',{id:otherLink})
  await db.exec('set role authenticated')
  await expect(get(parent,first)).rejects.toThrow(/permission denied/)
  await db.exec('reset role; set role service_role')
  const schedule={intent:'publish',request:id(11),topic:'practice',starts:new Date(Date.now()+86400000).toISOString()}
  const update={intent:'publish',request:id(12),topic:'weather'}
  expect(await get(staff,program,schedule)).toEqual(deny)
  expect(await get(other,first)).toEqual(deny)
  expect(await get(parent,otherLink)).toEqual(deny)
  expect(await get(otherStaff,program)).toEqual(deny)
  expect(await get(parent,first,schedule)).toEqual(deny)
  await db.exec('reset role; update private.native_school_offices set can_schedule=true')
  expect(await get(staff,program,update)).toEqual(deny)
  const match=(await get(staff,program,schedule)).posts[0].id
  expect((await get(staff,program,schedule)).posts).toHaveLength(1)
  expect(await get(staff,program,{...schedule,topic:'meeting'})).toEqual(deny)
  await db.exec('update private.native_school_offices set can_announce=true')
  const notice=(await get(staff,program,update)).posts[1].id
  expect(await get(staff,program,{...schedule,request:id(13),starts:new Date(Date.now()-60000).toISOString()})).toEqual(deny)
  expect(await get(staff,program,{...schedule,request:id(14),starts:new Date(Date.now()+181*86400000).toISOString()})).toEqual(deny)
  await db.query('update private.native_age_decisions set review_required=true where member=$1',[child])
  expect(await get(parent,first)).toEqual(deny)
  expect(await get(child,first)).toEqual(deny)
  await db.query('update private.native_age_decisions set review_required=false where member=$1',[child])
  await db.query("insert into public.account_deletion_requests values($1,'pending')",[staff])
  expect(await get(staff,program)).toEqual(deny)
  expect(await get(parent,first)).toEqual(deny)
  await db.query('delete from public.account_deletion_requests where account_id=$1',[staff])
  const permission={intent:'permission',enabled:true}
  const reply={intent:'reply',answer:'going',post:match,revision:0}
  expect(await get(child,first,reply)).toEqual(deny)
  expect(await get(child,first,permission)).toEqual(deny)
  expect(await get(staff,program,permission)).toEqual(deny)
  expect(await get(parent,first,permission)).toMatchObject({permission:true,athleteReplies:true})
  expect((await get(child,first,reply)).posts[0]).toMatchObject({answer:'going',by:'athlete',revision:1,totals:null})
  expect(await get(parent,first,reply)).toEqual({code:'conflict'})
  expect((await get(other,otherLink)).posts[0]).toMatchObject({answer:null,revision:0,totals:null})
  expect((await get(parent,first)).posts[0]).toMatchObject({answer:'going',totals:null})
  const sibling=await request(child,second)
  await family(second,'approve',{id:sibling})
  expect(await get(parent,first)).toMatchObject({athleteReplies:false,permission:true})
  expect(await get(child,first,{...reply,revision:1})).toEqual(deny)
  expect(await get(second,sibling,permission)).toMatchObject({athleteReplies:true})
  expect((await get(parent,first,{...reply,revision:1,answer:'out'})).posts[0]).toMatchObject({answer:'out',by:'guardian',revision:2})
  const ack={intent:'ack',post:notice}
  expect(await get(child,first,ack)).toEqual(deny)
  expect((await get(parent,first,ack)).posts[1]).toMatchObject({seen:true})
  expect((await get(second,sibling)).posts[1]).toMatchObject({seen:false})
  const board=await get(staff,program)
  expect(schoolBoard(board,program).role).toBe('staff')
  expect(schoolBoard(await get(parent,first),first).posts[0].by).toBe('guardian')
  expect(schoolBoard(await get(child,first),first).posts[1].seen).toBe(false)
  expect(board).toMatchObject({students:2,guardians:3})
  expect(board.posts[0].totals).toMatchObject({out:1,going:0})
  expect(board.posts[1].totals).toMatchObject({seen:1})
  expect(JSON.stringify(board)).not.toContain(child)
  const view={intent:'practice',post:match}
  const sharing={intent:'sharing',enabled:true}
  expect(await get(staff,program,view)).toEqual(deny)
  expect(await get(child,first,sharing)).toEqual(deny)
  expect(await get(parent,first,sharing)).toEqual(deny)
  await db.exec('update private.native_school_offices set can_coach=true,can_schedule=false')
  const practice=async(who:string,scope:string,action:object=view)=>schoolBoard(await get(who,scope,action),scope).coaching
  expect((await practice(staff,program)).detail?.members).toEqual([])
  expect((await practice(parent,first,sharing)).shared).toBe(false)
  expect((await practice(second,sibling,sharing)).shared).toBe(true)
  expect((await practice(other,otherLink,sharing)).shared).toBe(true)
  const participants=(await practice(staff,program)).detail!.members
  expect(participants).toHaveLength(2)
  expect(JSON.stringify(participants)).not.toContain('@')
  const plan={intent:'plan',post:match,courts:10,minutes:90,focus:'net',honor:'none',revision:0}
  expect(await get(parent,first,plan)).toEqual(deny)
  expect(await get(otherStaff,away,plan)).toEqual(deny)
  expect(await get(staff,program,{...plan,honor:'energy'})).toEqual(deny)
  expect((await practice(staff,program,plan)).detail?.plan).toMatchObject({courts:10,revision:1})
  expect(await get(staff,program,plan)).toEqual({code:'conflict'})
  const entry={intent:'record',post:match,handle:first,attendance:'present',drill:'wall-rally-rhythm',medal:'effort',cue:'recover',revision:0}
  expect(await get(staff,program,entry)).toEqual(deny)
  await db.query("update private.native_school_updates set starts=now()-interval '45 minutes' where id=$1",[match])
  expect((await practice(parent,first,{intent:'overview'})).recent[0].post).toBe(match)
  expect(await get(parent,first,entry)).toEqual(deny)
  expect(await get(staff,program,{...entry,handle:away})).toEqual(deny)
  const team={...plan,revision:1,honor:'energy'}
  expect((await practice(staff,program,team)).detail?.plan?.honor).toBe('energy')
  expect((await practice(staff,program,entry)).detail?.members.find(m=>m.handle===first)?.medal).toBe('effort')
  expect(await get(staff,program,entry)).toEqual({code:'conflict'})
  for(const [who,scope] of [[child,first],[parent,first],[second,sibling]]){
   const detail=(await practice(who,scope)).detail!
   expect(detail.members).toHaveLength(1)
   expect(detail.members[0]).toMatchObject({drill:'wall-rally-rhythm',medal:'effort',hint:null,handle:null,revision:1})
  }
  expect((await practice(other,otherLink)).detail?.members[0].medal).toBe('none')
  const activity=async(who:string,scope:string,action:object={})=>(await db.query<{v:{code:string}}>(
   'select public.native_guardian_activity($1,$2) v',[who,JSON.stringify({action:'school',scope,intent:'guardianActivity',...action})])).rows[0].v
  const viewActivity=async(who:string,scope:string,action:object={})=>
   schoolBoard(await activity(who,scope,action),scope,'guardianActivity').guardianActivity!
  const queue=async(who:string,resolve:string|null=null)=>(await db.query<{v:{code:string;cases:{id:string;topic:string;email:string}[]}}>(
   'select public.native_school_concerns($1,$2) v',[who,resolve])).rows[0].v
  await db.exec('begin')
  await db.query("insert into profiles values($1,'admin'),($2,'admin'),($3,'admin')",[otherStaff,staff,second])
  const concern={intent:'guardianReport',topic:'contact'}
  for(const [who,scope] of [[child,first],[other,first],[staff,program],[otherStaff,first],[parent,sibling]]){
   expect(await activity(who,scope)).toEqual(deny)
   expect(await activity(who,scope,concern)).toEqual(deny)
  }
  expect(await activity(parent,first,{...concern,text:'free text'})).toEqual(deny)
  expect((await viewActivity(parent,first)).items).toMatchObject([{post:match,declined:false,followUp:{consent:false}}])
  expect((await viewActivity(other,otherLink)).items).toEqual([])
  const choice={intent:'guardianDecision',post:match,revision:1,enabled:false}
  expect((await viewActivity(parent,first,choice)).items[0].declined).toBe(true)
  expect((await viewActivity(second,sibling)).items[0].declined).toBe(false)
  expect(await activity(parent,first,choice)).toEqual({code:'conflict'})
  expect((await viewActivity(parent,first,{...choice,revision:2,enabled:true})).items[0]).toMatchObject({declined:false,followUp:{consent:true,allowed:false}})
  await viewActivity(second,sibling,{...choice,revision:3,enabled:true})
  expect((await viewActivity(parent,first)).items[0].followUp?.allowed).toBe(true)
  await get(second,sibling,{intent:'sharing',enabled:false})
  expect((await viewActivity(parent,first)).items).toEqual([])
  for(let i=0;i<2;i++)expect((await viewActivity(parent,first,concern)).pending).toEqual(['contact'])
  expect((await viewActivity(second,sibling)).pending).toEqual([])
  expect((await viewActivity(other,otherLink)).pending).toEqual([])
  expect(await queue(parent)).toEqual(deny)
  const cases=(await queue(otherStaff)).cases
  expect(cases).toMatchObject([{topic:'contact',email:parent+'@example.test'}])
  expect(JSON.stringify(cases)).not.toContain(child)
  await db.query("update private.native_school_offices set school=' NORTH ' where id=$1",[away])
  expect((await queue(otherStaff)).cases).toEqual([])
  expect(await queue(otherStaff,cases[0].id)).toEqual(deny)
  await db.query("update private.native_school_offices set school='West' where id=$1",[away])
  for(const blocked of [staff,second]){
   expect((await queue(blocked)).cases).toEqual([])
   expect(await queue(blocked,cases[0].id)).toEqual(deny)
  }
  await family(parent,'end',{id:first})
  expect(await activity(parent,first)).toEqual(deny)
  expect((await queue(otherStaff)).cases).toHaveLength(1)
  expect((await queue(otherStaff,cases[0].id)).cases).toEqual([])
  expect(await queue(otherStaff,cases[0].id)).toEqual(deny)
  await db.exec('rollback')
  await db.exec('begin')
  const drill=async(who:string,scope:string,action:object={})=>(await db.query<{v:{code:string}}>(
    'select public.native_school_drills($1,$2) v',[who,JSON.stringify({action:'school',scope,...view,...action})])).rows[0].v
  const detail=async(who:string,scope:string,action:object={})=>{
   const board=schoolBoard(await drill(who,scope,action),scope)
   return board.coaching.detail!.members.find(row=>who!==staff||row.handle===first)
  }
  const allow={intent:'drillConsent',revision:1,enabled:true}
  const report={intent:'drillReport',revision:3,report:'help'}
  const respond={intent:'drillReply',revision:4,handle:first,response:'demo'}
  expect((await detail(child,first))?.followUp).toMatchObject({allowed:false,consent:null})
  expect(await drill(child,first,allow)).toEqual(deny)
  expect(await drill(parent,first,report)).toEqual(deny)
  expect(await drill(staff,program,report)).toEqual(deny)
  expect(await drill(otherStaff,away,respond)).toEqual(deny)
  expect((await detail(parent,first,allow))?.followUp).toMatchObject({allowed:false,consent:true})
  expect(await drill(child,first,{...report,revision:2})).toEqual(deny)
  expect(await drill(second,sibling,allow)).toEqual({code:'conflict'})
  expect((await detail(second,sibling,{...allow,revision:2}))?.followUp).toMatchObject({allowed:true,consent:true})
  for(const patch of [{text:'hello'},{handle:otherLink},{report:'other'}]){
   expect(await drill(child,first,{...report,...patch})).toEqual(deny)
  }
  expect((await detail(child,first,report))?.followUp?.report).toBe('help')
  expect(await drill(child,sibling,{...report,revision:4})).toEqual({code:'conflict'})
  expect(await drill(staff,program,{...respond,response:'credit'})).toEqual(deny)
  expect(await drill(staff,program,{...respond,handle:otherLink})).toEqual(deny)
  expect(await drill(child,first,respond)).toEqual(deny)
  expect(await drill(parent,first,respond)).toEqual(deny)
  await db.query('update private.native_school_offices set can_coach=false where id=$1',[program])
  expect(await drill(staff,program,respond)).toEqual(deny)
  await db.query('update private.native_school_offices set can_coach=true where id=$1',[program])
  await db.query('update private.native_age_decisions set review_required=true where member=$1',[second])
  expect(await drill(staff,program,respond)).toEqual(deny)
  expect((await detail(child,first))?.followUp?.report).toBeNull()
  await db.query('update private.native_age_decisions set review_required=false where member=$1',[second])
  const response=(await detail(staff,program,respond))?.followUp
  expect(response).toMatchObject({report:'help',response:'demo',consent:null,reportedAt:expect.any(String),respondedAt:expect.any(String)})
  expect((await viewActivity(parent,first)).items[0].followUp).toEqual({...response,consent:true})
  expect(await drill(staff,program,{...respond,revision:5})).toEqual({code:'conflict'})
  for(const [who,scope] of [[child,first],[parent,first],[second,sibling]]){
   expect((await detail(who,scope))?.followUp).toEqual({...response,consent:who===child?null:true})
  }
  expect((await detail(other,otherLink))?.followUp).toBeUndefined()
  await detail(parent,first,{...allow,enabled:false,revision:5})
  expect((await viewActivity(second,sibling)).items[0].followUp).toMatchObject({allowed:false,report:null,response:null})
  expect((await detail(staff,program))?.followUp).toMatchObject({allowed:false,report:null,response:null})
  await detail(parent,first,{...allow,revision:6})
  await get(second,sibling,{intent:'sharing',enabled:false})
  expect(await detail(child,first)).toBeUndefined()
  await get(second,sibling,sharing)
  expect((await detail(second,sibling))?.followUp).toMatchObject({allowed:false,consent:false})
  await detail(second,sibling,{...allow,revision:7})
  const replacement=await detail(staff,program,{...entry,revision:8,drill:'pressure-basket'})
  expect(replacement?.followUp).toMatchObject({allowed:false,report:null,response:null})
  expect(await drill(child,first,report)).toEqual({code:'conflict'})
  expect((await detail(parent,first))?.followUp?.consent).toBe(false)
  await detail(parent,first,{...allow,revision:9})
  await detail(second,sibling,{...allow,revision:10})
  await detail(child,first,{...report,revision:11,report:'done'})
  await detail(staff,program,{...respond,revision:12,response:'credit'})
  expect((await detail(second,sibling))?.followUp).toMatchObject({report:'done',response:'credit'})
  await db.query('update private.native_school_updates set cancelled=now() where id=$1',[match])
  expect(await drill(child,first)).toEqual(deny)
  expect(await drill(parent,first)).toEqual(deny)
  await db.exec('rollback')
  await db.exec('set role authenticated')
  await expect(drill(child,first)).rejects.toThrow(/permission denied/)
  await expect(activity(parent,first)).rejects.toThrow(/permission denied/)
  await expect(queue(staff)).rejects.toThrow(/permission denied/)
  await expect(db.query('select * from private.native_school_drill_grants')).rejects.toThrow(/permission denied/)
  await db.exec('reset role')
  const correction={...entry,revision:1,attendance:'away',cue:'none',medal:'none'}
  expect((await practice(staff,program,correction)).detail?.members.find(m=>m.handle===first)).toMatchObject({attendance:'away',revision:2})
  await get(second,sibling,{intent:'sharing',enabled:false})
  expect((await practice(parent,first)).detail?.members).toEqual([])
  expect((await practice(staff,program)).detail?.members).toHaveLength(1)
  expect(await get(staff,program,{...correction,revision:2})).toEqual(deny)
  await db.query("update private.native_school_updates set starts=now()-interval '15 days' where id=$1",[match])
  expect(await get(staff,program,view)).toEqual(deny)
  await db.query("update private.native_school_updates set starts=now()+interval '1 hour' where id=$1",[match])
  await db.exec('update private.native_school_offices set can_schedule=true,can_coach=false')
  expect(await get(parent,first,view)).toEqual(deny)
  expect(await get(staff,program,view)).toEqual(deny)
  const withdraw={intent:'withdraw',post:match}
  expect(await get(otherStaff,away,withdraw)).toEqual(deny)
  expect(await get(parent,first,withdraw)).toEqual(deny)
  await db.exec('update private.native_school_offices set can_schedule=false')
  expect(await get(staff,program,withdraw)).toEqual(deny)
  await get(staff,program,{...withdraw,post:notice})
  expect((await get(parent,first)).posts).toHaveLength(1)
  expect(await get(parent,first,ack)).toEqual(deny)
  await db.exec('update private.native_school_offices set can_schedule=true')
  await get(staff,program,withdraw)
  expect((await get(child,first)).posts[0]).toMatchObject({cancelled:true})
  expect(await get(parent,first,{...reply,revision:2})).toEqual(deny)
  await family(parent,'end',{id:first})
  expect(await get(parent,first)).toEqual(deny)
  expect(await get(child,first)).toEqual(deny)
  expect(await get(second,sibling)).toMatchObject({role:'guardian'})
  await db.exec('update private.native_school_offices set suspended=true')
  expect(await get(second,sibling)).toEqual(deny)
  await db.exec("update private.native_school_offices set suspended=false,valid_until=now()-interval '1 day'")
  expect(await get(staff,program)).toEqual(deny)
  expect(await get(child,sibling)).toEqual(deny)
 }finally{await db.close()}
},30000)
