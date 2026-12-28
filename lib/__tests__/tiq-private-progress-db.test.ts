import {expect,it,vi} from 'vitest'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {GET,POST} from '../../app/api/mobile/first-party/tiq-progress/route'
import {readProgressWrite} from '../tiq-private-progress'

const player='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222'
const rpc=vi.fn()
vi.mock('../mobile-account-auth',async original=>({
 ...await original<typeof import('../mobile-account-auth')>(),
 verifiedAccount:async(request:Request)=>{
  const id=request.headers.get('authorization')
  return id===player||id===other?{user:{id}}:null
 },
 accountClient:()=>({rpc})
}))
const items={'focus:2026-12-21:singles':'serve',['review:'+'a'.repeat(64)]:'rally|net|Mixed'}
const create={kind:'save',items,expected:null}
function call(owner:string,body?:unknown,query=''){
 const headers={authorization:owner,'content-type':'application/json'}
 const url='https://localhost/api/mobile/first-party/tiq-progress'+query
 return body===undefined?GET(new Request(url,{headers})):POST(new Request(url,{headers,method:'POST',body:JSON.stringify(body)}))
}

it('accepts only closed choices and valid match tags, with bounded priorities and no recipient fields',()=>{
 expect(readProgressWrite(create)).toEqual(create)
 for(const bad of [{...create,owner:other},{...create,student:player},{...create,expected:'abc'},
  ...[{'review:Alice':'serve|net|Mixed'},{['review:'+'b'.repeat(64)]:'serve|net|phone'},
   {'focus:2026-02-30:singles':'serve'},{'focus:2026-01-31:singles':'secret'},
   {'medal:admin':'earned'},{notes:'Text'},JSON.parse('{"__proto__":"x"}'),
   Object.fromEntries(Array.from({length:15},(_,i)=>['focus:2026-11-'+(10+i)+':doubles','net']))]
   .map(items=>({...create,items}))])expect(()=>readProgressWrite(bad)).toThrow()
})

it('isolates players, denies direct client RPC access and refuses stale save or removal through the route',async()=>{
 const db=new PGlite()
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test-only')
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema private;
   create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('${player}'),('${other}');`)
  await db.exec(await readFile('supabase/migrations/20261224002000_native_tiq_private_progress.sql','utf8'))
  await db.exec(await readFile('supabase/migrations/20261228000300_native_tiq_skill_goals.sql','utf8'))
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role)
   await expect(db.query("select native_tiq_private_progress($1,'read',null,null)",[player])).rejects.toThrow(/permission denied/)
   await expect(db.query('select * from private.native_tiq_private_progress')).rejects.toThrow(/permission denied/)
   await expect(db.query("select native_tiq_skill_goals($1,'read',null,null)",[player])).rejects.toThrow(/permission denied/)
   await expect(db.query('select * from private.native_tiq_skill_goals')).rejects.toThrow(/permission denied/)
  }
  await db.exec('set role service_role')
  rpc.mockImplementation(async(name,{p_owner,p_kind,p_expected,p_items})=>{
   expect(['native_tiq_private_progress','native_tiq_skill_goals']).toContain(name)
   const {rows}=await db.query<{data:unknown}>('select '+name+'($1,$2,$3,$4) as data',
    [p_owner,p_kind,p_expected,p_items===null?null:JSON.stringify(p_items)])
   return rows[0]
  })
  expect((await call('')).status).toBe(401)
  expect((await call(other,undefined,'?student='+player)).status).toBe(400)
  expect((await call(other,{...create,owner:player})).status).toBe(400)
  expect((await call(player,{data:'a'.repeat(147456)})).status).toBe(400)
  expect(rpc).not.toHaveBeenCalled()
  const first=await call(player,create)
  expect(first.headers.get('cache-control')).toContain('no-store')
  const {copy}=await first.json()
  expect(copy.items).toEqual(items)
  expect((await (await call(other)).json()).copy).toBeNull()
  expect((await call(other,{kind:'remove',expected:copy.revision})).status).toBe(409)
  expect((await call(player,create)).status).toBe(409)
  const update={...create,expected:copy.revision,items:{'medal:consistency':'earned'}}
  const next=(await (await call(player,update)).json()).copy
  expect(next.revision).not.toBe(copy.revision)
  expect((await call(player,update)).status).toBe(409)
  expect((await call(player,{kind:'remove',expected:copy.revision})).status).toBe(409)
  expect((await (await call(player)).json()).copy).toEqual(next)
  expect((await call(player,{kind:'remove',expected:next.revision})).status).toBe(200)
  expect((await (await call(player)).json()).copy).toBeNull()
  expect((await call(player,create)).status).toBe(200)
  const goals=(id:string,write?:unknown)=>call(id,write,'?collection=skill-goals')
  const save={kind:'save',expected:null,items:{'2024-02':{skill:'serve',target:3,days:['2024-02-29']}}}
  expect((await goals('')).status).toBe(401)
  expect((await call(player,save)).status).toBe(400)
  expect((await goals(player,create)).status).toBe(400)
  expect((await goals(player,{...save,items:{'2099-04':{skill:'serve',target:4,days:[]}}})).status).toBe(400)
  expect((await goals(player,{...save,owner:other})).status).toBe(400)
  expect((await call(player,save,'?collection=skill-goals&student='+other)).status).toBe(400)
  const stored=await (await goals(player,save)).json()
  expect(stored).toMatchObject({owner:player,collection:'skill-goals',copy:{items:save.items}})
  expect((await (await goals(other)).json()).copy).toBeNull()
  expect((await goals(player,save)).status).toBe(409)
  const replace={...save,expected:stored.copy.revision}
  expect((await goals(other,replace)).status).toBe(409)
  const revision=(await (await goals(player,replace)).json()).copy.revision
  expect((await goals(player,{kind:'remove',expected:stored.copy.revision})).status).toBe(409)
  expect((await goals(player,{kind:'remove',expected:revision})).status).toBe(200)
  expect((await (await goals(player)).json()).copy).toBeNull()
  expect((await (await call(player)).json()).copy.items).toEqual(items)
  expect((await goals(player,save)).status).toBe(200)
  await db.exec(`reset role;delete from auth.users where id='${player}'`)
  expect((await (await goals(player)).json()).copy).toBeNull()
  expect((await (await call(player)).json()).copy).toBeNull()
 }finally{vi.unstubAllEnvs();await db.close()}
},45000)
