import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {coachDb} from '../../tests/fixtures/coach-db'
import {GET, POST} from '../../app/api/coach/invites/[token]/route'
import nextConfig from '../../next.config'

// Keep the real authorization, invitation validation and acceptance paths.
const api = vi.hoisted(() => ({client: vi.fn(), getUser: vi.fn(), rpc: vi.fn()}))
vi.mock('@supabase/supabase-js', () => ({createClient: api.client}))
vi.mock('../supabase-public-config', () => ({supabaseUrl: 'https://example.test', supabaseKey: 'public'}))

const recipient = {id: 'student-user', email: 'rally@example.test', email_confirmed_at: '2026-01-01'}
let db: ReturnType<typeof coachDb>
beforeEach(() => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service')
  db = coachDb({
    coach_student_invites: [{
      id: 'invite', coach_user_id: 'coach', student_link_id: 'student', invite_email: recipient.email,
      invite_token: 'example-token', message: 'Private coaching note', expires_at: null, status: 'pending',
      updated_at: '2026-01-01T00:00:00Z', accepted_by_user_id: null,
    }],
    coach_player_links: [{
      id: 'student', coach_user_id: 'coach', player_user_id: null, player_name: 'Morgan',
      level_label: 'Intermediate', status: 'active', updated_at: '2026-01-01T00:00:00Z',
    }],
  })
  db.hooks.privateCoaching=(coach,player)=>coach==='coach'&&player===recipient.id
  api.getUser.mockResolvedValue({data: {user: recipient}})
  api.rpc.mockResolvedValue({data: true})
  api.client.mockImplementation((_url: string, key: string) => key === 'test-service'
    ? db.client : {auth: {getUser: api.getUser}, rpc: api.rpc})
})
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks() })

async function request(method: 'GET' | 'POST' = 'GET', signedIn = true) {
  const result = await (method === 'GET' ? GET : POST)(new Request('https://example.test/api/coach/invites/example-token', {
    method, headers: signedIn ? {Authorization: 'Bearer synthetic'} : {},
  }), {params: Promise.resolve({token: 'example-token'})})
  expect(result.headers.get('Cache-Control')).toBe('private, no-store')
  expect(result.headers.get('Referrer-Policy')).toBe('no-referrer')
  const body = await result.json()
  if (!result.ok) expect(Object.keys(body).sort()).toEqual(['message', 'ok'])
  return {body, status: result.status}
}

it('overrides the global referrer policy on coach pages and both invitation APIs',async()=>{
  const rules=await nextConfig.headers!()
  const baseline=rules.findIndex(rule=>rule.headers.some(h=>h.key==='Referrer-Policy'&&h.value==='strict-origin-when-cross-origin'))
  expect(baseline).toBeGreaterThanOrEqual(0)
  for(const source of ['/coach/invite/:path*','/api/coach/invites/:path*','/api/mobile/coach/:path*']){
    expect(rules.findIndex(rule=>rule.source===source&&rule.headers.some(h=>h.key==='Referrer-Policy'&&h.value==='no-referrer'))).toBeGreaterThan(baseline)
  }
})

it.each(['GET', 'POST'] as const)('stops anonymous, unverified and restricted users before reading a coach link via %s', async (method) => {
  expect((await request(method, false)).status).toBe(401)
  expect(api.client).not.toHaveBeenCalled()
  api.getUser.mockResolvedValueOnce({data: {user: {...recipient, email_confirmed_at: null}}})
  expect((await request(method)).status).toBe(401)
  api.rpc.mockResolvedValueOnce({data: false})
  expect((await request(method)).status).toBe(401)
  expect(api.rpc).toHaveBeenCalledWith('native_social_eligible')
  expect(db.calls).toHaveLength(0)
})

it('returns only the addressed adult’s preview and connects only after confirmation', async () => {
  expect((await request()).body).toEqual({
    ok: true, invite: {status: 'pending', inviteEmail: recipient.email, message: 'Private coaching note'},
    student: {playerName: 'Morgan', levelLabel: 'Intermediate'},
  })
  expect(db.calls.map(c => c.operation)).toEqual(['read', 'read'])
  expect((await request('POST')).status).toBe(200)
  expect((await request()).body.invite.status).toBe('accepted')
})

it('keeps names, levels and notes out of open links and legacy previews', async () => {
  api.rpc.mockImplementation(async name => ({data: name === 'native_social_eligible'}))
  const legacy = await request()
  expect(legacy.body).toMatchObject({student: null, invite: {message: ''}})
  expect(api.rpc).toHaveBeenCalledWith('native_adult_eligible')
  db.tables.coach_student_invites[0].invite_email = ''
  api.rpc.mockResolvedValue({data: true})
  expect((await request()).body).toEqual({ok: true, student: null, invite: {status: 'pending', message: '', inviteEmail: ''}})
})

it('withholds personal details when a permission lookup fails', async () => {
  api.rpc.mockResolvedValueOnce({data: true}).mockRejectedValueOnce(new Error('Unavailable'))
  expect((await request()).body).toMatchObject({student: null, invite: {message: ''}})
  api.rpc.mockRejectedValueOnce(new Error('Unavailable'))
  expect((await request()).status).toBe(401)
})

it.each(['GET','POST'] as const)('requires both accounts before private coach access via %s',async method=>{
  db.hooks.privateCoaching=()=>false
  const denied=await request(method)
  expect(denied.status).toBe(412)
  expect(JSON.stringify(denied.body)).not.toMatch(/Morgan|Private coaching note|rally@|blocked|teen/i)
  expect(db.calls.map(c=>c.table)).toEqual(['coach_student_invites'])
  expect(db.calls[0].operation).toBe('read')
  for(const malformed of [null,'true',1,{}]){
    db.hooks.privateCoaching=()=>malformed
    expect((await request(method)).status).toBe(503)
  }
  expect(db.calls.every(c=>c.operation==='read')).toBe(true)
})

it('withholds details when forwarded to the wrong account, expired, paused or revoked', async () => {
  const invite = db.tables.coach_student_invites[0]
  api.getUser.mockResolvedValueOnce({data: {user: {...recipient, email: 'other@example.test'}}})
  expect((await request()).status).toBe(403)
  invite.expires_at = '2020-01-01T00:00:00Z'
  expect((await request()).status).toBe(410)
  invite.expires_at = null
  db.tables.coach_player_links[0].status = 'paused'
  expect((await request()).status).toBe(409)
  invite.status = 'revoked'
  expect((await request()).status).toBe(409)
})
