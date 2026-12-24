import {GET as reviewReminder, POST as sendReminder} from '../../app/api/mobile/first-party/team-match-reminder/route'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { POST as invite } from '../../app/api/mobile/first-party/team-invites/route'
import { GET as room, POST as write } from '../../app/api/mobile/first-party/team-rooms/route'
import { POST as brand } from '../../app/api/mobile/first-party/team-rooms/branding/route'
import { POST as brandGroup } from '../../app/api/mobile/first-party/player-chats/branding/route'

const { auth, from, rpc, act, read, save, access, manage, schedule, saveLogo, loadLogos } = vi.hoisted(() => ({
  rpc: vi.fn(),
  auth: vi.fn(), from: vi.fn(), act: vi.fn(), read: vi.fn(), save: vi.fn(), access: vi.fn(), manage: vi.fn(), schedule: vi.fn(), saveLogo: vi.fn(), loadLogos: vi.fn(),
}))
vi.mock('@/lib/mobile-account-auth', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/mobile-account-auth')>(),
  verifiedAccount: auth,
  accountClient: () => ({ from, rpc }),
}))
vi.mock('@/lib/native-team-invites', () => ({ actOnNativeInvite: act }))
vi.mock('@/lib/native-captain-invites', () => ({ actOnCaptainInvite: manage }))
vi.mock('@/lib/player-api-auth', () => ({ loadPlayerAccess: access }))
vi.mock('@/lib/native-coach-chat-unread', () => ({ nativeCoachChatUnread: vi.fn() }))
vi.mock('@/lib/team-branding-storage', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/team-branding-storage')>(),
  saveTeamLogo: saveLogo,
  loadTeamLogoUrls: loadLogos,
}))
vi.mock('@/lib/first-party-team-schedule', async importOriginal => ({
 ...await importOriginal<typeof import('@/lib/first-party-team-schedule')>(), loadReviewedTeamNextMatch: schedule,
}))
vi.mock('@/lib/first-party-team-chat', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/first-party-team-chat')>(),
  readFirstPartyChat: read,
  writeFirstPartyChat: save,
}))

const owner = '10000000-0000-4000-8000-000000000001'
const scope = { teamName: 'Baseline Aces', leagueName: 'City League', flight: '4.0' }
const approved = { ...scope, roomId: '10000000-0000-4000-8000-000000000002' }
const member = { profile_user_id: owner, team_name: scope.teamName, league_name: scope.leagueName,
  flight: scope.flight, status: 'accepted', archived_at: null, source_type: 'manual_invite' }
const fingerprint = { ...approved, inviteId: '10000000-0000-4000-8000-000000000003',
  creatorId: '10000000-0000-4000-8000-000000000004', expiresAt: '2030-01-01T00:00:00Z' }
const preview = { ok: true, status: 200, nativeTeamInvite: 1, review: { ...fingerprint,
  expected: fingerprint, linkVersion: 'v1', alreadyJoined: false } }
const token = '10000000-0000-4000-8000-000000000005'
const root = 'https://example.test/api/mobile/first-party/team-rooms'
const query = '?'+new URLSearchParams({ team: scope.teamName, league: scope.leagueName, flight: scope.flight })
const post = (body: object) => new Request(root, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

let links: object[]
let roomId: string | null
let namedBrandRoomId: string | null
let removed: boolean
let closed: boolean
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service')
  vi.stubEnv('TIQ_FIRST_PARTY_TEAM_ROOMS', JSON.stringify([approved]))
  auth.mockResolvedValue({ user: { id: owner }, token: 'verified' })
  links = [member]
  roomId = approved.roomId
  namedBrandRoomId = null
  removed = false
  closed = false
  loadLogos.mockResolvedValue(new Map<string,string>())
  from.mockImplementation((table: string) => {
    const result = { data: table === 'team_profile_links' ? links : roomId ? { id: roomId } : null, error: null }
    const lists: Partial<Record<string, object[]>> = {
      internal_conversations: roomId ? [{ id: roomId, related_entity_id: 'baseline aces__city league__4 0' }] : [],
      internal_conversation_participants: [{ conversation_id: approved.roomId }],
      team_room_member_removals: removed ? [{ conversation_id: approved.roomId }] : [],
    }
    const list = lists[table]
    const single = table === 'team_room_member_removals' ? { data: removed ? { profile_id: owner } : null, error: null } : result
    const q = { select: vi.fn(), eq: vi.fn(), is: vi.fn(), in: vi.fn(),
      limit: vi.fn(() => Promise.resolve(list ? { data: table==='internal_conversations'&&q.eq.mock.calls.some(([key,value])=>key==='status'&&value==='closed')?(closed?list:[]):list, error: null } : result)), maybeSingle: vi.fn(() =>
        table === 'internal_conversations' && q.eq.mock.calls.some(([key,value])=>key==='related_entity_type'&&value==='team_room_chat')
          ? Promise.resolve({ data: namedBrandRoomId ? { id: namedBrandRoomId, metadata: {} } : null, error: null })
          : Promise.resolve(single)) }
    for (const method of [q.select, q.eq, q.is, q.in]) method.mockReturnValue(q)
    return q
  })
})

