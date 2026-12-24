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
  for(const file of ['00600_native_family_access','01000_native_school_dashboard'])
   await db.exec(await readFile('supabase/migrations/202612240'+file+'.sql','utf8'))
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
   'select public.native_school_dashboard($1,$2) result',[who,JSON.stringify({scope,intent:'overview',...action})])).rows[0].result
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
