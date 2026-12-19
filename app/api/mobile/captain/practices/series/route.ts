import {getCaptainApiAuth} from '@/lib/captain-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {readAccountJson} from '@/lib/mobile-account-auth'
import {practiceId} from '@/lib/native-player-practice-contract'
import {privateTeamRoomId} from '@/lib/private-team-contract'
import {practiceReminderHref} from '@/lib/native-practice-reminder-contract'

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(request:Request){
 const auth=await getCaptainApiAuth(request)
 if(!auth.ok)return auth.response
 const body=await readAccountJson(request)
 if(!body)return json({ok:false},400)
 const {eventId,team,league,flight,step,total,action,snapshot,requestId,personId}=body
 if(!practiceId(eventId)||typeof team!=='string'||!team.trim()||team.length>100||typeof flight!=='string'||flight.length>60||
    typeof league!=='string'||!privateTeamRoomId(league)||/[\u0000-\u001f\u007f]/.test(team+flight)||
    (step!==7&&step!==14)||(total!==2&&total!==4&&total!==6)||
    (action!=='preview'&&action!=='create'&&action!=='stop'&&action!=='offers'&&action!=='offer')||
    (action==='offer'&&!practiceId(personId))||
    (action!=='preview'&&(typeof snapshot!=='string'||!(/^[a-f0-9]{32}$/).test(snapshot)))||
    (action==='create'&&!practiceId(requestId)))return json({ok:false},400)
 const id=action==='create'&&practiceId(requestId)?requestId:null
 try{
  const {data,error}=await getCaptainAvailabilityServiceClient().rpc('native_practice_series',{
   p_owner:auth.userId,p_room:privateTeamRoomId(league),p_team:team,p_flight:flight,p_event:eventId,
   p_step:step,p_total:total,p_action:action,p_snapshot:snapshot??null,p_request:action==='offer'?personId:id,
   p_href:action==='offer'?practiceReminderHref({teamName:team,leagueName:league,flight},eventId,crypto.randomUUID()):id?practiceReminderHref({teamName:team,leagueName:league,flight},id,id):null,
  }).retry(false)
  if(error||data?.status!==200)return json({ok:false},[400,403,409].includes(data?.status)?data.status:503)
  return json({ok:true,owner:auth.userId,eventId,result:data})
 }catch{return json({ok:false},503)}
}
