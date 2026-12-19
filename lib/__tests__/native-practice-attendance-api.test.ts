import {expect,it,vi} from 'vitest'
import {GET,PATCH} from '../../app/api/mobile/captain/practices/attendance/route'

const {auth,access,rpc}=vi.hoisted(()=>({auth:vi.fn(),access:vi.fn(),rpc:vi.fn()}))
vi.mock('@/lib/captain-api-auth',()=>({getCaptainApiAuth:auth}))
vi.mock('@/lib/native-captain-workspace',()=>({authorizeNativeCaptainScope:access}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc})}))

it('requires captain access and sends only scoped attendance changes',async()=>{
 const owner=crypto.randomUUID(),eventId=crypto.randomUUID(),league='Private team '+crypto.randomUUID()
 const url='https://www.tenaceiq.com/api/mobile/captain/practices/attendance?'+new URLSearchParams({team:'Aces',league,eventId,stamp:'2026-01-01T00:00:00Z'})
 auth.mockResolvedValue({ok:true,userId:owner})
 access.mockResolvedValueOnce({ok:false,status:403}).mockResolvedValue({ok:true})
 expect((await GET(new Request(url))).status).toBe(403)
 const patch=(changes:unknown)=>PATCH(new Request(url,{method:'PATCH',body:JSON.stringify({changes})}))
 expect((await patch([{id:eventId,present:'yes'}])).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 const change={id:crypto.randomUUID(),present:false,expected:null}
 rpc.mockResolvedValueOnce({data:null}).mockResolvedValue({data:[change]})
 expect((await patch([change])).status).toBe(409)
 const saved=await patch([{...change,owner:'other'}])
 expect(saved.status).toBe(200)
 expect(saved.headers.get('cache-control')).toContain('no-store')
 expect(rpc).toHaveBeenLastCalledWith('native_practice_roll',expect.objectContaining({p_owner:owner,p_event:eventId,p_league:league,p_changes:[change]}))
})
