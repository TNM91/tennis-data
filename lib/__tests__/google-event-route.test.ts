import { afterEach, beforeEach, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
const m = vi.hoisted(() => ({ context: vi.fn(), fulfill: vi.fn(), store: vi.fn() }))
vi.mock('../google-purchase-api', () => ({ googlePurchaseContext: m.context }))
vi.mock('../google-event-store', () => ({ googleEventStore: m.store }))
vi.mock('../google-event-fulfillment', async importOriginal => ({ ...await importOriginal<typeof import('../google-event-fulfillment')>(), fulfillGoogleEvent: m.fulfill }))
vi.mock('../mobile-account-auth', () => ({
  accountResponse: (value: unknown, status = 200, headers = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } }),
  readAccountJson: async (request: Request) => { try { return await request.json() } catch { return null } },
}))
import { GET, POST } from '../../app/api/mobile/google-events/route'
import { GoogleEventStoreError } from '../google-event-fulfillment'
import { GOOGLE_PLAY_PRODUCTS } from '../google-play-products'

const owner = '11111111-1111-4111-8111-111111111111', target = '22222222-2222-4222-8222-222222222222'
const attemptId = '33333333-3333-4333-8333-333333333333', cancelKey = '44444444-4444-4444-8444-444444444444'
const accountId = 'a'.repeat(64), profileId = 'b'.repeat(64), productId = GOOGLE_PLAY_PRODUCTS[2].id
const prepare = { action: 'prepare', productId, targetId: target, expected: target, attemptId, cancelKey }
const url = 'https://www.tenaceiq.com/api/mobile/google-events'
const request = (body?: unknown) => new Request(body ? url : url + '?' + new URLSearchParams({ productId, targetId: target }), {
  method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer synthetic-token', 'Content-Type': 'application/json' },
  ...(body ? { body: JSON.stringify(body) } : {}),
})
function fixture() {
  let value: Record<string, unknown> = { ok: true, state: 'pending', ownerId: owner, targetId: target, productId, accountId, profileId, attemptId, environment: 'Test', start: true, settled: false,
    snapshot: { privateOrganizerDetails: 'never forwarded' } }
  const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: Record<string, unknown>; error: null }>>(async () => ({ data: value, error: null }))
  const config = { mode: 'test', key: 'synthetic-server-only-key', email: 'synthetic-server-only-account' }
  m.context.mockResolvedValue({ owner, context: { owner, service: { rpc }, config, accountId, canPurchase: false, active: true, otherAccess: true } })
  m.store.mockReturnValue({ syntheticStore: true })
  return { rpc, config, set: (next: Record<string, unknown>) => { value = next }, initial: value }
}
beforeEach(() => vi.resetAllMocks())
afterEach(() => vi.restoreAllMocks())

it('requires authenticated, enabled Google test context before exposing event checkout', async () => {
  const f = fixture()
  m.context.mockResolvedValueOnce({ response: Response.json({ ok: false, code: 'sign_in_required' }, { status: 401 }) })
  expect((await GET(request())).status).toBe(401)
  m.context.mockResolvedValueOnce({ owner, context: null })
  expect(await (await GET(request())).json()).toEqual({ ok: true, googleEvents: 1, ownerId: owner, enabled: false })
  expect(f.rpc).not.toHaveBeenCalled()
  expect(m.fulfill).not.toHaveBeenCalled()
})

it('allows ad-hoc events for an existing Pro member and returns only validated checkout bindings', async () => {
  const f = fixture()
  const response = await POST(request(prepare)), data = await response.json()
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toContain('no-store')
  expect(data).toMatchObject({ ownerId: owner, enabled: true, productId, targetId: target, environment: 'Test', checkout: { state: 'pending', attemptId, profileId, accountId, start: true } })
  expect(JSON.stringify(data)).not.toMatch(/snapshot|privateOrganizer|synthetic-server/)
  expect(f.rpc).toHaveBeenCalledWith('google_event_checkout', { p_owner: owner, p_product: productId, p_target: target, p_action: 'prepare', p_expected: target, p_attempt: attemptId, p_cancel_key: cancelKey })
})

