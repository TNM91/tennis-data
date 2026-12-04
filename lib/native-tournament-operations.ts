import {maxTournamentDivisions} from './native-tournament-setup-contract'
import {lineupRecord} from './native-captain-lineup-contract'
import {nativeTournamentPublicationId} from './native-tournament-draft-contract'
import {nativeTournamentPlan} from './native-tournament-draw-plan'
import {readTournamentPlan,tournamentMatchId,type TournamentPlan} from './native-tournament-plan-contract'

const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)
const text=(v:unknown,max=300)=>{if(typeof v!=='string'||v.length>max||/\p{Cc}/u.test(v))throw Error('Refresh the event desk.');return v}
const list=(v:unknown,max:number)=>{if(!Array.isArray(v)||v.length>max)throw Error('Event desk is too large.');return v}
export type DeskEntry={id:string;entryId:string|null;division:string;one:string;two:string;name:string;status:'pending'|'confirmed'|'waitlisted'|'withdrawn';note:string;version:string;paired:boolean}
export type EventCall={match:string;status:'queued'|'called'|'on_court';a:string;b:string;slot:string;version:string}
export type EventDay={owner:string;event:string;revision:string;plan:TournamentPlan;entrants:string[];arrivals:{name:string;checkedIn:boolean}[];calls:EventCall[];entries:DeskEntry[];receipt:string|null}
export type EventDayWrite={request:string;revision:string;division:string}&(
 {action:'arrival';name:string;checkedIn:boolean}|
 {action:'court';match:string;status:EventCall['status']}|
 {action:'registration';id:string;state:DeskEntry['status'];partner:string;partnerRating:number|null;note:string;confirmed:boolean}
)
export function readEventDayWrite(value:unknown):EventDayWrite{
 const r=lineupRecord(value)
 if(!uuid(r.request)||!digest(r.revision)||!nativeTournamentPublicationId(r.division,'division'))throw Error('Choose the current event.')
 const base={request:r.request,revision:r.revision,division:r.division}
 const exact=(fields:string[])=>{if(Object.keys(r).sort().join('|')!==['request','revision','division','action',...fields].sort().join('|'))throw Error('Check the desk action.')}
 if(r.action==='arrival'){exact(['name','checkedIn']);if(typeof r.checkedIn!=='boolean')throw Error('Check the arrival.');return {...base,action:r.action,name:text(r.name,200),checkedIn:r.checkedIn}}
 if(r.action==='court'){exact(['match','status']);if(!tournamentMatchId(r.match)||!['queued','called','on_court'].includes(String(r.status)))throw Error('Choose a court action.');return {...base,action:r.action,match:r.match,status:r.status as EventCall['status']}}
 if(r.action!=='registration')throw Error('Choose a desk action.')
 exact(['id','state','partner','partnerRating','note','confirmed'])
 if(!uuid(r.id)||!['confirmed','waitlisted','withdrawn'].includes(String(r.state))||typeof r.confirmed!=='boolean'||
  r.partnerRating!==null&&(typeof r.partnerRating!=='number'||r.partnerRating<1||r.partnerRating>7||r.partnerRating*2%1))throw Error('Check entry details.')
 const partner=text(r.partner,90).replace(/\s+/g,' ').trim(),note=text(r.note).trim()
 if(!note||partner.includes('/'))throw Error('Add an organizer note.')
 return {...base,action:r.action,id:r.id,state:r.state as DeskEntry['status'],partner,partnerRating:r.partnerRating as number|null,note,confirmed:r.confirmed}
}

