import type {TournamentOverview} from './native-tournament-overview'
import {eventMatchPhase,type EventDay} from './native-tournament-operations'
import {tournamentSlotMinutes} from './native-tournament-plan-contract'
import {isCompleteEventSlot,normalizeEventCourt} from './tournament-event-desk'
import {isValidCalendarDate} from './calendar-date'

export type TournamentCourtMatch={key:string;division:TournamentOverview['divisions'][number];match:TournamentOverview['divisions'][number]['matches'][number];overlap:boolean}
export type TournamentCourt={key:string;label:string;active:TournamentCourtMatch[];scheduled:TournamentCourtMatch[];finished:TournamentCourtMatch[];attention:boolean}
export type TournamentCourtState={date:string;query:string;filter:'all'|'active'|'attention';limit:number;unassignedLimit:number;expanded:Record<string,number>}
export type TournamentCourtReturn=TournamentCourtState&{court:string;scroll:number}
export type TournamentCourtAction='review'|'schedule'|'reschedule'|'queue'|'check-in'|'call'|'start'|'result'
export type TournamentRescheduleTarget={division:string;match:string;action:'reschedule';revision:string;sides:[string,string];slot:[string,string,string]}
export type TournamentCourtTarget={kind:'court-match';division:string;revision:string;match:string;action:TournamentCourtAction;expected:{a:string;b:string;date:string;time:string;court:string;phase:string};returnTo:TournamentCourtReturn}
export const newTournamentCourtState=():TournamentCourtState=>({date:'',query:'',filter:'all',limit:12,unassignedLimit:10,expanded:{}})
const minute=(m:{date:string;time:string})=>Date.parse(m.date+'T'+m.time+':00Z')/60000
const order=(a:TournamentCourtMatch,b:TournamentCourtMatch)=>a.match.date.localeCompare(b.match.date)||a.match.time.localeCompare(b.match.time)||a.division.name.localeCompare(b.division.name)||a.key.localeCompare(b.key)
const active=(row:TournamentCourtMatch)=>row.division.status==='scheduled'&&(row.match.phase==='called'||row.match.phase==='on_court')