it('omits closed or departed teams from the inbox without revoking their roster links', async () => {
  closed=true
  expect(await (await room(new Request(root))).json()).toMatchObject({teams:[]})
  closed=false;removed=true
  expect(await (await room(new Request(root))).json()).toMatchObject({teams:[]})
  expect(links).toEqual([member])
})
afterEach(() => vi.unstubAllEnvs())

it('checks only first-party links when the reviewed list is empty and rejects an unregistered invite', async () => {
  vi.stubEnv('TIQ_FIRST_PARTY_TEAM_ROOMS', '')
  const result = await room(new Request(root))
  expect(result.headers.get('cache-control')).toBe('private, no-store')
  expect(await result.json()).toEqual({ ok: true, owner, releaseScope: 'first-party', room: null, teams: [] })
  expect(from.mock.calls).toEqual([['team_profile_links']])
  act.mockResolvedValueOnce(preview)
  expect((await invite(post({ action: 'preview', token }))).status).toBe(404)
  expect(act).toHaveBeenCalledOnce()
})

it('rejects foreign, archived and import-only links before invoking conversation reads', async () => {
  links = [ { ...member, profile_user_id: token }, { ...member, archived_at: '2026-10-01' },
    { ...member, source_type: 'data_assist_import' }, { ...member, status: 'pending' } ]
  expect((await room(new Request(root+query))).status).toBe(403)
  expect(from.mock.calls).toEqual([['team_profile_links']])
  expect(read).not.toHaveBeenCalled()
})

it('checks captain setup privately and never grants access or returns the unreviewed team', async () => {
  const request = () => new Request(root + '?op=captain-setup')
  expect((await room(new Request(root + '?op=captain-setup&team=Other'))).status).toBe(400)
  auth.mockResolvedValueOnce(null)
  expect((await room(request())).status).toBe(401)
  access.mockResolvedValueOnce({ canUseCaptainWorkflow: false })
  const noAccess = await room(request())
  expect(noAccess.headers.get('cache-control')).toBe('private, no-store')
  expect(await noAccess.json()).toEqual({ ok: true, owner, releaseScope: 'first-party', captainChatSetup: 'needs-captain-access' })
  expect(from).not.toHaveBeenCalled()

  access.mockResolvedValue({ canUseCaptainWorkflow: true })
  links = [{ ...member, team_roles: ['captain'], source_type: 'data_assist_import' }, { ...member }]
  expect(await (await room(request())).json()).toEqual({ ok: true, owner, releaseScope: 'first-party', captainChatSetup: 'needs-team' })
  links = [{ ...member, team_roles: ['co_captain'], team_name: 'Unreviewed team' }]
  expect(await (await room(request())).json()).toEqual({ ok: true, owner, releaseScope: 'first-party', captainChatSetup: 'needs-review' })
  expect(from.mock.calls).toEqual([['team_profile_links'], ['team_profile_links']])

  links = [{ ...member, team_roles: ['captain'] }]
  removed = true
  expect(await (await room(request())).json()).toEqual({ ok: true, owner, releaseScope: 'first-party', captainChatSetup: 'needs-room-access' })
  removed = false
  roomId = token
  expect(await (await room(request())).json()).toMatchObject({ captainChatSetup: 'needs-room-access' })
  roomId = approved.roomId
  const otherLeague = { ...approved, leagueName: 'Evening League', roomId: token }
  vi.stubEnv('TIQ_FIRST_PARTY_TEAM_ROOMS', JSON.stringify([approved, otherLeague]))
  links.push({ ...member, team_roles: ['captain'], league_name: otherLeague.leagueName },
    { ...member, team_roles: ['captain'], team_name: 'Unreviewed team' })
  expect(await (await room(request())).json()).toEqual({
    ok: true, owner, releaseScope: 'first-party', captainChatSetup: 'ready', captainInviteTeams: [scope],
  })
  expect(read).not.toHaveBeenCalled()
  expect(save).not.toHaveBeenCalled()
  expect(manage).not.toHaveBeenCalled()
})