export function eventDayFromRaw(value:unknown,owner:string,event:string,selection?:string):EventDay{
 const raw=lineupRecord(value),data=raw.plan as Parameters<typeof nativeTournamentPlan>[0]
 if(!digest(raw.revision)||!data||!Array.isArray(data.divisions)||data.divisions.length>maxTournamentDivisions)throw Error('Event desk unavailable.')
 const result=nativeTournamentPlan(data,selection)
 if(!result.plan||result.code)throw Error('Choose a current division.')
 const plan=result.plan,division=data.divisions.find(row=>row.id===plan.division)!
 const entrants=list(division.entrants,64).map(v=>text(v,200))
 const arrivals=list(raw.arrivals,1024).flatMap(value=>{
  const r=lineupRecord(value);if(typeof r.checkedIn!=='boolean')throw Error('Arrival unavailable.')
  return r.division===plan.division?[{name:text(r.name,200),checkedIn:r.checkedIn}]:[]
 })
 const calls:EventCall[]=list(raw.calls,8000).flatMap(value=>{
  const r=lineupRecord(value);if(!['queued','called','on_court'].includes(String(r.status)))throw Error('Court status unavailable.')
  if(r.division!==plan.division)return []
  if(!tournamentMatchId(r.match))throw Error('Court match unavailable.')
  return [{match:r.match,status:r.status as EventCall['status'],a:text(r.a,200),b:text(r.b,200),slot:text(r.slot,220),version:text(r.version,80)}]
 })
 const entries:DeskEntry[]=list(raw.entries,1024).flatMap(value=>{
  const r=lineupRecord(value)
  if(r.division!==plan.division)return []
  if(!uuid(r.id)||r.entryId!==null&&!uuid(r.entryId)||!['pending','confirmed','waitlisted','withdrawn'].includes(String(r.status)))throw Error('Entry unavailable.')
  return [{id:r.id,entryId:r.entryId as string|null,division:plan.division,one:text(r.one,90),two:text(r.two,90),name:text(r.name,200),status:r.status as DeskEntry['status'],note:text(r.note),version:text(r.version,80),paired:r.paired===true}]
 })
 if(new Set(entries.map(e=>e.id)).size!==entries.length||new Set(arrivals.map(e=>e.name)).size!==arrivals.length||new Set(calls.map(e=>e.match)).size!==calls.length)throw Error('Ambiguous event desk.')
 if(raw.receipt!==null&&!uuid(raw.receipt))throw Error('Receipt unavailable.')
 return {owner,event,revision:raw.revision,plan,entrants,arrivals,calls,entries,receipt:raw.receipt as string|null}
}
export function eventMatchPhase(day:EventDay,match:TournamentPlan['matches'][number]){
 if(match.winner)return 'finished' as const
 const slot=[match.date,match.time,match.court].join('|'),call=day.calls.find(row=>row.match===match.id)
 if(call&&call.a===match.a&&call.b===match.b&&call.slot===slot&&call.status!=='queued')return call.status
 return match.ready!==false&&!!match.court&&!!match.date&&!!match.time&&[match.a,match.b].every(name=>day.arrivals.some(row=>row.name===name&&row.checkedIn))?'ready' as const:'waiting' as const
}
export function readEventDaySnapshot(value:unknown,owner:string,event:string):EventDay{
 const r=lineupRecord(value)
 if(r.owner!==owner||r.event!==event||!owner||!digest(r.revision)||r.receipt!==null&&!uuid(r.receipt))throw Error('Event desk account changed.')
 const plan=readTournamentPlan(r.plan)
 const entrants=list(r.entrants,64).map(v=>text(v,200))
 const arrivals=list(r.arrivals,64).map(value=>{const a=lineupRecord(value);if(typeof a.checkedIn!=='boolean'||!entrants.includes(String(a.name)))throw Error('Arrival changed.');return {name:text(a.name,200),checkedIn:a.checkedIn}})
 const entries=list(r.entries,1024).map(value=>{const e=lineupRecord(value);if(!uuid(e.id)||e.entryId!==null&&!uuid(e.entryId)||e.division!==plan.division||!['pending','confirmed','waitlisted','withdrawn'].includes(String(e.status))||typeof e.paired!=='boolean')throw Error('Entry changed.');return {id:e.id,entryId:e.entryId as string|null,division:plan.division,one:text(e.one,90),two:text(e.two,90),name:text(e.name,200),status:e.status as DeskEntry['status'],note:text(e.note),version:text(e.version,80),paired:e.paired}})
 const calls=list(r.calls,500).map(value=>{const c=lineupRecord(value);if(!tournamentMatchId(c.match)||!['queued','called','on_court'].includes(String(c.status)))throw Error('Court call changed.');return {match:c.match,status:c.status as EventCall['status'],a:text(c.a,200),b:text(c.b,200),slot:text(c.slot,220),version:text(c.version,80)}})
 if(new Set(entrants).size!==entrants.length||new Set(arrivals.map(a=>a.name)).size!==arrivals.length||new Set(entries.map(e=>e.id)).size!==entries.length||new Set(calls.map(c=>c.match)).size!==calls.length)throw Error('Ambiguous event desk.')
 return {owner,event,revision:r.revision,plan,entrants,arrivals,entries,calls,receipt:r.receipt as string|null}
}
