import {getCaptainApiAuth} from '@/lib/captain-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {authorizeNativeCaptainScope} from '@/lib/native-captain-workspace'
import {privateTeamRoomId} from '@/lib/private-team-contract'
import {validPracticeEditId} from '@/lib/native-practice-edit'

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
const mark=(v:unknown)=>v===null||typeof v==='boolean'

async function attendance(request:Request){
 const auth=await getCaptainApiAuth(request)
 if(!auth.ok)return auth.response
 const params=new URL(request.url).searchParams
 const teamName=params.get('team')||'',leagueName=params.get('league')||'',flight=params.get('flight')||''
 const eventId=params.get('eventId'),stamp=params.get('stamp')
 if(!privateTeamRoomId(leagueName)||!validPracticeEditId(eventId)||!stamp||!Number.isFinite(Date.parse(stamp)))return json({ok:false},400)
 let changes=null
 if(request.method==='PATCH'){
  const body=(await request.json().catch(()=>null))?.changes
  if(!Array.isArray(body)||!body.length||body.length>250||body.some(x=>!validPracticeEditId(x?.id)||!mark(x.present)||!mark(x.expected)))return json({ok:false},400)
  changes=body.map(({id,present,expected})=>({id,present,expected}))
 }
 try{
  const service=getCaptainAvailabilityServiceClient()
  const access=await authorizeNativeCaptainScope(service,auth.userId,{teamName,leagueName,flight})
  if(!access.ok)return json({ok:false},access.status)
  const {data,error}=await service.rpc(params.get('arrivals')==='1'?'practice_roll_with_arrivals':'native_practice_roll',{p_owner:auth.userId,p_team:teamName,p_league:leagueName,p_flight:flight,p_event:eventId,p_stamp:stamp,p_changes:changes})
  if(error)return json({ok:false},503)
  if(!data)return json({ok:false},409)
  return json({ok:true,owner:auth.userId,eventId,marks:data})
 }catch{return json({ok:false},503)}
}
export {attendance as GET,attendance as PATCH}