it('requires one exact reviewed team and room for reads and writes', async () => {
  expect((await room(new Request(root+query+'&chatRoom=invalid'))).status).toBe(400)
  expect((await room(new Request(root+'?chatRoom='+token))).status).toBe(400)
  expect((await room(new Request(root+query+'&team=Other'))).status).toBe(400)
  expect((await write(post({ ...scope, action: 'send', chatRoomId: 'invalid' }))).status).toBe(400)
  expect(from).not.toHaveBeenCalled()
  roomId = token
  expect((await room(new Request(root+query))).status).toBe(403)
  expect((await write(post({ ...scope, action: 'send' }))).status).toBe(403)
  expect(read).not.toHaveBeenCalled()
  expect(save).not.toHaveBeenCalled()
  roomId = approved.roomId
  read.mockResolvedValue({ ok: true, room: { id: roomId } })
  const result = await room(new Request(root+query))
  expect(await result.json()).toMatchObject({ ok: true, owner, releaseScope: 'first-party', teams: [{ ...scope, canManage: false }] })
  expect(read).toHaveBeenCalledWith(expect.anything(), owner, expect.objectContaining(approved), new URLSearchParams(query))
})

it('uses the exact parent for named chats and rejects official match actions in them', async () => {
  const roomReply = { ok: true, status: 200, namedRooms: 1, parentId: approved.roomId, teamMuted: false, id: token, name: 'Practice' }
  rpc.mockReturnValue({ retry: async () => ({ data: roomReply }) })
  read.mockImplementation(async (_service, _owner, _team, _params, chatRoom) => ({ ok: true, room: { id: token, chatRoom } }))
  const request = new Request(root+query+'&chatRoom='+token)
  expect(await (await room(request)).json()).toMatchObject({ room: {
    id: token, chatRoom: { id: token, parentId: approved.roomId, name: 'Practice' }, manualFixture: true, canScheduleMatch: false,
  } })
  expect(rpc).toHaveBeenLastCalledWith('native_first_party_team_chat_rooms', expect.objectContaining({
    p_owner: owner, p_action: 'open', p_id: token, p_parent: approved.roomId,
  }))
  expect(read.mock.lastCall?.[4]).toMatchObject({ id: token, parentId: approved.roomId })
  save.mockResolvedValue({ ok: true, status: 200 })
  const message = { ...scope, action: 'send', chatRoomId: token, body: 'Friday at 6' }
  expect((await write(post(message))).status).toBe(200)
  expect(save).toHaveBeenCalledWith(expect.anything(), owner, token, message)
  save.mockClear()
  expect((await write(post({ ...message, action: 'set_next_match' }))).status).toBe(400)
  rpc.mockReturnValue({ retry: async () => ({ data: { ok: false, status: 403 } }) })
  expect((await write(post(message))).status).toBe(403)
  expect(save).not.toHaveBeenCalled()
  read.mockClear()
  expect((await room(request)).status).toBe(403)
  expect(read).not.toHaveBeenCalled()
})

