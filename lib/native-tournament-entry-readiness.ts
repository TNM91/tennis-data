import {lineupRecord} from './native-captain-lineup-contract'
import {courtAccountId} from './native-court-result-contract'
import {eventDayFromRaw} from './native-tournament-operations'

export type TournamentEntryReadyRow={id:string;division:string;name:string;one:string;two:string;paired:boolean;status:'pending'|'confirmed'|'waitlisted'|'withdrawn';version:string;inDraw:boolean;contact:'entry-account'|'missing'|'unknown'}
export type TournamentEntryReadiness={checkedAt:string;contactsAvailable:boolean;entries:TournamentEntryReadyRow[]}
export type TournamentEntryIssue='placement'|'waitlist'|'contacts'
export const tournamentEntryIssues=(e:TournamentEntryReadyRow):TournamentEntryIssue[]=>[
 ...((e.status==='confirmed'&&!e.inDraw||e.status!=='confirmed'&&e.inDraw)?['placement' as const]:[]),
 ...(e.status==='waitlisted'?['waitlist' as const]:[]),
 ...(['confirmed','waitlisted'].includes(e.status)&&(e.contact!=='entry-account'||e.paired)?['contacts' as const]:[]),
]
export function tournamentEntryReadinessFromRaw(value:unknown,owner:string,event:string,contacts?:Map<string,boolean>):TournamentEntryReadiness{
 const first=eventDayFromRaw(value,owner,event)
 const entries=first.plan.divisions.flatMap(d=>{
  if(d.status==='completed')return []
  const day=d.id===first.plan.division?first:eventDayFromRaw(value,owner,event,d.id)
  return day.entries.map(e=>({id:e.id,division:d.id,name:e.name,one:e.one,two:e.two,paired:e.paired,status:e.status,version:e.version,
   inDraw:day.entrants.includes(e.name),contact:contacts?.has(e.id)?contacts.get(e.id)?'entry-account' as const:'missing' as const:'unknown' as const}))
 })
 return {checkedAt:new Date().toISOString(),contactsAvailable:contacts!==undefined,entries}
}
export function readTournamentEntryReadiness(value:unknown,divisions:string[]):TournamentEntryReadiness{
 const r=lineupRecord(value)
 if(typeof r.checkedAt!=='string'||r.checkedAt.length>80||!Number.isFinite(Date.parse(r.checkedAt))||typeof r.contactsAvailable!=='boolean'||!Array.isArray(r.entries)||r.entries.length>1024)throw Error('Entry readiness unavailable.')
 const text=(v:unknown,max:number)=>{if(typeof v!=='string'||!v.trim()||v.length>max||/\p{Cc}/u.test(v))throw Error('Entry readiness changed.');return v}
 const entries=r.entries.map((value):TournamentEntryReadyRow=>{
  const e=lineupRecord(value)
  if(!courtAccountId(e.id)||!divisions.includes(String(e.division))||typeof e.paired!=='boolean'||typeof e.inDraw!=='boolean'||
   !['pending','confirmed','waitlisted','withdrawn'].includes(String(e.status))||!['entry-account','missing','unknown'].includes(String(e.contact))||
   !r.contactsAvailable&&e.contact!=='unknown'||typeof e.two!=='string'||e.two.length>90||/\p{Cc}/u.test(e.two)||!e.paired&&e.two)throw Error('Entry readiness changed.')
  return {id:e.id,division:String(e.division),name:text(e.name,200),one:text(e.one,90),two:e.two,paired:e.paired,status:e.status as TournamentEntryReadyRow['status'],version:text(e.version,80),inDraw:e.inDraw,contact:e.contact as TournamentEntryReadyRow['contact']}
 })
 if(new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('Ambiguous entry readiness.')
 return {checkedAt:r.checkedAt,contactsAvailable:r.contactsAvailable,entries}
}
