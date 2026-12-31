import {afterEach,it,expect,vi} from 'vitest'
import {createHash} from 'node:crypto'
import {POST} from '../../app/api/mobile/first-party/competitions/subs/route'

const {verified,rpc}=vi.hoisted(()=>({verified:vi.fn(),rpc:vi.fn()}))
vi.mock('../mobile-account-auth',async original=>({...await original<typeof import('../mobile-account-auth')>(),verifiedAccount:verified,accountClient:()=>({rpc})}))
const owner='11111111-1111-4111-8111-111111111111'
const ask={action:'ask',channel:'link',league:'city',match:owner,revision:'f'.repeat(64),seat:'a'}
const post=(body:object,suffix='')=>POST(new Request('https://example.test/api/mobile/first-party/competitions/subs'+suffix,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}))
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks()})

it('authorizes the account, hashes single-use secrets and keeps invitation data out of URLs and errors',async()=>{
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic')
  expect((await post(ask)).status).toBe(401)
  verified.mockResolvedValue({user:{id:owner}})
  expect((await post({...ask,actor:owner})).status).toBe(400)
  expect((await post(ask,'?token=x')).status).toBe(400)
  expect(rpc).not.toHaveBeenCalled()
  rpc.mockReturnValue({retry:async()=>({data:{code:'ok',id:owner}})})
  const response=await post(ask)
  expect(response.headers.get('cache-control')).toContain('no-store')
  expect(response.headers.get('referrer-policy')).toBe('no-referrer')
  const {token}=await response.json()
  expect(token).toMatch(/^[a-f0-9]{64}$/)
  const digest=createHash('sha256').update(token).digest('hex')
  expect(rpc).toHaveBeenCalledWith('native_league_subs',{p_actor:owner,p_data:{...ask,digest}})
  const preview=await post({action:'preview',token})
  expect(rpc).toHaveBeenLastCalledWith('native_league_subs',{p_actor:owner,p_data:{action:'preview',digest}})
  expect(await preview.text()).not.toContain(token)
  rpc.mockReturnValue({retry:async()=>({error:{message:token}})})
  const error=await post({action:'preview',token})
  expect(error.status).toBe(503)
  expect(await error.text()).not.toContain(token)
})