it('allows a team captain with captain access to create a chat on the authorized parent', async () => {
  const change = { ...scope, action: 'create_chat_room', clientRoomId: token, roomName: 'Practice' }
  expect((await write(post(change))).status).toBe(403)
  links = [{ ...member, team_roles: ['captain'] }]
  access.mockResolvedValueOnce({ canUseCaptainWorkflow: false })
  expect((await write(post(change))).status).toBe(403)
  expect(rpc).not.toHaveBeenCalled()
  access.mockResolvedValue({ canUseCaptainWorkflow: true })
  rpc.mockReturnValue({ retry: async () => ({ data: {
    ok: true, status: 200, namedRooms: 1, parentId: approved.roomId, teamMuted: false, id: token, name: 'Practice',
  } }) })
  expect(await (await write(post(change))).json()).toMatchObject({ ok: true, owner, id: token })
  expect(rpc).toHaveBeenCalledWith('native_first_party_team_chat_rooms', expect.objectContaining({
    p_owner: owner, p_action: 'create', p_parent: approved.roomId, p_id: token,
  }))
})

it('allows only a current entitled captain to manage the exact team chat icon', async () => {
  const change = { ...scope, roomId: approved.roomId, photo: null }
  expect((await brand(post(change))).status).toBe(403)
  links = [{ ...member, team_roles: ['co_captain'] }]
  access.mockResolvedValue({ canUseCaptainWorkflow: true })
  expect((await brand(post({ ...change, roomId: token }))).status).toBe(403)
  removed = true
  expect((await brand(post(change))).status).toBe(403)
  removed = false
  access.mockResolvedValueOnce({ canUseCaptainWorkflow: false })
  expect((await brand(post(change))).status).toBe(403)
  expect((await brand(post({ ...change, photo: 'YWJjZA==' }))).status).toBe(400)
  expect(saveLogo).not.toHaveBeenCalled()
  saveLogo.mockResolvedValue(200)
  expect(await (await brand(post(change))).json()).toEqual({
    ok: true, owner, roomId: approved.roomId, releaseScope: 'first-party', hasLogo: false,
  })
  expect(saveLogo).toHaveBeenCalledOnce()
})

it('requires the captain’s verified child room before saving a named chat icon', async () => {
  const change = { ...scope, roomId: token, chatRoomId: token, photo: null }
  expect((await brand(post(change))).status).toBe(403)
  links = [{ ...member, team_roles: ['captain'] }]
  access.mockResolvedValue({ canUseCaptainWorkflow: true })
  namedBrandRoomId = token
  rpc.mockReturnValueOnce({ retry: async () => ({ data: { ok: false, status: 404 } }) })
  expect((await brand(post(change))).status).toBe(404)
  expect(saveLogo).not.toHaveBeenCalled()
  rpc.mockReturnValueOnce({ retry: async () => ({ data: {
    ok: true, status: 200, namedRooms: 1, parentId: approved.roomId, teamMuted: false, id: token, name: 'Practice',
  } }) })
  saveLogo.mockResolvedValueOnce(200)
  expect((await brand(post(change))).status).toBe(200)
  expect(rpc).toHaveBeenCalledWith('native_first_party_team_chat_rooms', expect.objectContaining({ p_parent: approved.roomId, p_id: token }))
  expect(saveLogo).toHaveBeenCalledWith(expect.anything(), token, {}, null)
})

it('keeps authorized logos present in the team list after opening a conversation', async () => {
  const logo = 'https://example.test/signed-logo'
  loadLogos.mockImplementation(async (_service, ids: string[]) =>
    new Map(ids.includes(approved.roomId) ? [[approved.roomId,logo]] : []))
  read.mockResolvedValue({ ok: true, room: { id: approved.roomId } })
  const opened = await room(new Request(root+query))
  expect(await opened.json()).toMatchObject({teams:[{...scope,teamLogoUrl:logo}],room:{teamLogoUrl:logo}})
  removed = true
  const inbox = await room(new Request(root))
  expect((await inbox.json()).teams).toEqual([])
})

