import { freeCaptainRoom, teamCaptainPlan } from '@/lib/native-captain-plan'
import { seasonChange, seasonRows, validLineupWatch } from '@/lib/team-season-contract'
import { scheduleMatchScorePush } from '@/lib/native-match-score-push'
import { isCaptainChange, readHubChange, readSeasonDesk } from '@/lib/team-season-hub'
import { seasonLineupsHeader } from '@/lib/team-season-lineups'
import { isScoreCheckState, readCaptainChecks, readScoreRequest, scoreRequestText } from '@/lib/captain-score-check'
import { createCalendarFeedToken, hashCalendarFeedToken } from '@/lib/calendar-feed-tokens'
import { readCaptainRoster, rosterChange } from '@/lib/captain-roster-contract'
import { readSeasonSetup } from '@/lib/captain-season-setup'
import { accountClient, accountResponse, readAccountJson, verifiedAccount } from '@/lib/mobile-account-auth'
import { countFirstPartyChats, readFirstPartyChat, reviewedTeamOptions, writeFirstPartyChat } from '@/lib/first-party-team-chat'
import { loadTeamLineupReplies, loadTeamMatchReplies, saveTeamLineupReply, saveTeamMatchReply } from '@/lib/first-party-team-replies'
import { loadCaptainHistoryPage, loadTeamResultRoster, loadTeamResults, saveTeamResult } from '@/lib/first-party-team-results'
import { findReviewedTeamConversation, loadActiveReviewedTeamRoomActivity, loadCaptainChatSetup, loadReviewedTeamLinks, readReviewedTeamRooms, type ReviewedTeamRoom } from '@/lib/first-party-team-scopes'
import { loadManualTeamNextMatch, loadReviewedTeamNextMatch, saveManualTeamNextMatch, upcomingTeamMatch } from '@/lib/first-party-team-schedule'
import { nativeCoachChatUnread } from '@/lib/native-coach-chat-unread'
import { loadPlayerAccess } from '@/lib/player-api-auth'
import { privateTeamLeagueKey, privateTeamRoomId, readPrivateTeamInput } from '@/lib/private-team-contract'
import { supabaseKey } from '@/lib/supabase-public-config'
import { fixtureId, readTeamNextMatchChange } from '@/lib/team-fixtures-contract'
import { readSavedTeamLineup, readTeamLineupChange, readTeamLineupReplyChange } from '@/lib/team-match-lineup-contract'
import { readTeamMatchReplyChange } from '@/lib/team-match-replies-contract'
import { lineupAccessHeader, readLineupAccess, readLineupAccessChange } from '@/lib/match-lineup-access'
import { readBackupChange, readCaptainBackups } from '@/lib/match-lineup-backups'
import { matchReminderQuery } from '@/lib/native-team-match-reminder-contract'
import { readTeamResultChange } from '@/lib/team-results-contract'
import { loadSharedTacticsBoard } from '@/lib/shared-tactics'
import { sameTacticalBoardReference } from '@/lib/tactical/board-reference'
import { checkTeamChatAccess } from '@/lib/team-chat-updates'
import { loadTeamLogoUrls } from '@/lib/team-branding-storage'
import { chatIconModeHeader, chatIconModePresets } from '@/lib/chat-icon-presets'
import { namedChatRoomId, namedTeamChatRooms, type NamedChatRoom } from '@/lib/named-team-chat-rooms'
import { boardHeader, dayAction } from '@/lib/team-match-day'
import { courtCheckInHref, readCourtCheckInChange } from '@/lib/native-team-court-check-in'
import { teamCourtCheckIn } from '@/lib/first-party-team-court-check-in'

export const runtime = 'nodejs'
export const maxDuration = 30

const json = (body: object, status = 200) => accountResponse(
  { ...body, releaseScope: 'first-party' }, status, { 'Referrer-Policy': 'no-referrer' },
)
const denied = (status: number) => json({ ok: false }, status)
const scopeKeys = ['team', 'league', 'flight']
const namedChatActions = new Set(['send', 'edit_chat_post', 'remove_chat_post', 'set_chat_reaction', 'mark_chat_read',
  'report_chat_message', 'block_chat_member', 'unblock_chat_member', 'set_chat_display_name'])

async function openNamedChat(service: ReturnType<typeof accountClient>, owner: string, team: ReviewedTeamRoom, id: string) {
  const result = await namedTeamChatRooms(service, owner, team, 'open', id, undefined, team.roomId)
  if (!result.ok) return result
  if (!('id' in result)) return { ok: false as const, status: 503 }
  const chat: NamedChatRoom = { id: result.id, parentId: result.parentId, name: result.name, teamMuted: result.teamMuted }
  return { ok: true as const, chat }
}

