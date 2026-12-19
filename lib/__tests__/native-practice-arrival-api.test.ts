import {expect,it,vi} from 'vitest'
import {GET,PATCH} from '../../app/api/mobile/practices/arrival/route'
const {auth,access,rpc}=vi.hoisted(()=>({auth:vi.fn(),access:vi.fn(),rpc:vi.fn()}))
vi.mock('@/lib/player-api-auth',()=>({getSignedInPlayerApiAuth:auth}))
vi.mock('@/lib/native-player-practices',()=>({authorizePlayerPracticeScope:access}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc})}))

it('uses only authenticated identity and distinguishes membership, stale and invalid requests',async()=>{
 const owner=crypto.randomUUID(),eventId=crypto.randomUUID(),room=crypto.randomUUID()
 const url='https://www.tenaceiq.com/api/mobile/practices/arrival?'+new URLSearchParams({team:'Aces',league:'Private team '+room,eventId,flight:'4.0'})
 const patch=(state:string)=>PATCH(new Request(url,{method:'PATCH',body:JSON.stringify({state,owner:'other',revision:'current'})}))
 auth.mockResolvedValue({ok:true,userId:owner})
 access.mockResolvedValueOnce({ok:false,status:403}).mockResolvedValue({ok:true})
 expect((await GET(new Request(url))).status).toBe(403)
 expect((await patch('out')).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockResolvedValueOnce({data:null}).mockResolvedValue({data:{state:'late',revision:'next'}})
 expect((await patch('here')).status).toBe(409)
 const result=await patch('late')
 expect(result.status).toBe(200)
 expect(result.headers.get('cache-control')).toContain('no-store')
 expect(rpc).toHaveBeenLastCalledWith('practice_arrival',{p_owner:owner,p_event:eventId,p_room:room,p_state:'late',p_expected:'current'})
})
