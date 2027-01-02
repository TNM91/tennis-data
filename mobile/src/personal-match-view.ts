import {bindReview,readReview,scorecardRecommendation,type ReviewCard,type ReviewDrill,type ReviewSchedule} from './tiq-match-review'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import type {DrillLookup} from './scorecard-drills'
import {courtRecapHtml,courtStory,runThrough} from './court-recap'
import {recapGamesHtml,shareableResult} from './match-recap'
import './match-recap.css'
import {focusLabDestination} from './section-focus'
import {bindHitHistory,hitRecap} from './hit-recap'
import {forgetHitPlan} from './hit-plan-feedback'
import {practiceFollowUp,type CountedPractice} from './tiq-practice-progress'
import {scorecardPractices} from './tiq-practice-impact'
import {bindTakeaway,forgetTakeaway,readTakeaway,resultInsight} from './daily-focus'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Clipboard } from '@capacitor/clipboard'
import { confirmScorecardNavigation } from './navigation-warning'
import { courtFeedbackLabels, courtFeedbackList } from './court-feedback-view'
import { localCalendarDate } from './calendar-data'
import { mountPersonalRecentForm } from './lab-recent-form'
import { html, matchPracticeButtonHtml } from './match-details'
import { matchDate } from './recent-results'
import { listedExploreCourt, stLouisCourts, stLouisHittingClubs, type ExploreCourt } from './explore-court-catalog'
import { readSavedCourts } from './explore-saved-courts'
import { loadCaptainScorecards } from './captain-court-data'
import websiteUi from '../generated/website-ui.json'
import type { PostedCourtScorecard } from '../../lib/native-court-result-contract'
import { inferTiqBestOfThreeWinner } from '../../lib/tiq-scoring'
import { isTeamResultScorecardKey, type TeamCourtScorecard } from '../../lib/team-results-contract'
import { shareVictory, victoryCard } from './victory-card'
import { courtFeedbackKeys, latestScorecardDate, loadCalendarScorecard, loadPersonalMatches, loadVictoryScorecard, loadSavedTeamScores, MatchChanged, personalMatchDraft, personalMatchFeedbackDraft,
  removePersonalMatch, savePersonalMatch, teamScoreDiffers, type CalendarScorecardSeed, type CourtFeedback, type PersonalMatch,
  type PersonalMatchDraft, type TeamScore } from './personal-match-data'

const formatName = (format: PersonalMatch['format']) => format === 'singles' ? 'Singles' : 'Doubles'
const starLabel = (stars: number) => stars === 1 ? '1 star' : `${stars} stars`
type LogScorecard = PersonalMatch | PostedCourtScorecard
type UnsubmittedScorecard = { match_date: string; opponent: string; format: string; outcome: string; score: string; court_venue_key: string }
type CalendarScorecardDraft = { seed: CalendarScorecardSeed; fields: UnsubmittedScorecard }
export type PersonalMatchFormSession = { unsubmitted?: UnsubmittedScorecard; calendarDrafts?: Map<string, CalendarScorecardDraft> }

function resumeCalendarScorecard(session: PersonalMatchFormSession, seed: CalendarScorecardSeed) {
  const cached = session.calendarDrafts?.get(seed.calendarMatchId)
  if (!cached) return
  if (cached.seed.date === seed.date && cached.seed.opponent === seed.opponent && cached.seed.format === seed.format &&
      cached.seed.outcome === seed.outcome && cached.seed.score === seed.score && cached.seed.courtVenueKey === seed.courtVenueKey &&
      cached.seed.teamCourt === seed.teamCourt) return cached.fields
  session.calendarDrafts?.delete(seed.calendarMatchId)
}

const scorecardCopyControls = `<button type="button" class="secondary" data-copy-scorecard aria-label="Copy scorecard" aria-describedby="scorecard-copy-note">Copy scorecard<small id="scorecard-copy-note">Includes opponent</small></button>
  <p role="status" data-scorecard-copy-status hidden></p>`

function scorecardCopyText(match: LogScorecard) {
  const score='scoreOrder' in match?match.score:playerSideScore(match,shareableResult(match))
  const lines = [`${formatName(match.format)} vs ${match.opponent}`, `${matchDate(match.match_date)} · ${match.outcome}`, `Score ${score}`]
  if ('scoreOrder' in match) lines.push(`Captain posted · Court ${match.court}`, `Score order ${match.scoreOrder}`)
  return lines.join('\n')
}

function playerSideScore(match:PersonalMatch, result:ReturnType<typeof shareableResult>){
  if(!result)return match.score
  const winner=inferTiqBestOfThreeWinner(match.score)
  return winner&&(winner==='A')!==(match.outcome==='Won')?result.score:match.score
}

function scoreParts(score: string) {
  const sets = score.trim().split(/\s+/)
  const showSets = sets.length <= 5 && sets.every(set => /^(?:\d{1,2}[-–]\d{1,2}(?:\(\d{1,2}\))?|\[\d{1,2}[-–]\d{1,2}\])$/.test(set))
  const parts = score.split(/(\s+)/).map(part => /^\s+$/.test(part) ? html(part) : `<span>${html(part)}</span>`).join('')
  return {showSets, parts}
}

function scorecardResultHtml(score: string, outcome: LogScorecard['outcome'], label = 'Score', order = '') {
  const {showSets, parts} = scoreParts(score)
  const breaker=showSets&&courtStory(score,outcome)?.sets[2]?.breaker
  return `<div class="lab-scorecard-result" data-outcome="${outcome}"${breaker?' data-match-breaker':''}>
    <small>${label}</small><span class="lab-scorecard-outcome">${outcome}</span>
    <strong${showSets ? ' class="scorecard-sets"' : ''}>${parts}</strong>
    ${order ? `<p class="lab-scorecard-order">${html(order)} score order</p>` : ''}
  </div>`
}

function savedScorecardRow(match: LogScorecard, index: number) {
  const {showSets, parts} = scoreParts(match.score)
  const captain = 'scoreOrder' in match
  const venue = captain ? undefined : listedExploreCourt(match.court_venue_key)
  return `<li><button type="button" class="secondary lab-saved-scorecard" data-open-scorecard="${index}" data-scorecard-id="${html(match.id)}"
    aria-label="Open scorecard for ${html(match.opponent)}" aria-describedby="lab-scorecard-meta-${index} lab-scorecard-result-${index}">
    <span class="lab-saved-scorecard-copy">
      <strong>${html(match.opponent)}</strong>
      <span id="lab-scorecard-meta-${index}">
        <small class="lab-saved-scorecard-meta"><span>${formatName(match.format)}</span> <span>${html(matchDate(match.match_date))}</span></small>
        ${venue ? `<small class="lab-saved-scorecard-meta">${html(venue.name)}</small>` : ''}
        ${captain ? `<small class="lab-saved-scorecard-meta"><span>Captain posted</span> <span>Court ${match.court}</span></small>` : ''}
      </span>
    </span>
    <span class="lab-saved-scorecard-result" id="lab-scorecard-result-${index}">
      <span class="${match.outcome === 'Won' ? 'result-won' : 'result-lost'}">${match.outcome}</span>
      <strong>${showSets ? parts : html(match.score)}</strong>
      ${captain ? `<small>Team order · ${html(match.scoreOrder)}</small>` : ''}
    </span>
    <span class="lab-saved-scorecard-chevron" aria-hidden="true">›</span>
  </button></li>`
}

