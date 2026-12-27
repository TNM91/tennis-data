import { describe, expect, it } from 'vitest'
import { comparisonHtml, courtDraft, reconcileScoreDraft, scoreComparison } from '../../mobile/src/team-score-comparison'
import type { ScoreDraft } from '../../mobile/src/team-score-drafts'
import type { TeamResultEntry } from '../team-results-contract'

const alex = { name: 'Alex', id: '10000000-0000-4000-8000-000000000001' }
const cam = { name: 'Cam', id: '10000000-0000-4000-8000-000000000002' }
const revision = 'aaaa0000-0000-4000-8000-000000000000'
const match = { date: '2026-11-02', time: '09:00', timeZone: 'America/Chicago', opponent: 'Visitors', facility: 'Home' }
const entry: TeamResultEntry = {
  match, fixtureId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  score: { won: 1, lost: 1, revision, courtScores: ['4-6, 4-6', '6-2, 6-3'], courtPlayers: [[alex], []] },
}
function draft(): ScoreDraft {
  return {
    expected: null, won: '2', lost: '0', assigningPlayers: false, confirmedPlayers: true,
    players: [cam], courts: [courtDraft('6-0, 6-0', [cam.id]), courtDraft('3-6, 3-')],
    pending: { fixtureId: entry.fixtureId, revision: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', expected: null, won: 2, lost: 0 },
  }
}

describe('co-captain score comparison', () => {
  it('carries only selected changes into a new draft based on the posted revision', () => {
    const local = draft()
    const result = reconcileScoreDraft(entry, local, new Set(['score-0']))
    expect(result).toMatchObject({ expected: revision, pending: null, players: [alex], courts: [
      { score: '6-0, 6-0', players: [alex.id] }, { score: '6-2, 6-3', players: [] },
    ] })
    expect(local.pending?.expected).toBeNull()
    expect(local.courts?.[0].players).toEqual([cam.id])
    expect(entry.score?.courtScores?.[0]).toBe('4-6, 4-6')
    expect(reconcileScoreDraft(entry, local, new Set())).toBeUndefined()
  })

  it('allows a player change without replacing the posted score or importing an obsolete assignment', () => {
    const local = { ...draft(), assigningPlayers: true, expected: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' }
    const picks = new Set(['players-0', 'score-0', 'score-1'])
    const result = reconcileScoreDraft(entry, local, picks)
    expect(result?.courts?.map(c => c.score)).toEqual(entry.score?.courtScores)
    expect(result?.courts?.[0].players).toEqual([cam.id])
    expect(result?.assigningPlayers).toBe(true)
    const changed = { ...entry, score: { revision, won: 0, lost: 1, courtScores: ['L-DEFAULT'] } }
    expect(reconcileScoreDraft(changed, local, picks)).toBeUndefined()
  })

  it('never puts players on a default, and can resume a partial set by its original court number', () => {
    const local = draft()
    local.courts = [courtDraft('W-DEFAULT'), courtDraft(), courtDraft(), courtDraft('6-1, 2-')]
    const result = reconcileScoreDraft(entry, local, new Set(['score-0', 'players-0', 'score-3']))
    expect(result?.courts?.[0]).toMatchObject({ outcome: 'W-DEFAULT', players: [] })
    expect(result?.courts?.[2].score).toBe('')
    expect(result?.courts?.[3].score).toBe('6-1, 2-')
    expect(result?.players).toEqual([])
  })

  it('preserves paused courts while dropping the old retry when a captain chooses totals', () => {
    const local = { ...draft(), totalsOnly: true as const }
    const updated = reconcileScoreDraft(entry, local, new Set(['totals']))
    expect(updated).toMatchObject({ ...local, expected: revision, pending: null })
    expect(reconcileScoreDraft(entry, local, new Set(['score-1']))?.totalsOnly).toBeUndefined()
  })

  it('normalizes score punctuation and compares players by ID', () => {
    const local = draft()
    local.courts = [courtDraft('4–6 4–6', [alex.id]), courtDraft('6-2 6-3')]
    expect(scoreComparison(entry, local).differences).toHaveLength(0)
    local.courts[0].players = [cam.id]
    expect(scoreComparison(entry, local).differences).toMatchObject([{ canUsePlayers: true, canUseScore: false }])
  })

  it('escapes private input, renders defaults in plain language and omits IDs', () => {
    const local = draft()
    local.players = [{ ...cam, name: '<Cam>' }]
    local.courts = [courtDraft('<img src=x>', [cam.id]), courtDraft('L-DEFAULT')]
    const markup = comparisonHtml(entry, local)
    expect(markup).toContain('&lt;img src=x&gt;')
    expect(markup).toContain('&lt;Cam&gt;')
    expect(markup).toContain('Lost by default')
    expect(markup).not.toContain(cam.id)
  })
})
