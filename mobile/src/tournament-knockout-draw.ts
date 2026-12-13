import type {TournamentDetail,TournamentMatch} from '../../lib/native-tournaments-contract'
import {formatTournamentEventDate,formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {tennisMatchScoreText} from '../../lib/tennis-match-result'
import {competitionOutcomeHtml,competitionScheduleHtml,competitionScheduleJumpHtml} from './competition-match-card'
import {html} from './match-details'
import {competitionEmptyHtml} from './competition-feedback'
import {nativeActionIcon} from './native-action-icons'
import {tournamentCourtLabel,tournamentDrawRoundLabel,tournamentScheduleDay,tournamentScheduleTime,tournamentViewMatches} from './tournament-match-filters'

type Side='a'|'b'
type Connection={match:TournamentMatch;side:Side}
type KnockoutPath={feeders:Connection[];next:Connection|null}
// Connect the shared builder's slots within the native 64-entry limit only when their resolved sides agree.
// Never infer advancement from a repeated entrant name or manufacture missing bye matches.
function position(match:TournamentMatch){
 const parts=/^r([1-9]\d*)-m([1-9]\d*)$/.exec(match.id)
 if(!parts)return null
 const round=Number(parts[1]),slot=Number(parts[2])
 return round===match.round&&round<=6&&slot<=2**(6-round)?{round,slot}:null
}
function feeds(source:TournamentMatch,target:TournamentMatch,side:Side){
 const sourcePosition=position(source)
 return !!sourcePosition&&target[side]===(source.winner||`Winner R${sourcePosition.round}.${sourcePosition.slot}`)
}
function pathFromIndex(match:TournamentMatch,index:ReadonlyMap<string,TournamentMatch>):KnockoutPath{
 const p=position(match),feeders:Connection[]=[]
 if(!p)return {feeders,next:null}
 if(p.round>1)for(const [side,slot] of [['a',p.slot*2-1],['b',p.slot*2]] as const){
  const source=index.get(`r${p.round-1}-m${slot}`)
  if(source&&position(source)&&source.round===p.round-1&&feeds(source,match,side))feeders.push({match:source,side})
 }
 const target=index.get(`r${p.round+1}-m${Math.ceil(p.slot/2)}`),side=p.slot%2?'a':'b'
 const next:Connection|null=target&&position(target)&&target.round===p.round+1&&feeds(match,target,side)?{match:target,side}:null
 return {feeders,next}
}
export function knockoutMatchConnections(match:TournamentMatch,matches:TournamentMatch[]):KnockoutPath{
 return pathFromIndex(match,new Map(matches.map(row=>[row.id,row])))
}
const matchLabel=(match:TournamentMatch)=>{const p=position(match);return p?'Match '+p.slot:'Published match'}
function feederHtml(match:TournamentMatch,source:string){
 return `<button type="button" class="secondary tournament-bracket-feeder" data-bracket-feeder="${html(match.id)}" data-decided="${!!match.winner}" data-bracket-jump-source="${html(source)}" data-bracket-jump-target="${html(match.id)}" aria-label="Open ${html(tournamentDrawRoundLabel(match))} · ${html(matchLabel(match))}: ${html(match.a)} vs ${html(match.b)}">
  <small>${html(tournamentDrawRoundLabel(match))} · ${html(matchLabel(match))}</small>
  ${match.winner?`<span>Recorded winner</span><strong>${html(match.winner)}</strong>`:`<strong>${html(match.a)}</strong><span>vs</span><strong>${html(match.b)}</strong>`}
  <span class="tournament-bracket-feeder-link">View match <span aria-hidden="true">›</span></span>
 </button>`
}
export function tournamentKnockoutMatchRenderer(matches:TournamentMatch[],zone:string){
 const index=new Map(matches.map(match=>[match.id,match]))
 return (match:TournamentMatch)=>{
  const path=pathFromIndex(match,index),court=tournamentCourtLabel(match.court)
  const scheduled=!!(tournamentScheduleDay(match)&&tournamentScheduleTime(match.time)&&court)
  const state=match.winner?'recorded':match.ready===false?'waiting':scheduled&&match.courtStatus==='on_court'?'on-court':scheduled&&match.courtStatus==='called'?'called':scheduled?'scheduled':'unscheduled'
  const label={recorded:'Result recorded','on-court':'On court',called:'Called to court',waiting:'Waiting for earlier match',scheduled:'Scheduled',unscheduled:'Awaiting schedule'}[state]
  const pairing=`${match.a} vs ${match.b}`
  const contender=(name:string)=>`<span class="competition-contender" data-bracket-winner="${!!match.winner&&match.winner===name}"><span>${html(name)}</span>${match.winner===name&&name?'<small>Winner</small>':''}</span>`
  const score=match.winner?tennisMatchScoreText(match.score,match.outcome)||'Score not recorded':''
  const slot=[match.date?formatTournamentEventDate(match.date,true):'',match.time?formatTournamentEventTime(match.time):'',court].filter(Boolean).join(' · ')
  return `<div class="tournament-bracket-branch">
   ${path.feeders.length?`<div class="tournament-bracket-feeders" role="group" aria-label="Earlier matches" data-feeder-count="${path.feeders.length}">${path.feeders.map(source=>feederHtml(source.match,match.id)).join('')}</div>`:''}
   <article class="competition-fixture tournament-match-card tournament-draw-match tournament-bracket-match" data-competition-draw-match="${html(match.id)}" data-bracket-state="${state}">
    <div class="tournament-bracket-meta"><span>${html(matchLabel(match))}</span><span class="tournament-bracket-state">${label}</span></div>
    <h5 class="competition-opponents" aria-label="${html(pairing)}">${contender(match.a)}<span class="fixture-versus">vs</span>${contender(match.b)}</h5>
    ${score?`<p class="tournament-bracket-score">${html(score)}</p>`:''}
    <p class="tournament-bracket-slot">${html(slot||'Schedule not published')}</p>
    ${path.next?`<button type="button" class="secondary tournament-bracket-next" data-bracket-next="${html(path.next.match.id)}" data-bracket-jump-source="${html(match.id)}" data-bracket-jump-target="${html(path.next.match.id)}" aria-label="Open ${html(tournamentDrawRoundLabel(path.next.match))} · ${html(matchLabel(path.next.match))}: ${html(path.next.match.a)} vs ${html(path.next.match.b)}"><span>Winner →</span><strong>${html(tournamentDrawRoundLabel(path.next.match))} · ${html(matchLabel(path.next.match))}</strong><span aria-hidden="true">›</span></button>`:''}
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
}

export function tournamentKnockoutFocusHtml(detail:TournamentDetail,id:string){
 const match=detail.active?.format==='single_elimination'&&!detail.drawNotice?detail.matches.find(row=>row.id===id):undefined
 const back=`<button type="button" class="secondary competition-schedule-return" data-bracket-path-root>${nativeActionIcon('back')}<span>Return to draw</span></button>`
 if(!match)return `<h3 tabindex="-1" data-bracket-path-heading>Match unavailable</h3>${competitionEmptyHtml({icon:'tournaments',title:'This match is no longer available',detail:detail.drawNotice||'Return to the draw to see the current matches.'})}${back}`
 return `<h3 tabindex="-1" data-bracket-path-heading>${html(tournamentDrawRoundLabel(match))} · ${html(matchLabel(match))}</h3><div class="tournament-bracket-focus" data-bracket-focused="${html(id)}">${tournamentKnockoutMatchRenderer(detail.matches,detail.active!.details.timeZone||detail.root.details.timeZone||'')(match)}</div>${back}`
}
