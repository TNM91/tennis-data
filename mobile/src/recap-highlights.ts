import { recapData, recapText, type CaptainRecap } from '../../lib/captain-score-check'
import type { TeamResultEntry } from '../../lib/team-results-contract'
import { validateTiqTennisMatchScore } from '../../lib/tiq-scoring'
import { html } from './html'

type Court = CaptainRecap['courts'][number]

// Use only completed, played wins. A default is a point in the tally, never a performance.
function describeWin(court: Court) {
  if (!court.won) return
  const { valid, parsedSets: sets } = validateTiqTennisMatchScore(court.score, 'A')
  if (!valid) return
  const [first, second, deciding] = sets
  if (deciding && deciding.sideAGames < deciding.sideBGames) return
  if (first.sideAGames < first.sideBGames) return { title: 'Comeback win', priority: 0 }
  if (deciding?.kind === 'match_tiebreak') return { title: 'Match tiebreak win', priority: 1 }
  if (deciding) return { title: 'Deciding set win', priority: 2 }
  const conceded = first.sideBGames + second.sideBGames
  if (!conceded) return { title: 'No games dropped', priority: 3 }
  if (conceded === 12) return { title: 'Two tiebreaks won', priority: 4 }
  return { title: 'Straight-set win', priority: 5 + conceded }
}

// Show at most two different moments. Court order breaks ties without implying the order of play.
export function recapHighlights(courts: Court[]) {
  const candidates = courts.flatMap((court, index) => {
    const win = describeWin(court)
    return win ? [{ ...win, index, score: court.score }] : []
  }).sort((a, b) => a.priority - b.priority || a.index - b.index)
  return candidates.filter((item, i) => candidates.findIndex(other => other.title === item.title) === i).slice(0, 2)
}

type Highlight = ReturnType<typeof recapHighlights>[number]

function highlightRow(highlight: Highlight, players = '') {
  return `<div class="recap-moment">
    <span class="recap-court-number">Court <b>${highlight.index + 1}</b></span>
    <div><strong>${html(highlight.title)}</strong>${players ? `<span class="recap-players">${html(players)}</span>` : ''}
      <span class="recap-set-score">${html(highlight.score)}</span></div>
   </div>`
}

// Only the captain's results screen can supply assigned names. Private courtside notes are never read.
export function captainStandouts(team: string, entry: TeamResultEntry) {
  if (!entry.score?.courtScores?.length) return ''
  const highlights = recapHighlights(recapData(team, entry).courts)
  if (!highlights.length) return ''
  return `<div class="recap-highlights" role="group" aria-label="Court highlights">${highlights.map(item => {
    const players = entry.score?.courtPlayers?.[item.index]?.filter(player => player.id).map(player => player.name)
    return highlightRow(item, players?.join(' & '))
  }).join('')}</div>`
}

export function sharedHighlights(courts: Court[]) {
  const highlights = recapHighlights(courts)
  return highlights.length ? `<div class="recap-highlights" role="group" aria-label="Court highlights">${highlights.map(item => highlightRow(item)).join('')}</div>` : ''
}

// The team chat reconstructs these highlights from its existing score lines.
// Keep the opposing captain's formal confirmation request in its original format.
export function shareRecapText(recap: CaptainRecap, full: boolean) {
  const text = recapText(recap, full)
  if (!full) return text
  const highlights = recapHighlights(recap.courts)
  if (!highlights.length) return text
  return text + '\n\n' + highlights.map(h => 'Court ' + (h.index + 1) + ' · ' + h.title).join('\n')
}
