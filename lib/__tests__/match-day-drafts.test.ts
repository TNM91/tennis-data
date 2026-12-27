import { describe, expect, it, vi } from 'vitest'
import type { MatchDay } from '../team-match-day'
import { teamResultScorecardKey } from '../team-results-contract'
import { createMatchDayDrafts, matchScoreSlot } from '../../mobile/src/match-day-drafts'
import { createTeamScoreDraftSession } from '../../mobile/src/team-score-drafts'

const owner = '11111111-1111-4111-8111-111111111111'
const room = '22222222-2222-4222-8222-222222222222'
const revision = '33333333-3333-4333-8333-333333333333'
const version = '55555555-5555-4555-8555-555555555555'
const key = teamResultScorecardKey(room, revision)
const day: MatchDay = { captain: false, draft: false, progress: [], requests: [], reserves: [] }
const slot = matchScoreSlot(key, version, day, 1, 'report')
const drafts = () => createMatchDayDrafts(vi.fn())
const memory = () => {
  const values = new Map<string, string>()
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem(k: string, value: string) { values.set(k, value) },
    removeItem(k: string) { values.delete(k) },
    values,
  }
}

describe('Match Day private score recovery', () => {
  it('keeps unfinished games on the right account and removes them on sign out', async () => {
    const storage = memory()
    const first = createTeamScoreDraftSession(owner, storage)
    await first.load()
    first.matchDay.edit(slot, '6-2, 4-', '')
    await first.flush()
    const second = createTeamScoreDraftSession(owner, storage)
    const other = createTeamScoreDraftSession(room, storage)
    await Promise.all([second.load(), other.load()])
    expect(second.matchDay.find(slot, '')).toEqual({ score: '6-2, 4-', stale: false })
    expect(other.matchDay.find(slot, '')).toBeUndefined()
    await second.clear()
    expect(storage.values.size).toBe(0)
    expect(second.matchDay.entries()).toEqual([])
  })

  it('separates live, final, and player entries, team, court and lineup versions', () => {
    const d = drafts()
    const final = { ...slot, kind: 'final' as const }
    const games = { ...slot, kind: 'games' as const }
    const other = { ...slot, key: teamResultScorecardKey(room, owner) }
    d.edit(slot, '6-4', '')
    d.edit(other, '6-1', '')
    d.edit(final, '6-3', '')
    d.edit(games, '4-4', '')
    expect(d.find({ ...slot, version: owner }, '')).toBeUndefined()
    expect(d.find({ ...slot, court: 2 }, '')).toBeUndefined()
    expect(d.find({ ...slot, key: teamResultScorecardKey(owner, revision) }, '')).toBeUndefined()
    d.reconcile(key, [final, games])
    expect(d.find(slot, '')).toBeUndefined()
    expect(d.find(final, '')?.score).toBe('6-3')
    expect(d.find(games, '')?.score).toBe('4-4')
    d.reconcile(key, [{ ...final, version: room }])
    expect(d.entries()).toEqual([expect.objectContaining({ score: '6-1' })])
  })

  it.each(['progress', 'report', 'games'])('makes drafts read-only after a %s change and drops matching published scores', stamp => {
    const d = drafts()
    const updated = { ...slot, [stamp]: owner }
    d.edit(slot, '6–2 7-6(4)', '')
    expect(d.find(updated, '6-4, 6-3')).toEqual({ score: '6–2 7-6(4)', stale: true })
    expect(d.find(updated, '6-2, 7-6(4)')).toBeUndefined()
    expect(d.entries()).toEqual([])
  })

  it('allows corrections, then removes a cleared or reverted draft', () => {
    const d = drafts()
    const original = '6-4, 6-2'
    for (const value of ['', '6-4 6-2']) {
      expect(d.edit(slot, '6-4, 6-1', original)).toBe(true)
      expect(d.edit(slot, value, original)).toBe(false)
      expect(d.entries()).toEqual([])
    }
  })

  it('rejects expired, malformed, or non-score data and ignores unrelated fields', () => {
    const d = drafts()
    const saved = { ...slot, savedAt: Date.now(), score: '6-4, 6-2' }
    const invalid = [{ savedAt: Date.now() - 86_400_000 }, { savedAt: Date.now() + 60_000 },
      { court: 0 }, { court: 1.5 }, { version: null }, { games: {} }, { score: '2'.repeat(65) },
      { kind: 'post' }, { score: 'Sam' }, { key: 1 }, { score: '<b>6-2</b>' }]
    d.restore([null, ...invalid.map(bad => ({ ...saved, ...bad }))])
    expect(d.entries()).toEqual([])
    d.restore([{ ...saved, player: 'Private', send: true }])
    expect(d.entries()).toEqual([saved])
  })

  it('keeps session drafts usable on a storage failure without writing to an unverified store', async () => {
    const storage = { ...memory(), getItem: () => { throw Error() } }
    const s = createTeamScoreDraftSession(owner, storage)
    await s.load()
    s.matchDay.edit(slot, '3-', '')
    await s.flush()
    expect(s.canPersist()).toBe(false)
    expect(storage.values.size).toBe(0)
    expect(s.matchDay.find(slot, '')?.score).toBe('3-')
  })

  it('recovers a failed protected write and keeps newer edits', async () => {
    const storage = memory()
    vi.spyOn(storage, 'setItem').mockImplementationOnce(() => { throw Error() })
    const s = createTeamScoreDraftSession(owner, storage)
    await s.load()
    s.matchDay.edit(slot, '6-', '')
    await s.flush()
    expect(s.canPersist()).toBe(false)
    s.matchDay.edit(slot, '6-4', '')
    await s.flush()
    expect(s.canPersist()).toBe(true)
    const reopened = createTeamScoreDraftSession(owner, storage)
    await reopened.load()
    expect(reopened.matchDay.find(slot, '')?.score).toBe('6-4')
  })
})
