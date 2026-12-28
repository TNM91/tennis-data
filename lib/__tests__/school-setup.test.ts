import {beforeEach,describe,it,expect,vi} from 'vitest'
import {validSetupInput} from '../school-setup'
const auth=vi.hoisted(()=>({get:vi.fn(),rpc:vi.fn()}))
vi.mock('../admin-api-auth',()=>({getAdminApiAuth:auth.get}))
import {POST} from '../../app/api/admin/schools/route'

const school='MO-12'
const office='1959be10-4557-4a03-87bd-584ba14ff519'
const revision='123'
const verified={method:'district',confirmed:true}
const until='2090-04-01T23:00:00.000Z'
const rights={coach:true,schedule:false,announce:true,matches:false}
const email='coach@example.test'
const appoint={action:'appoint',school,label:'Varsity spring',rights,until,email,...verified}
const assign={action:'assign',duty:'backup',until,confirmed:true,email,method:'duty'}
const request=(input:unknown,query='')=>POST(new Request('https://test.invalid/api/admin/schools'+query,{
 method:'POST',body:JSON.stringify(input),
}))
beforeEach(()=>{
 auth.rpc.mockReset()
 auth.get.mockReset().mockResolvedValue({ok:true,userId:'admin',service:{rpc:auth.rpc}})
})

describe('school setup',()=>{
 it('requires a private admin session and binds the operator to it',async()=>{
  auth.get.mockResolvedValueOnce({ok:false,response:new Response(null,{status:403})})
  expect((await request(appoint)).status).toBe(403)
  expect((await request(appoint,'?label=Varsity')).status).toBe(400)
  expect(auth.rpc).not.toHaveBeenCalled()
  auth.rpc.mockResolvedValue({data:{code:'ok',receipt:office,email}})
  const res=await request(appoint)
  expect(auth.rpc).toHaveBeenCalledWith('native_school_setup',{p_operator:'admin',p_input:appoint})
  expect(res.headers.get('Cache-Control')).toContain('no-store')
  expect(await res.json()).toEqual({ok:true,receipt:office})
 })
 it('rejects unverified, extra, expired or incomplete requests before calling the service',async()=>{
  for(const payload of [null,{}, {...appoint,operator:office},{...appoint,until:'2020-01-01T00:00:00.000Z'},
   {...appoint,until:'2090-02-31T00:00:00.000Z'},{...appoint,confirmed:false},{...appoint,method:'duty'},
   {...assign,duty:'owner'},{...assign,method:'callback'},{...assign,email:'a@b.c,b@c.d'},
   {...appoint,rights:{...rights,coach:1}},{...appoint,rights:{...rights,admin:true}},{...appoint,school:'bad'},
   {action:'catalog',offset:1,search:''},{action:'program',offset:0,school,email},
   {action:'map',school,office,...verified},{action:'suspend',school,office,revision,confirmed:false},
   {action:'endDuty',reviewer:office,confirmed:true,revision:0}]){
   expect((await request(payload)).status).toBe(400)
  }
  expect(auth.rpc).not.toHaveBeenCalled()
 })
 it('accepts the documented setup and reviewer actions',()=>{
  for(const input of [appoint,assign,{action:'catalog',offset:12,search:''},{action:'program',offset:0,school},
    {action:'duties',offset:0},{action:'legacy',offset:0},
    {action:'map',school,office,revision,...verified},{action:'register',school,label:'North',distinctSchool:false,...verified},
    {action:'change',office,revision,school,rights,until,...verified},
    {action:'suspend',office,revision,school,confirmed:true},
    {action:'renew',duty:'primary',reviewer:office,revision,until,confirmed:true,method:'duty'},
    {action:'endDuty',reviewer:office,revision,confirmed:true}]){
    expect(validSetupInput(input)).toBe(true)
  }
 })
 it('returns only masked records and fails closed on malformed results',async()=>{
  const row={hint:'co•••@example.test',revision,until,eligible:true,restricted:false,office,label:'Varsity',rights,suspended:false}
  const page={ready:true,unassigned:0,total:1,items:[{...row,email}],coverage:{primary:1,backup:0}}
  const query={action:'program',offset:0,school}
  auth.rpc.mockResolvedValueOnce({data:{code:'ok',...page,email}})
  expect(await (await request(query)).json()).toEqual({ok:true,page:{...page,view:'program',offset:0,items:[row]}})
  for(const items of [[{...row,hint:email}],[],[{...row,rights:{...rights,email}}]]){
   auth.rpc.mockResolvedValueOnce({data:{code:'ok',...page,items}})
   expect((await request(query)).status).toBe(503)
  }
 })
 it('preserves the duplicate-name check and never echoes the request on failure',async()=>{
  for(const [code,status] of [['same_name',409],['conflict',409],['unavailable',403],['invalid',400]]){
   auth.rpc.mockResolvedValueOnce({data:{code,email}})
   const result=await request(assign)
   expect(result.status).toBe(status)
   expect(await result.json()).toEqual({ok:false,reason:code})
  }
  auth.rpc.mockRejectedValueOnce(Error(email))
  expect(await (await request(appoint)).json()).toEqual({ok:false,reason:'unavailable'})
 })
})
