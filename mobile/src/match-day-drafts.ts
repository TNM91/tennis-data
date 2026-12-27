import { fixtureId } from '../../lib/team-fixtures-contract'
import { isTeamResultScorecardKey, maxTeamResultCourts } from '../../lib/team-results-contract'
import type { MatchDay } from '../../lib/team-match-day'

type ScoreKind = 'final' | 'report' | 'games'
type Slot = {
  key: string; version: string; court: number; kind: ScoreKind
  progress: string | null; report: string | null; games: string | null
}
type Draft = Slot & { score: string; savedAt: number }
const lifetime = 24 * 60 * 60 * 1000
const limit = 2 * maxTeamResultCourts
const id = ({ key, court, kind }: Slot) => key + ':' + court + ':' + kind
const normalize = (s: string) => s.trim().replace(/–/g, '-').replace(/[,\s]+/g, ', ')
export const sameDayScore = (a: string, b: string) => normalize(a) === normalize(b)

export function matchScoreSlot(key: string, version: string, day: MatchDay, court: number, kind: ScoreKind): Slot {
  return {
    key, version, court, kind,
    progress: day.progress.find(p => p.court === court)?.stamp ?? null,
    report: day.board?.reports.find(r => r.court === court)?.stamp ?? null,
    games: day.board?.games.find(g => g.court === court)?.stamp ?? null,
  }
}

// Only score characters, including unfinished sets. Never persist form contents, names or write requests.
function decode(value: unknown, now: number): Draft | undefined {
  if (!value || typeof value !== 'object') return
  const { key, version, court, kind, progress, report, games, score, savedAt } = value as Draft
  if (typeof key !== 'string' || !isTeamResultScorecardKey(key) || !fixtureId(version) ||
      !Number.isInteger(court) || court < 1 || court > maxTeamResultCourts ||
      !['report', 'final', 'games'].includes(kind) ||
      ![progress, report, games].every(stamp => stamp === null || fixtureId(stamp)) ||
      !Number.isSafeInteger(savedAt) || savedAt > now || now - savedAt >= lifetime ||
      typeof score !== 'string' || !score.trim() || !/^[0-9 (),.:\[\]–-]{1,64}$/.test(score)) return
  return { key, version, court, kind, progress, report, games, score, savedAt }
}

export function createMatchDayDrafts(changed: () => void) {
  const drafts = new Map<string, Draft>()
  function remove(slot: Slot) {
    if (drafts.delete(id(slot))) changed()
  }
  function remember(draft: Draft) {
    drafts.delete(id(draft))
    drafts.set(id(draft), draft)
    if (drafts.size > limit) remove(drafts.values().next().value!)
  }
  return {
    restore(rows: unknown) {
      if (!Array.isArray(rows)) return
      const now = Date.now()
      for (const row of rows.slice(-limit)) {
        const draft = decode(row, now)
        if (draft) remember(draft)
      }
      if (drafts.size !== rows.length) changed()
    },
    entries() {
      return [...drafts.values()].filter(d => Date.now() - d.savedAt < lifetime)
    },
    // Only slots offered by the freshly authorized court view are eligible.
    reconcile(key: string, slots: Slot[]) {
      const now = Date.now()
      for (const draft of drafts.values()) {
        if (now - draft.savedAt >= lifetime || (draft.key === key &&
            !slots.some(s => id(s) === id(draft) && s.version === draft.version))) remove(draft)
      }
    },
    find(slot: Slot, published: string) {
      const draft = drafts.get(id(slot))
      if (!draft || draft.version !== slot.version) return
      if (Date.now() - draft.savedAt >= lifetime || sameDayScore(draft.score, published)) {
        remove(slot)
        return
      }
      const stale = draft.progress !== slot.progress || draft.report !== slot.report || draft.games !== slot.games
      return { score: draft.score, stale }
    },
    edit(slot: Slot, score: string, published: string) {
      const now = Date.now()
      const draft = decode({ ...slot, score, savedAt: now }, now)
      if (!draft || sameDayScore(score, published)) {
        remove(slot)
        return false
      }
      remember(draft)
      changed()
      return true
    },
    remove,
    clear() { drafts.clear() },
  }
}
