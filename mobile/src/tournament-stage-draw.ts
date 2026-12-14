import type {TournamentDetail,TournamentMatch} from '../../lib/native-tournaments-contract'
import {competitionMatchGroupsHtml} from './competition-match-card'
import {competitionProgressHtml} from './competition-progress'
import {tournamentDrawRoundLabel} from './tournament-match-filters'
import {tournamentDrawMatchHtml} from './tournament-draw-match'

// Only the shared builder's bounded, labelled group slots get a combined group heading.
// Other published slots retain their own label; names never imply advancement.
export function tournamentStageLabel(match:TournamentMatch,format:string){
 if(format!=='group_playoffs')return tournamentDrawRoundLabel(match)
 const slot=/^([gt])([1-9]|1[0-6])-r([1-9]\d?)-m([1-9]\d?)$/.exec(match.id)
 if(slot){
  const group='Group '+String.fromCharCode(64+Number(slot[2])),tie=slot[1]==='t'
  const prefix=group+(tie?' tie-break':'')+' · '
  if((match.label===prefix+'Round '+Number(slot[3])||tie&&match.label===prefix+'Final')&&match.round===Number(slot[3])+(tie?10:0))return group+(tie?' tie-break':'')
 }
 const playoff=/^p-r([1-9]\d?)-m[1-9]\d?$/.exec(match.id)
 if(playoff&&match.round===Number(playoff[1])+20&&(match.label==='Final'||match.label==='Round '+Number(playoff[1])))return 'Playoffs'
 return tournamentDrawRoundLabel(match)
}

export function tournamentStageDrawHtml(detail:TournamentDetail,matches:TournamentMatch[]){
 const format=detail.active?.format||'',zone=detail.active?.details.timeZone||detail.root.details.timeZone||''
 return competitionMatchGroupsHtml(matches,match=>tournamentStageLabel(match,format),label=>label,
  match=>tournamentDrawMatchHtml(match,zone,tournamentDrawRoundLabel(match),{waitingLabel:'Awaiting earlier results'}),
  (_key,rows)=>competitionProgressHtml('Matches shown',rows.filter(row=>!!row.winner).length,rows.length),
 )
}
