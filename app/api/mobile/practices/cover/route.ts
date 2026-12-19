import {getSignedInPlayerApiAuth} from '@/lib/player-api-auth'
import {getCaptainApiAuth} from '@/lib/captain-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {practiceId} from '@/lib/native-player-practice-contract'

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const numberIn=(n:unknown,max:number)=>typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=max
export async function POST(request:Request){
 const body=await request.json().catch(()=>null)
 const action=body?.action
 const courts=action==='list'||action==='offer'
 const summary=action==='readiness'
 const captain=summary||courts||action==='reply'||action==='next'
 if(!practiceId(body?.eventId)||(!captain&&!['read','accept','decline'].includes(action)))return json({ok:false},400)
 if(courts?(!numberIn(body.round,6)||typeof body.stamp!=='string'||!Number.isFinite(Date.parse(body.stamp))||
  (action==='offer'&&(!practiceId(body.reserve)||!practiceId(body.absent)||!numberIn(body.court,999)))):!summary&&!practiceId(body.offerId)||action==='next'&&!practiceId(body.reserve))return json({ok:false},400)
 const auth=await (captain?getCaptainApiAuth(request):getSignedInPlayerApiAuth(request))
 if(!auth.ok)return auth.response
 try{
  // The transaction rechecks ownership, both memberships, court, attendance and waitlist order.
  const {data,error}=await getCaptainAvailabilityServiceClient().rpc('practice_cover_action',{
   p_user:auth.userId,p_action:action,p_event:body.eventId,p_offer:summary||courts?null:body.offerId,
   p_reserve:action==='offer'||action==='next'?body.reserve:null,p_absent:action==='offer'?body.absent:null,
   p_court:action==='offer'?body.court:null,p_round:courts?body.round:null,p_stamp:courts?body.stamp:null,
  })
  if(error)return json({ok:false},503)
  if(!data)return json({ok:false},409)
  return json({ok:true,owner:auth.userId,eventId:body.eventId,result:data})
 }catch{return json({ok:false},503)}
}
