import {expect,it,vi} from 'vitest'
import {POST} from '../../app/api/mobile/captain/practices/series/route'
import {readPracticeReminderDestination} from '../native-practice-reminder-contract'

const {owner,rpc}=vi.hoisted(()=>({owner:crypto.randomUUID(),rpc:vi.fn()}))
vi.mock('@/lib/captain-api-auth',()=>({getCaptainApiAuth:async()=>({ok:true,userId:owner})}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc})}))

it('binds the reviewed practice series to the captain and builds an RSVP destination for the new date',async()=>{
 const room=crypto.randomUUID(),eventId=crypto.randomUUID(),requestId=crypto.randomUUID()
 const input={eventId,team:'Aces & Friends',league:'Private team '+room,flight:'',step:7,total:4,action:'create',snapshot:'b'.repeat(32),requestId}
 const post=(extra:object)=>POST(new Request('https://www.tenaceiq.com/api/mobile/captain/practices/series',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,...extra})}))
 for(const invalid of [{step:1},{total:20},{league:'City'},{snapshot:null},{action:'stop',snapshot:''}]){
  expect((await post(invalid)).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{status:200,mode:'created',count:4,alerts:2}})})
 expect((await post({owner:'other'})).status).toBe(200)
 expect(rpc).toHaveBeenCalledWith('native_practice_series',expect.objectContaining({p_owner:owner,p_event:eventId,p_room:room,p_request:requestId}))
 const url=new URL(rpc.mock.calls[0][1].p_href,'https://www.tenaceiq.com')
 expect(readPracticeReminderDestination(url,requestId,room)).toEqual({eventId:requestId,scope:{teamName:input.team,leagueName:input.league,flight:''}})
 const personId=crypto.randomUUID()
 expect((await post({action:'offer'})).status).toBe(400)
 expect((await post({action:'offer',personId})).status).toBe(200)
 const offer=rpc.mock.calls.at(-1)![1]
 expect(offer.p_request).toBe(personId)
 expect(readPracticeReminderDestination(new URL(offer.p_href,'https://www.tenaceiq.com'),eventId,room)?.eventId).toBe(eventId)
})
