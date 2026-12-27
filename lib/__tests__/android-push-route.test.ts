import {afterEach,beforeEach,expect,it,vi} from 'vitest'
const state=vi.hoisted(()=>({owner:'verified-owner' as string|null,available:false,rpc:vi.fn()}))
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({auth:{getUser:async()=>({data:{user:state.owner?{id:state.owner,email:'synthetic@example.test',email_confirmed_at:'2026-11-27'}:null},error:null})},rpc:state.rpc})}))
vi.mock('../android-push-server',()=>({androidPushConfiguration:()=>state.available?{}:null}))
vi.mock('../native-hit-push',()=>({nativeHitPushConfigured:()=>state.available}))
import {GET,POST} from '../../app/api/mobile/first-party/android-alerts/route'
import {POST as registerApple} from '../../app/api/mobile/first-party/hit-alerts/route'
import {groupPracticePushHeader} from '../group-practice-contract'
import {coachActivityHeader,coachActivityVersion} from '../coach-activity'
const headers={Authorization:'Bearer synthetic-bearer','Content-Type':'application/json',[coachActivityHeader]:coachActivityVersion}
const device={installationId:'11111111-1111-4111-8111-111111111111',secret:'a'.repeat(64),token:'CaseSensitive_Token:1234567890',enabled:true,profile:'forged-owner'}
const post=(body:unknown)=>new Request('https://local/api/mobile/first-party/android-alerts',{method:'POST',headers,body:typeof body==='string'?body:JSON.stringify(body)})
beforeEach(()=>{state.owner='verified-owner';state.available=false;state.rpc.mockReset().mockReturnValue({retry:async()=>({data:true,error:null})});vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-service-key')})
afterEach(()=>vi.unstubAllEnvs())
it('requires a remotely verified email account and returns private uncached capability checks',async()=>{
  expect((await GET(new Request('https://local/'))).status).toBe(401)
  const response=await GET(new Request('https://local/',{headers}))
  expect(await response.json()).toEqual({ok:true,available:false});expect(response.headers.get('cache-control')).toBe('private, no-store')
  state.owner=null;expect((await POST(post(device))).status).toBe(401);expect(state.rpc).not.toHaveBeenCalled()
})
it('keeps revocation available while inactive and binds only the bearer owner with a hashed installation secret',async()=>{
  expect((await POST(post(device))).status).toBe(503);expect(state.rpc).not.toHaveBeenCalled()
  expect((await POST(post({...device,enabled:false}))).status).toBe(200)
  state.available=true;expect((await POST(post(device))).status).toBe(200)
  expect(state.rpc.mock.calls.at(-1)).toEqual(['bind_native_android_activity_push',expect.objectContaining({
    p_profile:'verified-owner',p_token:device.token,p_enabled:true,p_coach_activity:true,p_secret_hash:expect.stringMatching(/^[a-f0-9]{64}$/),
  })]);expect(state.rpc.mock.calls.at(-1)?.[1].p_secret_hash).not.toBe(device.secret)
})
it.each([false,true])('enables practice links only on supported devices (Android %s)',async android=>{
  state.available=true
  const register=android?POST:registerApple
  const token=android?device.token:'b'.repeat(64)
  const legacy=post({...device,token})
  legacy.headers.set(groupPracticePushHeader,'unknown')
  expect((await register(legacy)).status).toBe(200)
  expect(state.rpc.mock.calls.at(-1)?.[0]).toBe(android?'bind_native_android_activity_push':'bind_native_hit_push')
  const current=post({...device,token})
  current.headers.set(groupPracticePushHeader,'1')
  expect((await register(current)).status).toBe(200)
  expect(state.rpc.mock.calls.at(-1)).toEqual(['bind_native_practice_push',expect.objectContaining({
    p_android:android,p_profile:'verified-owner',p_enabled:true,p_token:token,p_coach_activity:true,
  })])
  const scores=post({...device,token})
  scores.headers.set(groupPracticePushHeader,'1')
  scores.headers.set('X-TenAceIQ-Score-Alerts','1')
  expect((await register(scores)).status).toBe(200)
  expect(state.rpc.mock.calls.at(-1)).toEqual(['bind_native_score_push',expect.objectContaining({
    p_android:android,p_profile:'verified-owner',p_enabled:true,p_token:token,p_coach_activity:true,
  })])
  const partners=post({...device,token})
  partners.headers.set(groupPracticePushHeader,'1')
  partners.headers.set('X-TenAceIQ-Score-Alerts','1')
  partners.headers.set('X-TiQ-Partner-Practice','1')
  expect((await register(partners)).status).toBe(200)
  expect(state.rpc.mock.calls.at(-1)).toEqual(['bind_native_partner_push',expect.objectContaining({p_android:android,p_profile:'verified-owner'})])
})
it('rejects malformed, oversized and unsupported registration tokens before storage',async()=>{
  state.available=true
  for(const body of ['{','x'.repeat(8193),{...device,token:device.token+'\n'},{...device,secret:'invalid'}])expect((await POST(post(body))).status).toBe(400)
  expect(state.rpc).not.toHaveBeenCalled()
})
