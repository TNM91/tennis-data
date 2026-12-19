import {expect,it,vi} from 'vitest'
import {GET,PATCH} from '../../app/api/mobile/practices/series/route'

const {rpc,access,load}=vi.hoisted(()=>({rpc:vi.fn(),access:vi.fn(),load:vi.fn()}))
vi.mock('@/lib/player-api-auth',()=>({getSignedInPlayerApiAuth:async()=>({ok:true,userId:'player'})}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc})}))
vi.mock('@/lib/native-player-practices',()=>({authorizePlayerPracticeScope:access,loadPlayerPractices:load}))

it('checks team access before loading linked dates and returns only the scoped player snapshot',async()=>{
 const eventId=crypto.randomUUID(),league='Private team '+crypto.randomUUID()
 const url='https://www.tenaceiq.com/api/mobile/practices/series?'+new URLSearchParams({team:'Aces',league,flight:'',eventId})
 const write=(changes:unknown)=>PATCH(new Request(url,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({changes})}))
 access.mockResolvedValueOnce({ok:false,status:403}).mockResolvedValue({ok:true})
 expect((await GET(new Request(url))).status).toBe(403)
 expect((await write([])).status).toBe(400)
 expect((await write([{response:'maybe'}])).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{status:200,ids:[eventId]}})})
 load.mockResolvedValue({ok:true,status:200,practices:[]})
 const response=await GET(new Request(url))
 expect(response.headers.get('cache-control')).toContain('no-store')
 expect(load).toHaveBeenCalledWith(expect.anything(),'player',{teamName:'Aces',leagueName:league,flight:''},'',[eventId])
 const stamp='2030-01-01T00:00:00Z'
 const changes=[{eventId,personId:crypto.randomUUID(),response:'maybe',updatedAt:stamp,eventUpdatedAt:stamp,note:''}]
 rpc.mockReturnValue({retry:async()=>({data:{status:409}})})
 expect((await write(changes)).status).toBe(409)
 expect(rpc).toHaveBeenLastCalledWith('native_player_series',expect.objectContaining({p_owner:'player',p_changes:changes}))
 expect(load).toHaveBeenCalledTimes(1)
})
