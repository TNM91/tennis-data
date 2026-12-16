import {accountClient, accountResponse, readAccountJson, verifiedAccount} from '@/lib/mobile-account-auth'
import {loadReviewedTeamLinks, readReviewedTeamRooms} from '@/lib/first-party-team-scopes'
import {matchReminderQuery, matchReminderScope, readMatchReminderSend} from '@/lib/native-team-match-reminder-contract'
import {loadPlayerAccess} from '@/lib/player-api-auth'
import {supabaseKey} from '@/lib/supabase-public-config'

export const runtime = 'nodejs'
export const maxDuration = 30
const json = (body: object, status = 200) => accountResponse(
  {...body, releaseScope: 'first-party'}, status, {'Referrer-Policy': 'no-referrer'},
)

async function reminder(request: Request, send: boolean) {
  try {
    const account = await verifiedAccount(request)
    if (!account) return json({ok: false}, 401)
    const input = matchReminderScope(new URL(request.url).searchParams)
    if (!input) return json({ok: false}, 400)
    const delivery = send ? readMatchReminderSend(await readAccountJson(request, 8192)) : null
    if (send && !delivery) return json({ok: false}, 400)
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if (!key) return json({ok: false}, 503)
    const service = accountClient(key), owner = account.user.id
    const {scope, revision, lineupVersion} = input
    const [teams, access] = await Promise.all([
      loadReviewedTeamLinks(service, owner, readReviewedTeamRooms(process.env.TIQ_FIRST_PARTY_TEAM_ROOMS)),
      loadPlayerAccess(accountClient(supabaseKey, account.token), owner),
    ])
    const team = teams.find(candidate => candidate.teamName === scope.teamName &&
      candidate.leagueName === scope.leagueName && candidate.flight === scope.flight)
    if (!team?.isCaptain || team.scheduleLeagueId || !access.canUseCaptainWorkflow) return json({ok: false}, 403)
    const {data, error} = await service.rpc(lineupVersion ? 'native_team_assignment_reminder' : 'native_team_match_reminder', {
      p_owner: owner, p_room: team.roomId, p_team: scope.teamName, p_league: scope.leagueName, p_flight: scope.flight,
      p_revision: revision, p_href: '/team-room?' + matchReminderQuery(scope, revision, lineupVersion),
      ...(lineupVersion ? {p_lineup_version: lineupVersion} : {}),
      ...(delivery ? {p_request: delivery.requestId, p_recipients: delivery.recipientIds} : {}),
    }).retry(false)
    if (error || ![200, 400, 403, 409].includes(data?.status)) return json({ok: false}, 503)
    if (data.status !== 200) return json({ok: false}, data.status)
    const result = delivery
      ? {requestId: delivery.requestId, count: data.count}
      : {alreadySent: data.alreadySent, recipients: data.recipients}
    return json({ok: true, owner, roomId: team.roomId, revision, ...(lineupVersion ? {lineupVersion} : {}), ...result})
  } catch {
    return json({ok: false}, 503)
  }
}

export const GET = (request: Request) => reminder(request, false)
export const POST = (request: Request) => reminder(request, true)
