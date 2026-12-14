import type {TournamentMatch} from '../../lib/native-tournaments-contract'
import {formatTournamentEventDate,formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {tennisMatchScoreText} from '../../lib/tennis-match-result'
import {competitionOutcomeHtml,competitionScheduleHtml,competitionScheduleJumpHtml} from './competition-match-card'
import {html} from './match-details'
import {tournamentCourtLabel,tournamentDrawRoundLabel,tournamentScheduleDay,tournamentScheduleTime,tournamentViewMatches} from './tournament-match-filters'

type MatchContext={earlier?:string;next?:string;waitingLabel?:string}
export function tournamentDrawMatchHtml(match:TournamentMatch,zone:string,header:string,context:MatchContext={}){
 const court=tournamentCourtLabel(match.court)
 const scheduled=!!(tournamentScheduleDay(match)&&tournamentScheduleTime(match.time)&&court)
 const state=match.winner?'recorded':match.ready===false?'waiting':scheduled&&match.courtStatus==='on_court'?'on-court':scheduled&&match.courtStatus==='called'?'called':scheduled?'scheduled':'unscheduled'
 const label={recorded:'Result recorded','on-court':'On court',called:'Called to court',waiting:context.waitingLabel||'Waiting for earlier match',scheduled:'Scheduled',unscheduled:'Awaiting schedule'}[state]
 const pairing=`${match.a} vs ${match.b}`
 const contender=(name:string)=>`<span class="competition-contender" data-bracket-winner="${!!match.winner&&match.winner===name}"><span>${html(name)}</span>${match.winner===name&&name?'<small>Winner</small>':''}</span>`
 const score=match.winner?tennisMatchScoreText(match.score,match.outcome)||'Score not recorded':''
 const slot=[match.date?formatTournamentEventDate(match.date,true):'',match.time?formatTournamentEventTime(match.time):'',court].filter(Boolean).join(' · ')
 return `<div class="tournament-bracket-branch">
  ${context.earlier||''}
  <article class="competition-fixture tournament-match-card tournament-draw-match tournament-bracket-match" data-competition-draw-match="${html(match.id)}" data-bracket-state="${state}">
   <div class="tournament-bracket-meta"><span>${html(header)}</span><span class="tournament-bracket-state">${html(label)}</span></div>
   <h5 class="competition-opponents" aria-label="${html(pairing)}">${contender(match.a)}<span class="fixture-versus">vs</span>${contender(match.b)}</h5>
   ${score?`<p class="tournament-bracket-score">${html(score)}</p>`:''}
   <p class="tournament-bracket-slot">${html(slot||'Schedule not published')}</p>
   ${context.next||''}
   <details class="tournament-bracket-details" data-bracket-details="${html(match.id)}">
    <summary aria-label="Match details for ${html(pairing)}"><span>Match details</span><span aria-hidden="true">⌄</span></summary>
    <div class="tournament-bracket-details-body">
     ${competitionScheduleHtml(match.date?formatTournamentEventDate(match.date,true):'Date not published',match.time?formatTournamentEventTime(match.time):'Time not published',court||'Court not published','Court')}
     <p class="tournament-bracket-zone">${html(zone||'Time zone not published')}</p>
     ${match.winner?competitionOutcomeHtml('Winner',match.winner,tennisMatchScoreText(match.score,match.outcome)||undefined,match.outcome):''}
    </div>
   </details>
   ${tournamentViewMatches([match],'schedule').length?competitionScheduleJumpHtml(match.id,`${pairing} · ${tournamentDrawRoundLabel(match)}`,'View match'):''}
  </article>
 </div>`
}
