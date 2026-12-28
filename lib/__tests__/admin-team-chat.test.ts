import {beforeEach,describe,it,expect,vi} from 'vitest'
const auth=vi.hoisted(()=>({get:vi.fn()}))
vi.mock('../admin-api-auth',()=>({getAdminApiAuth:auth.get}))
import {GET,POST} from '../../app/api/admin/team-chat/route'
import {GET as schoolQueue,POST as reviewed} from '../../app/api/admin/team-chat/schools/route'
const id='1959be10-4557-4a03-87bd-584ba14ff519'
function database(){
 const calls:{table:string;method:string;args:unknown[]}[]=[]
 const service={rpc:vi.fn().mockResolvedValue({data:[],error:null}),from:(table:string)=>{
  const q:Record<string,unknown>={then:(resolve:(value:unknown)=>unknown)=>Promise.resolve(resolve({data:[],error:null}))}
  for(const method of ['select','eq','order','limit','update'])q[method]=(...args:unknown[])=>{calls.push({table,method,args});return q}
  q.maybeSingle=vi.fn().mockResolvedValue({data:{id,message_id:'reported-post',conversation_id:'verified-room',reported_user_id:'reported-member'},error:null})
  return q
 }}
 return {service,calls}
}
beforeEach(()=>auth.get.mockReset())
describe('admin team-chat report review',()=>{
 it('separates school concerns, binds reviews to the admin session and projects only approved fields',async()=>{
  const url='https://app.invalid/api/admin/team-chat/schools'
  const resolve=(value:unknown)=>reviewed(new Request(url,{method:'POST',body:JSON.stringify(value)}))
  auth.get.mockResolvedValue({ok:false,response:new Response(null,{status:403})})
  expect((await schoolQueue(new Request(url))).status).toBe(403)
  expect((await resolve({id})).status).toBe(403)
  const {service}=database()
  auth.get.mockResolvedValue({ok:true,userId:'admin',service})
  expect((await resolve({id,admin:'spoof'})).status).toBe(400)
  for(const body of [{id},{id,action:'review',extra:'hi'},{id,action:'history'}])expect((await resolve(body)).status).toBe(400)
  for(const query of ['?view=contact','?view=history&view=open','?offset=1','?view=links&user=spoof'])
   expect((await schoolQueue(new Request(url+query))).status).toBe(400)
  expect(service.rpc).not.toHaveBeenCalled()
  const item={id,school:'West · MO-22',topic:'link',created_at:'2026-12-27T12:00:00Z',stage:'escalation',alert:'queued'}
  const email='guardian@example.test'
  service.rpc.mockResolvedValueOnce({data:{code:'ok',total:1,rows:[{...item,athlete:id,email}]}})
  const queue=await schoolQueue(new Request(url))
  expect(queue.headers.get('Cache-Control')).toContain('no-store')
  expect(await queue.json()).toEqual({ok:true,page:{view:'open',alertsEnabled:expect.any(Boolean),offset:0,total:1,rows:[item]}})
  service.rpc.mockResolvedValueOnce({data:{code:'ok',total:1,rows:[{...item,alert:'unknown'}]}})
  expect((await schoolQueue(new Request(url))).status).toBe(503)
  const links={school:'West',athlete:1,guardian:2,paused:0,expired:0}
  const event={id,school:'West',topic:'link',happened:item.created_at,event:'received',mine:false}
  for(const [view,row] of [['links',links],['history',event]] as const){
   service.rpc.mockResolvedValueOnce({data:{code:'ok',total:21,rows:[{...row,email,reviewer:'hidden'}]}})
   const page=await schoolQueue(new Request(url+'?view='+view+'&offset=20'))
   expect(await page.json()).toEqual({ok:true,page:{view,offset:20,total:21,rows:[row]}})
  }
  service.rpc.mockResolvedValueOnce({data:{code:'ok',email,athlete:id}})
  expect(await (await resolve({id,action:'contact'})).json()).toEqual({ok:true,email})
  expect(service.rpc).toHaveBeenLastCalledWith('native_school_safety',{p_reviewer:'admin',p_view:'contact',p_report:id,p_offset:0})
  service.rpc.mockResolvedValueOnce({data:{code:'ok',email}})
  expect(await (await resolve({id,action:'review'})).json()).toEqual({ok:true})
  service.rpc.mockResolvedValueOnce({data:{code:'conflict'}})
  expect((await resolve({id,action:'review'})).status).toBe(409)
  service.rpc.mockResolvedValueOnce({data:{code:'ok',total:1,rows:[{...item,email,topic:'unknown'}]}})
  expect((await schoolQueue(new Request(url))).status).toBe(503)
 })
 it('denies both reads and writes before touching private report data',async()=>{
  auth.get.mockResolvedValue({ok:false,response:Response.json({ok:false},{status:403})})
  expect((await GET(new Request('https://app.invalid/api/admin/team-chat'))).status).toBe(403)
  expect((await POST(new Request('https://app.invalid/api/admin/team-chat',{method:'POST',body:'{}'}))).status).toBe(403)
 })
 it('bounds the open queue and prevents caching private message snapshots',async()=>{
  const db=database();auth.get.mockResolvedValue({ok:true,userId:'admin',service:db.service})
  const response=await GET(new Request('https://app.invalid/api/admin/team-chat'))
  expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toContain('no-store')
  expect(db.service.rpc).toHaveBeenCalledWith('native_open_chat_reports')
  for(const result of [{data:null,error:{}},{data:Array(51).fill({}),error:null}]){
   db.service.rpc.mockResolvedValueOnce(result)
   expect((await GET(new Request('https://app.invalid/api/admin/team-chat'))).status).toBe(503)
  }
 })
 it('derives the removed post scope from the stored report and records the reviewer',async()=>{
  const db=database();auth.get.mockResolvedValue({ok:true,userId:'admin',service:db.service})
  const response=await POST(new Request('https://app.invalid/api/admin/team-chat',{method:'POST',body:JSON.stringify({id,action:'remove',message_id:'untrusted',conversation_id:'untrusted'})}))
  expect(response.status).toBe(200)
  for(const [column,value] of [['id','reported-post'],['conversation_id','verified-room'],['sender_user_id','reported-member']])expect(db.calls).toContainEqual({table:'internal_messages',method:'eq',args:[column,value]})
  expect(db.calls.find(call=>call.table==='team_chat_reports'&&call.method==='update')?.args[0]).toMatchObject({status:'resolved',reviewed_by:'admin'})
  expect(JSON.stringify(db.calls)).not.toContain('untrusted')
 })
 it('resolves without removing a post when the moderator chooses that action',async()=>{
  const db=database();auth.get.mockResolvedValue({ok:true,userId:'admin',service:db.service})
  expect((await POST(new Request('https://app.invalid/api/admin/team-chat',{method:'POST',body:JSON.stringify({id,action:'resolve'})}))).status).toBe(200)
  expect(db.calls.some(call=>call.table==='internal_messages')).toBe(false)
 })
})
