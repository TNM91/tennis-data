import type {TournamentMatch} from '../../lib/native-tournaments-contract'
import {tournamentCourtLabel,tournamentScheduleDay,tournamentScheduleTime} from './tournament-match-filters'

export function tournamentMatchPresentation(match:TournamentMatch,waitingLabel='Waiting for opponents'){
 const day=tournamentScheduleDay(match),time=tournamentScheduleTime(match.time),court=tournamentCourtLabel(match.court)
 const scheduled=!!(day&&time&&court)
 // Court calls come from the verified match DTO and still require a complete slot.
 const state=match.winner?'recorded':match.ready===false?'waiting':scheduled&&match.courtStatus==='on_court'?'on-court':scheduled&&match.courtStatus==='called'?'called':scheduled?'scheduled':'unscheduled'
 const label={recorded:'Result recorded','on-court':'On court',called:'Called to court',waiting:waitingLabel,scheduled:'Scheduled',unscheduled:'Awaiting schedule'}[state]
 return {day,time,court,scheduled,state,label}
}