function teamScorecardButton(card: TeamCourtScorecard, index: number) {
  return `<button type="button" class="secondary lab-saved-scorecard" data-open-team-court="${index}"
    aria-label="Open team court scorecard vs ${html(card.opponent)}"
    aria-describedby="lab-team-court-meta-${index} lab-team-court-score-${index} lab-team-court-status-${index}">
    <span class="lab-saved-scorecard-copy">
      <strong>${html(card.opponent)}</strong>
      <small class="lab-saved-scorecard-meta" id="lab-team-court-meta-${index}"><span>Court ${card.teamCourt}</span> <span>${html(matchDate(card.date))}</span></small>
      <span class="lab-team-court-status" id="lab-team-court-status-${index}" data-team-court-status hidden></span>
    </span>
    <span class="lab-saved-scorecard-result" id="lab-team-court-score-${index}">
      <span class="${card.outcome === 'Won' ? 'result-won' : 'result-lost'}">${card.outcome}</span>
      <strong>${html(card.score)}</strong>
    </span>
    <span class="lab-saved-scorecard-chevron" aria-hidden="true">›</span>
  </button>`
}

function scorecardVenueOptions(owner: string, existingKey: string) {
  const saved = readSavedCourts(owner)
  const savedKeys = new Set([saved.home, ...saved.favorites])
  const savedCourts = [...savedKeys].map(listedExploreCourt).filter(court => court !== undefined)
  const others = stLouisCourts.filter(court => !savedKeys.has(court.id))
  const groups: [string, ExploreCourt[]][] = [
    ['Saved courts', savedCourts],
    ['Tennis clubs', others.filter(court => court.access === 'club')],
    ['Public courts', others.filter(court => court.access === 'public')],
  ]
  return '<option value="">No venue selected</option>' +
    (existingKey && !listedExploreCourt(existingKey) ? `<option value="${html(existingKey)}">Court no longer listed</option>` : '') +
    groups.map(([label, courts]) => courts.length ? `<optgroup label="${label}">${courts.map(court =>
      `<option value="${html(court.id)}">${html(court.name)}</option>`).join('')}</optgroup>` : '').join('')
}

function recentOpponents(matches: PersonalMatch[]) {
  const opponents = new Map<string, PersonalMatch>()
  for (const match of matches) {
    const key = `${match.format}:${match.opponent.toLowerCase()}`
    if (opponents.has(key)) continue
    opponents.set(key, match)
    if (opponents.size === 3) break
  }
  return [...opponents.values()]
}

type PersonalMatchLogOptions = {
  seed?: CalendarScorecardSeed
  backToTeamResults?: () => void
  requestNavigation?: (action:()=>void) => void
  scoreReviewShortcut?: HTMLElement
  skipDebrief?: (id:string)=>void
  onFocusScores?: (cards:LogScorecard[],cutoff?:string)=>void
  onRecentScorecards?: (scorecards: readonly ReviewCard[]) => void
  openMyWeek?: (button:HTMLButtonElement)=>void
  openReviewDrill?: ReviewDrill
  drillGoal?: DrillLookup
  scheduleReviewDrill?: ReviewSchedule
  practices?: ()=>readonly CountedPractice[]
  openPractice: (match: PersonalMatch, current: () => boolean, results: Pick<PersonalMatch,'match_date'|'outcome'>[]) => void
  openRematchInvite: (source: {hitId?: string; clubId?: string}, trigger: HTMLButtonElement, current: () => boolean) => void
}

