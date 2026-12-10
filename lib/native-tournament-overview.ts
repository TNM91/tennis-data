import {lineupRecord} from './native-captain-lineup-contract'
import {eventDayFromRaw,eventMatchPhase} from './native-tournament-operations'
import {readTournamentMatch,type TournamentMatch} from './native-tournaments-contract'
import {maxTournamentDivisions} from './native-tournament-setup-contract'
import {nativeTournamentPublicationId} from './native-tournament-draft-contract'
import {readTournamentEntryReadiness,type TournamentEntryReadiness} from './native-tournament-entry-readiness'
import {readTournamentConfirmations,type TournamentConfirmations} from './native-tournament-confirmations'

export const tournamentPhases={waiting:'Waiting',ready:'Ready to call',called:'Called',on_court:'On court',finished:'Finished'}
export type TournamentPhase=keyof typeof tournamentPhases
export type TournamentOverview={owner:string;event:string;revision:string;name:string;zone:string;checkedAt:string;entryReadiness?:TournamentEntryReadiness;confirmations?:TournamentConfirmations;divisions:{id:string;name:string;status:string;notice:string;pendingEntries:number|null;matches:(TournamentMatch&{phase:TournamentPhase;missing:string[]})[]}[]}

/** Project one owner-authorized RPC snapshot. Never expose registration notes or contacts. */
export function tournamentOverviewFromRaw(value:unknown,owner:string,event:string):TournamentOverview{
 const first=eventDayFromRaw(value,owner,event)
 const divisions=first.plan.divisions.map(division=>{
  const day=division.id===first.plan.division?first:eventDayFromRaw(value,owner,event,division.id)
  return {id:division.id,name:division.name,status:division.status,notice:division.drawNotice,pendingEntries:division.pending,
   matches:division.status==='open'||division.drawNotice?[]:day.plan.matches.map(match=>{
    const known=match.ready!==false&&[match.a,match.b].every(name=>day.entrants.includes(name))
    const missing=match.winner?[]:[...(!known?['Waiting for earlier results']:[]),...(!match.date||!match.time||!match.court?['Time or court needed']:[]),
     ...(known?[...new Set([match.a,match.b])].filter(name=>!day.arrivals.some(arrival=>arrival.name===name&&arrival.checkedIn)).map(name=>'Check-in needed: '+name):[])]
    return {...match,phase:eventMatchPhase(day,match),missing}
   })}
 })
 return {owner,event,revision:first.revision,name:first.plan.name,zone:first.plan.zone,checkedAt:new Date().toISOString(),divisions}
}

export function readTournamentOverview(value:unknown,owner:string,event:string):TournamentOverview{
 const r=lineupRecord(value)
 const text=(v:unknown,max=500)=>{if(typeof v!=='string'||v.length>max||/\p{Cc}/u.test(v))throw Error('Refresh the tournament overview.');return v}
 if(r.owner!==owner||r.event!==event||!owner||typeof r.revision!=='string'||!/^[a-f0-9]{32}$/.test(r.revision)||
  typeof r.checkedAt!=='string'||!Number.isFinite(Date.parse(r.checkedAt))||!Array.isArray(r.divisions)||!r.divisions.length||r.divisions.length>maxTournamentDivisions)throw Error('Tournament overview changed.')
 const divisions=r.divisions.map(value=>{
  const d=lineupRecord(value)
  if(!nativeTournamentPublicationId(d.id,'division')||!['open','scheduled','completed'].includes(String(d.status))||!Array.isArray(d.matches)||d.matches.length>500)throw Error('Division unavailable.')
  const matches=d.matches.map(value=>{
   const row=lineupRecord(value),match=readTournamentMatch(row)
   if(!Object.hasOwn(tournamentPhases,String(row.phase))||Boolean(match.winner)!==(row.phase==='finished')||!Array.isArray(row.missing)||row.missing.length>5||
    ['called','on_court','ready'].includes(String(row.phase))&&(!match.date||!match.time||!match.court||match.ready===false))throw Error('Match status unavailable.')
   return {...match,phase:row.phase as TournamentPhase,missing:row.missing.map(value=>text(value,300))}
  })
  if(new Set(matches.map(match=>match.id)).size!==matches.length||d.status==='open'&&matches.length)throw Error('Ambiguous division.')
  const pendingEntries=d.pendingEntries===undefined||d.pendingEntries===null?null:d.pendingEntries
  if(pendingEntries!==null&&(typeof pendingEntries!=='number'||!Number.isSafeInteger(pendingEntries)||pendingEntries<0))throw Error('Entry count unavailable.')
  return {id:d.id,name:text(d.name),status:String(d.status),notice:text(d.notice),pendingEntries:pendingEntries as number|null,matches}
 })
 if(new Set(divisions.map(d=>d.id)).size!==divisions.length)throw Error('Ambiguous divisions.')
 const entryReadiness=r.entryReadiness===undefined?undefined:readTournamentEntryReadiness(r.entryReadiness,divisions.filter(d=>d.status!=='completed').map(d=>d.id))
 const overview:TournamentOverview={owner,event,revision:r.revision,name:text(r.name),zone:text(r.zone,80),checkedAt:r.checkedAt,divisions,...(entryReadiness?{entryReadiness}:{})}
 if(r.confirmations!==undefined)overview.confirmations=readTournamentConfirmations(r.confirmations,overview)
 return overview
}
