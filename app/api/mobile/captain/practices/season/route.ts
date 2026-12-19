import {getCaptainApiAuth} from '@/lib/captain-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {readAccountJson} from '@/lib/mobile-account-auth'
import {privateTeamRoomId} from '@/lib/private-team-contract'
import {isValidCalendarDate} from '@/lib/calendar-date'
import {practiceId,practiceStamp} from '@/lib/native-player-practice-contract'
import {practiceLineupPairs,practiceSeason} from '@/lib/practice-season'

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(request:Request){
 const auth=await getCaptainApiAuth(request)
 if(!auth.ok)return auth.response
 const body=await readAccountJson(request,16384)
 if(!body)return json({ok:false},400)
 const {team,league,flight,start,end,roster,eventId,revision}=body
 if((eventId!==undefined||revision!==undefined)&&(!practiceId(eventId)||!practiceStamp(revision)||roster!==undefined||start===undefined||end===undefined))return json({ok:false},400)
 if(roster!==undefined&&(!Array.isArray(roster)||roster.length>250||!roster.every(id=>practiceId(id))||new Set(roster).size!==roster.length||start!==undefined||end!==undefined))return json({ok:false},400)
 if(typeof team!=='string'||!team.trim()||team.length>100||typeof flight!=='string'||flight.length>60||
  typeof league!=='string'||!privateTeamRoomId(league)||
  ((start!==undefined||end!==undefined)&&(typeof start!=='string'||typeof end!=='string'||
   !isValidCalendarDate(start)||!isValidCalendarDate(end)||start>end||Date.parse(end)-Date.parse(start)>365*86400000)))return json({ok:false},400)
 try{
  const service=getCaptainAvailabilityServiceClient()
  const eligible:{id:string;name:string}[]=[],profiles:string[]=[]
  let rotation:undefined|{eventId:string;snapshot:string}
  if(practiceId(eventId)&&practiceStamp(revision)){
   // Only resolve invitees after the courts RPC verifies ownership, team, revision and capacity.
   const court=await service.rpc('practice_courts',{
    p_owner:auth.userId,p_event:eventId,p_room:privateTeamRoomId(league),p_team:team,p_flight:flight,p_revision:revision
   }).retry(false)
   const state=court.data
   const opener:{round?:number;seat:number;id:string}[]=(state?.plan??[]).filter((s:{round?:number})=>(s.round??1)===1)
   // A fresh five-player draft uses a trio and singles. Never convert a saved singles plan.
   const doubles=opener.length?opener.some(s=>s.seat===4):state?.players?.length!==5
   if(!court.error&&state&&!state.archive&&!state.live&&doubles&&Array.isArray(state.players)&&state.players.length>=4&&state.players.length<=250){
    const people:{id:string;name:string}[]=state.players
    const links=await service.from('captain_practice_invitees').select('id,profile_id').eq('event_id',eventId).limit(251)
    if(!links.error&&links.data&&links.data.length<=250){
     for(const player of people){
      const profile=links.data.find(row=>row.id===player.id)?.profile_id
      if(!practiceId(profile)||links.data.filter(row=>row.profile_id===profile).length!==1)continue
      profiles.push(profile)
      eligible.push({id:player.id,name:player.name})
     }
     rotation={eventId,snapshot:state.snapshot}
    }
   }
  }
  const {data,error}=await service.rpc('practice_season',{
   p_owner:auth.userId,p_room:privateTeamRoomId(league),p_team:team,p_flight:flight,p_start:start??null,p_end:end??null,p_roster:roster??(profiles.length?profiles:null)
  }).retry(false)
  if(error||!data)return json({ok:false},error?503:403)
  if(Array.isArray(roster))return json({ok:true,owner:auth.userId,pairs:practiceLineupPairs(data,roster)})
  return json({ok:true,owner:auth.userId,result:practiceSeason(data,eligible),rotation})
 }catch{return json({ok:false},503)}
}
