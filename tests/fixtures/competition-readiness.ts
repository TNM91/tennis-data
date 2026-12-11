import type {SupabaseClient} from '@supabase/supabase-js'
import {openCompetitions} from '../../mobile/src/competitions-view'
import {openPlayerPractices} from '../../mobile/src/player-practices-view'
import type {ScheduleAcknowledgement} from '../../lib/native-schedule-acknowledgement'
import type {ScheduleChanges} from '../../lib/native-schedule-change-contract'
import type {LeagueScheduleChange,LeagueScheduleReview} from '../../lib/native-league-schedule-contract'
import {competitionOwner as owner,competitionSnapshot,competitionDetail} from './competitions-data'
import {installScheduleRequestsFixture} from './schedule-requests'
import type {ScenarioSend} from '../../mobile/src/captain-scenarios-data'
const id=(n:number)=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0')
const leagueId='tiq-native-league-'+id(1),practiceId=id(8),scope={teamName:'Baseline Aces',leagueName:'Private team '+id(9),flight:'4.0'}
const state={active:true,owner,writes:0,confirmation:'',time:'18:30',release:()=>{},hold:false,court:'',extraConfirmed:false,contactConfirmed:false,ackReads:0,practiceStatus:'confirmed' as 'confirmed'|'cancelled',roundMode:'single' as 'single'|'mixed'|'later'|'empty'|'full'|'confirmed'|'closed',roundMore:false,roundReversed:false,scheduleReads:0,competitionReads:0,scheduleWrites:[] as LeagueScheduleChange[],loseScheduleReply:false,failCompetition:false,canSchedule:true,holdSchedule:false,releaseSchedule:()=>{},scheduleSettled:0,ackDenied:false,
 holdAckResponse:false,heldAckResponses:[] as (()=>void)[],releasedAckResponses:0,ackConflict:'' as ''|'stale'|'closed',ackPosts:0,
 holdScheduleRead:false,heldScheduleReads:[] as (()=>void)[],releasedScheduleReads:0,
 scheduleConflict:'' as ''|'stale'|'overlap',scheduleRequests:[] as LeagueScheduleChange[],failScheduleRead:false,denyScheduleRead:false}