it('does not offer Google checkout on malformed, Pro, extra-field or client-selected-environment requests', async () => {
  const f = fixture()
  for (const body of [{ ...prepare, environment: 'Production' }, { ...prepare, ownerId: target }, { ...prepare, productId: GOOGLE_PLAY_PRODUCTS[0].id }, { ...prepare, expected: null }, { ...prepare, targetId: 'invalid' }, { ...prepare, action: 'status' }]) {
    expect((await POST(request(body))).status).toBe(400)
  }
  expect((await GET(new Request(url + '?productId=' + productId + '&targetId=' + target + '&targetId=' + owner))).status).toBe(400)
  expect((await POST(request({ action: 'reconcile', productId, targetId: target, operationId: attemptId, purchaseToken: 'short' }))).status).toBe(400)
  expect(f.rpc).not.toHaveBeenCalled()
  expect(m.fulfill).not.toHaveBeenCalled()
})

it.each(['ownerId', 'targetId', 'productId', 'accountId', 'profileId', 'attemptId', 'environment', 'start'])('rejects a mismatched stored %s without exposing its private fields', async field => {
  const f = fixture()
  f.set({ ...f.initial, [field]: 'invalid' })
  const response = await POST(request(prepare))
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ ok: false, code: 'google_event_unavailable' })
})

it('supports status and cancellation tombstones without implying that another payment should open', async () => {
  const f = fixture()
  f.set({ ok: true, state: 'ready' })
  expect(await (await GET(request())).json()).toMatchObject({ enabled: true, checkout: { state: 'ready' } })
  const data = await (await POST(request({ action: 'cancel', productId, targetId: target, attemptId, cancelKey }))).json()
  expect(data.checkout).toEqual({ state: 'ready' })
  expect(f.rpc.mock.calls[1][1]).toMatchObject({ p_action: 'cancel', p_attempt: attemptId, p_cancel_key: cancelKey })
})

it('returns an owned paid Test workspace without claiming public publication',async()=>{
  const f=fixture(),privateId='tiq-native-league-'+target
  f.set({...f.initial,state:'paid',settled:true,start:false,publicId:null,privateId})
  const response=await GET(request())
  expect(response.status).toBe(200)
  expect((await response.json()).checkout).toMatchObject({state:'paid',settled:true,privateId})
})

it.each(['https://example.test','tiq-native-event-'+target,'tiq-native-league-invalid'])('refuses malformed Test workspace %s',async privateId=>{
  const f=fixture();f.set({...f.initial,state:'paid',settled:true,privateId})
  expect((await GET(request())).status).toBe(503)
})

it('returns a settings correction before payment and redacts unexpected database errors', async () => {
  const f = fixture()
  f.set({ ok: false, status: 409, code: 'settings_changed' })
  const stale = await POST(request(prepare))
  expect(stale.status).toBe(409)
  expect(await stale.json()).toEqual({ ok: false, code: 'settings_changed' })
  f.rpc.mockRejectedValueOnce(Error('private database and identity details'))
  expect(await (await GET(request())).json()).toEqual({ ok: false, code: 'google_event_unavailable' })
})

it('reconciles only for the authenticated owner and preserves rate-limit and pending statuses', async () => {
  const f = fixture()
  const body = { action: 'reconcile', productId, targetId: target, operationId: attemptId, purchaseToken: 'synthetic-google-event-purchase-token' }
  m.fulfill.mockResolvedValueOnce({ ownerId: owner, targetId: target, productId, active: true, settled: true })
  const response = await POST(request(body))
  expect(response.status).toBe(200)
  expect(m.fulfill).toHaveBeenCalledWith({ ownerId: owner, accountId, config: f.config,environment:'Test',service:{rpc:f.rpc} }, { productId, targetId: target, operationId: attemptId, purchaseToken: body.purchaseToken }, { syntheticStore: true })
  expect(JSON.stringify(await response.json())).not.toContain(body.purchaseToken)
  m.fulfill.mockRejectedValueOnce(new GoogleEventStoreError(429))
  const limited = await POST(request(body))
  expect(limited.status).toBe(429)
  expect(limited.headers.get('retry-after')).toBe('900')
  for (const code of ['google_account_mismatch', 'google_purchase_pending', 'google_event_delivery_missing']) {
    m.fulfill.mockRejectedValueOnce(Error(code))
    expect((await POST(request(body))).status).toBe(409)
  }
  expect(f.rpc).not.toHaveBeenCalled()
})