it('requires an open group owned and managed by the caller before changing its logo', async () => {
  const group = approved.roomId
  const change = { room: group, photo: null }
  auth.mockResolvedValueOnce(null)
  expect((await brandGroup(post(change))).status).toBe(401)
  expect((await brandGroup(post({ ...change, extra: true }))).status).toBe(400)
  expect(from).not.toHaveBeenCalled()

  roomId = null
  expect((await brandGroup(post(change))).status).toBe(403)
  const query = from.mock.results[0].value
  expect(query.eq.mock.calls).toEqual([
    ['id', group], ['related_entity_type', 'player_group'], ['created_by_user_id', owner], ['status', 'open'],
  ])
  expect(rpc).not.toHaveBeenCalled()

  roomId = group
  rpc.mockReturnValueOnce({ retry: async () => ({ data: { code: 'ok', room: { manage: false } } }) })
  expect((await brandGroup(post(change))).status).toBe(403)
  expect(saveLogo).not.toHaveBeenCalled()

  rpc.mockReturnValue({ retry: async () => ({ data: { code: 'ok', room: { manage: true } } }) })
  expect((await brandGroup(post({ ...change, photo: 'YWJjZA==' }))).status).toBe(400)
  saveLogo.mockResolvedValueOnce(200)
  expect(await (await brandGroup(post(change))).json()).toEqual({
    ok: true, owner, releaseScope: 'first-party', roomId: group, hasLogo: false,
  })
  expect(saveLogo).toHaveBeenCalledOnce()
})

it('offers invite management only to entitled captains of the reviewed room', async () => {
  const command = { ...scope, action: 'create', id: token }
  const rejected = await invite(post(command))
  expect(rejected.status).toBe(403)
  expect(access).not.toHaveBeenCalled()
  links = [{ ...member, team_role: 'co_captain', team_roles: ['co_captain'] }]
  roomId = token
  expect((await invite(post(command))).status).toBe(403)
  roomId = approved.roomId
  access.mockResolvedValue({ canUseCaptainWorkflow: false })
  expect((await invite(post(command))).status).toBe(403)
  expect(manage).not.toHaveBeenCalled()

  access.mockResolvedValue({ canUseCaptainWorkflow: true })
  read.mockResolvedValue({ ok: true, room: { id: roomId, canManage: false } })
  expect(await (await room(new Request(root+query))).json()).toMatchObject({ room: { canInviteTeammates: true, canManage: false } })
  manage.mockResolvedValue({ ok: true, status: 200, nativeCaptainInvites: 1, action: 'create', scope })
  const result = await invite(post(command))
  expect(await result.json()).toMatchObject({ ok: true, releaseScope: 'first-party', owner, action: 'create' })
  expect(manage).toHaveBeenCalledOnce()
  expect(manage).toHaveBeenCalledWith(expect.anything(), owner, command, approved.roomId)
  expect(act).not.toHaveBeenCalled()
})

it('loads a linked next match only for a current member who asks for the exact team', async () => {
  const linked = { ...approved, scheduleLeagueId: 'city-league-spring' }
  vi.stubEnv('TIQ_FIRST_PARTY_TEAM_ROOMS', JSON.stringify([linked]))
  read.mockResolvedValue({ ok: true, room: { id: roomId } })
  expect(await (await room(new Request(root + query))).json()).toMatchObject({ room: { scheduleLinked: true } })
  expect(schedule).not.toHaveBeenCalled()

  const request = () => new Request(root + query + '&op=next-match')
  expect((await room(new Request(root + '?op=next-match'))).status).toBe(400)
  expect((await room(new Request(request().url + '&season=other'))).status).toBe(400)
  expect((await room(new Request(request().url.replace('flight=4.0', 'flight=4.5')))).status).toBe(403)
  removed = true
  expect((await room(request())).status).toBe(403)
  expect(schedule).not.toHaveBeenCalled()

  removed = false
  const nextMatch = { opponent: 'Topspin Club', date: '2026-12-01', time: '18:00', facility: 'Court 2', timeZone: 'America/Chicago' }
  schedule.mockResolvedValueOnce(nextMatch)
  const response = await room(request())
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual({ ok: true, releaseScope: 'first-party', owner, roomId, revision: null, nextMatch })
  expect(schedule).toHaveBeenCalledWith(expect.anything(), owner, expect.objectContaining(linked))
})

it('rejects an unreviewed invite or changed fingerprint before any join and accepts the original fingerprint', async () => {
  act.mockResolvedValueOnce({ ...preview, review: { ...preview.review, roomId: token, expected: { ...fingerprint, roomId: token } } })
  expect((await invite(post({ action: 'preview', token }))).status).toBe(404)
  act.mockResolvedValueOnce(preview)
  expect((await invite(post({ action: 'join', token, expected: { invite: { ...fingerprint, roomId: token }, linkVersion: 'v1' } }))).status).toBe(409)
  expect(act.mock.calls.map(([, , body]) => body.action)).toEqual(['preview', 'preview'])

  act.mockResolvedValueOnce(preview).mockResolvedValueOnce({ ok: true, status: 200, roomId: approved.roomId })
  const command = { action: 'join', token, expected: { invite: fingerprint, linkVersion: 'v1' } }
  const result = await invite(post(command))
  expect(await result.json()).toMatchObject({ ok: true, owner, roomId: approved.roomId, releaseScope: 'first-party' })
  expect(act).toHaveBeenLastCalledWith(expect.anything(), owner, command)
})

