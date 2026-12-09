import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web', isNativePlatform: () => false, isPluginAvailable: () => false }, registerPlugin: () => ({}) }))
import { createGoogleEventCheckout } from '../../mobile/src/google-event-checkout'
import { GOOGLE_PLAY_PRODUCTS, type GooglePlayTransaction } from '../google-play-products'
import type { ScenarioSend } from '../../mobile/src/captain-scenarios-data'

const owner = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222', target = '33333333-3333-4333-8333-333333333333'
const accountId = 'a'.repeat(64), profileId = 'b'.repeat(64), token = 'synthetic-google-event-private-token'
function fixture(kind: 'league' | 'tournament' = 'league',environment:'Test'|'Production'='Test') {
  const product = GOOGLE_PLAY_PRODUCTS.find(row => row.kind === kind)!
  let sessionOwner = owner, live = true, enabled = true, state = 'ready', attemptId = '', settled = false
  const local = new Map<string, string>(), encrypted = new Map<string, string>()
  const storage = { getItem: (key: string) => local.get(key) ?? null, setItem: (key: string, value: string) => { local.set(key, value) }, removeItem: (key: string) => { local.delete(key) } }
  const proofStorage = { getItem: vi.fn(async (key: string) => encrypted.get(key) ?? null), setItem: vi.fn(async (key: string, value: string) => { encrypted.set(key, value) }), removeItem: vi.fn(async (key: string) => { encrypted.delete(key) }) }
  const client = { auth: { getSession: vi.fn(async () => ({ data: { session: { user: { id: sessionOwner }, access_token: 'synthetic-session' } }, error: null })) } } as unknown as SupabaseClient
  const tx: GooglePlayTransaction = { productId: product.id, accountId, profileId, purchaseToken: token, state: 'purchased', quantity: 1, suspended: false, acknowledged: false }
  const store = { products: vi.fn(async () => ({ available: true, products: [{ id: product.id, type: 'inapp', currency: 'USD', micros: product.amountCents * 10000, price: kind === 'league' ? '$25.00' : '$5.00' }] })), purchase: vi.fn(async (): Promise<unknown> => tx), pending: vi.fn(async () => ({ transactions: [] as GooglePlayTransaction[] })), manage: vi.fn(async () => {}), addListener: vi.fn(async () => ({ remove: async () => {} })) }
  const publicId=`${kind==='league'?'tiq-native-league-':'tiq-native-event-'}${target}`
  const common = () => ({ ok: true, googleEvents: 1, ownerId: owner, accountId, targetId: target, productId: product.id, environment, enabled })
  const checkout = (start = false) => ({ ...common(), checkout: { state, ...(['pending', 'paid', 'refunded'].includes(state) ? { attemptId, accountId, profileId, start, settled,...(environment==='Production'?{publicId:state==='paid'?publicId:null}:{privateId:state==='paid'?publicId:null}) } : {}) } })
  const send = vi.fn<ScenarioSend>(async options => {
    expect(options.disableRedirects).toBe(true)
    const body = options.data as Record<string, unknown> | undefined
    if (body?.action === 'prepare') { state = 'pending'; attemptId = String(body.attemptId) }
    if (body?.action === 'cancel') state = 'ready'
    if (body?.action === 'reconcile') {
      state = 'paid'; settled = true
      return { status: 200, headers: {}, url: options.url, data: { ...common(), receipt: { ownerId: owner, targetId: target, productId: product.id, accountId, profileId, environment, delivered: true, active: true, consumed: true, settled: true, tokenHash: createHash('sha256').update(token).digest('hex'),...(environment==='Production'?{publicId}:{privateId:publicId}) } } }
    }
    return { status: 200, headers: {}, url: options.url, data: enabled ? checkout(body?.action === 'prepare') : { ok: true, googleEvents: 1, ownerId: owner, enabled: false } }
  })
  const create = () => createGoogleEventCheckout(kind, client, owner, target, target, send, () => live, { store, storage, proofStorage })
  return { service: create(), create, client, send, store, proofStorage, local, encrypted, tx, common, checkout, product,
    switchOwner() { sessionOwner = other }, disposeHost() { live = false }, disable() { enabled = false }, setState(value: string) { state = value },
  }
}

it.each(['league', 'tournament'] as const)('uses Google pricing and an owned server preparation for %s without exposing purchase tokens in ordinary storage', async kind => {
  const f = fixture(kind)
  await f.service.load()
  expect(f.service.state()).toMatchObject({ enabled: true, price: kind === 'league' ? '$25.00' : '$5.00', checkout: { state: 'ready' } })
  await f.service.buy()
  expect(f.store.purchase).toHaveBeenCalledWith({ productId: f.product.id, accountId, profileId })
  expect(f.service.state()).toMatchObject({ checkout: { state: 'paid', settled: true }, busy: false })
  const preparation = f.send.mock.calls.find(([options]) => (options.data as Record<string, unknown>)?.action === 'prepare')![0]
  expect(preparation.data).toMatchObject({ expected: target, targetId: target, productId: f.product.id, attemptId: expect.any(String), cancelKey: expect.any(String) })
  expect([...f.local.values()].join('')).not.toContain(token)
  expect(f.proofStorage.setItem.mock.calls.some(([, value]) => value.includes(token))).toBe(true)
  expect(f.encrypted.size).toBe(0)
  expect(f.send.mock.calls.every(([options]) => options.url.startsWith('https://www.tenaceiq.com/api/mobile/google-events'))).toBe(true)
  expect(f.send.mock.calls.every(([options]) => options.headers?.Authorization === 'Bearer synthetic-session')).toBe(true)
})

