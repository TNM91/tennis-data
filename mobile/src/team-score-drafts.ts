import { getNativeAuthStorage } from '../../lib/native-auth-storage'
import { createMatchDayDrafts } from './match-day-drafts'
import { fixtureId } from '../../lib/team-fixtures-contract'
import { isTeamCourtDefault, isTeamResultScorecardKey, maxTeamResultCourts, readTeamResultChange, readTeamResultPlayers,
  type TeamCourtDefault, type TeamResultChange, type TeamResultPlayer } from '../../lib/team-results-contract'

export type CourtDraft = { score: string; outcome: 'played' | TeamCourtDefault; players: string[]; plannedPlayers?: string[] }
export type CourtNames = { team: string; opponent: string }
export const courtNameLimit = 160

// Personal notes follow a fixture and court number. Never add them to a score change or a roster.
function readNames(value: unknown): CourtNames[] | undefined {
  if (!Array.isArray(value) || value.length > maxTeamResultCourts) return
  const names: CourtNames[] = []
  for (const row of value) {
    if (!row || [row.team, row.opponent].some(s => typeof s !== 'string' || s.length > courtNameLimit)) return
    names.push({ team: row.team, opponent: row.opponent })
  }
  while (names.length && !names.at(-1)!.team.trim() && !names.at(-1)!.opponent.trim()) names.pop()
  return names
}
export type ScoreDraft = {
  expected: string | null; lineupVersion?: string; won: string; lost: string; courts: CourtDraft[] | null
  assigningPlayers: boolean; confirmedPlayers: boolean; players: TeamResultPlayer[]; pending: TeamResultChange | null
  scoreBySet?: boolean
  // Keep the validated court draft while the captain edits a separate team tally.
  totalsOnly?: true
}

function readDraft(key: string, value: unknown): ScoreDraft | undefined {
  const draft = value as Partial<ScoreDraft> | null
  const ids = (value: unknown, empty = false) => Array.isArray(value) && value.length <= 2 &&
    value.every(id => fixtureId(id) || (empty && id === ''))
  if (!draft || (draft.expected !== null && !fixtureId(draft.expected)) ||
      (draft.lineupVersion !== undefined && !fixtureId(draft.lineupVersion)) ||
      typeof draft.won !== 'string' || typeof draft.lost !== 'string' ||
      (draft.scoreBySet !== undefined && typeof draft.scoreBySet !== 'boolean') ||
      typeof draft.assigningPlayers !== 'boolean' || typeof draft.confirmedPlayers !== 'boolean') return
  const courts = draft.courts
  if (courts !== null && (!Array.isArray(courts) || !courts.length || courts.length > maxTeamResultCourts ||
      courts.some(court => !court || typeof court.score !== 'string' || court.score.length > 64 ||
        (court.outcome !== 'played' && !isTeamCourtDefault(court.outcome)) || !ids(court.players, true) ||
        (court.plannedPlayers !== undefined && !ids(court.plannedPlayers))))) return
  if (draft.totalsOnly !== undefined && (draft.totalsOnly !== true || !courts || draft.assigningPlayers)) return
  if (draft.assigningPlayers && (!courts || !draft.expected)) return
  const pending = draft.pending ? readTeamResultChange(draft.pending) : null
  if (draft.pending !== null && (!pending || pending.fixtureId !== key.split(':').at(-1) || pending.expected !== draft.expected)) return
  try {
    return { expected: draft.expected, lineupVersion: draft.lineupVersion, won: draft.won, lost: draft.lost, courts,
      assigningPlayers: draft.assigningPlayers, confirmedPlayers: draft.confirmedPlayers, ...(draft.scoreBySet ? { scoreBySet: true } : {}),
      ...(draft.totalsOnly ? { totalsOnly: true } : {}),
      players: readTeamResultPlayers(draft.players, true), pending }
  } catch { return }
}

export function createTeamScoreDraftSession(owner: string, storage = getNativeAuthStorage()) {
  const key = 'team-score-drafts:v1:' + owner
  const drafts = new Map<string, ScoreDraft>()
  const notes = new Map<string, CourtNames[]>()
  const matchDay = createMatchDayDrafts(changed)
  let loaded = !storage, generation = 0, dirty = false
  let storeFailed = false
  let reading: Promise<void> | undefined
  let writing = Promise.resolve()
  let timer: ReturnType<typeof setTimeout> | undefined

  function load() {
    if (loaded || !storage) return Promise.resolve()
    const version = generation
    reading ??= Promise.resolve().then(() => storage.getItem(key)).then(value => {
      if (version !== generation) return
      loaded = true
      let saved
      try { saved = value ? JSON.parse(value) : null } catch { return }
      if (saved?.owner === owner && Array.isArray(saved.drafts)) {
        matchDay.restore(saved.matchDay)
        if (Array.isArray(saved.notes)) for (const row of saved.notes) {
          if (!Array.isArray(row) || typeof row[0] !== 'string' || !isTeamResultScorecardKey(row[0])) continue
          const names = readNames(row[1])
          if (names?.length) notes.set(row[0], names)
        }
        for (const row of saved.drafts) {
          if (!Array.isArray(row) || typeof row[0] !== 'string' || !isTeamResultScorecardKey(row[0])) continue
          const draft = readDraft(row[0], row[1])
          if (draft) drafts.set(row[0], draft)
        }
      }
    }).catch(() => { /* Keep editing available for this app session if the store is unavailable. */ })
    return reading
  }

  function flush() {
    clearTimeout(timer)
    if (!storage || !loaded || !dirty) return writing
    dirty = false
    const scores = matchDay.entries()
    const value = drafts.size || notes.size || scores.length ?
      JSON.stringify({ owner, drafts: [...drafts], notes: [...notes], matchDay: scores }) : null
    const version = generation
    writing = writing.then(async () => {
      if (version !== generation) return
      if (value) await storage.setItem(key, value)
      else await storage.removeItem(key)
      storeFailed = false
    }).catch(() => { if (version === generation) { dirty = true; storeFailed = true } })
    return writing
  }

  function changed() {
    if (!storage || !loaded) return
    dirty = true
    clearTimeout(timer)
    timer = setTimeout(() => { void flush() }, 300)
  }

  return {
    owner, load, flush, matchDay,
    canPersist: () => Boolean(storage && loaded && !storeFailed),
    namesPersisted: () => Boolean(storage && loaded && !dirty),
    names: (key: string) => structuredClone(notes.get(key) ?? []),
    setNames(key: string, rows: CourtNames[]) {
      const names = readNames(rows)
      if (!isTeamResultScorecardKey(key) || !names) return
      if (names.length) notes.set(key, names)
      else notes.delete(key)
      changed()
    },
    get: (key: string) => drafts.get(key),
    set(key: string, draft: ScoreDraft) { drafts.set(key, draft); changed() },
    delete(key: string) { if (drafts.delete(key)) changed() },
    clear() {
      generation++
      matchDay.clear()
      drafts.clear()
      notes.clear()
      loaded = true
      dirty = true
      return flush()
    },
  }
}

export type TeamScoreDraftSession = ReturnType<typeof createTeamScoreDraftSession>