it('restricts one-time alerts to captain publications and builds the assignment link server-side',async()=>{
 const args={...approved,action:'save_match_lineup',revision:fingerprint.inviteId,version:fingerprint.creatorId,
  expected:null,courts:[{format:'singles',players:[owner]}],publish:true}
 expect((await write(post({...args,notifyChanges:true}))).status).toBe(403)
 links=[{...member,team_roles:['captain'],team_role:'captain'}]
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 expect((await write(post({...args,publish:false,notifyChanges:true}))).status).toBe(400)
 expect((await write(post({...args,notifyChanges:true,href:'other'}))).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 const lineup={version:args.version,courts:args.courts,names:{[owner]:'Alex'}}
 rpc.mockReturnValue({retry:async()=>({data:{status:200,lineup,sharedLineup:lineup}})})
 expect((await write(post(args))).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('save_native_team_match_plan',expect.objectContaining({p_publish:true}))
 expect((await write(post({...args,notifyChanges:true}))).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('publish_team_lineup_with_alerts',expect.objectContaining({
  p_owner:owner,p_room:approved.roomId,p_href:'/team-room'+query+'&matchReminder='+args.revision,
 }))
})

it('scopes Match Day to the active first-party team and derives permissions and winners server-side',async()=>{
 const args={...approved,action:'match_day',revision:fingerprint.inviteId,lineupVersion:fingerprint.creatorId,
   change:{kind:'stage',court:1,expected:null,phase:'finished',score:'6-2 6-3',won:false}}
 expect((await write(post({...args,roomId:owner}))).status).toBe(403)
 expect((await write(post({...args,change:{...args.change,score:'6-2'}}))).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{status:403}})})
 expect((await write(post(args))).status).toBe(403)
 expect(rpc).toHaveBeenCalledWith('native_team_match_day_v2',expect.objectContaining({
   p_owner:owner,p_room:approved.roomId,p_captain:false,p_change:{...args.change,won:true,score:'6-2, 6-3'},
 }))
 links=[{...member,team_roles:['captain'],team_role:'captain'}]
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 rpc.mockReturnValue({retry:async()=>({data:{status:200,day:{captain:true}}})})
 const response=await write(post(args))
 expect(response.status).toBe(200)
 expect(await response.json()).toMatchObject({owner,roomId:approved.roomId,day:{captain:true},releaseScope:'first-party'})
 expect(rpc).toHaveBeenLastCalledWith('native_team_match_day_v2',expect.objectContaining({p_captain:true}))
})

it('binds season reminder reads and sends to the approved team and rejects mixed targets',async()=>{
 const url=root+query+'&seasonReminder='+token
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 expect((await reviewReminder(new Request(url))).status).toBe(403)
 links=[{...member,team_roles:['captain']}]
 expect((await reviewReminder(new Request(url+'&lineupVersion='+token))).status).toBe(400)
 expect((await reviewReminder(new Request(url+'&matchReminder='+token))).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{status:200,alreadySent:false,recipients:[]}})})
 expect(await (await reviewReminder(new Request(url))).json()).toMatchObject({ok:true,season:true,revision:token})
 const delivery={requestId:fingerprint.inviteId,recipientIds:[fingerprint.creatorId]}
 rpc.mockReturnValue({retry:async()=>({data:{status:200,count:1}})})
 const res=await sendReminder(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(delivery)}))
 expect(await res.json()).toMatchObject({ok:true,season:true,count:1})
 expect(rpc).toHaveBeenLastCalledWith('native_team_season_reminder',expect.objectContaining({
  p_room:approved.roomId,p_owner:owner,p_revision:token,p_recipients:delivery.recipientIds,p_href:'/team-room'+query+'&seasonReminder='+token
 }))
})

