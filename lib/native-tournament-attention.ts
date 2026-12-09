import type {TournamentOverview} from './native-tournament-overview'

export type TournamentAttentionKind='entries'|'draw'|'schedule'|'check-in'
export type TournamentOverviewTarget={division:string;revision:string}&({kind:'entries'|'draw'}|{kind:'schedule'|'check-in'|'match';match:string})
export type TournamentAttention={key:string;label:string;context:string;target:TournamentOverviewTarget}

/** Read-only priorities from the same validated event snapshot; never infer absent entry counts. */
export function tournamentAttention(overview:TournamentOverview):TournamentAttention[]{
 const groups:Record<TournamentAttentionKind,TournamentAttention[]>={entries:[],draw:[],schedule:[],'check-in':[]}
 for(const division of overview.divisions){
  const add=(kind:TournamentAttentionKind,label:string,match?:TournamentOverview['divisions'][number]['matches'][number])=>{
   const target:TournamentOverviewTarget=kind==='entries'||kind==='draw'?{kind,division:division.id,revision:overview.revision}:{kind,division:division.id,revision:overview.revision,match:match!.id}
   groups[kind].push({key:[division.id,kind,match?.id??''].join('|'),label,context:[division.name,match?match.a+' vs '+match.b:''].filter(Boolean).join(' · '),target})
  }
  if(division.pendingEntries)add('entries',`Review ${division.pendingEntries} pending ${division.pendingEntries===1?'entry':'entries'}`)
  if(division.status==='open'||division.notice)add('draw',division.notice?'Review draw issue':'Review unpublished draw')
  if(division.status!=='scheduled'||division.notice)continue
  const matches=[...division.matches].sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id))
  for(const match of matches){
   if(match.winner||match.phase!=='waiting')continue
   if(!match.date||!match.time||!match.court)add('schedule','Set time & court',match)
   else if(match.ready!==false&&match.missing.some(reason=>reason.startsWith('Check-in needed: ')))add('check-in','Review missing check-in',match)
  }
 }
 return [...groups.entries,...groups.draw,...groups.schedule,...groups['check-in']]
}
