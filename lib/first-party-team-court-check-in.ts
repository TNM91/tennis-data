import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReviewedTeamRoom } from './first-party-team-scopes'
import { courtCheckInHref, readCourtCheckInSnapshot, type CourtCheckInChange, type CourtCheckInTarget } from './native-team-court-check-in'

export async function teamCourtCheckIn(service: SupabaseClient, owner: string, room: ReviewedTeamRoom, captain: boolean,
  target?: Pick<CourtCheckInTarget, 'revision' | 'lineupVersion'>, change?: CourtCheckInChange) {
  const params = { p_owner: owner, p_room: room.roomId, p_team: room.teamName, p_league: room.leagueName, p_flight: room.flight,
    p_captain: captain, ...(target ? { p_revision: target.revision, p_version: target.lineupVersion } : {}),
    ...(change ? { p_operation: change.id, p_expected: change.expected, p_choice: change.status,
      p_href: courtCheckInHref(room, room.roomId, { ...change, player: owner }) } : {}) }
  const { data, error } = await service.rpc('native_team_court_check_in', params).retry(false)
  if (error) throw Error('Match check-ins unavailable')
  const status: unknown = data?.status
  if (status === 400 || status === 403 || status === 409) return { ok: false as const, status }
  if (status !== 200) throw Error('Invalid match check-in result')
  const snapshot = readCourtCheckInSnapshot(data.snapshot, owner)
  if ((target && (snapshot?.revision !== target.revision || snapshot?.lineup.version !== target.lineupVersion)) ||
      (change && (snapshot?.arrivals.own?.id !== change.id || snapshot.arrivals.own.status !== change.status))) {
    throw Error('Check-in could not be confirmed')
  }
  return { ok: true as const, snapshot }
}
