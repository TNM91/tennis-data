import {expect,it,vi} from 'vitest'
import {POST} from '../../app/api/mobile/practices/cover/route'

const {owner,player,rpc}=vi.hoisted(()=>({owner:crypto.randomUUID(),player:crypto.randomUUID(),rpc:vi.fn()}))
vi.mock('@/lib/captain-api-auth',()=>({getCaptainApiAuth:async()=>({ok:true,userId:owner})}))
vi.mock('@/lib/player-api-auth',()=>({getSignedInPlayerApiAuth:async()=>({ok:true,userId:player})}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc})}))

const eventId=crypto.randomUUID(),offerId=crypto.randomUUID()
const send=(body:object)=>POST(new Request('https://www.tenaceiq.com/api/mobile/practices/cover',{method:'POST',body:JSON.stringify({eventId,...body})}))
it('binds reserve answers to the authenticated player and ignores supplied identities',async()=>{
 rpc.mockResolvedValueOnce({data:{status:'accepted'}})
 const response=await send({action:'accept',offerId,owner,userId:owner,court:7})
 expect(response.status).toBe(200)
 expect(response.headers.get('cache-control')).toContain('no-store')
 expect(rpc).toHaveBeenLastCalledWith('practice_cover_action',expect.objectContaining({p_user:player,p_offer:offerId,p_court:null}))
})
it('rejects malformed offers and reports stale captain actions without leaking the roster',async()=>{
 const intent={action:'offer',round:1,court:7,stamp:new Date().toISOString(),reserve:crypto.randomUUID(),absent:crypto.randomUUID()}
 expect((await send({...intent,round:0})).status).toBe(400)
 expect((await send({action:'decline'})).status).toBe(400)
 rpc.mockResolvedValueOnce({data:null})
 expect((await send(intent)).status).toBe(409)
 expect(rpc).toHaveBeenLastCalledWith('practice_cover_action',expect.objectContaining({p_user:owner,p_reserve:intent.reserve,p_absent:intent.absent}))
})

it('requires the captain and the exact reviewed reserve to send a follow-up',async()=>{
 const reserve=crypto.randomUUID()
 expect((await send({action:'next',offerId})).status).toBe(400)
 rpc.mockResolvedValueOnce({data:{status:'sent'}})
 expect((await send({action:'next',offerId,reserve,court:12,round:2,userId:player})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('practice_cover_action',expect.objectContaining({p_user:owner,p_offer:offerId,p_reserve:reserve,p_court:null,p_round:null}))
})

it('requests calendar readiness as the signed-in captain with no supplied reserve or court',async()=>{
 rpc.mockResolvedValueOnce({data:{here:1}})
 expect((await send({action:'readiness',userId:player,reserve:player,court:2})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('practice_cover_action',expect.objectContaining({p_user:owner,p_action:'readiness',p_reserve:null,p_court:null,p_offer:null}))
})
