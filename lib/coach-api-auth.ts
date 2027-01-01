import {requiresSocialAccess,restrictedSocialResponse,socialAccess} from './native-social-access'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { buildProductAccessState } from './access-model-core'
import { normalizeSubscriptionStatus } from './subscription-status'
import { supabaseKey, supabaseUrl } from './supabase'
import { withAppleAccess } from './apple-effective-access'

export type FreeCoachSlot = {id:string|null;paused:boolean;more:boolean}
type CoachApiAuth =
  | {
      ok: true
      supabase: SupabaseClient
      userId: string
      freeSlot?: FreeCoachSlot
    }
  | {
      ok: false
      response: Response
    }

type ProfileEntitlementRow = {
  player_plus_subscription_active?: boolean | null
  player_plus_subscription_status?: string | null
  player_plus_access_expires_at?: string | null
  coach_subscription_active?: boolean | null
  coach_subscription_status?: string | null
  coach_access_expires_at?: string | null
  captain_subscription_active?: boolean | null
  captain_subscription_status?: string | null
  captain_access_expires_at?: string | null
  tiq_team_league_entry_enabled?: boolean | null
  tiq_individual_league_creator_enabled?: boolean | null
  league_access_expires_at?: string | null
}

export async function getCoachApiAuth(request: Request, scope: 'pro' | 'student' = 'pro'): Promise<CoachApiAuth> {
  const token = getBearerToken(request)
  if (!token) {
    return {
      ok: false,
      response: Response.json({ ok: false, message: 'Sign in to use Coach tools.' }, { status: 401 }),
    }
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  })

  const { data, error } = await supabase.auth.getUser(token)
  const user = data.user
  if (error || !user) {
    return {
      ok: false,
      response: Response.json({ ok: false, message: 'Sign in to use Coach tools.' }, { status: 401 }),
    }
  }

  if(requiresSocialAccess(request)&&!await socialAccess(supabase))return {ok:false,response:restrictedSocialResponse()}
  let access: Awaited<ReturnType<typeof loadCoachAccess>>
  try {
    access = await loadCoachAccess(supabase, user.id)
  } catch {
    return {
      ok: false,
      response: Response.json({ ok: false, message: 'Coach access is temporarily unavailable.' }, { status: 503 }),
    }
  }
  // Only explicitly scoped student handlers may use the free allowance.
  // The authenticated RPC checks age and resolves the stable place before any search.
  if (!access.canUseCoachWorkflow && scope === 'student' && request.headers.get('x-tenaceiq-studio') === '1') {
    try {
      const {data, error} = await supabase.rpc('native_coach_slot').abortSignal(AbortSignal.timeout(4500))
      if (error) throw Error('Could not read coaching access')
      if (data === null) return {ok:false, response:restrictedSocialResponse()}
      if (!(data.id === null || typeof data.id === 'string' && data.id.trim()) ||
          typeof data.paused !== 'boolean' || typeof data.more !== 'boolean' || (!data.id && (data.paused || data.more))) {
        throw Error('Unexpected coaching access')
      }
      return {ok:true, supabase, userId:user.id, freeSlot:{id:data.id,paused:data.paused,more:data.more}}
    } catch {
      return {ok:false,response:Response.json({ok:false,message:'Refresh to check your coaching access.'},{status:503})}
    }
  }
  if (!access.canUseCoachWorkflow) {
    return {
      ok: false,
      response: Response.json({ ok: false, message: 'Coach access is required for Coach Hub.' }, { status: 403 }),
    }
  }

  return { ok: true, supabase, userId: user.id }
}

async function loadCoachAccess(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'player_plus_subscription_active, player_plus_subscription_status, player_plus_access_expires_at, coach_subscription_active, coach_subscription_status, coach_access_expires_at, captain_subscription_active, captain_subscription_status, captain_access_expires_at, tiq_team_league_entry_enabled, tiq_individual_league_creator_enabled, league_access_expires_at',
    )
    .eq('id', userId)
    .maybeSingle()

  if (error) throw Error('Could not confirm coach membership')
  const row = (data ?? {}) as ProfileEntitlementRow
  return buildProductAccessState('member', await withAppleAccess(supabase, userId, {
    playerPlusSubscriptionActive: Boolean(row.player_plus_subscription_active),
    playerPlusSubscriptionStatus: normalizeSubscriptionStatus(row.player_plus_subscription_status),
    playerPlusAccessExpiresAt: row.player_plus_access_expires_at ?? null,
    coachSubscriptionActive: Boolean(row.coach_subscription_active),
    coachSubscriptionStatus: normalizeSubscriptionStatus(row.coach_subscription_status),
    coachAccessExpiresAt: row.coach_access_expires_at ?? null,
    captainSubscriptionActive: Boolean(row.captain_subscription_active),
    captainSubscriptionStatus: normalizeSubscriptionStatus(row.captain_subscription_status),
    captainAccessExpiresAt: row.captain_access_expires_at ?? null,
    tiqTeamLeagueEntryEnabled: Boolean(row.tiq_team_league_entry_enabled),
    tiqIndividualLeagueCreatorEnabled: Boolean(row.tiq_individual_league_creator_enabled),
    leagueAccessExpiresAt: row.league_access_expires_at ?? null,
  }))
}

function getBearerToken(request: Request) {
  const authHeader = request.headers.get('authorization')
  return authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice('bearer '.length).trim()
    : ''
}
