import type { SupabaseClient } from '@supabase/supabase-js'
import { privateTeamRoomId } from './private-team-contract'

export async function freeCaptainRoom(service: SupabaseClient, owner: string) {
  const { data, error } = await service.rpc('native_free_captain_room', { p_owner: owner }).retry(false)
  if (error || data !== null && typeof data !== 'string') throw Error('Team access unavailable')
  return data as string | null
}

// This never grants an account-wide Captain entitlement. The caller must
// resolve the accepted captain link and active room before checking the plan.
export async function teamCaptainPlan(service: SupabaseClient, owner: string,
  team: { roomId: string; leagueName: string; isCaptain: boolean; scheduleLeagueId?: string | null },
  access: { canUseCaptainWorkflow: boolean } | null) {
  if (!team.isCaptain || !access) return null
  if (access.canUseCaptainWorkflow) return 'pro' as const
  if (team.scheduleLeagueId || privateTeamRoomId(team.leagueName) !== team.roomId) return null
  return (await freeCaptainRoom(service, owner)) === team.roomId ? 'free' as const : null
}
