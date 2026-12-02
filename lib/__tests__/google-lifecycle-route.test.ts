import {afterEach,expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
const work=vi.hoisted(()=>vi.fn())
vi.mock('../google-purchase-lifecycle',()=>({runGooglePurchaseLifecycle:work}))
import {GET} from '../../app/api/cron/google-purchases/route'
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();work.mockReset()})
it('rejects public cron calls before touching purchases and keeps disabled configuration inert',async()=>{
 vi.stubEnv('CRON_SECRET','synthetic-cron-secret')
 const request=(authorization?:string)=>new Request('https://www.tenaceiq.com/api/cron/google-purchases',{headers:authorization?{Authorization:authorization}:{}})
 for(const auth of [undefined,'Bearer wrong-secret','Bearer synthetic-cron-secreX'])expect((await GET(request(auth))).status).toBe(401)
 expect(work).not.toHaveBeenCalled()
 work.mockResolvedValue({enabled:false});const response=await GET(request('Bearer synthetic-cron-secret'))
 expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true,enabled:false});expect(response.headers.get('cache-control')).toBe('no-store')
})
it('reports aggregate failures without logging provider tokens, keys or account details',async()=>{
 vi.stubEnv('CRON_SECRET','synthetic-cron-secret');const error=vi.spyOn(console,'error').mockImplementation(()=>{})
 work.mockRejectedValue(Error('synthetic private purchase-token and key'))
 const response=await GET(new Request('https://www.tenaceiq.com/api/cron/google-purchases',{headers:{Authorization:'Bearer synthetic-cron-secret'}}))
 expect(response.status).toBe(503);expect(await response.json()).toEqual({ok:false});expect(error).toHaveBeenCalledExactlyOnceWith('Google purchase lifecycle unavailable')
})
