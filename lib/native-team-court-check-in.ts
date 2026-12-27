import { fixtureId, readReviewedNextMatch } from './team-fixtures-contract'
import { readSavedTeamLineup, type SavedTeamLineup } from './team-match-lineup-contract'
import type { TeamRoomScope } from './team-room'

export const courtArrivalLabels = { on_my_way: 'On my way', here: 'Here', running_late: 'Running late' } as const
export type CourtArrival = keyof typeof courtArrivalLabels
export type CourtCheckIn = { id: string; status: CourtArrival }
export type CourtCheckInChange = CourtCheckIn & { revision: string; lineupVersion: string; expected: string | null }
export type CourtCheckIns = { own: CourtCheckIn | null; team?: { player: string; status: CourtArrival }[] }
export type CourtCheckInTarget = { revision: string; lineupVersion: string; player: string; cover?: boolean; live?:boolean; scoreAlert?: import('./match-score-alerts').ScoreAlertKind }

export function isCourtArrival(value: unknown): value is CourtArrival {
  return typeof value === 'string' && Object.hasOwn(courtArrivalLabels, value)
}

export function readCourtCheckInChange(row: Record<string, unknown>): CourtCheckInChange | null {
  const { id, status, revision, lineupVersion, expected } = row
  if (!fixtureId(id) || !isCourtArrival(status) || !fixtureId(revision) || !fixtureId(lineupVersion) ||
      (expected !== null && !fixtureId(expected)) || id === expected) return null
  return { id, status, revision, lineupVersion, expected }
}

export function readCourtCheckIns(value: unknown, lineup: SavedTeamLineup, owner: string): CourtCheckIns {
  const row = value as Partial<CourtCheckIns> | null
  if (!row || (row.own !== null && (!row.own || !fixtureId(row.own.id) || !isCourtArrival(row.own.status) ||
      !Object.hasOwn(lineup.names, owner)))) throw Error('Invalid court check-in')
  const own = row.own ? { id: row.own.id, status: row.own.status } : null
  if (row.team === undefined) return { own }
  if (!Array.isArray(row.team) || row.team.length > Object.keys(lineup.names).length) throw Error('Invalid court check-ins')
  const seen = new Set<string>()
  const team = row.team.map(entry => {
    if (!entry || !fixtureId(entry.player) || !isCourtArrival(entry.status) || !Object.hasOwn(lineup.names, entry.player) ||
        seen.has(entry.player)) throw Error('Invalid court check-in player')
    seen.add(entry.player)
    return { player: entry.player, status: entry.status }
  })
  if ((team.find(entry => entry.player === owner)?.status ?? null) !== (own?.status ?? null)) throw Error('Invalid own check-in')
  return { own, team }
}

export function readCourtCheckInSnapshot(value: unknown, owner: string) {
  if (value === null) return null
  const row = value as Record<string, unknown> | null
  const match = readReviewedNextMatch(row?.match)
  const lineup = readSavedTeamLineup(row?.lineup)
  if (!row || !fixtureId(row.revision) || !match || !lineup) throw Error('Invalid match check-ins')
  return { revision: row.revision, match, lineup, arrivals: readCourtCheckIns(row.arrivals, lineup, owner) }
}
export type CourtCheckInSnapshot = NonNullable<ReturnType<typeof readCourtCheckInSnapshot>>

export function courtCheckInHref(scope: TeamRoomScope, room: string, target: CourtCheckInTarget) {
  const query = new URLSearchParams({ team: scope.teamName, league: scope.leagueName, flight: scope.flight, room,
    checkIn: target.revision, lineupVersion: target.lineupVersion, player: target.player })
  return '/team-room?' + query
}

export function readCourtCheckInLink(url: URL) {
  if (url.protocol !== 'https:' || !['www.tenaceiq.com', 'tenaceiq.com'].includes(url.hostname) || url.port ||
      url.username || url.password || url.hash || url.pathname !== '/team-room') return null
  const p = new URLSearchParams(url.searchParams)
  const cover = p.getAll('cover').length === 1 && p.get('cover') === '1'
  if (cover) p.delete('cover')
  const live = !cover && p.getAll('live').length === 1 && p.get('live') === '1'
  if (live) p.delete('live')
  const required = ['team', 'league', 'flight', 'room', 'checkIn', 'lineupVersion', 'player']
  if (p.size !== required.length || required.some(key => p.getAll(key).length !== 1)) return null
  const [teamName, leagueName, flight, roomId, revision, lineupVersion, player] = required.map(key => p.get(key)!)
  if (!teamName.trim() || !leagueName.trim() || teamName.length > 160 || leagueName.length > 160 || flight.length > 120 ||
      /[\u0000-\u001f\u007f]/.test(teamName + leagueName + flight) || !fixtureId(roomId) || !fixtureId(revision) ||
      !fixtureId(lineupVersion) || !fixtureId(player)) return null
  return { roomId, scope: { teamName, leagueName, flight }, target: { revision, lineupVersion, player, ...(cover ? { cover: true } : {}), ...(live ? { live: true } : {}) } }
}
