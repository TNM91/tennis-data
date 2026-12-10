import type {TournamentOverview} from './native-tournament-overview'
import {tournamentEntryIssues,type TournamentEntryIssue} from './native-tournament-entry-readiness'
import type {TournamentCourtTarget} from './native-tournament-courts'

export type TournamentAttentionKind='entries'|'draw'|'schedule'|'check-in'|'entry-readiness'|'confirmation'
export type TournamentOverviewTarget=TournamentCourtTarget|({division:string;revision:string}&({kind:'entries'|'draw'}|{kind:'entry-readiness';issue:TournamentEntryIssue}|{kind:'entry';entry:string;entryVersion:string;name:string;issue:'placement'|'waitlist'}|{kind:'schedule'|'check-in'|'match'|'confirmation';match:string}))
export type TournamentAttention={key:string;label:string;context:string;target:TournamentOverviewTarget}

/** Read-only priorities from the same validated event snapshot; never infer absent entry counts. */
export function tournamentAttention(overview:TournamentOverview):TournamentAttention[]{
 const groups:Record<TournamentAttentionKind,TournamentAttention[]>={entries:[],draw:[],schedule:[],'check-in':[],'entry-readiness':[],confirmation:[]}
 const confirmationsByMatch=new Map(overview.confirmations?.available?overview.confirmations.matches.map(row=>[row.division+':'+row.match,row]):[])
 for(const division of overview.divisions){
  const add=(kind:Exclude<TournamentAttentionKind,'entry-readiness'>,label:string,match?:TournamentOverview['divisions'][number]['matches'][number])=>{
   const target:TournamentOverviewTarget=kind==='entries'||kind==='draw'?{kind,division:division.id,revision:overview.revision}:{kind,division:division.id,revision:overview.revision,match:match!.id}
   groups[kind].push({key:[division.id,kind,match?.id??''].join('|'),label,context:[division.name,match?match.a+' vs '+match.b:''].filter(Boolean).join(' · '),target})
  }
  if(division.pendingEntries)add('entries',`Review ${division.pendingEntries} pending ${division.pendingEntries===1?'entry':'entries'}`)
  if(division.status==='open'||division.notice)add('draw',division.notice?'Review draw issue':'Review unpublished draw')
  if(division.status!=='completed'&&overview.entryReadiness)for(const issue of ['placement','waitlist','contacts'] as const){
   const count=overview.entryReadiness.entries.filter(e=>e.division===division.id&&tournamentEntryIssues(e).includes(issue)).length
   if(count)groups['entry-readiness'].push({key:division.id+'|entry-readiness|'+issue,label:issue==='placement'?`Review draw placement (${count})`:issue==='waitlist'?`Review waitlist (${count})`:`Review player / partner contacts (${count})`,context:division.name,target:{kind:'entry-readiness',division:division.id,revision:overview.revision,issue}})
  }
  if(division.status!=='scheduled'||division.notice)continue
  const matches=[...division.matches].sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id))
  for(const match of matches){
   const confirmations=confirmationsByMatch.get(division.id+':'+match.id)
   if(confirmations){
    const count=confirmations.groups.filter(g=>g.state!=='confirmed').length
    if(count)add('confirmation',confirmations.groups.some(g=>g.state==='changed')?'Review schedule reconfirmation':`Review schedule confirmations (${count})`,match)
   }
   if(match.winner||match.phase!=='waiting')continue
   if(!match.date||!match.time||!match.court)add('schedule','Set time & court',match)
   else if(match.ready!==false&&match.missing.some(reason=>reason.startsWith('Check-in needed: ')))add('check-in','Review missing check-in',match)
  }
 }
 const contacts=(item:TournamentAttention)=>item.target.kind==='entry-readiness'&&item.target.issue==='contacts'
 return [...groups.entries,...groups['entry-readiness'].filter(item=>!contacts(item)),...groups.draw,...groups.schedule,...groups.confirmation,...groups['check-in'],...groups['entry-readiness'].filter(contacts)]
}
