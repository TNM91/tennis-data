import {getSignedInPlayerApiAuth} from '@/lib/player-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {authorizePlayerPracticeScope} from '@/lib/native-player-practices'
import {privateTeamRoomId} from '@/lib/private-team-contract'
import {practiceId} from '@/lib/native-player-practice-contract'

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function arrival(request:Request){
 const auth=await getSignedInPlayerApiAuth(request)
 if(!auth.ok)return auth.response
 const q=new URL(request.url).searchParams
 const scope={teamName:q.get('team')||'',leagueName:q.get('league')||'',flight:q.get('flight')||''}
 const room=privateTeamRoomId(scope.leagueName),eventId=q.get('eventId')
 if(!room||!practiceId(eventId))return json({ok:false},400)
 const write=request.method==='PATCH'
 const body=write?await request.json().catch(()=>null):null
 if(write&&(!['here','late'].includes(body?.state)||typeof body?.revision!=='string'||!body.revision||body.revision.length>200))return json({ok:false},400)
 try{
  const service=getCaptainAvailabilityServiceClient()
  const access=await authorizePlayerPracticeScope(service,auth.userId,scope)
  if(!access.ok)return json({ok:false},access.status)
  const {data,error}=await service.rpc('practice_arrival',{p_owner:auth.userId,p_room:room,p_event:eventId,
   p_state:write?body.state:null,p_expected:write?body.revision:null})
  if(error)return json({ok:false},503)
  if(!data)return json({ok:false},409)
  return json({ok:true,owner:auth.userId,eventId,arrival:data})
 }catch{return json({ok:false},503)}
}
export {arrival as GET,arrival as PATCH}
