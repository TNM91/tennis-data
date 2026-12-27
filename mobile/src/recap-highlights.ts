import { recapData, recapText, type CaptainRecap } from '../../lib/captain-score-check'
import { teamCourtDefaults, type TeamResultEntry } from '../../lib/team-results-contract'
import { validateTiqTennisMatchScore } from '../../lib/tiq-scoring'
import { html } from './html'

type Court = CaptainRecap['courts'][number]

// Match tiebreaks replace a set. Neither their points nor a recorded 1–0
// belong in the games total. A regular 7–6 still counts as thirteen games.
export function matchFigures(courts: Court[]) {
  const row = (label: string) => ({label, us: 0, them: 0})
  const sets = row('Sets'), games = row('Games'), breakers = row('Match tiebreaks'), defaults = row('Defaults')
  for (const {score, won} of courts) {
    if (score === teamCourtDefaults[won ? 'W-DEFAULT' : 'L-DEFAULT']) {
      defaults[won ? 'us' : 'them']++
      continue
    }
    const match = validateTiqTennisMatchScore(score, won ? 'A' : 'B')
    if (!match.valid) return []
    for (const set of match.parsedSets) {
      const winner = set.sideAGames > set.sideBGames ? 'us' : 'them'
      if (set.kind === 'match_tiebreak') {
        breakers[winner]++
        continue
      }
      sets[winner]++
      games.us += set.sideAGames
      games.them += set.sideBGames
    }
  }
  if (breakers.us + breakers.them) sets.label = 'Full sets'
  return [sets, games, breakers, defaults].filter(r => r.us + r.them > 0)
}

export function matchBreakdown(courts: Court[]) {
  const rows = matchFigures(courts)
  if (!rows.length) return ''
  return `<table class="match-figures" aria-label="Match breakdown">
    <thead><tr><th scope="col">Us</th><th scope="col">Match stats</th><th scope="col">Them</th></tr></thead>
    <tbody>${rows.map(({label, us, them}) => `<tr>
      <td>${us}</td><th scope="row">${label}<svg aria-hidden="true" focusable="false" viewBox="0 0 100 4" preserveAspectRatio="none"><rect width="${100 * us / (us + them)}" height="4"/></svg></th><td>${them}</td>
    </tr>`).join('')}</tbody>
  </table>`
}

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
  const {courts} = recapData(team, entry)
  const highlights = recapHighlights(courts)
  const stats = matchBreakdown(courts)
  if (!highlights.length) return stats
  return stats + `<div class="recap-highlights" role="group" aria-label="Court highlights">${highlights.map(item => {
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
  const stats = matchFigures(recap.courts).map(r => r.label + ' ' + r.us + '–' + r.them).join(' · ')
  const moments = highlights.map(h => 'Court ' + (h.index + 1) + ' · ' + h.title).join('\n')
  return [text,stats,moments].filter(Boolean).join('\n\n')
}