export async function GET(request: Request) {
  try {
    const account = await verifiedAccount(request)
    if (!account) return denied(401)
    const params = new URL(request.url).searchParams
    const op = params.get('op') ?? 'room'
    const fields = op === 'season-history' ? ['after'] : op === 'updates' ? ['before', 'focus'] : op === 'message' ? ['message', 'view']
      : op === 'match-replies' ? ['revision', 'arrivals'] : op === 'match-check-in' ? ['revision', 'lineupVersion'] : []
    const scopedOps = ['updates', 'message', 'next-match', 'match-replies', 'match-check-in', 'team-results', 'season-history', 'result-roster', 'score-checks', 'chats']
    const arrivalRevision = params.get('revision'), arrivalVersion = params.get('lineupVersion')
    const chatRoomId = params.get('chatRoom')
    const allowed = ['op', ...fields, ...(['room', 'updates', 'message'].includes(op) ? ['chatRoom'] : []),
      ...(op === 'room' || scopedOps.includes(op) ? scopeKeys : [])]
    const selecting = params.has('chatRoom') || scopeKeys.some(key => params.has(key)) || scopedOps.includes(op)
    if (!['room', 'teams', 'unread', 'captain-setup', 'team-plan', ...scopedOps].includes(op) ||
        [...params.keys()].some(key => !allowed.includes(key) || params.getAll(key).length !== 1) ||
        selecting && scopeKeys.some(key => !params.has(key)) ||
        params.has('chatRoom') && !namedChatRoomId(chatRoomId) ||
        op === 'season-history' && params.has('after') && !fixtureId(params.get('after')) ||
        op === 'match-replies' && (!fixtureId(arrivalRevision) || params.has('arrivals') && params.get('arrivals') !== '1') ||
        op === 'match-check-in' && (arrivalRevision !== null || arrivalVersion !== null) &&
          (!fixtureId(arrivalRevision) || !fixtureId(arrivalVersion))) return denied(400)

    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if (!key) return denied(503)
    const service = accountClient(key), owner = account.user.id
    const presetsOnly = request.headers.get(chatIconModeHeader) === chatIconModePresets
    if (op === 'captain-setup' || op === 'team-plan') {
      const access = await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)
      // Creating a team never needs to enumerate a Pro captain's other teams.
      if (op === 'team-plan' && access.canUseCaptainWorkflow) return json({ ok: true, owner, captainPlan: 'pro' })
      const freeRoom = access.canUseCaptainWorkflow ? undefined : await freeCaptainRoom(service, owner)
      const setup = freeRoom === null ? { captainChatSetup: 'needs-team' }
        : await loadCaptainChatSetup(service, owner, readReviewedTeamRooms(process.env.TIQ_FIRST_PARTY_TEAM_ROOMS), freeRoom)
      return json({ ok: true, owner, ...setup, ...(!access.canUseCaptainWorkflow ? { captainPlan: 'free', freeTeamInUse: !!freeRoom } : {}) })
    }
    const approvals = readReviewedTeamRooms(process.env.TIQ_FIRST_PARTY_TEAM_ROOMS)
    const teams = await loadReviewedTeamLinks(service, owner, approvals)
    if (op === 'unread') {
      const [counts, coach] = await Promise.all([
        countFirstPartyChats(service, owner, teams),
        nativeCoachChatUnread(accountClient(supabaseKey, account.token), owner)
          .catch(() => ({ available: false, total: 0, connections: [] })),
      ])
      const chatIds = counts.teams.flatMap(team => team.rooms?.filter(room => room.hasLogo).map(room => room.id) ?? [])
      const logos = new Map<string, string>()
      for (let start = 0; start < chatIds.length; start += 60) {
        const batch = await loadTeamLogoUrls(service, chatIds.slice(start, start + 60), 'team_room_chat', presetsOnly).catch(() => null)
        for (const [id, logo] of batch ?? []) logos.set(id, logo)
      }
      return json({ ok: true, ...counts, coach, teams: counts.teams.map(team => ({
        ...team, ...(team.rooms ? { rooms: team.rooms.map(room => ({ ...room, logo: logos.get(room.id) })) } : {}),
      })) })
    }
    const options = reviewedTeamOptions(teams)
    const inboxOptions = async () => {
      const ids=teams.map(team=>team.roomId)
      const excluded=new Set<string>()
      if(ids.length){
        const [closed,removed]=await Promise.all([
          service.from('internal_conversations').select('id').in('id',ids).eq('status','closed').limit(50),
          service.from('team_room_member_removals').select('conversation_id').in('conversation_id',ids).eq('profile_id',owner).limit(50),
        ])
        if(closed.error||removed.error||!Array.isArray(closed.data)||!Array.isArray(removed.data))throw Error('Chat membership unavailable')
        for(const row of closed.data)excluded.add(row.id)
        for(const row of removed.data)excluded.add(row.conversation_id)
      }
      const activity = await loadActiveReviewedTeamRoomActivity(service, owner, teams).catch(() => new Map<string, string>())
      const logos = await loadTeamLogoUrls(service, [...activity.keys()], 'team_room', presetsOnly).catch(() => new Map<string, string>())
      return options.flatMap((team, index) => {
        const roomId = teams[index].roomId
        if(excluded.has(roomId))return []
        const teamLogoUrl = logos.get(roomId), activityAt = activity.get(roomId)
        return [{ ...team, ...(teamLogoUrl ? { teamLogoUrl } : {}), ...(activityAt ? { activityAt } : {}) }]
      })
    }
    if (!selecting) {
      return json({ ok: true, owner, teams: await inboxOptions(), room: null })
    }
    const selected = teams.find(team => team.teamName === params.get('team') &&
      team.leagueName === params.get('league') && team.flight === params.get('flight'))
    if (!selected || !await findReviewedTeamConversation(service, selected)) return denied(403)
    if (op === 'chats') {
      const list = await namedTeamChatRooms(service, owner, selected, 'list', undefined, undefined, selected.roomId)
      if (!list.ok || !('rooms' in list)) return denied(list.ok ? 503 : list.status)
      const canCreate = selected.isCaptain && list.canCreate &&
        (await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)).canUseCaptainWorkflow
      return json({ ...list, owner, canCreate })
    }
    if (op === 'team-results' || op === 'season-history' || op === 'result-roster' || op === 'score-checks') {
      if (selected.scheduleLeagueId) return denied(403)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const plan = selected.isCaptain ? await teamCaptainPlan(service, owner, selected, await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)) : null
      const canEdit = !!plan
      if (op === 'season-history') {
        if (plan !== 'pro') return denied(403)
        return json({ ok: true, owner, roomId: selected.roomId,
          results: await loadCaptainHistoryPage(service, selected, owner, params.get('after')) })
      }
      if (op === 'score-checks') {
        if (plan !== 'pro') return denied(403)
        const {roomId,teamName,leagueName,flight}=selected
        const {data,error}=await service.rpc('native_captain_score_check',{
          p_owner:owner,p_action:'dashboard',p_input:{source:{roomId,teamName,leagueName,flight}},
        }).retry(false)
        if (error) return denied(503)
        if (data?.code==='forbidden') return denied(403)
        if (data?.code!=='ok') return denied(503)
        return json({ok:true,owner,roomId,checks:readCaptainChecks(data.items)})
      }
      if (op === 'result-roster') {
        if (!canEdit) return denied(403)
        return json({ ok: true, owner, roomId: selected.roomId, players: await loadTeamResultRoster(service, selected, owner) })
      }
      return json({ ok: true, owner, roomId: selected.roomId, captainPlan: plan, results: await loadTeamResults(service, selected, owner, canEdit) })
    }
    if (op === 'match-replies' || op === 'match-check-in') {
      if (selected.scheduleLeagueId) return denied(403)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const plan = selected.isCaptain ? await teamCaptainPlan(service, owner, selected, await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)) : null
      const captain = !!plan
      if (op === 'match-check-in') {
        const target = arrivalRevision && arrivalVersion ? { revision: arrivalRevision, lineupVersion: arrivalVersion } : undefined
        const result = await teamCourtCheckIn(service, owner, selected, plan === 'pro', target)
        return result.ok ? json({ ...result, owner, roomId: selected.roomId }) : denied(result.status)
      }
      const schedule = await loadManualTeamNextMatch(service, selected, true)
      if (!schedule.nextMatch || !schedule.revision || schedule.revision !== arrivalRevision) return denied(409)
      const [replies, confirmations, checkIn, permission] = await Promise.all([
        loadTeamMatchReplies(service, selected, owner, schedule.revision, captain),
        loadTeamLineupReplies(service, selected, owner, schedule.revision, schedule.publishedLineup, captain),
        params.has('arrivals') && schedule.publishedLineup ? teamCourtCheckIn(service, owner, selected, plan === 'pro',
          { revision: schedule.revision, lineupVersion: schedule.publishedLineup.version }) : null,
        plan !== 'free' && request.headers.get(lineupAccessHeader)==='1' ? service.rpc('native_match_lineup_access',{
          p_owner:owner,p_room:selected.roomId,p_team:selected.teamName,p_league:selected.leagueName,p_flight:selected.flight,
          p_revision:schedule.revision,p_change:{kind:'read'},
        }).retry(false) : null,
      ])
      if (checkIn && !checkIn.ok) return denied(checkIn.status)
      // An editor gets only names, availability and positions, never a captain's
      // private tactics, confirmations, contact list or match-management flag.
      const grant = !permission?.error && permission?.data?.status===200 && permission.data.access
        ? readLineupAccess(permission.data.access) : null
      let collaboration
      if (grant && grant.mode!=='editor' && captain) collaboration={grant}
      if (grant?.mode==='editor' && grant.editor===owner && !selected.isCaptain &&
          (await loadPlayerAccess(accountClient(supabaseKey,account.token),owner)).canUseCaptainWorkflow) {
        const {lineupRoster}=await loadTeamMatchReplies(service,selected,owner,schedule.revision,true)
        const plan=schedule.lineup
        collaboration={grant,roster:lineupRoster,
          ...(plan?{draft:{version:plan.version,courts:plan.courts,names:plan.names}}:{})}
      }
      return json({ ok: true, owner, roomId: selected.roomId, revision: schedule.revision, captainPlan: plan, ...(collaboration?{collaboration}:{}),
        replies: { ...replies, ...confirmations, ...(checkIn?.snapshot ? { arrivals: checkIn.snapshot.arrivals } : {}),
          ...(captain && schedule.lineup ? { savedLineup: schedule.lineup } : {}),
          ...(captain && schedule.revisedCourts ? { revisedCourts: schedule.revisedCourts } : {}),
          ...(schedule.publishedLineup ? { sharedLineup: schedule.publishedLineup } : {}) } })
    }
    if (op === 'next-match') {
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const schedule = selected.scheduleLeagueId
        ? { nextMatch: await loadReviewedTeamNextMatch(accountClient(supabaseKey, account.token), owner, selected), revision: null }
        : await loadManualTeamNextMatch(service, selected)
      return json({ ok: true, owner, roomId: selected.roomId, ...schedule })
    }
    let chatRoom: NamedChatRoom | undefined
    if (chatRoomId) {
      const opened = await openNamedChat(service, owner, selected, chatRoomId)
      if (!opened.ok) return denied(opened.status)
      chatRoom = opened.chat
    }
    const result = await (chatRoom
      ? readFirstPartyChat(service, owner, selected, params, chatRoom)
      : readFirstPartyChat(service, owner, selected, params))
    if (!result.ok) return json(result, result.status)
    if (op === 'room' && 'room' in result) {
      const [access, brandedTeams, chatLogos] = await Promise.all([
        selected.isCaptain ? loadPlayerAccess(accountClient(supabaseKey, account.token), owner).catch(() => null) : null,
        inboxOptions(),
        chatRoom ? loadTeamLogoUrls(service, [chatRoom.id], 'team_room_chat', presetsOnly).catch(() => new Map<string, string>()) : null,
      ])
      const plan = await teamCaptainPlan(service, owner, selected, access)
      const canManage = !!plan
      const teamLogoUrl = brandedTeams[teams.indexOf(selected)]?.teamLogoUrl
      const chatLogoUrl = chatRoom ? chatLogos?.get(chatRoom.id) : undefined
      const teamPractices = privateTeamRoomId(selected.leagueName) === selected.roomId
      return json({ ...result, owner, teams: brandedTeams, room: {
        ...result.room, ...(plan ? { captainPlan: plan } : {}),
        ...(teamLogoUrl ? { teamLogoUrl } : {}),
        ...(chatRoom ? { chatLogoUrl, canManageTeamLogo: canManage } : {}),
        ...(!chatRoom && selected.isCaptain ? { canInviteTeammates: canManage, canManageTeamLogo: canManage } : {}),
        ...(teamPractices ? { teamPractices: true, canPlanPractice: canManage } : {}),
        ...(selected.scheduleLeagueId ? { scheduleLinked: true } : { manualFixture: true, canScheduleMatch: canManage }),
      } })
    }
    return json({ ...result, owner, teams: options })
  } catch {
    return denied(503)
  }
}

