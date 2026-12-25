import {requiresSocialAccess,restrictedSocialResponse,socialAccess} from './native-social-access'
import {withAppleAccess} from './apple-effective-access'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { buildProductAccessState } from './access-model-core'
import { normalizeSubscriptionStatus } from './subscription-status'
import { MEMBERSHIP_TIERS } from './product-story'
import { normalizeUserRole } from './roles'
import { supabaseKey, supabaseUrl } from './supabase'

const PLAYER_TIER_NAME = MEMBERSHIP_TIERS.player_plus.name

export type PlayerApiAuth =
  | {
      ok: true
      supabase: SupabaseClient
      userId: string
      emailVerified?: boolean
    }
  | {
      ok: false
      response: Response
    }

type ProfileEntitlementRow = {
  role?: unknown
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

export async function getPlayerApiAuth(request: Request): Promise<PlayerApiAuth> {
  const auth = await getSignedInPlayerApiAuth(request)
  if (!auth.ok) return auth

  let access:Awaited<ReturnType<typeof loadPlayerAccess>>
  try{access=await loadPlayerAccess(auth.supabase,auth.userId)}catch{return {ok:false,response:Response.json({ok:false,message:'Account access is temporarily unavailable.'},{status:503})}}
  if (!access.canUseAdvancedPlayerInsights) {
    return {
      ok: false,
      response: Response.json({ ok: false, message: `${PLAYER_TIER_NAME} access is required for this tool.` }, { status: 403 }),
    }
  }

  return auth
}

export async function getSignedInPlayerApiAuth(request: Request): Promise<PlayerApiAuth> {
  const token = getBearerToken(request)
  if (!token) {
    return {
      ok: false,
      response: Response.json({ ok: false, message: 'Sign in to use player tools.' }, { status: 401 }),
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
      response: Response.json({ ok: false, message: 'Sign in to use player tools.' }, { status: 401 }),
    }
  }

  if(requiresSocialAccess(request)&&!await socialAccess(supabase))return {ok:false,response:restrictedSocialResponse()}
  return { ok: true, supabase, userId: user.id, emailVerified: Boolean(user.email && user.email_confirmed_at) }
}

export async function loadPlayerAccess(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from('profiles')
    .select(
      'role, player_plus_subscription_active, player_plus_subscription_status, player_plus_access_expires_at, coach_subscription_active, coach_subscription_status, coach_access_expires_at, captain_subscription_active, captain_subscription_status, captain_access_expires_at, tiq_team_league_entry_enabled, tiq_individual_league_creator_enabled, league_access_expires_at',
    )
    .eq('id', userId)
    .maybeSingle()

  const row = (data ?? {}) as ProfileEntitlementRow
  return buildProductAccessState(normalizeUserRole(row.role), await withAppleAccess(supabase,userId,{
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
