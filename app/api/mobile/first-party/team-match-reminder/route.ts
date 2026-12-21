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
    const body = send ? await readAccountJson(request, 8192) : null
    const auto = body?.automatic
    const delivery = send && !auto ? readMatchReminderSend(body) : null
    if (send && !delivery && !auto) return json({ok: false}, 400)
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if (!key) return json({ok: false}, 503)
    const service = accountClient(key), owner = account.user.id
    const {scope, revision, lineupVersion, season} = input
    const [teams, access] = await Promise.all([
      loadReviewedTeamLinks(service, owner, readReviewedTeamRooms(process.env.TIQ_FIRST_PARTY_TEAM_ROOMS)),
      loadPlayerAccess(accountClient(supabaseKey, account.token), owner),
    ])
    const team = teams.find(candidate => candidate.teamName === scope.teamName &&
      candidate.leagueName === scope.leagueName && candidate.flight === scope.flight)
    if (!team?.isCaptain || team.scheduleLeagueId || !access.canUseCaptainWorkflow) return json({ok: false}, 403)
    if (auto) {
      if (season || lineupVersion || typeof auto !== 'object' || Array.isArray(auto)) return json({ok:false},400)
      const edit = auto as Record<string,unknown>
      const reading = Object.keys(edit).length===0
      if (!reading && (Object.keys(edit).length!==3 || !Array.isArray(edit.hours) || edit.hours.length>3 ||
        !edit.hours.every(h=>[48,24,2].includes(h)) || typeof edit.changes!=='boolean' ||
        !(edit.stamp===null || typeof edit.stamp==='string' && /^[a-f0-9-]{36}$/.test(edit.stamp)))) return json({ok:false},400)
      const {data,error}=await service.rpc('team_alert_preferences',{
        p_owner:owner,p_room:team.roomId,p_team:scope.teamName,p_league:scope.leagueName,p_flight:scope.flight,
        p_revision:revision,p_href:'/team-room?'+matchReminderQuery(scope,revision),p_edit:reading?null:edit,
      }).retry(false)
      if(error||![200,400,403,409].includes(data?.status))return json({ok:false},503)
      if(data.status!==200)return json({ok:false},data.status)
      return json({ok:true,owner,roomId:team.roomId,revision,automatic:{hours:data.hours,changes:data.changes,stamp:data.stamp}})
    }
    const {data, error} = await service.rpc(season ? 'native_team_season_reminder' : lineupVersion ? 'native_team_assignment_reminder' : 'native_team_match_reminder', {
      p_owner: owner, p_room: team.roomId, p_team: scope.teamName, p_league: scope.leagueName, p_flight: scope.flight,
      p_revision: revision, p_href: '/team-room?' + matchReminderQuery(scope, revision, lineupVersion, season),
      ...(lineupVersion ? {p_lineup_version: lineupVersion} : {}),
      ...(delivery ? {p_request: delivery.requestId, p_recipients: delivery.recipientIds} : {}),
    }).retry(false)
    if (error || ![200, 400, 403, 409].includes(data?.status)) return json({ok: false}, 503)
    if (data.status !== 200) return json({ok: false}, data.status)
    const result = delivery
      ? {requestId: delivery.requestId, count: data.count}
      : {alreadySent: data.alreadySent, recipients: data.recipients}
    return json({ok: true, owner, roomId: team.roomId, revision, ...(season?{season:true}:{}), ...(lineupVersion ? {lineupVersion} : {}), ...result})
  } catch {
    return json({ok: false}, 503)
  }
}

export const GET = (request: Request) => reminder(request, false)
export const POST = (request: Request) => reminder(request, true)