export async function POST(request: Request) {
  try {
    const account = await verifiedAccount(request)
    if (!account) return denied(401)
    if (new URL(request.url).search) return denied(400)
    const body = await readAccountJson(request, 32768)
    if (!body || typeof body.action !== 'string' ||
        body.chatRoomId !== undefined && !namedChatRoomId(body.chatRoomId)) return denied(400)
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if (!key) return denied(503)
    const service = accountClient(key), owner = account.user.id
    if (body.action === 'create_private_team') {
      if (body.chatRoomId !== undefined) return denied(400)
      const input = readPrivateTeamInput(body)
      if (!input || Object.keys(body).length !== 5) return denied(400)
      const access = await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)
      const { id, teamName, leagueLabel, flight } = input
      const { data: status, error } = await service.rpc(access.canUseCaptainWorkflow ? 'create_native_private_team' : 'create_native_free_team', {
        p_owner: owner, p_id: id, p_team: teamName, p_label: leagueLabel, p_flight: flight,
      }).retry(false)
      if (error || ![200, 400, 403, 409, 429].includes(status)) return denied(503)
      if (status === 403 && !access.canUseCaptainWorkflow) return json({ ok: false, code: 'free_team_limit' }, 403)
      if (status !== 200) return denied(status)
      return json({ ok: true, owner, roomId: id, captainPlan: access.canUseCaptainWorkflow ? 'pro' : 'free', team: { teamName, leagueName: privateTeamLeagueKey(id), leagueLabel, flight } })
    }
    const approvals = readReviewedTeamRooms(process.env.TIQ_FIRST_PARTY_TEAM_ROOMS)
    const teams = await loadReviewedTeamLinks(service, owner, approvals)
    const selected = teams.find(team => team.teamName === body.teamName &&
      team.leagueName === body.leagueName && team.flight === body.flight)
    if (!selected || !await findReviewedTeamConversation(service, selected)) return denied(403)
    if (body.action === 'season_hub') {
      if (selected.scheduleLeagueId || body.roomId !== selected.roomId || body.chatRoomId !== undefined) return denied(403)
      const change = readHubChange(body.change)
      if (!change || Object.keys(body).length !== 6) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const plan = isCaptainChange(change) && selected.isCaptain ? await teamCaptainPlan(service, owner, selected, await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)) : null
      if (isCaptainChange(change) && !plan) return denied(403)
      if ((change.kind === 'sync-lineup' || change.kind === 'approve-lineup') && plan !== 'pro') return denied(403)
      const token = change.kind === 'rotate' ? createCalendarFeedToken() : null
      const draftAction=change.kind==='sync-lineup'||change.kind==='approve-lineup'
      const collaboration=draftAction||plan==='pro'&&change.kind==='desk'&&request.headers.get(seasonLineupsHeader)==='1'
      const href=draftAction?'/team-room?'+new URLSearchParams({
        team:selected.teamName,league:selected.leagueName,flight:selected.flight,seasonLineup:change.id
      }):null
      const {data,error} = await service.rpc(collaboration?'native_season_captain_lineups':'team_season_hub', {
        p_owner:owner,p_room:selected.roomId,p_team:selected.teamName,p_league:selected.leagueName,
        ...(collaboration?{p_href:href}:{}),
        p_flight:selected.flight,p_change:token ? {...change,hash:hashCalendarFeedToken(token)} : change,
      }).retry(false)
      if (error) return denied(503)
      if (data===400 || data===403 || data===409) return denied(data)
      const receipt = {ok:true,owner,roomId:selected.roomId}
      if (isCaptainChange(change)) {
        const desk = readSeasonDesk(data)
        desk.rows = desk.rows.filter(row=>upcomingTeamMatch(row.match))
        const active = new Set(desk.rows.map(row=>row.id))
        desk.replies = desk.replies.filter(reply=>active.has(reply.matchId))
        if(desk.sharedLineups)desk.sharedLineups=desk.sharedLineups.filter(plan=>active.has(plan.id))
        if(draftAction){
          const shared=desk.sharedLineups?.find(plan=>plan.id===change.id)
          if(!shared||!Number.isSafeInteger(data.alerted)||data.alerted<0)return denied(409)
          if(change.kind==='approve-lineup'&&(shared.approvedBy!==owner||shared.version!==change.expected))return denied(409)
          return json({...receipt,desk,alerted:data.alerted})
        }
        return json({...receipt,desk})
      }
      if (change.kind==='answers') {
        if (data?.saved!==change.answers.length) return denied(503)
        return json({...receipt,saved:data.saved})
      }
      if (data?.stamp!==null && !fixtureId(data?.stamp) || token && !data.stamp) return denied(503)
      return json({...receipt,stamp:data.stamp,...(token ? {token} : {})})
    }
    if (body.action === 'season_setup') {
      if (!selected.isCaptain || selected.scheduleLeagueId || body.roomId !== selected.roomId || body.chatRoomId !== undefined) return denied(403)
      const change = readSeasonSetup(body.change)
      if (!change || Object.keys(body).length !== 6 || change.fixtures.some(row =>
        !upcomingTeamMatch(row.match) || row.expected && !upcomingTeamMatch(row.expected) ||
        row.match.opponent.toLowerCase() === selected.teamName.trim().toLowerCase())) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      if (!await teamCaptainPlan(service, owner, selected, await loadPlayerAccess(accountClient(supabaseKey, account.token), owner))) return denied(403)
      const links = change.notify ? Object.fromEntries(change.fixtures.filter(row => row.id).map(row =>
        [row.id, '/team-room?' + matchReminderQuery(selected, row.id!, undefined, true)])) : {}
      const {data,error} = await service.rpc(change.fills?'captain_season_complete':'captain_season_setup', {
        p_owner:owner,p_room:selected.roomId,p_team:selected.teamName,p_league:selected.leagueName,
        p_flight:selected.flight,p_change:change,p_links:links,
      }).retry(false)
      if (error) return denied(error.code==='23514'||error.code==='23505'?409:503)
      if (data===400||data===403||data===409) return denied(data)
      return json({ok:true,owner,roomId:selected.roomId,roster:readCaptainRoster(data.roster),
        rows:seasonRows(data.rows).filter(row=>upcomingTeamMatch(row.match)),notified:data.notified})
    }
    if (body.action === 'captain_roster') {
      if (!selected.isCaptain || selected.scheduleLeagueId || body.roomId !== selected.roomId || body.chatRoomId !== undefined) return denied(403)
      const change = rosterChange(body.change)
      if (!change || Object.keys(body).length !== 6) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      if (!await teamCaptainPlan(service, owner, selected, await loadPlayerAccess(accountClient(supabaseKey, account.token), owner))) return denied(403)
      const { data, error } = await service.rpc('captain_roster_action', {
        p_owner: owner, p_room: selected.roomId, p_team: selected.teamName, p_league: selected.leagueName,
        p_flight: selected.flight, p_change: change,
      }).retry(false)
      if (error) return denied(503)
      if (data === 400 || data === 403 || data === 409) return denied(data)
      return json({ ok: true, owner, roomId: selected.roomId, roster: readCaptainRoster(data) })
    }
    if (body.action === 'lineup_watch') {
      if (!selected.isCaptain || selected.scheduleLeagueId || body.roomId !== selected.roomId || body.chatRoomId !== undefined) return denied(403)
      if (Object.keys(body).length !== 6 || (body.change !== null && !validLineupWatch(body.change))) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      if (!(await loadPlayerAccess(accountClient(supabaseKey, account.token),owner)).canUseCaptainWorkflow) return denied(403)
      const {teamName,leagueName,flight}=selected
      const {data,error}=await service.rpc('lineup_watch_settings',{
        p_owner:owner,p_room:selected.roomId,p_team:teamName,p_league:leagueName,p_flight:flight,
        p_link:'/team-room?'+new URLSearchParams({team:teamName,league:leagueName,flight,shortage:''}),p_edit:body.change,
      }).retry(false)
      if(error)return denied(503)
      if(data?.status!==200)return denied([400,403,409].includes(data?.status)?data.status:503)
      const watch={hours:data.hours,needed:data.needed,stamp:data.stamp}
      if(!validLineupWatch(watch,true))return denied(503)
      return json({ok:true,owner,roomId:selected.roomId,watch})
    }
    if (body.action === 'team_season') {
      if (selected.scheduleLeagueId || body.roomId !== selected.roomId || body.chatRoomId !== undefined) return denied(403)
      const change = seasonChange(body.change)
      if (!change || Object.keys(body).length !== 6) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const captain = selected.isCaptain && !!(await teamCaptainPlan(service, owner, selected, await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)))
      if (!captain && change.kind !== 'list' && change.kind !== 'reply') return denied(403)
      if (change.kind === 'publish' && change.matches.some(match => !upcomingTeamMatch(match))) return denied(400)
      const {data,error} = await service.rpc('team_season_action', {
        p_owner:owner,p_room:selected.roomId,p_team:selected.teamName,p_league:selected.leagueName,
        p_flight:selected.flight,p_captain:captain,p_change:change,
      }).retry(false)
      if (error) return denied(error.code === '23514' ? 409 : 503)
      if (data === 400 || data === 403 || data === 409) return denied(data)
      return json({ok:true,owner,roomId:selected.roomId,rows:seasonRows(data).filter(row=>upcomingTeamMatch(row.match))})
    }
    if (body.action === 'create_chat_room' || body.action === 'lookup_chat_room') {
      if (body.chatRoomId !== undefined || Object.keys(body).length !== 6) return denied(400)
      if (!selected.isCaptain) return denied(403)
      const access = await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)
      if (!access.canUseCaptainWorkflow) return denied(403)
      const result = await namedTeamChatRooms(service, owner, selected,
        body.action === 'create_chat_room' ? 'create' : 'lookup', body.clientRoomId, body.roomName, selected.roomId)
      return json({ ...result, owner }, result.status)
    }
    if (body.chatRoomId !== undefined) {
      if (!namedChatActions.has(body.action)) return denied(400)
      const opened = await openNamedChat(service, owner, selected, body.chatRoomId)
      if (!opened.ok) return denied(opened.status)
      const result = await writeFirstPartyChat(service, owner, opened.chat.id, body)
      return json({ ...result, owner }, result.status)
    }
    if (body.action === 'match_day') {
      if (selected.scheduleLeagueId || selected.roomId !== body.roomId) return denied(403)
      const { revision, lineupVersion } = body
      const change = dayAction(body.change)
      if (!fixtureId(revision) || !fixtureId(lineupVersion) || !change || Object.keys(body).length !== 8) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const captain = selected.isCaptain && (await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)).canUseCaptainWorkflow
      const board = request.headers.get(boardHeader)==='1'
      const liveAction = ['report','approve','returnScore','assign','games','announce','ack'].includes(change.kind)
      if(liveAction&&!board)return denied(400)
      const href = courtCheckInHref(selected, selected.roomId, { revision, lineupVersion, player: 'player' in change ? change.player : owner }) + (liveAction?'&live=1':'&cover=1')
      const scoreKind = change.kind==='report'||change.kind==='approve'||change.kind==='returnScore'?change.kind:null
      const { data, error } = await service.rpc(scoreKind?'native_team_score_action':board?'native_team_match_day_v3':'native_team_match_day_v2', {
        p_owner: owner, p_room: selected.roomId, p_team: selected.teamName, p_league: selected.leagueName, p_flight: selected.flight,
        p_captain: captain, p_revision: revision, p_version: lineupVersion, p_change: change, p_href: href,
      }).retry(false)
      if (error || ![200, 400, 403, 409].includes(data?.status)) return denied(503)
      if (data.status !== 200) return denied(data.status)
      if (scoreKind && fixtureId(data.scoreEvent)) scheduleMatchScorePush(owner, data.scoreEvent, scoreKind)
      return json({ ok: true, owner, roomId: selected.roomId, revision, lineupVersion, day: data.day,
        posted: data.posted === true, accepted: data.accepted === true })
    }
    if (body.action === 'check_in_match') {
      if (selected.scheduleLeagueId || selected.roomId !== body.roomId) return denied(403)
      const change = readCourtCheckInChange(body)
      if (!change || Object.keys(body).length !== 10) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const captain = selected.isCaptain && (await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)).canUseCaptainWorkflow
      const result = await teamCourtCheckIn(service, owner, selected, captain, change, change)
      return result.ok ? json({ ...result, owner, roomId: selected.roomId }) : denied(result.status)
    }
    if (body.action === 'lineup_backups') {
      if (!selected.isCaptain || selected.scheduleLeagueId || body.roomId!==selected.roomId || body.chatRoomId!==undefined) return denied(403)
      if (Object.keys(body).length!==7 || !fixtureId(body.revision)) return denied(400)
      const change=readBackupChange(body.change)
      if (!change) return denied(400)
      if (change.kind==='remind'&&change.recipient===owner) return denied(400)
      const access=await checkTeamChatAccess(service,owner,selected.roomId,false)
      if (!access.ok) return denied(access.status)
      if (!(await loadPlayerAccess(accountClient(supabaseKey,account.token),owner)).canUseCaptainWorkflow) return denied(403)
      const target={team:selected.teamName,league:selected.leagueName,flight:selected.flight}
      const href='/team-room?'+new URLSearchParams(change.kind==='remind'?
        {...target,captainReview:body.revision,lineupVersion:change.lineup,reviewStamp:change.stamp??'none'}:
        {...target,backupPlan:body.revision})
      const {data,error}=await service.rpc('native_match_lineup_backups',{
        p_owner:owner,p_room:selected.roomId,p_team:selected.teamName,p_league:selected.leagueName,p_flight:selected.flight,
        p_revision:body.revision,p_change:change.kind==='save'||change.kind==='remind'?{...change,href}:change,
      }).retry(false)
      if(error||![200,400,403,409].includes(data?.status))return denied(503)
      if(data.status!==200)return denied(data.status)
      return json({ok:true,owner,roomId:selected.roomId,revision:body.revision,plan:readCaptainBackups(data.plan)})
    }
    if (body.action === 'lineup_access') {
      if (selected.scheduleLeagueId || body.roomId!==selected.roomId || body.chatRoomId!==undefined) return denied(403)
      if (Object.keys(body).length!==7 || !fixtureId(body.revision)) return denied(400)
      const change=readLineupAccessChange(body.change,body.revision)
      if (!change) return denied(400)
      if ((change.kind==='set')!==selected.isCaptain) return denied(403)
      const access=await checkTeamChatAccess(service,owner,selected.roomId,false)
      if (!access.ok) return denied(access.status)
      if (!(await loadPlayerAccess(accountClient(supabaseKey,account.token),owner)).canUseCaptainWorkflow) return denied(403)
      const match=await loadManualTeamNextMatch(service,selected)
      if (!match.nextMatch || match.revision!==body.revision) return denied(409)
      const {data,error}=await service.rpc('native_match_lineup_access',{
        p_owner:owner,p_room:selected.roomId,p_team:selected.teamName,p_league:selected.leagueName,p_flight:selected.flight,
        p_revision:body.revision,p_change:change,
      }).retry(false)
      if(error||![200,400,403,409].includes(data?.status))return denied(503)
      if(data.status!==200)return denied(data.status)
      return json({ok:true,owner,roomId:selected.roomId,revision:body.revision})
    }
    if (body.action === 'save_match_lineup') {
      if (selected.scheduleLeagueId || selected.roomId !== body.roomId || !selected.isCaptain) return denied(403)
      const change = readTeamLineupChange(body)
      if (!change || Object.keys(body).length !== 9 + Number(change.tactics !== undefined) + Number(change.publish !== undefined) + Number(!!change.notifyChanges) + Number(!!change.reviewedReplies)) return denied(400)
      const access = await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)
      if (!await teamCaptainPlan(service, owner, selected, access)) return denied(403)
      if (change.tactics && !access.canUseCaptainWorkflow) return denied(403)
      // A team may have started live play before Pro expired. Check the same
      // guard as the Pro board without exposing the captain dashboard to Free.
      if (!access.canUseCaptainWorkflow && change.publish) {
        const latest = await loadManualTeamNextMatch(service, selected, true)
        if (latest.revision !== change.revision) return denied(409)
        if (latest.publishedLineup) {
          const { data, error } = await service.rpc('native_team_match_day_v3', {
            p_owner: owner, p_room: selected.roomId, p_team: selected.teamName, p_league: selected.leagueName,
            p_flight: selected.flight, p_captain: true, p_revision: change.revision, p_version: latest.publishedLineup.version,
            p_change: { kind: 'read' }, p_href: null,
          }).retry(false)
          if (error) return denied(503)
          const day = data?.day
          if (data?.status !== 200 || !day?.captain || !Array.isArray(day.progress) || !Array.isArray(day.requests) ||
              day.progress.some((court: {phase: string}) => ['playing','finished'].includes(court.phase)) ||
              day.requests.some((request: {pending: boolean}) => request.pending)) return denied(409)
        }
      }
      let tactics = change.tactics ? await loadSharedTacticsBoard(service, owner, change.tactics) : null
      if (change.tactics && !tactics) {
        const latest = await loadManualTeamNextMatch(service, selected, true)
        const existing = latest.lineup?.tactics
        if (latest.revision !== change.revision || latest.lineup?.version !== change.version ||
            !existing || !sameTacticalBoardReference(existing.reference, change.tactics)) return denied(409)
        tactics = existing
      }
      const publishRpc=change.reviewedReplies?'publish_reviewed_team_lineup':change.notifyChanges?'publish_team_lineup_with_alerts':'save_native_team_match_plan'
      const { data, error } = await service.rpc(publishRpc, {
        ...(change.reviewedReplies?{p_replies:change.reviewedReplies,p_href:null}:{}),
        ...(change.notifyChanges ? { p_href: '/team-room?' + matchReminderQuery(selected, change.revision) } : {}),
        p_owner: owner, p_room: selected.roomId, p_team: selected.teamName, p_league: selected.leagueName, p_flight: selected.flight,
        p_revision: change.revision, p_expected: change.expected, p_version: change.version, p_courts: change.courts,
        p_keep_tactics: change.tactics === undefined, p_tactics: tactics,
        p_publish: change.publish ?? null,
      }).retry(false)
      if (!error && change.reviewedReplies && data?.status===412) return denied(412)
      if (error || ![200, 400, 403, 409].includes(data?.status)) return denied(503)
      if (data.status !== 200) return denied(data.status)
      const lineup = readSavedTeamLineup(data.lineup)
      const sharedLineup = readSavedTeamLineup(data.sharedLineup)
      if (lineup?.version !== change.version) return denied(503)
      if (change.publish && sharedLineup?.version !== change.version) return denied(503)
      return json({ ok: true, owner, roomId: selected.roomId, revision: change.revision, lineup, sharedLineup })
    }
    if (body.action === 'reply_match_lineup') {
      if (selected.scheduleLeagueId || selected.roomId !== body.roomId) return denied(403)
      const change = readTeamLineupReplyChange(body)
      if (!change || Object.keys(body).length !== 10) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const schedule = await loadManualTeamNextMatch(service, selected, true)
      if (!schedule.nextMatch || schedule.revision !== change.revision || schedule.publishedLineup?.version !== change.version) return denied(409)
      const status = await saveTeamLineupReply(service, selected, owner, change)
      if (status !== 200) return denied(status)
      return json({ ok: true, owner, roomId: selected.roomId, revision: change.revision,
        lineupReply: { id: change.id, version: change.version, choice: change.choice } })
    }
    if (body.action === 'request_score_check') {
      if (selected.scheduleLeagueId || selected.roomId !== body.roomId || !selected.isCaptain) return denied(403)
      const check = readScoreRequest(body)
      if (!check || check.target === owner) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      if (!(await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)).canUseCaptainWorkflow) return denied(403)
      const {entries} = await loadTeamResults(service, selected, owner, true)
      const entry = entries.find(row => row.fixtureId === check.fixture)
      if (!entry?.score || entry.score.revision !== check.revision) return denied(409)
      // A typed opponent is not an account identifier. Fail closed on ambiguous or inactive links.
      const teams = await loadReviewedTeamLinks(service, check.target, approvals)
      const candidates = teams.filter(team => team.isCaptain && team.roomId !== selected.roomId &&
        team.teamName.trim().toLowerCase() === entry.match.opponent.trim().toLowerCase())
      if (candidates.length !== 1 || !await findReviewedTeamConversation(service, candidates[0])) return denied(403)
      const scope = ({roomId,teamName,leagueName,flight}:ReviewedTeamRoom) => ({roomId,teamName,leagueName,flight})
      const {data,error} = await service.rpc('native_captain_score_check', {
        p_owner:owner,p_action:'request',p_input:{
          source:scope(selected),opponent:scope(candidates[0]),fixture:check.fixture,revision:check.revision,
          target:check.target,text:scoreRequestText(selected.teamName,entry,check.full),
        },
      }).retry(false)
      if (error) return denied(503)
      if (data?.code === 'forbidden') return denied(403)
      if (data?.code === 'existing' || data?.code === 'stale') return denied(409)
      if (data?.code !== 'ok' || !fixtureId(data.roomId) || !isScoreCheckState(data.state) || typeof data.existing !== 'boolean') return denied(503)
      return json({ok:true,owner,roomId:selected.roomId,chatId:data.roomId,state:data.state,existing:data.existing,revision:check.revision})
    }
    if (body.action === 'save_team_result') {
      if (selected.scheduleLeagueId || selected.roomId !== body.roomId || !selected.isCaptain) return denied(403)
      const change = readTeamResultChange(body)
      if (!change || Object.keys(body).length !== 10 + Number(change.courtScores !== undefined) + Number(change.courtPlayerIds !== undefined)) return denied(400)
      const access = await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)
      if (!await teamCaptainPlan(service, owner, selected, access)) return denied(403)
      const status = await saveTeamResult(service, selected, owner, change)
      if (status !== 200) return denied(status)
      return json({ ok: true, owner, roomId: selected.roomId, fixtureId: change.fixtureId,
        score: { revision: change.revision, won: change.won, lost: change.lost,
          ...(change.courtScores === undefined ? {} : { courtScores: change.courtScores }),
          ...(change.courtPlayerIds === undefined ? {} : { courtPlayerIds: change.courtPlayerIds }) } })
    }
    if (body.action === 'reply_next_match') {
      if (selected.scheduleLeagueId || selected.roomId !== body.roomId) return denied(403)
      const change = readTeamMatchReplyChange(body)
      if (!change || Object.keys(body).length !== 9) return denied(400)
      const access = await checkTeamChatAccess(service, owner, selected.roomId, false)
      if (!access.ok) return denied(access.status)
      const schedule = await loadManualTeamNextMatch(service, selected)
      if (!schedule.nextMatch || schedule.revision !== change.revision) return denied(409)
      const status = await saveTeamMatchReply(service, selected, owner, change)
      if (status !== 200) return denied(status)
      return json({ ok: true, owner, roomId: selected.roomId, revision: change.revision, reply: { id: change.id, choice: change.choice } })
    }
    if (body.action === 'set_next_match') {
      if (selected.scheduleLeagueId || !selected.isCaptain || selected.roomId !== body.roomId) return denied(403)
      if (Object.keys(body).some(key => !['action', 'teamName', 'leagueName', 'flight', 'roomId', 'expected', 'revision', 'nextMatch'].includes(key))) return denied(400)
      const change = readTeamNextMatchChange(body)
      if (!change || change.nextMatch && !upcomingTeamMatch(change.nextMatch)) return denied(400)
      const access = await loadPlayerAccess(accountClient(supabaseKey, account.token), owner)
      if (!await teamCaptainPlan(service, owner, selected, access)) return denied(403)
      const status = await saveManualTeamNextMatch(service, owner, selected, change)
      if (status !== 200) return denied(status)
      return json({ ok: true, owner, roomId: selected.roomId, revision: change.revision, nextMatch: change.nextMatch })
    }
    const result = await writeFirstPartyChat(service, owner, selected.roomId, body)
    return json({ ...result, owner }, result.status)
  } catch {
    return denied(503)
  }
}
