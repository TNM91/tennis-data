import type {TournamentMatch} from '../../lib/native-tournaments-contract'
import {formatTournamentEventDate,formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {tennisMatchScoreText} from '../../lib/tennis-match-result'
import {competitionOutcomeHtml,competitionScheduleHtml,competitionScheduleJumpHtml} from './competition-match-card'
import {html} from './match-details'
import {tournamentDrawRoundLabel,tournamentViewMatches} from './tournament-match-filters'
import {tournamentMatchPresentation} from './tournament-match-presentation'

type MatchContext={earlier?:string;next?:string;waitingLabel?:string}
export function tournamentDrawMatchHtml(match:TournamentMatch,zone:string,header:string,context:MatchContext={}){
 const {day,time,court,state,label}=tournamentMatchPresentation(match,context.waitingLabel||'Waiting for earlier match')
 const pairing=`${match.a} vs ${match.b}`
 const contender=(name:string)=>`<span class="competition-contender" data-bracket-winner="${!!match.winner&&match.winner===name}"><span>${html(name)}</span>${match.winner===name&&name?'<small>Winner</small>':''}</span>`
 const score=match.winner?tennisMatchScoreText(match.score,match.outcome)||'Score not recorded':''
 const date=day?formatTournamentEventDate(day,true):''
 const slot=[time?formatTournamentEventTime(time).replace(/ (?=[AP]M$)/i,'\u00a0'):'',court].filter(Boolean).join(' · ')
 return `<div class="tournament-bracket-branch">
  ${context.earlier||''}
  <article class="competition-fixture tournament-match-card tournament-draw-match tournament-bracket-match" data-competition-draw-match="${html(match.id)}" data-bracket-state="${state}">
   <div class="tournament-bracket-meta"><span>${html(header)}</span><span class="tournament-bracket-state">${html(label)}</span></div>
   <h5 class="competition-opponents" aria-label="${html(pairing)}">${contender(match.a)}<span class="fixture-versus">vs</span>${contender(match.b)}</h5>
   ${score?`<p class="tournament-bracket-score">${html(score)}</p>`:''}
   <p class="tournament-bracket-slot${date||slot?' has-schedule':''}">${date&&slot?`<span>${html(date)}</span> `:''}${html(slot||date||'Schedule not published')}</p>
   ${context.next||''}
   <details class="tournament-bracket-details" data-bracket-details="${html(match.id)}">
    <summary aria-label="Match details for ${html(pairing)}"><span>Match details</span><span aria-hidden="true">⌄</span></summary>
    <div class="tournament-bracket-details-body">
     ${competitionScheduleHtml(day?formatTournamentEventDate(day,true):'Date not published',time?formatTournamentEventTime(time):'Time not published',court||'Court not published','Court')}
     <p class="tournament-bracket-zone">${html(zone||'Time zone not published')}</p>
     ${match.winner?competitionOutcomeHtml('Winner',match.winner,tennisMatchScoreText(match.score,match.outcome)||undefined,match.outcome):''}
    </div>
   </details>
   ${tournamentViewMatches([match],'schedule').length?competitionScheduleJumpHtml(match.id,`${pairing} · ${tournamentDrawRoundLabel(match)}`,'View match'):''}
  </article>
 </div>`
}
