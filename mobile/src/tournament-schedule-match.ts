import type {TournamentMatch} from '../../lib/native-tournaments-contract'
import {formatTournamentEventDate,formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {tennisMatchScoreText} from '../../lib/tennis-match-result'
import {competitionOpponentsHtml,competitionOutcomeHtml,competitionScheduleHtml,competitionScheduleJumpHtml} from './competition-match-card'
import {html} from './match-details'
import {tournamentDrawRoundLabel} from './tournament-match-filters'
import {tournamentMatchPresentation} from './tournament-match-presentation'

export function tournamentScheduleMatchHtml(match:TournamentMatch,preview=false){
 const {day,time,court,state,label}=tournamentMatchPresentation(match)
 return `<article class="competition-fixture tournament-match-card tournament-schedule-card${preview?' tournament-schedule-preview':' competition-schedule-match'}"${preview?'':` data-competition-schedule-match="${html(match.id)}"`} data-tournament-schedule-state="${state}">
  <div class="fixture-heading"><p class="competition-date">${html(tournamentDrawRoundLabel(match))}</p><span class="competition-status">${html(state==='unscheduled'?'Details pending':label)}</span></div>
  ${competitionOpponentsHtml(match.a,match.b,'h5')}
  ${competitionScheduleHtml(preview&&day?formatTournamentEventDate(day,true):'',formatTournamentEventTime(time),court||'Court to be confirmed','Court')}
  ${match.winner?competitionOutcomeHtml('Winner',match.winner,tennisMatchScoreText(match.score,match.outcome)||undefined,match.outcome):''}
  ${preview?competitionScheduleJumpHtml(match.id,`${match.a} vs ${match.b}, ${formatTournamentEventDate(match.date,true)}`):''}
 </article>`
}