it.each(['Test','Production'] as const)('labels confirmed purchases separately from manual restores in %s',async environment=>{
 for(const kind of ['league','tournament'] as const){
  const f=fixture(kind,environment),suffix=environment==='Test'?'This test event stays private.':'Your event is ready.'
  await f.service.load();expect(f.service.state().notice).toBe('')
  await f.service.buy();expect(f.service.state().notice).toBe('Purchase confirmed. '+suffix)
  await f.service.load();expect(f.service.state().notice).toBe('Purchase confirmed. '+suffix)
  await f.service.restore();expect(f.service.state().notice).toBe('Purchase restored. '+suffix)
  await f.service.load();expect(f.service.state().notice).toBe('Purchase restored. '+suffix)
  expect(f.store.purchase).toHaveBeenCalledOnce();expect(f.encrypted.size).toBe(0)
  f.service.dispose();const reopened=f.create();await reopened.load()
  expect(reopened.state()).toMatchObject({checkout:{state:'paid',settled:true},notice:''})
  f.setState('refunded');await reopened.load();expect(reopened.state()).toMatchObject({checkout:{state:'refunded'},notice:''})
 }
})

it('confirms a pending purchase completed by an automatic check without another checkout',async()=>{
 const f=fixture();f.store.purchase.mockResolvedValueOnce({state:'pending'})
 await f.service.buy();expect(f.service.state()).toMatchObject({checkout:{state:'pending'},notice:''})
 f.store.pending.mockResolvedValueOnce({transactions:[f.tx]});await f.service.load()
 expect(f.service.state()).toMatchObject({checkout:{state:'paid',settled:true},notice:'Purchase confirmed. This test event stays private.'})
 expect(f.store.purchase).toHaveBeenCalledOnce();expect(f.encrypted.size).toBe(0)
})

it.each(['Test','Production'] as const)('withholds success when the settled %s workspace is unavailable',async environment=>{
 for(const kind of ['league','tournament'] as const){
  const f=fixture(kind,environment);await f.service.buy()
  const send=f.send.getMockImplementation()!,workspaceKey=environment==='Test'?'privateId':'publicId'
  let missing=true
  f.send.mockImplementation(async options=>{
   const reply=await send(options)
   if(!options.data&&missing)delete (reply.data as {checkout:Record<string,unknown>}).checkout[workspaceKey]
   return reply
  })
  await f.service.load();expect(f.service.state()).toMatchObject({checkout:{state:'paid',settled:true},notice:''})
  await f.service.restore();expect(f.service.state().notice).toBe('')
  expect(f.store.purchase).toHaveBeenCalledOnce();expect(f.encrypted.size).toBe(0)
  missing=false;await f.service.load()
  expect(f.service.state().notice).toBe('Purchase restored. '+(environment==='Test'?'This test event stays private.':'Your event is ready.'))
  expect(f.store.purchase).toHaveBeenCalledOnce()
 }
})

it.each(['league','tournament'] as const)('restores the same published production %s without another payment',async kind=>{
 const f=fixture(kind,'Production');await f.service.buy();await f.service.restore()
 expect(f.store.purchase).toHaveBeenCalledOnce()
 expect(f.service.state()).toMatchObject({environment:'Production',checkout:{state:'paid',settled:true,publicId:`${kind==='league'?'tiq-native-league-':'tiq-native-event-'}${target}`},notice:'Purchase restored. Your event is ready.'})
 expect(f.proofStorage.setItem.mock.calls.every(([key])=>key.includes('google-event:Production:'))).toBe(true)
 expect(f.encrypted.size).toBe(0)
})

it.each(['league','tournament'] as const)('opens the same private Test %s after consumption and restore',async kind=>{
  const f=fixture(kind);await f.service.buy();await f.service.restore()
  expect(f.store.purchase).toHaveBeenCalledOnce()
  expect(f.service.state()).toMatchObject({environment:'Test',checkout:{state:'paid',settled:true,privateId:`${kind==='league'?'tiq-native-league-':'tiq-native-event-'}${target}`}})
  expect(f.service.state().checkout?.publicId).toBeUndefined()
  expect(f.encrypted.size).toBe(0)
})