export function mountPersonalMatchLog(host: HTMLElement, client: SupabaseClient, owner: string, current: () => boolean,
  formSession: PersonalMatchFormSession, {seed, backToTeamResults, requestNavigation, scoreReviewShortcut, onRecentScorecards, onFocusScores, skipDebrief, openPractice, openMyWeek, openReviewDrill, drillGoal, scheduleReviewDrill, practices, openRematchInvite}: PersonalMatchLogOptions) {
  if (scoreReviewShortcut) {
    scoreReviewShortcut.innerHTML = `<button type="button" class="secondary app-tool" aria-controls="lab-team-scorecards">
      <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.tournaments}</span>
      <span class="app-tool-copy"><strong></strong><span data-review-opponent hidden></span></span>
      <span class="app-tool-arrow" aria-hidden="true">›</span>
    </button>`
  }
  host.innerHTML = `<div class="lab-form-host" data-personal-form></div>
    <section aria-labelledby="personal-matches-title">
      <div class="lab-recent-heading"><h2 id="personal-matches-title" tabindex="-1">Match log</h2>
        ${backToTeamResults ? '<button type="button" class="secondary" data-back-team-results>Back to Team results</button>' : ''}
        <button type="button" data-log-match>${formSession.unsubmitted ? 'Resume scorecard' : 'Log a match'}</button></div>
      <p>Your scores and recent form sync privately to your account.</p>
      <div data-personal-editor></div>
      <div data-personal-history>
        <div class="lab-team-scorecards" id="lab-team-scorecards" role="region" aria-labelledby="lab-team-scorecards-title" hidden></div>
        <div data-scorecard-search hidden>
          <h3>Saved scorecards</h3>
          <label>Search loaded scorecards <input type="search" name="scorecard-opponent" maxlength="100" autocomplete="off" placeholder="Opponent name"></label>
        </div>
        <p role="status" data-scorecard-no-results hidden>No loaded scorecards match this opponent.</p>
        <div data-scorecard-list></div>
        <div data-scorecard-pagination></div>
      </div>
      <p role="status" data-captain-score-status hidden></p>
      <p role="status" data-personal-status></p>
    </section>`
  const formHost = host.querySelector<HTMLElement>('[data-personal-form]')!
  const editor = host.querySelector<HTMLElement>('[data-personal-editor]')!
  const history = host.querySelector<HTMLElement>('[data-personal-history]')!
  const teamScoresHost = history.querySelector<HTMLElement>('#lab-team-scorecards')!
  const reviewButton = scoreReviewShortcut?.querySelector<HTMLButtonElement>('button')
  const searchBox = history.querySelector<HTMLElement>('[data-scorecard-search]')!
  const search = searchBox.querySelector<HTMLInputElement>('input')!
  const noResults = history.querySelector<HTMLElement>('[data-scorecard-no-results]')!
  const list = history.querySelector<HTMLElement>('[data-scorecard-list]')!
  const pagination = history.querySelector<HTMLElement>('[data-scorecard-pagination]')!
  const status = host.querySelector<HTMLElement>('[data-personal-status]')!
  const captainStatus = host.querySelector<HTMLElement>('[data-captain-score-status]')!
  const add = host.querySelector<HTMLButtonElement>('[data-log-match]')!
  const back = host.querySelector<HTMLButtonElement>('[data-back-team-results]')
  const active = () => host.isConnected && current()
  let matches: PersonalMatch[] = []
  let refreshPractice: (()=>void)|undefined
  let posted: PostedCourtScorecard[] = []
  let teamCards: TeamCourtScorecard[] = []
  const savedTeamScores = new Map<string, TeamScore | null>()
  let teamReviewCount = 0
  let more = false, reading = false, writing = false
  let openingScorecard = false
  let leaving = false
  let leaveState: (() => {kind:'scorecard'|'ratings';unconfirmed:boolean} | undefined) | undefined
  let lastEditFocus: HTMLElement | undefined
  editor.addEventListener('focusin',event=>{if(event.target instanceof HTMLElement)lastEditFocus=event.target})
  editor.addEventListener('click',event=>{
    const control=event.target instanceof Element?event.target.closest<HTMLElement>('button,input,select,textarea'):null
    if(control&&editor.contains(control))lastEditFocus=control
  })
  let scorecardOrigin: { id?: string; button: HTMLButtonElement } | undefined
  if (back && backToTeamResults) back.onclick = () => { if (active()) (requestNavigation ?? requestLeave)(backToTeamResults) }

  function requestLeave(action:()=>void) {
    if (!active() || leaving) { action(); return }
    if (writing) {
      status.textContent = 'Your scorecard is still saving. Try leaving again when it finishes.'
      status.tabIndex = -1; status.focus()
      return
    }
    const navigate = () => {
      if (!active() || writing) return
      // A nested handoff belongs to this same reviewed departure.
      leaving = true
      try { action() } finally { leaving = false }
    }
    const state = leaveState?.()
    if (!state) { navigate(); return }
    void confirmScorecardNavigation(state.kind,state.unconfirmed,lastEditFocus).then(leave=>{if(leave)navigate()})
  }

  function setWriting(pending: boolean) {
    writing = pending
    if (back) back.disabled = pending
  }

  function showMatchHistory(visible: boolean) {
    leaveState = undefined
    lastEditFocus = undefined
    history.hidden = formHost.hidden = !visible
    add.disabled = !visible || reading
    if (scoreReviewShortcut) scoreReviewShortcut.hidden = !visible || teamReviewCount === 0
  }

  function findHistoryRow(id: string) {
    return [...history.querySelectorAll<HTMLButtonElement>('[data-scorecard-id]')].find(button => button.dataset.scorecardId === id)
  }

  function openScorecard(match: LogScorecard, button: HTMLButtonElement, practiceId?:string) {
    if (!active() || writing || openingScorecard || !match) return
    scorecardOrigin = { id: match.id, button }
    showScorecard(match,{practiceId})
  }

  function paintTeamScorecards(cards: TeamCourtScorecard[]) {
    teamCards = cards
    teamScoresHost.hidden = !cards.length
    if (!cards.length) return
    const [latest, ...earlier] = cards
    teamScoresHost.innerHTML = `<h3 id="lab-team-scorecards-title">Your team court scores</h3>
      ${teamScorecardButton(latest, 0)}
      ${earlier.length ? `<details><summary>Earlier scores <span data-earlier-score-review hidden></span></summary>
        <ol class="lab-saved-scorecards" role="list">${earlier.map((card, index) => `<li>${teamScorecardButton(card, index + 1)}</li>`).join('')}</ol>
      </details>` : ''}`
    teamScoresHost.querySelectorAll<HTMLButtonElement>('[data-open-team-court]').forEach(button => {
      button.onclick = () => { void openCalendarMatch(cards[Number(button.dataset.openTeamCourt)], button) }
    })
    paintTeamScoreStatus()
    void checkSavedTeamScores(cards)
  }

  function paintTeamScoreStatus() {
    let earlierToReview = 0
    let firstReview: HTMLButtonElement | undefined
    teamReviewCount = 0
    for (const button of teamScoresHost.querySelectorAll<HTMLButtonElement>('[data-open-team-court]')) {
      const index = Number(button.dataset.openTeamCourt)
      const card = teamCards[index]
      const saved = savedTeamScores.get(card.calendarMatchId)
      const needsReview = Boolean(saved && teamScoreDiffers(saved, card))
      if (needsReview) {
        firstReview ??= button
        teamReviewCount++
        if (index > 0) earlierToReview++
      }
      const label = button.querySelector<HTMLElement>('[data-team-court-status]')!
      label.hidden = !savedTeamScores.has(card.calendarMatchId)
      label.textContent = needsReview ? 'Review team score' : saved ? 'Saved' : 'Verify your score'
      label.toggleAttribute('data-needs-review', needsReview)
    }
    const earlier = teamScoresHost.querySelector<HTMLElement>('[data-earlier-score-review]')
    if (earlier) {
      earlier.hidden = earlierToReview === 0
      earlier.textContent = earlierToReview ? ` · ${earlierToReview} to review` : ''
    }
    const nextReview = editor.querySelector<HTMLButtonElement>('[data-next-team-review]')
    if (nextReview) nextReview.hidden = teamReviewCount === 0
    if (scoreReviewShortcut && reviewButton) {
      scoreReviewShortcut.hidden = history.hidden || !firstReview
      if (!firstReview) { reviewButton.onclick = null; return }
      const target = firstReview
      const singleReview = teamReviewCount === 1
      reviewButton.querySelector('strong')!.textContent = `${teamReviewCount} team score${singleReview ? '' : 's'} to review`
      const opponent = reviewButton.querySelector<HTMLElement>('[data-review-opponent]')!
      opponent.hidden = !singleReview
      opponent.textContent = singleReview ? `vs ${teamCards[Number(target.dataset.openTeamCourt)].opponent}` : ''
      reviewButton.onclick = () => {
        if (!active() || writing || openingScorecard || history.hidden) return
        const details = teamScoresHost.querySelector('details')
        if (details && earlierToReview > 0) details.open = true
        if (singleReview) target.click()
        else target.focus()
      }
    }
  }

  async function checkSavedTeamScores(cards: TeamCourtScorecard[]) {
    const keys = cards.map(card => card.calendarMatchId).filter(key => !savedTeamScores.has(key))
    if (!keys.length) return
    try {
      const checked = await loadSavedTeamScores(client, owner, keys, active)
      if (!active()) return
      // An exact lookup or a save may have completed while this batch was in flight.
      for (const [key, score] of checked) if (!savedTeamScores.has(key)) savedTeamScores.set(key, score)
      paintTeamScoreStatus()
    } catch {
      // Scorecards can still be opened individually when the batch status is unavailable.
    }
  }

  function rememberTeamScore(key: string | null, score: TeamScore | null) {
    if (!key || !isTeamResultScorecardKey(key)) return
    savedTeamScores.set(key, score)
    paintTeamScoreStatus()
  }

  function loadedScorecards(personal = matches) {
    const linked = new Set(posted.map(card => card.calendar_match_id))
    return [...posted, ...personal.filter(card => !card.calendar_match_id || !linked.has(card.calendar_match_id))]
      .sort((a, b) => b.match_date.localeCompare(a.match_date))
  }

  function paintHistory() {
    const scorecards = loadedScorecards()
    mountPersonalRecentForm(formHost, scorecards, active, openScorecard)
    onFocusScores?.(scorecards,more?matches.at(-1)?.match_date:undefined)
    onRecentScorecards?.(scorecards)
    refreshPractice?.()
    searchBox.hidden = !scorecards.length
    search.oninput = () => { if (active()) paintScorecardRows(scorecards) }
    paintScorecardRows(scorecards)
    pagination.innerHTML = more ? '<button type="button" class="secondary" data-older-scorecards>Load older matches</button>' : ''
    const older = pagination.querySelector<HTMLButtonElement>('[data-older-scorecards]')
    if (older) older.onclick = () => { void readHistory(true) }
  }

  function paintScorecardRows(scorecards: LogScorecard[]) {
    const focused = document.activeElement
    const focusedId = focused instanceof HTMLButtonElement && list.contains(focused) ? focused.dataset.scorecardId : undefined
    const term = search.value.trim().toLowerCase()
    const rows = term ? scorecards.filter(card => card.opponent.toLowerCase().includes(term)) : scorecards
    noResults.hidden = !term || !scorecards.length || rows.length > 0
    list.innerHTML = rows.length ? `<ol class="lab-saved-scorecards" role="list">${rows.map(savedScorecardRow).join('')}</ol>` : ''
    list.querySelectorAll<HTMLButtonElement>('[data-open-scorecard]').forEach(button => {
      button.onclick = () => openScorecard(rows[Number(button.dataset.openScorecard)], button)
    })
    if (focusedId) findHistoryRow(focusedId)?.focus({ preventScroll: true })
  }

  function setReading(value: boolean) {
    reading = value
    if (!active()) return
    add.disabled = value || openingScorecard || history.hidden
    editor.querySelectorAll<HTMLButtonElement>('[data-log-rematch],[data-review-team-score],[data-edit-court-feedback],[data-save-scorecard]').forEach(button => { button.disabled = value })
  }

  async function readHistory(older = false, receipt = '') {
    if (!active() || reading || writing) return
    setReading(true)
    const olderButton = history.querySelector<HTMLButtonElement>('[data-older-scorecards]')
    if (olderButton) olderButton.disabled = true
    status.textContent = older ? 'Loading older matches…' : 'Loading match history…'
    status.removeAttribute('data-first-look')
    try {
      const page = await loadPersonalMatches(client, owner, active, older ? matches.at(-1) : undefined)
      if (!active()) return
      const previous = older ? new Set(matches.map(row => row.id)) : null
      matches = older ? [...new Map([...matches, ...page.matches].map(row => [row.id, row])).values()] : page.matches
      more = page.more
      if (!matches.length && !posted.length) search.value = ''
      history.querySelector('[data-refresh-matches]')?.remove()
      paintHistory()
      status.textContent = receipt || (matches.length || posted.length || teamCards.length ? '' : 'Your first scorecard will appear here.')
      status.toggleAttribute('data-first-look',!receipt&&!matches.length&&!posted.length&&!teamCards.length)
      if(status.hasAttribute('data-first-look'))status.insertAdjacentHTML('afterbegin',`<span aria-hidden="true">${websiteUi.icons.matchup}</span>`)
      if (previous) {
        const appended = [...history.querySelectorAll<HTMLButtonElement>('[data-open-scorecard]')]
          .find(button => page.matches.some(row => row.id === button.dataset.scorecardId && !previous.has(row.id)))
        const nextFocus = appended ?? pagination.querySelector<HTMLButtonElement>('[data-older-scorecards]') ?? (searchBox.hidden ? add : search)
        nextFocus.focus()
      }
    } catch {
      if (!active()) return
      status.textContent = `${receipt ? receipt + ' ' : ''}Couldn’t load ${older ? 'older matches' : 'your match history'}.`
      if (olderButton?.isConnected) olderButton.disabled = false
      if (!older && !history.querySelector('[data-refresh-matches]')) {
        history.insertAdjacentHTML('beforeend', '<button type="button" class="secondary" data-refresh-matches>Retry history</button>')
        history.querySelector<HTMLButtonElement>('[data-refresh-matches]')!.onclick = () => { void readHistory() }
      }
    } finally {
      setReading(false)
    }
  }

  function bindScorecardActions(match: LogScorecard) {
    editor.querySelector<HTMLElement>('h3')!.focus()
    editor.querySelector<HTMLButtonElement>('[data-close-scorecard]')!.onclick = closeEditor
    const copy = editor.querySelector<HTMLButtonElement>('[data-copy-scorecard]')!
    const feedback = editor.querySelector<HTMLElement>('[data-scorecard-copy-status]')!
    const visible = () => active() && copy.isConnected
    let copying = false
    copy.onclick = async () => {
      if (!visible() || copying) return
      copying = true
      feedback.hidden = false
      feedback.textContent = 'Copying scorecard…'
      try {
        await Clipboard.write({ string: scorecardCopyText(match) })
        if (visible()) feedback.textContent = 'Scorecard copied.'
      } catch {
        if (visible()) feedback.textContent = 'Couldn’t copy this scorecard. Try again.'
      } finally {
        copying = false
      }
    }
  }

  function matchReview(match:LogScorecard,changedScore=false,practiceId?:string){
    const box=editor.querySelector<HTMLElement>('.match-takeaway')!
    const breaker=courtStory(match.score,match.outcome)?.sets[2]?.breaker
    const observation=changedScore?'Review the updated team score to refresh your recap.':
      breaker?'What would you repeat or change on the next big point?':resultInsight(match)
    const history=loadedScorecards()
    const separateRecap='scoreOrder' in match||match.chat_hit_id
    const stats=changedScore?'':separateRecap
      ?courtRecapHtml(match.score,match.outcome,match.format,runThrough(match,history))
      :recapGamesHtml(match,history)
    box.innerHTML=`<b>${changedScore?'Score update':stats?'TiQ match insights':'Match review'}</b>${stats}${observation?'<p data-recap-question>'+html(observation)+'</p>':''}`
    if(changedScore){
      refreshPractice=undefined
      return
    }
    const refreshHit=!('scoreOrder' in match)&&match.chat_hit_id?bindHitHistory(editor,client,owner,match,active,{
      practice:openReviewDrill,goal:drillGoal,warmup:()=>readTakeaway(owner,match.id)
    }):undefined
    const changed=()=>{const cards=loadedScorecards();onFocusScores?.(cards,more?matches.at(-1)?.match_date:undefined);onRecentScorecards?.(cards);refreshHit?.()}
    refreshPractice=bindReview(box,owner,match,active,{
      practiceId,skipDebrief,cutoff:()=>more?matches.at(-1)?.match_date??'':'',openMyWeek,practice:openReviewDrill,goal:drillGoal,schedule:scheduleReviewDrill,history:loadedScorecards,changed,review,
      recap:()=>scorecardPractices(owner,loadedScorecards(),practices?.()??[],match,localCalendarDate()),
      followUp:()=>practiceFollowUp(owner,loadedScorecards(),practices?.()??[],match,localCalendarDate())
    })
    if(!('scoreOrder' in match))bindTakeaway(box,owner,match,active,changed)
  }

  function showScorecard(match: LogScorecard,
    { ownEntry, practiceId, offerNextTeamReview = false }: { practiceId?:string; ownEntry?: PersonalMatch | null; offerNextTeamReview?: boolean } = {}) {
    if (!active() || writing || !match) return
    showMatchHistory(true)
    if ('scoreOrder' in match) {
      const personal = ownEntry ?? matches.find(card => card.calendar_match_id === match.calendar_match_id)
      editor.innerHTML = `<article class="lab-first-scorecard lab-scorecard-view" aria-label="Captain scorecard">
        <h3 tabindex="-1">${html(match.opponent)}</h3><p>Captain posted · Court ${match.court}</p>
        <p>${html(matchDate(match.match_date))} · ${formatName(match.format)}</p>
        ${scorecardResultHtml(match.score, match.outcome, 'Captain score', match.scoreOrder)}
        ${scorecardCopyControls}
        <div class="match-takeaway"></div>
        ${personal ? '<button type="button" class="secondary" data-personal-copy>View your private entry</button>' : ''}
        <button type="button" class="secondary" data-close-scorecard>Back to match log</button></article>`
      bindScorecardActions(match)
      matchReview(match,false,practiceId)
      const copy = editor.querySelector<HTMLButtonElement>('[data-personal-copy]')
      if (copy && personal) copy.onclick = () => showScorecard(personal)
      return
    }
    const teamScore = teamCards.find(card => card.calendarMatchId === match.calendar_match_id) ??
      (seed?.calendarMatchId === match.calendar_match_id ? seed : undefined)
    const postedScore = teamScore?.score && teamScore.outcome && isTeamResultScorecardKey(teamScore.calendarMatchId) &&
      teamScoreDiffers(match, { score: teamScore.score, outcome: teamScore.outcome })
      ? { score: teamScore.score, outcome: teamScore.outcome } : undefined
    const venue = listedExploreCourt(match.court_venue_key)
    const club = stLouisHittingClubs.find(court => court.id === venue?.id)
    const venueName = match.court_venue_key ? venue?.name ?? 'Court no longer listed' : ''
    const logRematch = `<button type="button" class="secondary" data-log-rematch ${reading ? 'disabled' : ''}>Log a rematch</button>`
    const graphic=postedScore?undefined:shareableResult(match)
    const won=match.outcome==='Won'
    const run=graphic&&won?runThrough(match,loadedScorecards()):0
    const breakdown=graphic&&!match.chat_hit_id?courtRecapHtml(match.score,match.outcome,match.format,run):''
    const teamResult=!!match.calendar_match_id&&isTeamResultScorecardKey(match.calendar_match_id)
    // Some scorecards were entered winner first. Keep the original in the log
    // and editor, and align the displayed sets with the player's own breakdown.
    const displayScore=playerSideScore(match,graphic)
    const reversed=displayScore!==match.score
    const scorecard=scorecardResultHtml(displayScore, match.outcome,
      postedScore?'Your saved score':reversed?'Final score · Your side first':'Final score')
    editor.innerHTML = `<article class="lab-first-scorecard lab-scorecard-view lab-scorecard-personal" aria-label="Saved scorecard">
      <div class="recap-heading">
        <img src="./brand/tennis/match-v1.webp" alt="" decoding="async">
        <small>${formatName(match.format)} · ${html(matchDate(match.match_date))}</small>
        <h3 tabindex="-1">${html(match.opponent)}</h3>
        ${venueName ? `<p>${html(venueName)}</p>` : ''}
        ${match.chat_hit_id ? '<p>From your hitting plan</p>' : ''}
        ${match.calendar_match_id ? `<p>${teamResult?'From your team result':'From your TenAceIQ calendar'}</p>` : ''}
      </div>
      ${match.chat_hit_id?hitRecap(match,scorecard):scorecard}
      ${graphic?`<div class="recap-tools">
        ${breakdown?`<details data-by-set ${teamResult?'open':''}><summary>Set details</summary>${breakdown}${reversed?`<small>As entered · ${html(match.score)}</small>`:''}</details>`:''}
        <details data-win><summary>${won?'Share a win':'Share result'}</summary>
          <div data-win-preview></div><p role="status">Preparing your graphic…</p>
          <button type="button" hidden>${won?'Share win graphic':'Share result graphic'}</button>
        </details>
      </div>`:''}
      ${postedScore ? `<section class="lab-team-score-review" aria-labelledby="lab-team-score-title">
        <h4 id="lab-team-score-title">Team score</h4>
        <p><strong>${html(postedScore.score)}</strong> · ${postedScore.outcome}</p>
        <button type="button" class="secondary" data-review-team-score ${reading ? 'disabled' : ''}>Review team score</button>
      </section>` : ''}
      ${offerNextTeamReview && !postedScore ? `<button type="button" class="secondary" data-next-team-review ${teamReviewCount ? '' : 'hidden'}>
        Review next team score <span aria-hidden="true">›</span>
      </button>` : ''}
      <div class="match-takeaway"></div>
      ${postedScore?'':matchPracticeButtonHtml}
      ${venue ? `<section class="lab-court-feedback" aria-labelledby="lab-court-feedback-title">
        <h4 id="lab-court-feedback-title">Court ratings</h4>
        ${match.court_feedback ? courtFeedbackList(match.court_feedback) : ''}
        <button type="button" class="secondary" data-edit-court-feedback ${reading ? 'disabled' : ''}>${match.court_feedback ? 'Edit court ratings' : 'Rate this court'}</button>
      </section>` : ''}
      ${club && !match.chat_hit_id ? `<div class="lab-rematch-actions" role="group" aria-label="Play again">
        <button type="button" class="secondary" data-plan-rematch aria-haspopup="dialog">Plan another hit</button>${logRematch}
      </div>` : logRematch}
      ${scorecardCopyControls}
      <button type="button" class="secondary" data-edit-match>Edit scorecard</button>
      <button type="button" class="secondary" data-remove-match>Remove scorecard</button>
      <button type="button" class="secondary" data-close-scorecard>Back to match log</button>
    </article>`
    bindScorecardActions(match)
    matchReview(match,!!postedScore,practiceId)
    const win=editor.querySelector<HTMLDetailsElement>('[data-win]')
    if(win&&graphic){
      const current=()=>active()&&win.isConnected&&win.open
      const button=win.querySelector('button')!
      const status=win.querySelector('p')!
      const slot=win.querySelector<HTMLElement>('[data-win-preview]')!
      let pending=false
      win.ontoggle=async()=>{
        if(!current()||pending||slot.childElementCount)return
        pending=true
        try{
          const card=await victoryCard(graphic,run)
          if(!current())return
          slot.append(card)
          status.textContent='Only this graphic is shared. Names, location and notes stay private.'
          button.hidden=false
          button.onclick=async()=>{
            if(!current()||button.disabled)return
            button.disabled=true
            try{
              const fresh=await loadVictoryScorecard(client,owner,match.id,current)
              if(!current())return
              if(!fresh||fresh.revision!==match.revision||fresh.outcome!==match.outcome||fresh.score!==match.score||
                fresh.format!==match.format||fresh.match_date!==match.match_date){
                win.ontoggle=null
                card.remove()
                button.hidden=true
                status.textContent='Scorecard changed. Reopen it from your match log.'
                return
              }
              await shareVictory(owner,current,card)
            }catch{if(current())status.textContent='Couldn’t confirm or share this result. Try again.'}
            finally{button.disabled=false}
          }
        }catch{if(current())status.textContent='Graphic unavailable. Reopen to retry.'}
        finally{pending=false}
      }
    }
    const practice = editor.querySelector<HTMLButtonElement>('[data-match-practice]')
    if(practice)practice.onclick = () => {
      const currentScorecard = () => active() && practice.isConnected
      if (!currentScorecard() || writing) return
      practice.focus({preventScroll:true})
      // A just-saved result can open before the history refresh finishes.
      const results = loadedScorecards([match, ...matches.filter(row => row.id !== match.id)])
        .filter(row => row.format === match.format && row.match_date <= match.match_date)
        .map(({match_date,outcome}) => ({match_date,outcome}))
      openPractice(match, currentScorecard, results)
    }
    const review = editor.querySelector<HTMLButtonElement>('[data-review-team-score]')
    if (review && postedScore) review.onclick = () => showEditor(match, { teamScore: postedScore })
    const nextReview = editor.querySelector<HTMLButtonElement>('[data-next-team-review]')
    if (nextReview) nextReview.onclick = () => {
      if (!active() || writing || openingScorecard || nextReview.hidden) return
      const target = teamScoresHost.querySelector('[data-needs-review]')?.closest<HTMLButtonElement>('[data-open-team-court]')
      const earlier = target?.closest('details')
      if (earlier) earlier.open = true
      target?.click()
    }
    const rate = editor.querySelector<HTMLButtonElement>('[data-edit-court-feedback]')
    if (rate && venue) rate.onclick = () => showCourtFeedbackEditor(match, venue.name)
    const plan = editor.querySelector<HTMLButtonElement>('[data-plan-rematch]')
    if (plan) plan.onclick = () => {
      const currentScorecard = () => active() && plan.isConnected
      if (currentScorecard() && !writing) openRematchInvite({hitId:match.chat_hit_id??undefined,clubId:club?.id}, plan, currentScorecard)
    }
    editor.querySelector<HTMLButtonElement>('[data-log-rematch]')!.onclick = () => showEditor(null, { previous: match })
    editor.querySelector<HTMLButtonElement>('[data-edit-match]')!.onclick = () => showEditor(match)
    editor.querySelector<HTMLButtonElement>('[data-remove-match]')!.onclick = () => confirmRemoval(match)
  }

  function showCourtFeedbackEditor(match: PersonalMatch, venueName: string) {
    if (!active() || writing || reading) return
    const original: CourtFeedback = match.court_feedback ?? { surface: null, lighting: null, court_time: null }
    const ratings = { ...original }
    showMatchHistory(false)
    editor.innerHTML = `<form class="lab-first-scorecard lab-court-feedback-editor">
      <h3 tabindex="-1">Rate this court</h3><p>${html(venueName)}</p>
      <p>Rate any category. Tap the selected star again to clear it. Your ratings are private.</p>
      <fieldset class="lab-court-rating-groups">
        <legend class="sr-only">Court ratings</legend>
        ${courtFeedbackKeys.map(key => `<fieldset><legend>${courtFeedbackLabels[key]}</legend>
          <div class="lab-court-stars">${[1,2,3,4,5].map(value => `<button type="button" class="secondary" data-rating-key="${key}" data-rating-value="${value}"
            aria-label="${starLabel(value)}" aria-pressed="false"><span aria-hidden="true">☆</span></button>`).join('')}</div>
        </fieldset>`).join('')}
      </fieldset>
      <p role="status" data-rating-status></p>
      <button type="submit">Save court ratings</button>
      <button type="button" class="secondary" data-cancel-ratings>Cancel</button>
    </form>`
    const form = editor.querySelector('form')!
    const fields = form.querySelector('fieldset')!
    const save = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
    const cancel = form.querySelector<HTMLButtonElement>('[data-cancel-ratings]')!
    const notice = form.querySelector<HTMLElement>('[data-rating-status]')!
    const stars = [...form.querySelectorAll<HTMLButtonElement>('[data-rating-value]')].map(button => ({
      button, key: button.dataset.ratingKey as keyof CourtFeedback, value: Number(button.dataset.ratingValue),
    }))
    let draft: PersonalMatchDraft | undefined
    leaveState = () => draft || courtFeedbackKeys.some(key=>ratings[key]!==original[key])
      ? {kind:'ratings',unconfirmed:Boolean(draft)} : undefined
    const update = () => {
      for (const { button, key, value } of stars) {
        const filled = value <= (ratings[key] ?? 0)
        button.setAttribute('aria-pressed', String(ratings[key] === value))
        button.querySelector('span')!.textContent = filled ? '★' : '☆'
        button.dataset.filled = String(filled)
      }
      save.disabled = !courtFeedbackKeys.some(key => ratings[key] !== original[key])
    }
    for (const { button, key, value } of stars) button.onclick = () => {
      ratings[key] = ratings[key] === value ? null : value
      update()
    }
    cancel.onclick = () => {
      if (writing) return
      if (draft) { closeEditor(); void readHistory(); return }
      showScorecard(match)
      editor.querySelector<HTMLElement>('[data-edit-court-feedback]')?.focus()
    }
    form.onsubmit = async event => {
      event.preventDefault()
      if (!active() || writing || save.disabled) return
      try { draft ??= personalMatchFeedbackDraft(match, courtFeedbackKeys.some(key => ratings[key] !== null) ? ratings : null) }
      catch (error) { notice.textContent = error instanceof Error ? error.message : 'Check your court ratings.'; return }
      setWriting(true)
      fields.disabled = save.disabled = cancel.disabled = true
      notice.textContent = 'Saving court ratings…'
      let saved: PersonalMatch | undefined
      try { saved = await savePersonalMatch(client, owner, draft, active) }
      catch (error) {
        if (!active()) return
        notice.textContent = error instanceof MatchChanged ? error.message : 'Save unconfirmed. Retry the same court ratings.'
        save.disabled = error instanceof MatchChanged
        save.textContent = 'Retry save'
        cancel.textContent = 'Back to match log'
      } finally {
        setWriting(false)
        if (active()) cancel.disabled = false
      }
      if (!saved || !active()) return
      matches = matches.map(row => row.id === saved.id ? saved : row)
      paintHistory()
      showScorecard(saved)
      status.textContent = saved.court_feedback ? 'Court ratings saved.' : 'Court ratings cleared.'
    }
    update()
    form.querySelector('h3')!.focus()
  }

  function closeEditor() {
    editor.replaceChildren()
    showMatchHistory(true)
    const origin = scorecardOrigin
    scorecardOrigin = undefined
    const target = origin && (origin.button.isConnected ? origin.button : origin.id ? findHistoryRow(origin.id) : undefined)
    if (target) target.focus()
    else add.focus({ preventScroll: true })
  }

  function showTeamCourtPreview(seed: CalendarScorecardSeed) {
    const { score, outcome, teamCourt } = seed
    if (!active() || writing || !score || !outcome || !teamCourt) return
    showMatchHistory(false)
    // A single name doesn't prove singles. Use only this score until the format is known.
    const {next,reason}=scorecardRecommendation(owner,{
      id:seed.calendarMatchId,calendar_match_id:seed.calendarMatchId,match_date:seed.date,score,outcome,format:seed.format??'singles'
    },seed.format?loadedScorecards():[])
    const drill=next&&openReviewDrill&&LEVEL_UP_CARDS.find(card=>card.id===next.drill.id)
    editor.innerHTML = `<article class="lab-first-scorecard lab-scorecard-view lab-scorecard-personal lab-posted-preview" aria-label="Team court scorecard">
      <div class="recap-heading">
        <img src="./brand/tennis/match-v1.webp" alt="" decoding="async">
        <small>Captain posted · Court ${teamCourt}</small>
        <h3 tabindex="-1">vs ${html(seed.opponent)}</h3>
        <p>${html(matchDate(seed.date))}${seed.format ? ' · ' + formatName(seed.format) : ''}</p>
      </div>
      <div class="lab-scorecard-result" data-outcome="${outcome}" role="group" aria-label="Court score">
        <small>Your side first</small><span class="lab-scorecard-outcome">${outcome}</span>
        <strong>${scoreParts(score).parts}</strong></div>
      <p data-save-note>Save to your private match history and TiQ form.</p>
      ${seed.format==='doubles'?'<button type="button" data-verify-court>Verify &amp; save doubles</button>':'<button type="button" data-verify-court>Verify &amp; save as singles</button>'}
      <button type="button" class="secondary" data-review-posted-court>Review and save</button>
      <p role="status" data-verify-feedback></p>
      ${drill?`<section class="md-season" aria-label="Suggested drill">
        <small>Next drill · ${drill.durationMinutes} min</small>
        <strong>${html(drill.title)}</strong><p>${html(reason)}</p>
        <button type="button" class="secondary" data-try-drill aria-haspopup="dialog">Try this drill</button>
      </section>`:''}
      <button type="button" class="secondary" data-close-scorecard>Back to match log</button>
    </article>`
    focusLabDestination(editor.querySelector<HTMLElement>('h3')!,editor.querySelector<HTMLElement>('.recap-heading')!,'start',editor.closest('#app')??editor)
    const tryDrill=editor.querySelector<HTMLButtonElement>('[data-try-drill]')
    if(tryDrill&&drill)tryDrill.onclick=()=>{
      if(!active()||writing||!tryDrill.isConnected)return
      openReviewDrill?.(drill.id,seed.format?drillGoal?.(drill.id,seed.format):undefined,tryDrill)
    }
    const verify=editor.querySelector<HTMLButtonElement>('[data-verify-court]')
    if(verify)verify.onclick=async()=>{
      if(!active()||writing||reading||!verify.isConnected)return
      const feedback=editor.querySelector<HTMLElement>('[data-verify-feedback]')!
      const controls=editor.querySelectorAll<HTMLButtonElement>('button')
      setWriting(true)
      controls.forEach(control=>control.disabled=true)
      feedback.textContent='Checking the latest result…'
      let saved:PersonalMatch|undefined
      try{
        const {teamCards:latest}=await loadCaptainScorecards(client,owner,active)
        if(!active()||!verify.isConnected)return
        const card=latest?.find(c=>c.calendarMatchId===seed.calendarMatchId)
        if(!card||card.teamCourt!==teamCourt||card.date!==seed.date||card.opponent!==seed.opponent||
           card.format!==seed.format||teamScoreDiffers({score,outcome},card)){
          feedback.textContent=latest?'Couldn’t verify this result. Return to the match log and reopen the latest score.':'Couldn’t verify this result. Check your connection and try again.'
          if(latest){
            tryDrill?.closest('section')?.remove()
            editor.querySelector('[data-save-note]')?.remove()
            editor.querySelector('[data-review-posted-court]')?.remove()
            verify.remove()
            paintTeamScorecards(latest)
          }
          return
        }
        const fields=new FormData()
        for(const [key,value] of Object.entries({match_date:card.date,format:seed.format??'singles',opponent:card.opponent,score,outcome}))fields.set(key,value)
        saved=await savePersonalMatch(client,owner,personalMatchDraft(fields,null,card),active)
      }catch{
        if(active())feedback.textContent='Save unconfirmed. Reopen this court to check your history.'
      }finally{
        setWriting(false)
        controls.forEach(control=>control.disabled=false)
        if(active()&&feedback.isConnected&&!verify.isConnected)editor.querySelector<HTMLButtonElement>('[data-close-scorecard]')?.focus()
      }
      if(!active()||!saved)return
      rememberTeamScore(saved.calendar_match_id,saved)
      showScorecard(saved)
      void readHistory(false,'Scorecard saved.')
    }
    editor.querySelector<HTMLButtonElement>('[data-review-posted-court]')!.onclick = () => showEditor(null, seed)
    editor.querySelector<HTMLButtonElement>('[data-close-scorecard]')!.onclick = () => {
      closeEditor()
      void readHistory()
    }
  }

  function showEditor(match: PersonalMatch | null,
    seed?: CalendarScorecardSeed | { previous: PersonalMatch } | { resume: UnsubmittedScorecard } | { teamScore: TeamScore }) {
    const calendarSeed = seed && 'calendarMatchId' in seed ? seed : undefined
    if (!active() || writing || reading && !calendarSeed) return
    const previous = seed && 'previous' in seed ? seed.previous : undefined
    const correction = match && seed && 'teamScore' in seed ? seed.teamScore : undefined
    const resumed = calendarSeed ? resumeCalendarScorecard(formSession, calendarSeed) : seed && 'resume' in seed ? seed.resume : undefined
    const canResume = !match && !previous
    const prefill = match ?? calendarSeed ?? previous
    const recent = prefill ? [] : recentOpponents(matches)
    const title = correction ? 'Review team score' : match ? 'Edit scorecard' : previous ? 'Log a rematch' : resumed ? 'Resume scorecard' : 'Log a match'
    showMatchHistory(false)
    editor.innerHTML = `<form class="lab-first-scorecard" data-match-editor>
      <h3 tabindex="-1">${title}</h3>
      ${correction ? '<p>Review the team score and result before saving them to your private scorecard.</p>' : ''}
      ${calendarSeed ? `<p>${isTeamResultScorecardKey(calendarSeed.calendarMatchId)?'Review the details from your team result before saving.':'Match details from your TenAceIQ calendar.'}</p>` : ''}
      <fieldset>
        <legend class="sr-only">Match details</legend>
        <label>Match date <input type="date" name="match_date" required max="${latestScorecardDate(match, calendarSeed)}"></label>
        ${recent.length ? `<details data-recent-opponents><summary>Recent opponents</summary>${recent.map(saved =>
          `<button type="button" class="secondary" data-reuse-opponent>${html(saved.opponent)} · ${formatName(saved.format)}</button>`).join('')}</details>` : ''}
        <label>Opponent or doubles team <input name="opponent" maxlength="100" required></label>
        <label for="personal-match-format">Format</label>
        <select id="personal-match-format" name="format" required><option value="">Choose format</option><option value="singles">Singles</option><option value="doubles">Doubles</option></select>
        <label>Score <input name="score" maxlength="64" placeholder="6-4 6-3" aria-describedby="personal-score-tip" required></label>
        <p id="personal-score-tip">Enter your side’s score first in each set for a result suggestion.</p>
        <button type="button" class="secondary" data-use-score-result hidden></button>
        <label for="personal-match-outcome">Result</label>
        <select id="personal-match-outcome" name="outcome" required><option value="">Choose result</option><option>Won</option><option>Lost</option></select>
        <label for="personal-match-venue">Venue (optional)</label>
        <select id="personal-match-venue" name="court_venue_key">${scorecardVenueOptions(owner, match?.court_venue_key ?? '')}</select>
        ${match?.court_feedback ? '<p>Changing the venue clears this match’s court ratings.</p>' : ''}
      </fieldset>
      <p role="status" data-match-feedback></p>
      <button type="submit" data-save-scorecard>Save scorecard</button>
      <button type="button" class="secondary" data-cancel-scorecard>Cancel</button>
    </form>`
    const form = editor.querySelector<HTMLFormElement>('form')!
    const fields = form.querySelector<HTMLFieldSetElement>('fieldset')!
    const feedback = form.querySelector<HTMLElement>('[data-match-feedback]')!
    const save = form.querySelector<HTMLButtonElement>('[data-save-scorecard]')!
    save.disabled = reading
    const cancel = form.querySelector<HTMLButtonElement>('[data-cancel-scorecard]')!
    for (const [field, value] of Object.entries(resumed ?? { match_date: match?.match_date ?? calendarSeed?.date ?? localCalendarDate(),
      opponent: prefill?.opponent ?? '', format: prefill?.format ?? '',
      outcome: correction?.outcome ?? match?.outcome ?? calendarSeed?.outcome ?? '',
      score: correction?.score ?? match?.score ?? calendarSeed?.score ?? '',
      court_venue_key: match?.court_venue_key ?? calendarSeed?.courtVenueKey ?? listedExploreCourt(previous?.court_venue_key)?.id ?? '' })) {
      const input = form.elements.namedItem(field) as HTMLInputElement | HTMLSelectElement
      input.value = value
    }
    let draft: PersonalMatchDraft | undefined
    const initialFields = JSON.stringify([...new FormData(form)])
    leaveState = () => draft || !canResume && JSON.stringify([...new FormData(form)]) !== initialFields
      ? {kind:'scorecard',unconfirmed:Boolean(draft)} : undefined
    const remember = () => {
      if (!canResume || !active() || writing || draft) return
      const formValues = new FormData(form)
      const value = (name: keyof UnsubmittedScorecard) => String(formValues.get(name) ?? '')
      const draftFields = { match_date: value('match_date'), opponent: value('opponent'), format: value('format'),
        outcome: value('outcome'), score: value('score'), court_venue_key: value('court_venue_key') }
      if (calendarSeed) {
        formSession.calendarDrafts ??= new Map()
        formSession.calendarDrafts.set(calendarSeed.calendarMatchId, { seed: calendarSeed, fields: draftFields })
      } else formSession.unsubmitted = draftFields
    }
    const clearRemembered = () => {
      if (!canResume) return
      if (calendarSeed) formSession.calendarDrafts?.delete(calendarSeed.calendarMatchId)
      else {
        formSession.unsubmitted = undefined
        add.textContent = 'Log a match'
      }
    }
    if (canResume) {
      form.addEventListener('input', remember)
      form.addEventListener('change', remember)
    }
    const score = form.querySelector<HTMLInputElement>('[name="score"]')!
    const picker = form.querySelector<HTMLDetailsElement>('[data-recent-opponents]')
    if (picker) {
      const opponent = form.querySelector<HTMLInputElement>('[name="opponent"]')!
      const format = form.querySelector<HTMLSelectElement>('[name="format"]')!
      picker.querySelectorAll<HTMLButtonElement>('[data-reuse-opponent]').forEach((button, index) => {
        button.onclick = () => {
          if (!active() || writing) return
          opponent.value = recent[index].opponent
          format.value = recent[index].format
          remember()
          picker.open = false
          score.focus()
        }
      })
    }
    const outcome = form.querySelector<HTMLSelectElement>('[name="outcome"]')!
    const useResult = form.querySelector<HTMLButtonElement>('[data-use-score-result]')!
    let suggested: PersonalMatch['outcome'] | undefined
    const refreshSuggestion = () => {
      const winner = outcome.value ? undefined : inferTiqBestOfThreeWinner(score.value)
      suggested = winner === 'A' ? 'Won' : winner === 'B' ? 'Lost' : undefined
      useResult.hidden = !suggested
      if (suggested) useResult.textContent = suggested === 'Won' ? 'Mark as won' : 'Mark as lost'
    }
    score.addEventListener('input', refreshSuggestion)
    outcome.addEventListener('change', refreshSuggestion)
    refreshSuggestion()
    useResult.onclick = () => {
      if (!suggested) return
      outcome.value = suggested
      remember()
      outcome.focus()
      refreshSuggestion()
    }
    cancel.onclick = () => {
      if (writing) return
      clearRemembered()
      if (!draft && calendarSeed?.teamCourt) { showTeamCourtPreview(calendarSeed); return }
      if (draft || calendarSeed) { closeEditor(); void readHistory(); return }
      const returnTo = match ?? previous
      if (returnTo) showScorecard(returnTo)
      else closeEditor()
    }
    form.onsubmit = async event => {
      event.preventDefault()
      if (!active() || writing || reading) return
      try { draft ??= personalMatchDraft(new FormData(form), match, calendarSeed) }
      catch (error) { feedback.textContent = error instanceof Error ? error.message : 'Check your scorecard.'; return }
      clearRemembered()
      setWriting(true)
      fields.disabled = save.disabled = cancel.disabled = true
      feedback.textContent = 'Saving your scorecard…'
      let saved: PersonalMatch | undefined
      try { saved = await savePersonalMatch(client, owner, draft, active) }
      catch (error) {
        if (!active()) return
        feedback.textContent = error instanceof MatchChanged ? error.message : 'Save unconfirmed. Retry the same scorecard, or reload your match log.'
        save.disabled = error instanceof MatchChanged
        save.textContent = 'Retry save'
        cancel.textContent = 'Back to match log'
      } finally {
        setWriting(false)
        if (active()) cancel.disabled = false
      }
      if (!saved || !active()) return
      rememberTeamScore(saved.calendar_match_id, saved)
      // Include the confirmed score in the recap even if the history reload is slow.
      matches = [saved,...matches.filter(row => row.id !== saved.id)].sort((a,b)=>b.match_date.localeCompare(a.match_date))
      paintHistory()
      showScorecard(saved, { offerNextTeamReview: Boolean(correction && !teamScoreDiffers(saved, correction)) })
      void readHistory(false, 'Scorecard saved.')
    }
    form.querySelector<HTMLElement>('h3')!.focus()
  }

  function confirmRemoval(match: PersonalMatch) {
    editor.innerHTML = `<div class="lab-first-scorecard"><h3 tabindex="-1">Remove this scorecard?</h3>
      <p>Remove ${html(match.opponent)} from your match log and recent form.</p>
      <button type="button" data-confirm-removal>Remove scorecard</button>
      <button type="button" class="secondary" data-keep-scorecard>Keep scorecard</button>
      <p role="status" data-remove-feedback></p></div>`
    editor.querySelector<HTMLElement>('h3')!.focus()
    const remove = editor.querySelector<HTMLButtonElement>('[data-confirm-removal]')!
    const keep = editor.querySelector<HTMLButtonElement>('[data-keep-scorecard]')!
    keep.onclick = () => showScorecard(match)
    remove.onclick = async () => {
      if (!active() || writing || reading) return
      setWriting(true)
      remove.disabled = keep.disabled = add.disabled = true
      let removed = false
      try { await removePersonalMatch(client, owner, match, active); removed = true }
      catch (error) {
        if (!active()) return
        if (error instanceof MatchChanged) { closeEditor(); setWriting(false); void readHistory(false, error.message); return }
        editor.querySelector('[data-remove-feedback]')!.textContent = 'Removal unconfirmed. Try again.'
      } finally {
        setWriting(false)
        if (active()) remove.disabled = keep.disabled = add.disabled = false
      }
      if (!active() || !removed) return
      forgetTakeaway(owner,match.id)
      forgetHitPlan(owner,match)
      rememberTeamScore(match.calendar_match_id, null)
      matches = matches.filter(row => row.id !== match.id)
      paintHistory()
      closeEditor()
      void readHistory(false, 'Scorecard removed.')
    }
  }

  async function openCalendarMatch(calendarSeed: CalendarScorecardSeed, trigger?: HTMLButtonElement) {
    if (!active() || writing || openingScorecard) return
    openingScorecard = true
    if (trigger) scorecardOrigin = { button: trigger }
    add.disabled = true
    editor.replaceChildren()
    const source = isTeamResultScorecardKey(calendarSeed.calendarMatchId)?'team':'calendar'
    status.textContent = `Opening your ${source} scorecard…`
    try {
      const saved = await loadCalendarScorecard(client, owner, calendarSeed, active)
      if (calendarSeed.calendarMatchId.includes(':court:')) await captainLoad
      if (!active()) return
      status.textContent = ''
      rememberTeamScore(calendarSeed.calendarMatchId, saved)
      const captain = posted.find(card => card.calendar_match_id === calendarSeed.calendarMatchId)
      if (captain || saved) formSession.calendarDrafts?.delete(calendarSeed.calendarMatchId)
      if (captain) { showScorecard(captain, { ownEntry: saved }); void readHistory() }
      else if (saved) { showScorecard(saved); void readHistory() }
      else if (calendarSeed.teamCourt && !resumeCalendarScorecard(formSession, calendarSeed)) showTeamCourtPreview(calendarSeed)
      else showEditor(null, calendarSeed)
    } catch {
      if (!active()) return
      add.disabled = reading
      status.textContent = `Couldn’t check this ${source} scorecard. Try again before logging it.`
      editor.innerHTML = `<button type="button" class="secondary" data-retry-calendar-scorecard>Retry ${source} scorecard</button>`
      const retry = editor.querySelector<HTMLButtonElement>('[data-retry-calendar-scorecard]')!
      retry.onclick = () => { void openCalendarMatch(calendarSeed) }
      retry.focus()
    } finally { openingScorecard = false }
  }

  const captainLoad = loadCaptainScorecards(client, owner, active).then(({ scorecards, teamCards }) => {
    if (!active()) return
    posted = scorecards
    if (teamCards) paintTeamScorecards(teamCards)
    else {
      captainStatus.textContent = 'Team court scores couldn’t load. Refresh My Lab to try again.'
      captainStatus.hidden = false
    }
    if ((posted.length || teamCards?.length) && status.hasAttribute('data-first-look')) {status.textContent='';status.removeAttribute('data-first-look')}
    if (!posted.length) return
    paintHistory()
  }).catch(() => {
    if (!active()) return
    captainStatus.textContent = 'Captain scores couldn’t load.'
    captainStatus.hidden = false
  })
  add.onclick = () => {
    if (openingScorecard) return
    scorecardOrigin = undefined
    const resume = formSession.unsubmitted
    showEditor(null, resume ? { resume } : undefined)
  }
  if (seed) void openCalendarMatch(seed)
  else void readHistory()
  function review(card:ReviewCard,trigger:HTMLButtonElement,sessionId?:string,debrief=false){
    if(!active()||leaving||writing||openingScorecard||history.hidden)return false
    const match=loadedScorecards().find(row=>row.id===card.id)
    if(!match||match.match_date!==card.match_date||match.outcome!==card.outcome||
      match.format!==card.format||match.score!==card.score)return false
    if(sessionId){
      const current=readReview(owner,match)
      if(current?.best||current?.work)return false
      const checks=scorecardPractices(owner,loadedScorecards(),practices?.()??[],match,localCalendarDate())
      if(!checks.some(c=>c.practice.sessionId===sessionId&&c.after.state==='To review'))return false
    }
    openScorecard(match,trigger,sessionId)
    const details=editor.querySelector<HTMLDetailsElement>('.tiq-check')
    if(!details)return true
    if(!sessionId&&!debrief)details.open=true
    queueMicrotask(()=>{
      if(!active()||!details.isConnected)return
      if(sessionId||debrief){
        const target=editor.querySelector<HTMLElement>('.tiq-game-reflect:not([hidden])')??
          editor.querySelector<HTMLElement>('.drill-check:not([hidden])')
        if(target){
          target.tabIndex=-1
          target.focus({preventScroll:true})
          target.scrollIntoView({block:'center'})
          return
        }
      }
      details.querySelector('summary')?.focus({preventScroll:true})
      const prompt=editor.querySelector<HTMLElement>('.tiq-game-reflect:not([hidden])')
      if(prompt)prompt.scrollIntoView({block:'start'})
      else details.scrollIntoView({block:'center'})
    })
    return true
  }
  return {isActive:()=>active()&&!leaving,requestLeave,review,refreshPractice:()=>refreshPractice?.(),
    postedForWeek:():readonly ReviewCard[]=>active()&&!leaving?posted:[]}
}
