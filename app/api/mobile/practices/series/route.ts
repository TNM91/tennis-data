import {getSignedInPlayerApiAuth} from '@/lib/player-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {authorizePlayerPracticeScope,loadPlayerPractices} from '@/lib/native-player-practices'
import {privateTeamRoomId} from '@/lib/private-team-contract'
import {practiceId,validPlayerPracticeReply} from '@/lib/native-player-practice-contract'
import {readAccountJson} from '@/lib/mobile-account-auth'

const json=(data:unknown,status:number)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function series(request:Request){
 const auth=await getSignedInPlayerApiAuth(request)
 if(!auth.ok)return auth.response
 const params=new URL(request.url).searchParams,eventId=params.get('eventId')
 const scope={teamName:params.get('team')||'',leagueName:params.get('league')||'',flight:params.get('flight')||''}
 if(!practiceId(eventId)||!privateTeamRoomId(scope.leagueName))return json({ok:false},400)
 const changes=request.method==='PATCH'?(await readAccountJson(request,16000))?.changes:null
 if(request.method==='PATCH'&&(!Array.isArray(changes)||!changes.length||changes.length>6||!changes.every(validPlayerPracticeReply)))return json({ok:false},400)
 try{
  const service=getCaptainAvailabilityServiceClient()
  const access=await authorizePlayerPracticeScope(service,auth.userId,scope)
  if(!access.ok)return json({ok:false},access.status)
  const {data,error}=await service.rpc('native_player_series',{p_owner:auth.userId,p_team:scope.teamName,p_league:scope.leagueName,
   p_flight:scope.flight,p_event:eventId,p_changes:changes}).retry(false)
  if(error||data?.status!==200)return json({ok:false},[400,403,409].includes(data?.status)?data.status:503)
  if(!Array.isArray(data.ids)||!data.ids.includes(eventId)||data.ids.length>6||!data.ids.every(practiceId))return json({ok:false},503)
  const result=await loadPlayerPractices(service,auth.userId,scope,'',data.ids)
  return json(result,result.status)
 }catch{return json({ok:false},503)}
}
export {series as GET,series as PATCH}