it('retains encrypted purchase recovery when a settled Test reply has no usable workspace',async()=>{
  const f=fixture(),send=f.send.getMockImplementation()!
  f.send.mockImplementation(async options=>{
    const reply=await send(options)
    if((options.data as Record<string,unknown>)?.action==='reconcile')delete (reply.data as {receipt:{privateId?:string}}).receipt.privateId
    return reply
  })
  await f.service.buy()
  expect(f.encrypted.size).toBe(1)
  expect(f.service.state().notice).not.toContain('ready')
  expect(f.store.purchase).toHaveBeenCalledOnce()
})

it('restores an interrupted consumed purchase from encrypted proof after a cold launch with no device pending transaction', async () => {
  const f = fixture(), send = f.send.getMockImplementation()!
  let interrupted = false
  f.send.mockImplementation(async options => {
    if (!interrupted && (options.data as Record<string, unknown>)?.action === 'reconcile') {
      interrupted = true
      f.setState('paid')
      throw Error('response_lost_after_remote_consumption')
    }
    return send(options)
  })
  await f.service.buy()
  expect(f.encrypted.size).toBe(1)
  expect([...f.local.values()].join('')).not.toContain(token)
  f.service.dispose()
  const restarted = f.create()
  await restarted.restore()
  expect(f.store.pending).toHaveBeenCalled()
  expect(f.store.purchase).toHaveBeenCalledOnce()
  expect(restarted.state()).toMatchObject({ checkout: { state: 'paid', settled: true }, notice: 'Purchase restored. This test event stays private.' })
  expect(f.encrypted.size).toBe(0)
})

it('does not open another payment for an already saved event, including restoration after consumption', async () => {
  const f = fixture()
  await f.service.buy()
  await f.service.buy()
  await f.service.restore()
  expect(f.store.purchase).toHaveBeenCalledOnce()
  expect(f.service.state().notice).toContain('Purchase restored')
})

it.each(['cancelled', 'pending'])('keeps %s payments separate from verified access', async state => {
  const f = fixture()
  f.store.purchase.mockResolvedValueOnce({ state })
  await f.service.buy()
  expect(f.service.state().checkout?.state).toBe(state === 'cancelled' ? 'ready' : 'pending')
  expect(f.service.state().notice).not.toMatch(/Purchase (?:confirmed|restored)\./)
  expect(f.send.mock.calls.some(([options]) => (options.data as Record<string, unknown>)?.action === 'reconcile')).toBe(false)
  expect([...f.local.values()].join('')).not.toContain(token)
})

it('does not open checkout when pricing or secure recovery storage is unavailable', async () => {
  const f = fixture()
  f.store.products.mockResolvedValueOnce({ available: true, products: [{ id: f.product.id, type: 'inapp', currency: 'USD', micros: 24990000, price: '$24.99' }] })
  await f.service.buy()
  expect(f.store.purchase).not.toHaveBeenCalled()
  expect(f.service.state().notice).toContain('pricing is unavailable')
  f.proofStorage.setItem.mockRejectedValueOnce(Error('secure_device_store_unavailable'))
  await f.service.buy()
  expect(f.store.purchase).not.toHaveBeenCalled()
  expect(f.service.state().checkout?.state).toBe('ready')
})

it('ignores unrelated Pro transactions and blocks another event purchase instead of applying it to this draft', async () => {
  const f = fixture()
  f.store.pending.mockResolvedValueOnce({ transactions: [{ ...f.tx, productId: GOOGLE_PLAY_PRODUCTS[0].id, profileId: null }] })
  await f.service.load()
  expect(f.service.state().otherPurchase).toBe(false)
  f.store.pending.mockResolvedValue({ transactions: [{ ...f.tx, profileId: 'c'.repeat(64) }] })
  await f.service.buy()
  expect(f.service.state().otherPurchase).toBe(true)
  expect(f.store.purchase).not.toHaveBeenCalled()
})

it('cannot open Google confirmation after an account changes during preparation', async () => {
  const f = fixture(), send = f.send.getMockImplementation()!
  f.send.mockImplementation(async options => {
    const response = await send(options)
    if ((options.data as Record<string, unknown>)?.action === 'prepare') f.switchOwner()
    return response
  })
  await f.service.buy()
  expect(f.store.purchase).not.toHaveBeenCalled()
})

it('rejects a foreign receipt and retains encrypted recovery proof until settlement really matches', async () => {
  const f = fixture(), send = f.send.getMockImplementation()!
  f.send.mockImplementation(async options => {
    const response = await send(options)
    if ((options.data as Record<string, unknown>)?.action === 'reconcile') response.data.receipt.targetId = other
    return response
  })
  await f.service.buy()
  expect(f.encrypted.size).toBe(1)
  expect(f.service.state().notice).not.toContain('restored')
})

it('hides disabled checkout and discards late work after its screen closes', async () => {
  const f = fixture()
  f.disable()
  await f.service.load()
  expect(f.service.state().enabled).toBe(false)
  expect(f.store.products).not.toHaveBeenCalled()
  expect(f.store.pending).not.toHaveBeenCalled()
  f.service.dispose()
  await f.service.buy()
  expect(f.store.purchase).not.toHaveBeenCalled()
})
