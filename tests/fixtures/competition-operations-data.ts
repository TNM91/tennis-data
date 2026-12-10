import type {ScenarioSend} from '../../mobile/src/captain-scenarios-data'
import type {TournamentPlan} from '../../lib/native-tournament-plan-contract'
import {eventMatchPhase,readEventDayWrite,type EventDay} from '../../lib/native-tournament-operations'
import type {ScheduleAcknowledgement} from '../../lib/native-schedule-acknowledgement'
import {reviewedWeatherDelay,type WeatherContext,type WeatherWrite} from '../../lib/native-weather-delay'
import {tournamentConfirmationMatches,type TournamentConfirmationState} from '../../lib/native-tournament-confirmations'

// Synthetic account-owned state. Every network boundary in the browser harness is blocked.
// SQL integration tests separately exercise the real authorization and transaction paths.
export function competitionOperationsFixture(owner:string,plan:TournamentPlan,event:string,entriesOpen=false){
 const control={writes:[] as unknown[],reads:[] as (string|null)[],loseReply:false,loseBeforeCommit:false,release:()=>{},hold:false,waiting:0,closed:0,acknowledged:'',ackWrites:0,epoch:1,overviewReads:0,overviewContactReads:0,overviewFail:false,legacyOverview:false,entryReadiness:false,contactsAvailable:true,contacts:{} as Record<string,boolean>,confirmationOverview:false,confirmationAvailable:true,confirmationStates:{} as Record<string,TournamentConfirmationState[]>}
 const extraDays:EventDay[]=[]
 if(new URL(location.href).searchParams.get('view')==='plan-operations'){
  plan.date='2099-12-12';plan.divisions[0].status=entriesOpen?'open':'scheduled'
  Object.assign(plan.matches[0],entriesOpen?{}:{date:plan.date,time:'10:00',court:'Court 1'})
 }
 const day:EventDay={owner,event,revision:plan.revision,plan,entrants:['Morgan Serve','Casey Court'],arrivals:[],calls:[],receipt:null,entries:[{id:'10000000-0000-4000-8000-000000000008',entryId:'10000000-0000-4000-8000-000000000009',division:plan.division,one:'Morgan Serve',two:'',name:'Morgan Serve',status:'confirmed',note:'',version:'v1',paired:false}]}
 const receipts=new Set<string>()
 function revision(){day.revision=(++control.epoch).toString(16).padStart(32,'0');plan.revision=day.revision}
 function weather(request:string|null):WeatherContext{return {owner,source:'tournament',id:event,name:plan.name,zone:plan.zone,revision:day.revision,receipt:request&&receipts.has(request)?request:null,matches:plan.matches.map(m=>({id:plan.division+':'+m.id,date:m.date,time:m.time,court:m.court,venue:'Northside Tennis',a:m.a,b:m.b,players:[m.a,m.b],duration:60,canDelay:!m.winner&&!day.calls.some(c=>c.match===m.id&&c.status!=='queued')}))}}
 function confirmation(resource:string):ScheduleAcknowledgement{
  const selected=[day,...extraDays].find(d=>resource.startsWith(d.plan.division+':'))??day,m=selected.plan.matches.find(m=>resource.endsWith(':'+m.id))??selected.plan.matches[0],revision=[m.date,m.time,m.court].join('|')===control.acknowledged
  const states=control.confirmationStates[resource]
  return {owner,source:'tournament',resource,title:m.a+' vs '+m.b,revision:selected.plan.revision,snapshot:{date:m.date,time:m.time,endTime:'',facility:'Northside Tennis · '+m.court,court:m.court,zone:selected.plan.zone,status:'scheduled'},open:!!m.time,canAcknowledge:true,manager:true,acknowledged:revision,previouslyAcknowledged:!!control.acknowledged,acknowledgedAt:revision?'2026-12-04T12:00:00Z':null,groups:states?[m.a,m.b].map((name,i)=>({name,linked:states[i]!=='unlinked',acknowledged:states[i]==='confirmed'})):[{name:m.a,linked:true,acknowledged:revision},{name:m.b,linked:false,acknowledged:false}]}
 }
 const send=async(options:Parameters<ScenarioSend>[0]):Promise<Awaited<ReturnType<ScenarioSend>>|undefined>=>{
  const u=new URL(options.url),write=options.data
  if(!u.pathname.endsWith('/tournaments/operations')&&!u.pathname.endsWith('/competitions/delay')&&!u.pathname.endsWith('/competitions/acknowledgement'))return undefined
  if(control.hold){control.waiting++;await new Promise<void>(resolve=>{control.release=resolve})}
  const base={ok:true,scope:'first-party',owner}
  let data:unknown
  if(u.pathname.endsWith('/tournaments/operations')){
   if(u.searchParams.get('overview')==='1'){
    control.overviewReads++
    if(options.headers?.['X-TenAceIQ-Tournament-Entries']==='1')control.overviewContactReads++
    if(control.overviewFail)return {status:503,data:{ok:false,scope:'first-party'},headers:{},url:options.url}
    const overview={owner,event,revision:day.revision,name:day.plan.name,zone:day.plan.zone,checkedAt:'2026-12-09T12:00:00Z',...(control.entryReadiness?{entryReadiness:{checkedAt:'2026-12-09T12:00:00Z',contactsAvailable:control.contactsAvailable,entries:[day,...extraDays].flatMap(item=>item.plan.divisions.find(d=>d.id===item.plan.division)?.status==='completed'?[]:item.entries.map(e=>({id:e.id,division:e.division,name:e.name,one:e.one,two:e.two,paired:e.paired,status:e.status,version:e.version,inDraw:item.entrants.includes(e.name),contact:!control.contactsAvailable?'unknown':control.contacts[e.id]?'entry-account':'missing'})))}}:{}),divisions:[day,...extraDays].map(item=>{
     const division=item.plan.divisions.find(d=>d.id===item.plan.division)!
     return {id:division.id,name:division.name,status:division.status,notice:division.drawNotice,...(control.legacyOverview?{}:{pendingEntries:division.pending}),matches:division.status==='open'||division.drawNotice?[]:item.plan.matches.map(match=>({...match,phase:eventMatchPhase(item,match),missing:match.winner||match.ready===false?[]:[...(!match.date||!match.time||!match.court?['Time or court needed']:[]),...[...new Set([match.a,match.b])].filter(name=>item.entrants.includes(name)&&!item.arrivals.some(a=>a.name===name&&a.checkedIn)).map(name=>'Check-in needed: '+name)]}))}
    })}
    const confirmations=options.headers?.['X-TenAceIQ-Tournament-Confirmations']==='1'&&control.confirmationOverview?{confirmations:{available:control.confirmationAvailable,matches:control.confirmationAvailable?tournamentConfirmationMatches(overview).map(({division,match:m})=>({division,match:m.id,groups:[m.a,m.b].map((name,i)=>({name,state:control.confirmationStates[division+':'+m.id]?.[i]??'pending'}))})):[]}}:{}
    return {status:200,data:{...base,overview:{...overview,...confirmations}},headers:{},url:options.url}
   }
   if(write){const intent=readEventDayWrite(write);control.writes.push(intent)
    if(control.loseBeforeCommit){control.loseBeforeCommit=false;throw Error('Lost response before commit')}
    if(!receipts.has(intent.request)){
     if(day.plan.divisions.find(division=>division.id===intent.division)?.status==='completed')return {status:409,data:{ok:false,scope:'first-party',code:'closed'},headers:{},url:options.url}
     if(intent.action==='arrival'){day.arrivals=day.arrivals.filter(a=>a.name!==intent.name);day.arrivals.push({name:intent.name,checkedIn:intent.checkedIn})}
     if(intent.action==='court'){const m=plan.matches.find(m=>m.id===intent.match)!;day.calls=[...day.calls.filter(call=>call.match!==m.id),{match:m.id,status:intent.status,a:m.a,b:m.b,slot:[m.date,m.time,m.court].join('|'),version:'v1'}]}
     if(intent.action==='registration'){
      const entry=day.entries.find(entry=>entry.id===intent.id)
      if(!entry)throw Error('Synthetic registration target not found.')
      Object.assign(entry,{status:intent.state,two:intent.partner,note:intent.note,name:[entry.one,intent.partner].filter(Boolean).join(' / ')})
     }
     receipts.add(intent.request);revision()
    }
    day.receipt=intent.request
   }else{control.reads.push(u.searchParams.get('division'));const request=u.searchParams.get('request');day.receipt=request&&receipts.has(request)?request:null}
   data={...base,day:extraDays.find(item=>item.plan.division===u.searchParams.get('division'))??day}
  }else if(u.pathname.endsWith('/competitions/delay')){
   if(write){const intent=write as WeatherWrite;control.writes.push(intent)
    if(!receipts.has(intent.request)){
     for(const change of reviewedWeatherDelay(weather(null),intent)){const m=plan.matches.find(m=>plan.division+':'+m.id===change.before.id)!;Object.assign(m,{date:change.after.date,time:change.after.time})}
     receipts.add(intent.request);revision()
    }
   }
   data={...base,context:weather(write?(write as WeatherWrite).request:u.searchParams.get('request'))}
  }else{
   if(write){control.ackWrites++;control.acknowledged=[plan.matches[0].date,plan.matches[0].time,plan.matches[0].court].join('|')}
   data={...base,confirmation:confirmation(u.searchParams.get('resource')!)}
  }
  if(write&&control.loseReply){control.loseReply=false;throw Error('Lost response after commit')}
  return {status:200,data:structuredClone(data),headers:{},url:options.url}
 }
 return {control,day,extraDays,send}
}
