import {writeFirstPartyChat} from '@/lib/first-party-team-chat'
import {recapText} from '@/lib/practice-recap-card'
import {getCaptainApiAuth} from '@/lib/captain-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {readAccountJson} from '@/lib/mobile-account-auth'
import {practiceId,practiceStamp} from '@/lib/native-player-practice-contract'
import {privateTeamRoomId} from '@/lib/private-team-contract'
import {practiceReminderHref} from '@/lib/native-practice-reminder-contract'

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(request:Request){
 const auth=await getCaptainApiAuth(request)
 if(!auth.ok)return auth.response
 const body=await readAccountJson(request,144000)
 if(!body)return json({ok:false},400)
 const share=body.action==='share'
 const options=body.options as {attendance:boolean;scores:boolean}|undefined
 if(share&&(!options||typeof options.attendance!=='boolean'||typeof options.scores!=='boolean'||
  !practiceId(body.messageId)||typeof body.preview!=='string'||body.preview.length>2400))return json({ok:false},400)
 const score=body.score as {round:number;court:number;a:number;b:number;clear?:boolean}|undefined
 if(body.action==='score'&&(!score||!Number.isInteger(score.round)||score.round<1||score.round>6||
   !Number.isInteger(score.court)||score.court<1||score.court>999||score.clear!==true&&
   (![score.a,score.b].every(n=>Number.isInteger(n)&&n>=0&&n<=99)||score.a+score.b===0)))return json({ok:false},400)
 const {team,league,flight,eventId,revision,snapshot,plan,action,minutes}=body
 if(typeof team!=='string'||!team.trim()||team.length>100||typeof flight!=='string'||flight.length>60||
  typeof league!=='string'||!privateTeamRoomId(league)||!practiceId(eventId)||!practiceStamp(revision)||
  (action!==undefined&&(plan!==undefined||typeof action!=='string'||!['start','pause','resume','next','finish','score','share'].includes(action)||
   typeof snapshot!=='string'||!/^[a-f0-9]{32}$/.test(snapshot)||action==='start'&&
   (typeof minutes!=='number'||!Number.isInteger(minutes)||minutes<1||minutes>90)))||
  (plan!==undefined&&(!Array.isArray(plan)||plan.length<2||plan.length>1500||typeof snapshot!=='string'||
   !/^[a-f0-9]{32}$/.test(snapshot)||plan.some(x=>!practiceId(x?.id)||(x.round!==undefined&&(!Number.isInteger(x.round)||x.round<1||x.round>6))||!Number.isInteger(x.court)||x.court<1||x.court>999||
    !Number.isInteger(x.seat)||x.seat<1||x.seat>4))))return json({ok:false},400)
 try{
  const service=getCaptainAvailabilityServiceClient()
  const {data,error}=await service.rpc('practice_courts',{
   p_owner:auth.userId,p_event:eventId,p_room:privateTeamRoomId(league),p_team:team,p_flight:flight,p_revision:revision,
   p_score:action==='score'&&score?{round:score.round,court:score.court,...(score.clear===true?{clear:true}:{a:score.a,b:score.b})}:null,
   p_action:share?null:action??null,p_minutes:action==='start'?minutes:null,p_snapshot:plan||action?snapshot:null,p_plan:Array.isArray(plan)?plan.map(({id,court,seat,round=1})=>({id,court,seat,round})):null,
   p_href:plan?practiceReminderHref({teamName:team,leagueName:league,flight},eventId,crypto.randomUUID()):null
  }).retry(false)
  if(error||!data)return json({ok:false},error?503:409)
  if(share&&options){
   const text=recapText(data,options)
   if(!text||data.snapshot!==snapshot||text!==body.preview)return json({ok:false},409)
   const sent=await writeFirstPartyChat(service,auth.userId,privateTeamRoomId(league),{action:'send',body:text,clientMessageId:body.messageId})
   if(!sent.ok||!('message' in sent)||!sent.message||typeof sent.message!=='object'||!practiceId(sent.message.id))return json({ok:false},sent.ok?503:sent.status)
   return json({ok:true,owner:auth.userId,eventId,result:{posted:sent.message.id}})
  }
  return json({ok:true,owner:auth.userId,eventId,result:data})
 }catch{return json({ok:false},503)}
}
