import type {TournamentDetail, TournamentMatch} from '../../lib/native-tournaments-contract'
import {formatTournamentEventDate, formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {tennisMatchScoreText} from '../../lib/tennis-match-result'
import {tournamentCalendarMatchId} from '../../lib/player-competition-schedule'
import type {TournamentCalendarMatch} from './calendar-view'
import {appleMapsVenueHref} from './calendar-data'
import {competitionScheduleClock, competitionScheduleHtml} from './competition-match-card'
import {html} from './match-details'
import type {TournamentPlayerSchedule,TournamentPlayerScheduleState} from '../../lib/tournament-player-schedule'
import type {ScheduleChanges} from '../../lib/native-schedule-change-contract'
import {scheduleChangesHtml} from './schedule-changes'
import {publishedMove,type LiveAssignment} from './tournament-live'
import {matchForm} from './match-form'
import {knockoutMatchConnections} from './tournament-knockout-draw'
import {tournamentCourtLabel, tournamentDrawRoundLabel, tournamentEntrantMatches, tournamentScheduleDay, tournamentScheduleTime, tournamentViewMatches} from './tournament-match-filters'

const opponent = (match: TournamentMatch, entrant: string) => match.a === entrant ? match.b : match.a

function playerResultHtml(match:TournamentMatch,entrant:string) {
  const outcome=match.outcome||'played'
  return `<li class="tournament-pass-result" data-result-outcome="${html(outcome)}">
    <div class="tournament-result-heading"><span>${html(tournamentDrawRoundLabel(match))}</span><span class="tournament-result-state" data-won="${match.winner===entrant}">${match.winner===entrant?'Win':'Loss'}</span></div>
    <p class="tournament-result-opponent"><span class="fixture-schedule-label">Opponent</span><strong>${html(opponent(match,entrant))}</strong></p>
    <dl class="tournament-result-score"><div><dt>${outcome==='played'?'Score':'Outcome'}</dt><dd>${html(tennisMatchScoreText(match.score,match.outcome)||'Score pending')}</dd></div></dl>
  </li>`
}

export function tournamentMyEvent(detail: TournamentDetail, entrant: string, allowCalendar: boolean, matchId?: string, checkedAt?:string,confirmation?:TournamentPlayerScheduleState,changes?:ScheduleChanges): {content: string; calendarMatch?: TournamentCalendarMatch; venueHref?: string; matchId?:string; playerSchedule?:TournamentPlayerSchedule; live?:LiveAssignment} {
  const division = detail.active
  if (!division || detail.drawNotice) return {content:'<p role="status">Your draw details are unavailable. Refresh or check with the event desk.</p>'}

  const zone = division.details.timeZone || detail.root.details.timeZone
  const now = zone ? competitionScheduleClock(zone) : null
  const matches = tournamentEntrantMatches(detail.matches, entrant)
  const requested = matchId ? matches.find(match => match.id === matchId) : undefined
  if (matchId && !requested) return {content:'<p role="status">This match is no longer assigned to your entry.</p>'}
  const results = (requested ? [requested] : matches).filter(match => match.winner).reverse()
  const pending = matches.filter(match => !match.winner)
  const scheduled = tournamentViewMatches(pending, 'schedule')
  const hasPassed = (match: TournamentMatch) => {
    const day = tournamentScheduleDay(match), time = tournamentScheduleTime(match.time)
    return Boolean(now && day && (day < now.day || day === now.day && time && time < now.time))
  }
  // A later knockout round can't take precedence over an unresolved earlier round.
  const next = requested ?? (division.status === 'completed' || detail.root.status === 'completed' ? undefined
    : division.format === 'round_robin' ? scheduled.find(match => !hasPassed(match)) ?? pending.find(match => !scheduled.includes(match)) ?? scheduled[0]
    : pending.sort((a, b) => a.round - b.round)[0])
  const nextOpponent = next ? opponent(next, entrant) : ''
  const waitingForOpponent = next && (!nextOpponent || (/^Winner (?:R\d+\.\d+|Group [A-Z](?: \(pending\))*)$/.test(nextOpponent)
    && !detail.standings.some(row => row.name === nextOpponent)))
  const canShowSlot = next && (requested || next.courtStatus==='called' || next.courtStatus==='on_court' || !waitingForOpponent && !hasPassed(next))
  const date = canShowSlot ? tournamentScheduleDay(next) : ''
  const time = canShowSlot ? tournamentScheduleTime(next.time) : ''
  const court = canShowSlot ? tournamentCourtLabel(next.court) : ''
  const eventLocation = detail.root.location.trim()
  const eventVenue = detail.root.details.venueName || eventLocation
  const eventAddress = detail.root.details.venueAddress || ''
  const divisionVenue = division.details.venueName || division.location.trim()
  const divisionAddress = division.details.venueAddress || ''
  const sharedVenue = (!divisionAddress || divisionAddress === eventAddress) && (!divisionVenue
    || divisionVenue.toLowerCase() === eventVenue.toLowerCase()
    || (!division.details.venueName && divisionVenue.toLowerCase() === eventLocation.toLowerCase()))
  const venueName = sharedVenue ? eventVenue || divisionVenue : divisionVenue
  const address = divisionAddress || (sharedVenue ? eventAddress : '')
  const venueHref = date && address ? appleMapsVenueHref(address) : ''
  const calendarMatch = allowCalendar && next?.id && !next.winner && date >= '1900-01-01' && date <= '2199-12-31'
    ? {id:tournamentCalendarMatchId(division.id,next.id), date, time}
    : undefined
  const playerSchedule:TournamentPlayerSchedule|undefined=next&&!next.winner&&!waitingForOpponent&&date&&time&&court&&division.status!=='completed'&&detail.root.status!=='completed'&&/^tiq-native-division-[a-f0-9-]{36}$/.test(division.id)
    ?{resource:division.id+':'+next.id,match:next.id,sides:[next.a,next.b],date,time,court:next.court,zone:zone||'America/Chicago'}:undefined

  const progress=next&&(division.id.startsWith('tiq-native-division-')||detail.courtStatusAvailable!==undefined)
    ? next.winner?'Finished':detail.courtStatusAvailable!==true?'Court status unavailable':next.courtStatus==='on_court'?'On court':next.courtStatus==='called'?'Called to court':waitingForOpponent?'Waiting for opponent':date&&time&&court?'Scheduled · waiting for court call':'Awaiting time or court'
    : ''
  const advance=division.format==='single_elimination'&&next&&!next.winner&&!waitingForOpponent&&
    division.status!=='completed'&&detail.root.status!=='completed'?knockoutMatchConnections(next,detail.matches).next:null
  const content = `<section class="competition-fixture tournament-pass-ticket" aria-labelledby="tournament-next-match">
    <div class="tournament-pass-heading"><h3 id="tournament-next-match">${requested ? 'Match details' : 'Next match'}</h3>
    ${next ? `<p class="competition-date">${html(tournamentDrawRoundLabel(next))}</p>` : ''}</div>
    ${progress?`<p class="tournament-pass-progress" role="status" data-player-court-status data-player-court-state="${html(next?.winner?'finished':detail.courtStatusAvailable!==true?'unavailable':next?.courtStatus||'pending')}">${html(progress)}</p>${checkedAt&&Number.isFinite(Date.parse(checkedAt))?`<p class="tournament-pass-note">Checked ${html(new Date(checkedAt).toLocaleTimeString())}</p>`:''}`:''}
    <p class="tournament-pass-opponent">${next ? waitingForOpponent ? 'Opponent to be confirmed' : `vs ${html(nextOpponent)}` : 'No upcoming match posted'}</p>
    ${playerSchedule&&confirmation==='changed'?'<div class="tournament-schedule-notice" role="status" data-player-schedule-changed><strong>Schedule changed</strong><p>These details changed since your last confirmation. Review the current schedule below.</p></div>':''}
    ${playerSchedule&&confirmation!=='confirmed'&&confirmation!=='unavailable'?publishedMove(changes)+scheduleChangesHtml(changes,true):''}
    ${playerSchedule&&confirmation==='confirmed'?'<p class="tournament-schedule-confirmed" role="status" data-player-schedule-confirmed>Current schedule confirmed.</p>':''}
    ${playerSchedule&&confirmation==='unavailable'?'<p class="tournament-pass-note" role="status" data-player-confirmation-unavailable>Schedule confirmation unavailable. Refresh to check changes.</p>':''}
    ${canShowSlot ? competitionScheduleHtml(date ? formatTournamentEventDate(date) : 'Date to be confirmed', formatTournamentEventTime(time), court || 'Court to be confirmed','Court') : ''}
    ${time ? `<p class="tournament-pass-note">${zone ? `Event time · ${html(zone)}` : 'Event time zone to be confirmed'}</p>` : ''}
    ${advance&&!advance.match.winner?`<p class="match-advisory"><strong>With a win · ${html(tournamentDrawRoundLabel(advance.match))}</strong>${html([
     tournamentScheduleDay(advance.match)?formatTournamentEventDate(tournamentScheduleDay(advance.match)):'',
     tournamentScheduleTime(advance.match.time)?formatTournamentEventTime(tournamentScheduleTime(advance.match.time)):'',
     tournamentCourtLabel(advance.match.court)
    ].filter(Boolean).join(' · ')||'Next round details pending')}</p>`:''}
    ${next && !next.winner && !next.courtStatus && hasPassed(next) ? '<p class="tournament-pass-note">The published start has passed. Check with the event desk for a new time or result.</p>' : ''}
    ${venueName || address ? `<p class="tournament-pass-venue"><span class="fixture-schedule-label">Venue</span><span>${html(venueName || address)}${venueName && address && address !== venueName ? `<br>${html(address)}` : ''}</span></p>` : ''}
    <div class="tournament-pass-actions">
    ${playerSchedule?`<button type="button" class="secondary tournament-pass-action${confirmation==='changed'?' tournament-schedule-review':''}" data-event-ack="${html(playerSchedule.resource)}">${confirmation==='changed'?'Review &amp; confirm':confirmation==='confirmed'?'Review confirmed schedule':confirmation==='unavailable'?'Check confirmation':'Confirm schedule details'}</button>`:''}
    ${calendarMatch ? '<button type="button" class="secondary tournament-pass-action" data-event-calendar>View in Calendar<span aria-hidden="true">›</span></button>' : ''}
    ${venueHref ? '<button type="button" class="secondary tournament-pass-action" data-event-venue>Find venue in Apple Maps<span aria-hidden="true">↗</span></button>' : ''}
    <p role="status" class="tournament-pass-note" data-event-action-status></p>
    </div>
  </section>
  ${!requested || results.length ? `<div class="tournament-pass-results" aria-labelledby="tournament-my-results" role="region">
    <h3 id="tournament-my-results">Your results</h3>
    ${!requested&&results.length>1?matchForm([...results].sort((a,b)=>b.round-a.round).map(m=>m.winner===entrant?'W':'L'),'Highest round first'):''}
    ${results.length ? `<ol role="list">${results.map(match=>playerResultHtml(match,entrant)).join('')}</ol>` : '<p>No results posted yet.</p>'}
  </div>` : ''}`
  const live=next&&progress&&!next.winner&&division.status!=='completed'&&detail.root.status!=='completed'
    ?{match:next.id,slot:playerSchedule,phase:progress}:undefined
  return {content, calendarMatch, venueHref,matchId:next?.id,playerSchedule,live}
}
