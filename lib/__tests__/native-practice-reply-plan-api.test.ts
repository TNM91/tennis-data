import {expect,it,vi} from 'vitest'
import {GET,PATCH} from '../../app/api/mobile/captain/practices/reminder/route'
import {practiceReminderHref} from '../native-practice-reminder-contract'

const {owner,rpc}=vi.hoisted(()=>({owner:crypto.randomUUID(),rpc:vi.fn()}))
vi.mock('@/lib/captain-api-auth',()=>({getCaptainApiAuth:async()=>({ok:true,userId:owner})}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc})}))

it('schedules only reviewed recipients using the signed-in captain and server-built link',async()=>{
 const room=crypto.randomUUID(),scope={teamName:'Aces',leagueName:'Private team '+room,flight:''}
 const eventId=crypto.randomUUID(),requestId=crypto.randomUUID(),recipientIds=[crypto.randomUUID()]
 const url='https://www.tenaceiq.com/api/mobile/captain/practices/reminder?'+new URLSearchParams({team:scope.teamName,league:scope.leagueName,flight:'',eventId})
 const intent={requestId,recipientIds,days:2,updatedAt:'2026-12-14T14:00:00Z'}
 const patch=(value:object)=>PATCH(new Request(url,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)}))
 expect((await patch({...intent,days:0})).status).toBe(400)
 expect((await patch({...intent,href:'other'})).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{status:200,today:'2026-12-14',scheduled:null}})})
 expect((await GET(new Request(url+'&plan=1'))).status).toBe(200)
 expect((await patch(intent)).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('practice_reply_plan',expect.objectContaining({p_request:requestId,p_owner:owner,p_room:room,p_recipients:recipientIds,p_days:2,p_href:practiceReminderHref(scope,eventId,requestId)}))
 expect((await patch({cancelId:requestId})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('practice_reply_plan',expect.objectContaining({p_cancel:requestId}))
})