/** Recorded activity and scheduled order only. No match end time or physical court availability is inferred. */
export function tournamentCourts(overview:TournamentOverview,selected=''){
 const rows:TournamentCourtMatch[]=overview.divisions.flatMap(division=>division.status==='open'||division.notice?[]:
  division.matches.filter(match=>division.status!=='completed'||!!match.winner).map(match=>({key:division.id+'|'+match.id,division,match,overlap:false})))
 const dates=[...new Set(rows.map(r=>r.match.date).filter(isValidCalendarDate))].sort()
 let today=''
 try{const parts=new Intl.DateTimeFormat('en-US',{timeZone:overview.zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(overview.checkedAt));today=['year','month','day'].map(type=>parts.find(p=>p.type===type)?.value).join('-')}catch{/* Keep an explicit event date when the time zone cannot be checked. */}
 const date=dates.includes(selected)?selected:rows.find(r=>active(r)&&isValidCalendarDate(r.match.date))?.match.date||dates.find(d=>d>=today)||dates.at(-1)||''
 const byCourt=new Map<string,TournamentCourtMatch[]>()
 for(const row of rows){if(!isCompleteEventSlot(row.match))continue;const key=normalizeEventCourt(row.match.court);const list=byCourt.get(key)??[];list.push(row);byCourt.set(key,list)}
 const courts:TournamentCourt[]=[]
 for(const [key,all]of byCourt){
  const unfinished=all.filter(r=>!r.match.winner).sort(order)
  // Equal fixed-length scheduled windows need only adjacent comparisons; avoid an unbounded pair list.
  for(let i=1;i<unfinished.length;i++)if(minute(unfinished[i].match)-minute(unfinished[i-1].match)<tournamentSlotMinutes){unfinished[i].overlap=true;unfinished[i-1].overlap=true}
  const current=all.filter(active).sort((a,b)=>Number(b.match.phase==='on_court')-Number(a.match.phase==='on_court')||order(a,b))
  const scheduled=all.filter(r=>!r.match.winner&&!active(r)&&r.match.date===date).sort(order)
  const finished=all.filter(r=>!!r.match.winner&&r.match.date===date).sort(order).reverse()
  if(!current.length&&!scheduled.length&&!finished.length)continue
  const relevant=[...current,...scheduled]
  courts.push({key,label:all[0].match.court,active:current,scheduled,finished,attention:current.length>1||relevant.some(r=>r.overlap||r.match.phase==='waiting')})
 }
 courts.sort((a,b)=>a.key.localeCompare(b.key,undefined,{numeric:true}))
 const incomplete=rows.filter(r=>!r.match.winner&&!isCompleteEventSlot(r.match)&&(!r.match.date||!isValidCalendarDate(r.match.date)||r.match.date===date)).sort(order)
 return {date,dates,courts,incomplete,unpublished:overview.divisions.filter(d=>d.status==='open'||!!d.notice).length}
}

export function tournamentCourtAction(row:TournamentCourtMatch,court?:TournamentCourt):TournamentCourtAction{
 if(row.division.status!=='scheduled'||row.match.winner)return 'review'
 if(!isCompleteEventSlot(row.match))return 'schedule'
 if(row.match.phase==='on_court')return 'result'
 const occupied=court?.active.some(r=>r.key!==row.key)
 if(row.overlap||occupied)return 'review'
 if(row.match.phase==='called')return 'start'
 if(row.match.phase==='ready')return 'call'
 if(row.match.ready!==false&&row.match.missing.some(m=>m.startsWith('Check-in needed: ')))return 'check-in'
 return 'review'
}

export function canRescheduleTournamentCourt(row:TournamentCourtMatch){
 return row.division.status==='scheduled'&&!row.match.winner&&isCompleteEventSlot(row.match)&&!['called','on_court','finished'].includes(row.match.phase)
}

export function canReturnTournamentCourtToQueue(row:TournamentCourtMatch){
 return row.division.status==='scheduled'&&!row.match.winner&&['called','on_court'].includes(row.match.phase)
}

/** Recheck calls before a move; the database assignment trigger also serializes racing calls. */
export function tournamentRescheduleGuard(day:EventDay,target:TournamentRescheduleTarget,write?:{revision:string;slot:{date:string;time:string;court:string}|null}){
 const m=day.plan.matches.find(m=>m.id===target.match)
 if(day.plan.division!==target.division||!m||m.winner||day.plan.divisions.find(d=>d.id===target.division)?.status!=='scheduled')return 'closed'
 if(m.a!==target.sides[0]||m.b!==target.sides[1])return 'stale'
 const slot=[m.date,m.time,m.court]
 // A lost reply may have applied the exact change already. Confirm it without another write.
 if(write&&slot.every((value,i)=>value===(write.slot?[write.slot.date,write.slot.time,write.slot.court][i]:'')))return 'saved'
 if(['called','on_court'].includes(eventMatchPhase(day,m)))return 'active'
 if(day.plan.revision!==(write?.revision??target.revision)||slot.some((value,i)=>value!==target.slot[i]))return 'stale'
 return 'ready'
}

/** A shortcut may open a review/tool only after the exact event, sides, slot and phase are rechecked. */
export function currentTournamentCourtTarget(day:EventDay,target:TournamentCourtTarget){
 if(day.plan.division!==target.division||day.revision!==target.revision)return false
 const m=day.plan.matches.find(m=>m.id===target.match),e=target.expected
 if(!m||![m.a===e.a,m.b===e.b,m.date===e.date,m.time===e.time,m.court===e.court,eventMatchPhase(day,m)===e.phase].every(Boolean))return false
 if(target.action==='review')return true
 if(day.plan.divisions.find(d=>d.id===target.division)?.status!=='scheduled'||m.winner)return false
 if(target.action==='queue')return ['called','on_court'].includes(eventMatchPhase(day,m))
 if(target.action==='schedule')return !isCompleteEventSlot(m)
 if(target.action==='reschedule')return isCompleteEventSlot(m)&&!['called','on_court'].includes(eventMatchPhase(day,m))
 if(target.action==='check-in')return eventMatchPhase(day,m)==='waiting'&&m.ready!==false&&[m.a,m.b].every(n=>day.entrants.includes(n))&&[m.a,m.b].some(n=>!day.arrivals.some(a=>a.name===n&&a.checkedIn))
 return eventMatchPhase(day,m)===(target.action==='call'?'ready':target.action==='start'?'called':'on_court')
}
