import {getCaptainApiAuth} from '@/lib/captain-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {readAccountJson} from '@/lib/mobile-account-auth'
import {privateTeamRoomId} from '@/lib/private-team-contract'
import {isValidCalendarDate} from '@/lib/calendar-date'
import {practiceId} from '@/lib/native-player-practice-contract'
import {practiceLineupPairs,practiceSeason} from '@/lib/practice-season'

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(request:Request){
 const auth=await getCaptainApiAuth(request)
 if(!auth.ok)return auth.response
 const body=await readAccountJson(request,16384)
 if(!body)return json({ok:false},400)
 const {team,league,flight,start,end,roster}=body
 if(roster!==undefined&&(!Array.isArray(roster)||roster.length>250||!roster.every(id=>practiceId(id))||new Set(roster).size!==roster.length||start!==undefined||end!==undefined))return json({ok:false},400)
 if(typeof team!=='string'||!team.trim()||team.length>100||typeof flight!=='string'||flight.length>60||
  typeof league!=='string'||!privateTeamRoomId(league)||
  ((start!==undefined||end!==undefined)&&(typeof start!=='string'||typeof end!=='string'||
   !isValidCalendarDate(start)||!isValidCalendarDate(end)||start>end||Date.parse(end)-Date.parse(start)>365*86400000)))return json({ok:false},400)
 try{
  const {data,error}=await getCaptainAvailabilityServiceClient().rpc('practice_season',{
   p_owner:auth.userId,p_room:privateTeamRoomId(league),p_team:team,p_flight:flight,p_start:start??null,p_end:end??null,p_roster:roster??null
  }).retry(false)
  if(error||!data)return json({ok:false},error?503:403)
  if(Array.isArray(roster))return json({ok:true,owner:auth.userId,pairs:practiceLineupPairs(data,roster)})
  return json({ok:true,owner:auth.userId,result:practiceSeason(data)})
 }catch{return json({ok:false},503)}
}