it('keeps season connections captain-only and scopes batch replies and calendar links to the caller',async()=>{
 const body={action:'season_hub',...approved}
 const send=(change:unknown)=>write(post({...body,change}))
 const expected={opponent:'Owls',facility:'Club',time:'09:30',date:'2099-04-08',timeZone:'America/Chicago',side:'home'}
 const answer={id:token,previous:null,choice:'in',expected}
 expect((await send({kind:'desk'})).status).toBe(403)
 expect((await send({kind:'connect',contactId:token,memberId:token})).status).toBe(403)
 for(const answers of [[],[answer,answer],[{...answer,previous:'in'}],[{...answer,userId:owner}]]){
  expect((await send({kind:'answers',answers})).status).toBe(400)
 }
 expect((await send({kind:'rotate',stamp:null,hash:token})).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{saved:1}})})
 expect(await (await send({kind:'answers',answers:[answer]})).json()).toMatchObject({ok:true,saved:1})
 rpc.mockReturnValue({retry:async()=>({data:{stamp:token}})})
 const receipt=await (await send({kind:'rotate',stamp:null})).json()
 expect(receipt.token).toHaveLength(43)
 expect(rpc).toHaveBeenLastCalledWith('team_season_hub',expect.objectContaining({p_owner:owner,p_room:approved.roomId,
  p_change:{kind:'rotate',stamp:null,hash:expect.stringMatching(/^[a-f0-9]{64}$/)}}))
 const {GET}=await import('@/app/api/mobile/first-party/team-season/calendar.ics/route')
 const url='https://www.tenaceiq.com/api/mobile/first-party/team-season/calendar.ics?token='+receipt.token
 expect((await GET(new Request(url+'&x=1'))).status).toBe(404)
 rpc.mockReturnValue({retry:async()=>({data:{team:'Aces',fixtures:[{id:token,match:expected}]}})})
 const res=await GET(new Request(url))
 expect(res.headers.get('cache-control')).toContain('no-store')
 const calendar=await res.text()
 expect(calendar).toContain('UID:season-'+token+'@tenaceiq.com')
 expect(calendar).toContain('DTSTART:20990408T143000Z')
 expect(calendar).not.toContain(receipt.token)
 rpc.mockReturnValue({retry:async()=>({data:null})})
 expect((await GET(new Request(url))).status).toBe(404)
 links=[{...member,team_roles:['co_captain']}]
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 rpc.mockReturnValue({retry:async()=>({data:{contacts:[],members:[],replies:[],rows:[]}})})
 expect(await (await send({kind:'desk'})).json()).toMatchObject({ok:true,desk:{members:[]}})
})

it('guards combined roster and season writes, expected dates, team side and notification links',async()=>{
 const expected={opponent:'Owls',facility:'Club',time:'09:30',date:'2099-04-08',timeZone:'America/Chicago',side:'home'}
 const match={...expected,date:'2099-04-09',side:'away'}
 const edit={id:token,expected,match}
 const change={confirmed:true,notify:true,players:[],fixtures:[edit]}
 const body={action:'season_setup',...approved,change}
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 expect((await write(post(body))).status).toBe(403)
 links=[{...member,team_roles:['co_captain']}]
 for(const bad of [{confirmed:false},{fixtures:[edit,edit]},{fixtures:[{...edit,match:{...match,side:'other'}}]},
   {fixtures:[{...edit,match:{...match,opponent:'Different'}}]},{notify:'yes'},{links:{}},{players:[{userId:owner}]}]){
  expect((await write(post({...body,change:{...change,...bad}}))).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{rows:[{id:token,match,choice:null,counts:[1,0,0]}],roster:{contacts:[],joined:[]},notified:1}})})
 expect(await (await write(post(body))).json()).toMatchObject({ok:true,notified:1,rows:[{match}]})
 expect(rpc).toHaveBeenCalledWith('captain_season_setup',expect.objectContaining({
  p_owner:owner,p_room:approved.roomId,p_links:{[token]:'/team-room'+query+'&seasonReminder='+token},p_change:change}))
})

