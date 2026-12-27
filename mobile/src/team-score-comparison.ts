import { formatCalendarDay } from '../../lib/calendar-date'
import { isTeamCourtDefault, readTeamCourtScore, teamCourtDefaults, type TeamResultEntry } from '../../lib/team-results-contract'
import { courtProgress, courtValue } from './courtside-score'
import { html } from './html'
import type { CourtDraft, ScoreDraft } from './team-score-drafts'

export function courtDraft(score = '', players: string[] = [], plannedPlayers?: string[]): CourtDraft {
  return isTeamCourtDefault(score) ? { score: '', outcome: score, players: [], plannedPlayers } :
    { score, outcome: 'played', players, plannedPlayers }
}

export function recordedCourts({ score, plannedLineup }: TeamResultEntry) {
  const planned = plannedLineup?.courts
  const scores = score?.courtScores
  if (!scores) return
  return scores.map((value, index) => courtDraft(value,
    score?.courtPlayers?.[index].flatMap(player => player.id ? [player.id] : []),
    planned?.length === scores.length ? planned[index].players : undefined))
}

function courtLabel(court?: CourtDraft) {
  if (!court) return '—'
  if (court.outcome !== 'played') return teamCourtDefaults[court.outcome]
  const score = readTeamCourtScore(courtValue(court))
  return score?.score || court.score.trim() || 'Open'
}

function playerIds(court?: CourtDraft) {
  return court?.outcome === 'played' ? court.players.filter(Boolean) : []
}

export function scoreComparison(entry: TeamResultEntry, draft: ScoreDraft) {
  const posted = recordedCourts(entry) ?? []
  const mine = draft.courts ?? []
  const names = new Map([...draft.players, ...(entry.score?.courtPlayers?.flat() ?? [])].map(p => [p.id, p.name]))
  const playerNames = (court?: CourtDraft) => playerIds(court).map(id => names.get(id) ?? 'Player').join(' & ')
  const differences = Array.from({ length: Math.max(mine.length, posted.length) }, (_, index) => {
    const local = mine[index], team = posted[index]
    const scoreDiffers = courtLabel(local) !== courtLabel(team)
    const playersDiffer = playerIds(local).join() !== playerIds(team).join()
    const canUseScore = scoreDiffers && !draft.assigningPlayers && !!local && !!courtValue(local).trim()
    const canUsePlayers = playersDiffer && !!local && local.outcome === 'played' &&
      (playerIds(local).length > 0 || draft.confirmedPlayers) &&
      (team?.outcome === 'played' || canUseScore)
    return { index, local, team, scoreDiffers, playersDiffer, canUseScore, canUsePlayers }
  }).filter(row => row.scoreDiffers || row.playersDiffer)
  return { differences, playerNames }
}

// Start from the server's current revision. No retry ID, draft-only names or obsolete lineup is copied to a post.
export function reconcileScoreDraft(entry: TeamResultEntry, draft: ScoreDraft, picks: ReadonlySet<string>): ScoreDraft | undefined {
  const expected = entry.score?.revision ?? null
  const lineupVersion = entry.plannedLineup?.version
  if (picks.has('totals') && !draft.assigningPlayers && (!draft.courts || draft.totalsOnly)) {
    // Retain paused courts. The editor invalidates planned players when the lineup changes.
    return { ...structuredClone(draft), expected, pending: null }
  }
  const courts = recordedCourts(entry) ?? []
  let changed = false
  for (const { index, local, canUseScore, canUsePlayers } of scoreComparison(entry, draft).differences) {
    const score = canUseScore && picks.has('score-' + index)
    const players = canUsePlayers && picks.has('players-' + index)
    if (!score && !players) continue
    if (!score && courts[index]?.outcome !== 'played') continue
    // Never shift Court 3 to Court 2 when a partial draft skips a court.
    while (courts.length <= index) courts.push(courtDraft())
    const court = courts[index]
    if (score) {
      court.score = local.score
      court.outcome = local.outcome
      if (court.outcome !== 'played') court.players = []
    }
    if (players && court.outcome === 'played') court.players = [...local.players]
    changed = true
  }
  if (!changed) return
  const selected = new Set(courts.flatMap(playerIds))
  const roster = [...draft.players, ...(entry.score?.courtPlayers?.flat() ?? [])]
  const players = [...new Map(roster.filter(p => p.id && selected.has(p.id)).map(p => [p.id, p])).values()]
  return { expected, lineupVersion, courts, players, pending: null,
    assigningPlayers: draft.assigningPlayers, confirmedPlayers: draft.confirmedPlayers || !!selected.size,
    scoreBySet: draft.scoreBySet, won: String(entry.score?.won ?? ''), lost: String(entry.score?.lost ?? '') }
}

