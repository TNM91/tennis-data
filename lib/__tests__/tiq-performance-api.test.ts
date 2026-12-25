import {afterEach,expect,it,vi} from 'vitest'
import {GET} from '../../app/api/mobile/first-party/tiq-performance/route'

const api=vi.hoisted(()=>({auth:vi.fn(),rpc:vi.fn()}))
vi.mock('../mobile-account-auth',async original=>({
 ...await original<typeof import('../mobile-account-auth')>(),
 verifiedAccount:api.auth,accountClient:()=>({rpc:api.rpc})
}))
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222'
const url='https://localhost/api/mobile/first-party/tiq-performance'
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks()})
it('rejects client-selected members, signed-out callers and database failures without disclosing details',async()=>{
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','local-test')
 expect((await GET(new Request(url+'?owner='+owner))).status).toBe(400)
 expect((await GET(new Request(url))).status).toBe(401)
 expect(api.rpc).not.toHaveBeenCalled()
 api.auth.mockResolvedValue({user:{id:owner}})
 api.rpc.mockReturnValue({retry:()=>({error:{message:other}})})
 const result=await GET(new Request(url))
 expect(result.status).toBe(503)
 expect(await result.json()).toEqual({ok:false})
})
it('returns only the signed-in player’s private summary, never the scoring network',async()=>{
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','local-test')
 api.auth.mockResolvedValue({user:{id:owner}})
 api.rpc.mockReturnValue({retry:()=>({data:{limited:false,rows:[{
  fixture:'33333333-3333-4333-8333-333333333333',court:1,day:new Date().toISOString().slice(0,10),
  format:'singles',winner:'A',score:'6-1 6-2',a:[owner],b:[other]
 }]}})})
 const result=await GET(new Request(url))
 expect(api.rpc).toHaveBeenCalledWith('native_tiq_evidence',{p_owner:owner})
 expect(result.headers.get('cache-control')).toContain('no-store')
 const body=await result.json()
 expect(body).toMatchObject({ok:true,owner,report:{singles:{count:1}}})
 expect(Object.keys(body)).toEqual(['ok','owner','report'])
 expect(JSON.stringify(body)).not.toContain(other)
})