it('only fills verified roster contacts for an entitled captain and surfaces stale details',async()=>{
 const fill={id:token,player:'Lee Hall',email:'',phone:'555-555-0101'}
 const change={confirmed:true,notify:false,players:[],fixtures:[],fills:[fill]}
 const body={action:'season_setup',...approved,change}
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 expect((await write(post(body))).status).toBe(403)
 links=[{...member,team_roles:['co_captain']}]
 expect((await write(post({...body,roomId:token}))).status).toBe(403)
 access.mockResolvedValue({canUseCaptainWorkflow:false})
 expect((await write(post(body))).status).toBe(403)
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 for(const bad of [{confirmed:false},{notify:true},{fills:[]},{fills:[null]},{fills:[fill,fill]},
  {fills:[{...fill,phone:''}]},{fills:[{...fill,email:'bad'}]},{fills:[{...fill,phone:123}]},
  {fills:[{...fill,role:'captain'}]},{players:[{player:fill.player,role:'',email:'',phone:''}]}]){
  expect((await write(post({...body,change:{...change,...bad}}))).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:409})})
 expect((await write(post(body))).status).toBe(409)
 rpc.mockReturnValue({retry:async()=>({data:{rows:[],roster:{contacts:[{...fill,role:'Singles'}],joined:[]},notified:0}})})
 expect(await (await write(post(body))).json()).toMatchObject({ok:true,roster:{contacts:[fill]},notified:0})
 expect(rpc).toHaveBeenCalledWith('captain_season_complete',expect.objectContaining({
  p_owner:owner,p_room:approved.roomId,p_links:{},p_change:change}))
})

it('allows only confirmed roster additions by entitled captains in their exact room',async()=>{
 const player={player:'Lee Hall',role:'Doubles',email:'',phone:''}
 const change={kind:'add',confirmed:true,players:[player]}
 const body={action:'captain_roster',...approved,change}
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 expect((await write(post(body))).status).toBe(403)
 links=[{...member,team_roles:['co_captain']}]
 for(const other of [{roomId:token},{chatRoomId:token}]){
  expect((await write(post({...body,...other}))).status).toBe(403)
 }
 access.mockResolvedValue({canUseCaptainWorkflow:false})
 expect((await write(post(body))).status).toBe(403)
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 for(const bad of [{confirmed:false},{players:[]},{players:[{...player,account:owner}]},{players:[{...player,email:'bad'}]},
   {players:[player,{...player,player:'LEE  HALL'}]},{players:[{...player,phone:'123'}]},{players:Array(151).fill(player)}]){
  expect((await write(post({...body,change:{...change,...bad}}))).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 const roster={contacts:[{id:token,...player}],joined:['Sam']}
 rpc.mockReturnValue({retry:async()=>({data:roster})})
 expect(await (await write(post(body))).json()).toMatchObject({ok:true,owner,roomId:approved.roomId,roster})
 expect(rpc).toHaveBeenCalledWith('captain_roster_action',expect.objectContaining({p_owner:owner,p_room:approved.roomId,p_change:change}))
 rpc.mockReturnValue({retry:async()=>({data:409})})
 expect((await write(post(body))).status).toBe(409)
})

it('scopes private lineup thresholds to verified captains and rejects invalid or stale edits',async()=>{
 const change={hours:48,needed:8,stamp:null}
 const payload={action:'lineup_watch',...approved,change}
 access.mockResolvedValue({canUseCaptainWorkflow:true})
 expect((await write(post(payload))).status).toBe(403)
 links=[{...member,team_roles:['co_captain']}]
 for(const bad of [{hours:12},{needed:0},{needed:61},{needed:2.5},{stamp:'bad'},{captain:owner}]){
  expect((await write(post({...payload,change:{...change,...bad}}))).status).toBe(400)
 }
 expect(rpc).not.toHaveBeenCalled()
 rpc.mockReturnValue({retry:async()=>({data:{status:200,...change,stamp:token}})})
 const saved=await write(post(payload))
 expect(await saved.json()).toMatchObject({ok:true,owner,watch:{...change,stamp:token}})
 expect(rpc).toHaveBeenCalledWith('lineup_watch_settings',expect.objectContaining({p_owner:owner,p_room:approved.roomId,p_edit:change,p_link:'/team-room'+query+'&shortage='}))
 rpc.mockReturnValue({retry:async()=>({data:{status:409}})})
 expect((await write(post(payload))).status).toBe(409)
})