const historyState={changes:undefined as ScheduleChanges|undefined}
const client={auth:{getSession:async()=>({data:{session:{user:{id:state.owner},access_token:'fixture-only'}}})}} as unknown as SupabaseClient
const match={id:id(2),date:'2099-12-12',time:'18:30',facility:'Northside Tennis Club',court:'',a:'Baseline Aces',b:'Rally Crew',status:'coordinator_set',duration:120,aId:id(3),bId:id(4),venueId:id(5),version:'2026-12-04T10:00:00Z'}
const schedule:LeagueScheduleReview={owner,leagueId,name:'Northside Winter League',format:'team',zone:'America/Chicago',startsOn:'2099-12-01',endsOn:'2099-12-31',defaultTime:'18:30',defaultVenueId:id(5),entries:[{id:id(3),name:match.a},{id:id(4),name:match.b}],venues:[{id:id(5),name:'Northside Tennis Club',detail:'123 Court Drive'}],matches:[match]}
function acknowledgement(source:'league'|'practice',resource:string):ScheduleAcknowledgement{
 const practice=source==='practice',confirmed=state.confirmation===state.time
 return {owner,source,resource,title:practice?'Friday practice':match.a+' vs '+match.b,revision:'1'.repeat(32),snapshot:{date:'2099-12-12',time:state.time,endTime:'20:00',facility:match.facility,zone:'America/Chicago',status:practice?state.practiceStatus:'coordinator_set',...(!practice?{court:state.court}:{})},open:practice?state.practiceStatus!=='cancelled':!!state.court,canAcknowledge:practice,manager:!practice,acknowledged:practice&&confirmed,previouslyAcknowledged:practice&&!!state.confirmation,acknowledgedAt:practice&&confirmed?'2026-12-04T12:00:00Z':null,groups:practice?[]:[{name:match.a,linked:true,acknowledged:state.contactConfirmed},{name:match.b,linked:false,acknowledged:false},...(state.extraConfirmed?[{name:'Topspin Crew',linked:true,acknowledged:true}]:[])]}
}
function roundMatches():ScheduleAcknowledgement[]{
 const base=acknowledgement('league',match.id),complete={...base,open:true,snapshot:{...base.snapshot,court:'Court 3'}}
 const settled={...complete,groups:complete.groups.map(group=>({...group,linked:true,acknowledged:true}))}
 if(state.roundMode==='empty')return []
 if(state.roundMode==='confirmed')return [settled]
 if(state.roundMode==='closed')return [{...base,open:false,snapshot:{...base.snapshot,status:'cancelled'}},{...base,resource:id(11),title:'Northside vs Southside',open:false,snapshot:{...base.snapshot,status:'completed'}}]
 if(state.roundMode==='later')return [{...settled,resource:id(11),title:'Court Kings vs Baseline Crew'},base]
 if(state.roundMode==='full')return Array.from({length:25},(_,index)=>({...base,resource:id(100+index),title:'Match '+(index+1)}))
 if(state.roundMode!=='mixed')return [base]
 const mixed=[base,
  {...complete,resource:id(11),title:'Northside vs Southside',groups:[{name:'Northside',linked:true,acknowledged:false},{name:'Southside',linked:true,acknowledged:true}]},
  {...complete,resource:id(12),title:'Spin Crew vs Net Set',groups:[{name:'Spin Crew',linked:false,acknowledged:false},{name:'Net Set',linked:false,acknowledged:false}]},
  {...settled,resource:id(13),title:'Court Kings vs Baseline Crew'},
  {...complete,resource:id(14),title:'Topspin vs Rally',groups:[]}]
 return state.roundReversed?mixed.reverse():mixed
}
const send:ScenarioSend=async options=>{
 const u=new URL(options.url),p=u.searchParams;let data:unknown
 if(u.pathname.endsWith('/schedule-requests'))return requestSender!(options)
 if(u.pathname.endsWith('/acknowledgement')){
  if(options.method==='GET')state.ackReads++
  if(options.method==='POST')state.ackPosts++
  if(state.hold)await new Promise<void>(resolve=>state.release=resolve)
  if(state.ackDenied)return {status:403,data:{ok:false,scope:'first-party',code:'forbidden'},headers:{},url:options.url}
  if(options.method==='POST'){
   state.writes++
   if(state.ackConflict)return {status:409,data:{ok:false,scope:'first-party',code:state.ackConflict},headers:{},url:options.url}
   state.confirmation=state.time
  }
  const source=p.get('source') as 'league'|'practice',resource=p.get('resource')!
  data={ok:true,scope:'first-party',confirmation:resource.startsWith('round:')?{owner,source,resource,title:schedule.name,round:roundMatches(),more:state.roundMore}:source==='league'?roundMatches().find(item=>item.resource===resource)??acknowledgement(source,resource):acknowledgement(source,resource)}
  if(source==='league'&&!resource.startsWith('round:')&&historyState.changes)(data as {confirmation:ScheduleAcknowledgement}).confirmation.changes=historyState.changes
  if(options.method==='GET'&&state.holdAckResponse){
   data=JSON.parse(JSON.stringify(data))
   await new Promise<void>(resolve=>state.heldAckResponses.push(resolve));state.releasedAckResponses++
  }
 }else if(u.pathname.endsWith('/schedule')){
  if(options.method==='POST'){
   const input=options.data as LeagueScheduleChange
   if(input.leagueId!==leagueId)throw Error('Unexpected league write')
   state.scheduleRequests.push(structuredClone(input))
   if(state.scheduleConflict)return {status:409,data:{ok:false,releaseScope:'first-party',message:state.scheduleConflict==='stale'?'This match or season changed. Refresh the schedule and try again.':'A participant or court is already booked in this league during that time. Choose another slot.'},headers:{},url:options.url}
   if(input.matchId!==match.id||input.leagueId!==leagueId)throw Error('Unexpected match write')
   state.writes++;state.scheduleWrites.push(input)
   const venue=schedule.venues.find(venue=>venue.id===input.venueId);if(!venue)throw Error('Unexpected venue')
   Object.assign(match,{date:input.date,time:input.time,court:input.court,duration:input.duration,venueId:input.venueId,facility:venue.name,status:'coordinator_set',version:'2026-12-05T15:00:00Z'})
   state.time=input.time;state.court=input.court;state.confirmation=''
   if(state.holdSchedule)await new Promise<void>(resolve=>state.releaseSchedule=resolve)
   state.scheduleSettled++
   if(state.loseScheduleReply)throw Error('The committed save reply was lost')
   data={ok:true,owner,leagueId,requestId:input.requestId,match,notified:input.notify?1:0,unreachable:1,releaseScope:'first-party'}
  }else{
   state.scheduleReads++
   if(state.failScheduleRead||state.denyScheduleRead)return {status:state.denyScheduleRead?403:503,data:{ok:false,releaseScope:'first-party',message:state.denyScheduleRead?'Only the coordinator of this active league can schedule matches.':'The schedule couldn’t load. Try again.'},headers:{},url:options.url}
   data={ok:true,...schedule,releaseScope:'first-party'}
   if(state.holdScheduleRead){data=JSON.parse(JSON.stringify(data));await new Promise<void>(resolve=>state.heldScheduleReads.push(resolve));state.releasedScheduleReads++}
  }
 }
 else if(u.pathname.endsWith('/practices')){
  if(options.method!=='GET')throw Error('Unexpected RSVP write')
  data={ok:true,owner,scope,more:false,practices:[{id:practiceId,title:'Friday practice',date:'2099-12-12',time:state.time,endTime:'20:00',facility:match.facility,focus:'Return depth',status:state.practiceStatus,updatedAt:'2026-12-04T10:00:00Z',capacity:8,inCount:1,waitlistCount:0,mine:{id:id(10),name:'Morgan Serve',response:'unanswered',displayStatus:'unanswered',note:'',confirmedAt:null,updatedAt:'2026-12-04T10:00:00Z'}}]}
 }else{
  state.competitionReads++;if(state.failCompetition)throw Error('Competition read unavailable')
  const snapshot=competitionSnapshot(),league={...snapshot.leagues[0],id:leagueId,name:schedule.name,startsOn:schedule.startsOn,endsOn:schedule.endsOn}
  snapshot.leagues=[league];snapshot.scope=p.get('scope')==='discover'?'discover':'mine';snapshot.connections=[{leagueId,kind:'organizer',status:'active'}]
  if(p.get('league')){snapshot.detail={...competitionDetail(),league,fixtures:[match],results:[],standings:[]};if(state.canSchedule)snapshot.canScheduleMatches=true;else delete snapshot.canScheduleMatches}
  data={ok:true,...snapshot,releaseScope:'first-party'}
 }
 return {status:200,data,headers:{},url:options.url}
}
// Capacitor's web transport is replaced at its fetch boundary; no production URL is reached.
window.fetch=async(input,init)=>{
 const url=typeof input==='string'?input:input instanceof URL?input.href:input.url
 const result=await send({url,method:init?.method??'GET',...(init?.body?{data:JSON.parse(String(init.body))}:{})})
 return Response.json(result.data,{status:result.status})
}
document.querySelector('#app')!.innerHTML='<h1>My tennis</h1><button id="league">League</button><button id="practice">Practice</button>'
let panel:{back:()=>unknown;dispose:()=>void}|null=null
document.querySelector<HTMLButtonElement>('#league')!.onclick=()=>panel=openCompetitions(client,owner,()=>state.active,'mine',undefined,send)
document.querySelector<HTMLButtonElement>('#practice')!.onclick=()=>panel=openPlayerPractices(client,owner,scope,()=>state.active,()=>{},'','Back to team',practiceId)
Object.assign(window,{readinessFixture:{state,schedule,historyState,back:()=>panel?.back(),dispose:()=>panel?.dispose()}})
const requestSender=installScheduleRequestsFixture({organizer:owner,match:match.id,league:leagueId}).sendAsOrganizer