function draftSummary(draft: ScoreDraft) {
  if (!draft.courts || draft.totalsOnly) return { tally: (draft.won || '–') + '–' + (draft.lost || '–'), remaining: 0 }
  const { won, lost, remaining } = courtProgress(draft.courts)
  return { tally: won + '–' + lost, remaining }
}

export function bindScorePicks(panel: HTMLElement, entry: TeamResultEntry, draft: ScoreDraft, onResolve: (picks: Set<string> | null) => void) {
  const choices = Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-pick]'))
  const merge = panel.querySelector<HTMLButtonElement>('[data-merge]')!
  const discard = panel.querySelector<HTMLButtonElement>('[data-discard]')!
  const selected = new Set<string>()
  let confirming = false
  for (const button of choices) button.onclick = () => {
    const key = button.dataset.pick!
    if (key === 'totals' && !selected.has(key)) selected.clear()
    if (key !== 'totals') selected.delete('totals')
    if (selected.has(key)) selected.delete(key)
    else selected.add(key)
    for (const item of choices) {
      const pick = item.dataset.pick!
      if (item.hasAttribute('data-needs-score')) {
        item.disabled = !selected.has(pick.replace('players-', 'score-'))
        if (item.disabled) selected.delete(pick)
      }
      item.setAttribute('aria-pressed', String(selected.has(pick)))
    }
    const result = selected.size ? reconcileScoreDraft(entry, draft, selected) : undefined
    merge.disabled = !result
    discard.textContent = 'Discard my draft'
    confirming = false
    const preview = result && draftSummary(result)
    panel.querySelector('[role="status"]')!.textContent = preview ?
      'New draft · ' + preview.tally + (preview.remaining ? ' · ' + preview.remaining + ' to finish' : '') : ''
  }
  merge.onclick = () => { if (selected.size) onResolve(new Set(selected)) }
  discard.onclick = () => {
    if (confirming) { onResolve(null); return }
    confirming = true
    panel.querySelector('[role="status"]')!.textContent = 'Only your draft will be removed. The team result stays as posted.'
    discard.textContent = 'Confirm discard'
  }
}

export function comparisonHtml(entry: TeamResultEntry, draft: ScoreDraft, message = '') {
  const { differences, playerNames } = scoreComparison(entry, draft)
  const totals = !draft.courts || draft.totalsOnly
  const { tally, remaining } = draftSummary(draft)
  const posted = entry.score ? entry.score.won + '–' + entry.score.lost : 'None'
  const choice = (key: string, label: string, index: number, needsScore = false) =>
    `<button type="button" class="secondary" aria-pressed="false" data-pick="${key}-${index}" ${needsScore ? 'data-needs-score disabled' : ''}>
      ${label}<span class="sr-only"> for Court ${index + 1}</span></button>`
  const side = (label: string, court?: CourtDraft) => `<div><span class="sr-only">${label} </span><strong>${html(courtLabel(court))}</strong><span>${html(playerNames(court))}</span></div>`
  return `<section class="score-compare" aria-labelledby="score-compare-title">
    <span class="team-results-eyebrow">Match Day · Score changed</span>
    <h2 id="score-compare-title" tabindex="-1">Compare scores</h2>
    <p>vs ${html(entry.match.opponent)} · ${html(formatCalendarDay(entry.match.date))}</p>
    <div class="score-columns score-pair"><div>Posted<strong>${posted}</strong></div>
      <div>My draft<strong>${html(tally)}</strong>${remaining ? '<span>' + remaining + ' open</span>' : ''}</div></div>
    ${message ? `<p role="alert">${html(message)}</p>` : ''}
    <p>Start with the posted result. Pick what to keep from your draft. Nothing posts yet.</p>
    ${totals ? '<button type="button" class="secondary" aria-pressed="false" data-pick="totals">Use my totals</button>' : ''}
    ${draft.totalsOnly ? '<p>Or choose from your paused courts below.</p>' : ''}
    ${differences.map(({ index, local, team, canUseScore, canUsePlayers }) => `
      <div class="score-difference">
       <h3>Court ${index + 1}</h3>
       <div class="score-columns">${side('Posted', team)}${side('My draft', local)}</div>
       ${canUseScore ? choice('score', 'Use my score', index) : ''}
       ${canUsePlayers ? choice('players', playerIds(local).length ? 'Use my players' : 'Clear players', index, team?.outcome !== 'played') : ''}
       ${canUsePlayers && team?.outcome !== 'played' ? '<small>Select your score to include your players.</small>' : ''}
       ${!canUseScore && !canUsePlayers ? '<small>Posted score only</small>' : ''}
      </div>`).join('') || (totals ? '' : '<p>The court details match.</p>')}
    <p role="status" tabindex="-1"></p>
    <button type="button" data-merge disabled>Update my draft</button>
    <button type="button" class="secondary" data-discard>Discard my draft</button>
    <button type="button" class="secondary" data-back>Back to results</button>
   </section>`
}
