import { createHash } from 'node:crypto'
import { expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { googleEventLedgerFixture, eventOwner as owner, eventOther as other, eventTarget as target, eventRevision as revision, eventAttempt as attempt, eventCancelKey as cancelKey, eventOperation as operation, leagueDetails, tournamentSettings } from './fixtures/google-event-ledger'
import { fulfillGoogleEvent, GoogleEventStoreError } from '../google-event-fulfillment'
import { googleEventStore } from '../google-event-store'
import { GOOGLE_PLAY_PRODUCTS } from '../google-play-products'
import { verifiedGooglePurchase, type GooglePurchaseExpectation } from '../google-play-verification'

const token = 'synthetic-google-event-purchase-token', digest = createHash('sha256').update(token).digest('hex')
const config = { mode: 'test' as const, email: 'synthetic', key: 'synthetic' }
const products = GOOGLE_PLAY_PRODUCTS.filter(product => product.type === 'inapp')

async function deliveredFixture(kind: 'league' | 'tournament' = 'league') {
  const f = await googleEventLedgerFixture()
  const product = products.find(product => product.kind === kind)!
  const prepared = await f.checkout(kind)
  expect(prepared).toMatchObject({ ok: true, start: true })
  const profileId = prepared.profileId as string, accountId = f.account.accountId, purchasedAt = Date.now() - 1000
  let consumed = false, refunded = false
  const resource = () => ({
    regionCode: 'US', testPurchaseContext: { fopType: 'TEST' }, obfuscatedExternalAccountId: accountId, obfuscatedExternalProfileId: profileId,
    acknowledgementState: consumed ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' : 'ACKNOWLEDGEMENT_STATE_PENDING',
    purchaseStateContext: { purchaseState: refunded ? 'CANCELLED' : 'PURCHASED' }, purchaseCompletionTime: new Date(purchasedAt).toISOString(),
    productLineItem: [{ productId: product.id, productOfferDetails: { purchaseOptionId: 'standard', quantity: 1, refundableQuantity: refunded ? 0 : 1,
      consumptionState: consumed ? 'CONSUMPTION_STATE_CONSUMED' : 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED' } }],
  })
  const verify = vi.fn(async (expected: GooglePurchaseExpectation) => verifiedGooglePurchase(resource(), expected))
  const consume = vi.fn(async () => {
    // This assertion observes the actual SQL grant before provider settlement.
    await f.db.exec('reset role')
    expect((await f.db.query('select active,settled from tenaceiq_google_events.purchases where token_hash=$1', [digest])).rows).toEqual([{ active: true, settled: false }])
    await f.db.exec('set role service_role')
    consumed = true
  })
  const request = { productId: product.id, targetId: target, operationId: operation, purchaseToken: token }
  const store = googleEventStore(f.service), context = { ownerId: owner, accountId, config }
  return { ...f, product, profileId, resource, verify, consume, context, request, store,
    setConsumed: () => { consumed = true }, refund: () => { refunded = true },
    run: () => fulfillGoogleEvent(context, request, store, { verify, consume }),
  }
}

it('keeps event ledgers private and preserves the existing Apple, Pro and deletion audits', async () => {
  const f = await googleEventLedgerFixture()
  try {
    for (const audit of ['google_event_catalog_ready', 'google_purchase_catalog_ready', 'apple_purchase_catalog_ready', 'account_erasure_catalog_ready']) expect(await f.rpc(audit)).toBe(true)
    for (const role of ['anon', 'authenticated', 'service_role']) {
      await f.db.exec('reset role;set role ' + role)
      for (const table of ['checkouts', 'purchases', 'operations']) await expect(f.db.query('select * from tenaceiq_google_events.' + table)).rejects.toThrow(/permission denied/)
      if (role !== 'service_role') await expect(f.checkout('league')).rejects.toThrow(/permission denied/)
    }
    await f.db.exec("reset role;select set_config('fixture.legacy_ready','false',false);set role service_role")
    expect(await f.rpc('account_erasure_catalog_ready')).toBe(false)
    await f.db.exec("reset role;select set_config('fixture.legacy_ready','true',false);grant usage on schema tenaceiq_google_events to authenticated;set role service_role")
    expect(await f.rpc('google_event_catalog_ready')).toBe(false)
    expect(await f.rpc('account_erasure_catalog_ready')).toBe(false)
    expect(await f.checkout('league')).toMatchObject({ ok: false, status: 503 })
  } finally { await f.db.close() }
}, 30000)

it.each(products)('prepares one owned, revision-bound $kind independently of Pro membership and freezes only the pending draft', async product => {
  const f = await googleEventLedgerFixture()
  try {
    expect(await f.checkout(product.kind, 'prepare', attempt, cancelKey, target, other)).toMatchObject({ ok: false, status: 403 })
    expect(await f.checkout(product.kind, 'prepare', attempt, cancelKey, target, owner, other)).toMatchObject({ ok: false, status: 409, code: 'settings_changed' })
    await f.db.exec(`reset role;update public.profiles set coach_subscription_active=true,coach_subscription_status='active' where id='${owner}';set role service_role`)
    const prepared = await f.checkout(product.kind)
    expect(prepared).toMatchObject({ state: 'pending', start: true, ownerId: owner, targetId: target, productId: product.id, environment: 'Test' })
    expect(prepared.profileId).toMatch(/^[0-9a-f]{64}$/)
    expect(await f.checkout(product.kind, 'prepare', other)).toMatchObject({ ...prepared, start: false })
    if (product.kind === 'league') await expect(f.rpc('save_native_league_draft', [owner, target, revision, leagueDetails])).rejects.toThrow(/google_event_checkout_pending/)
    else await expect(f.rpc('save_native_tournament_settings', [owner, target, revision, other, tournamentSettings])).rejects.toThrow(/google_event_checkout_pending/)
    expect(await f.checkout(product.kind, 'cancel')).toEqual({ ok: true, state: 'ready' })
    if (product.kind === 'league') expect(await f.rpc('save_native_league_draft', [owner, target, revision, leagueDetails])).toMatchObject({ revision })
    else expect(await f.rpc('save_native_tournament_settings', [owner, target, revision, other, tournamentSettings])).toMatchObject({ settingsRevision: other })
  } finally { await f.db.close() }
}, 30000)

it.each(products)('delivers the $kind receipt before consumption and recovers a lost provider response without a second grant', async product => {
  const f = await deliveredFixture(product.kind)
  try {
    f.consume.mockImplementationOnce(async () => { f.setConsumed(); throw Error('lost_provider_response') })
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(await f.checkout(product.kind, 'status')).toMatchObject({ state: 'paid', start: false })
    const result = await f.run()
    expect(result).toMatchObject({ ownerId: owner, targetId: target, productId: product.id, tokenHash: digest, active: true, consumed: true, settled: true })
    expect(f.consume).toHaveBeenCalledOnce()
    expect(await f.run()).toMatchObject({ active: true, settled: true })
    expect(f.consume).toHaveBeenCalledOnce()
    expect(JSON.stringify(result)).not.toContain(token)
    await f.db.exec('reset role')
    expect((await f.db.query('select count(*)::int n from tenaceiq_google_events.purchases')).rows).toEqual([{ n: 1 }])
    expect((await f.db.query<{ snapshot: Record<string, unknown> }>("select snapshot from tenaceiq_google_events.checkouts")).rows[0].snapshot).toMatchObject({ draft: product.kind === 'league' ? leagueDetails : { name: 'Private Google Open' } })
    // Test delivery does not create shared directory records.
    expect((await f.db.query("select to_regclass('public.tiq_leagues') l,to_regclass('public.tiq_tournaments') t")).rows).toEqual([{ l: null, t: null }])
  } finally { await f.db.close() }
}, 30000)

it('recovers after settlement failure, applies refunds and never revives a refunded event from a stale active read', async () => {
  const f = await deliveredFixture()
  try {
    const broken = { ...f.store, settle: vi.fn().mockRejectedValueOnce(Error('interrupted')) }
    await expect(fulfillGoogleEvent(f.context, f.request, broken, { verify: f.verify, consume: f.consume })).rejects.toThrow('google_event_unavailable')
    expect(await f.run()).toMatchObject({ active: true, consumed: true, settled: true })
    expect(f.consume).toHaveBeenCalledOnce()
    f.refund()
    expect(await f.run()).toMatchObject({ active: false, consumed: true, settled: true })
    expect(await f.checkout('league', 'status')).toMatchObject({ state: 'refunded' })
    const old = f.resource()
    f.verify.mockImplementationOnce(async expected => verifiedGooglePurchase({ ...old, purchaseStateContext: { purchaseState: 'PURCHASED' }, productLineItem: [{ ...old.productLineItem[0], productOfferDetails: { ...old.productLineItem[0].productOfferDetails, refundableQuantity: 1 } }] }, expected))
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(await f.checkout('league', 'status')).toMatchObject({ state: 'refunded' })
    expect(f.consume).toHaveBeenCalledOnce()
  } finally { await f.db.close() }
}, 30000)

it('cannot move a delivered token to another owned event or another eligible account', async () => {
  const f = await deliveredFixture()
  try {
    await f.run()
    await f.checkout('tournament', 'prepare', revision)
    expect(await f.rpc('google_event_claim', [owner, f.account.accountId, GOOGLE_PLAY_PRODUCTS[1].id, target, other, digest, 'b'.repeat(64)])).toMatchObject({ ok: false, status: 409 })
    const account = await f.enable(other)
    await f.rpc('save_native_league_draft', [other, null, target, leagueDetails])
    expect(await f.checkout('league', 'prepare', other, cancelKey, target, other)).toMatchObject({ ok: true, start: true })
    expect(await f.rpc('google_event_claim', [other, account.accountId, f.product.id, target, other, digest, 'b'.repeat(64)])).toMatchObject({ ok: false, status: 409 })
    expect(f.consume).toHaveBeenCalledOnce()
    await f.db.exec('reset role')
    expect((await f.db.query('select count(*)::int n from tenaceiq_google_events.purchases')).rows).toEqual([{ n: 1 }])
  } finally { await f.db.close() }
}, 30000)

it('rejects foreign accounts, targets, products and production evidence at the database boundary', async () => {
  const f = await deliveredFixture()
  try {
    const fingerprint = 'b'.repeat(64)
    const claim = await f.rpc('google_event_claim', [owner, f.account.accountId, f.product.id, target, operation, digest, fingerprint])
    const evidence = verifiedGooglePurchase(f.resource(), { productId: f.product.id, purchaseToken: token, accountId: f.account.accountId, profileId: f.profileId, allowTest: true })
    for (const patch of [{ accountId: 'f'.repeat(64) }, { profileId: 'f'.repeat(64) }, { productId: GOOGLE_PLAY_PRODUCTS[1].id }, { tokenHash: 'f'.repeat(64) }, { environment: 'Production' }, { consumed: true, acknowledged: true }, { purchasedAt: 1 }, { linkedTokenHash: 'f'.repeat(64) }]) {
      expect(await f.rpc('google_event_save', [owner, operation, claim.lease, { ...evidence, ...patch }])).toMatchObject({ ok: false })
    }
    expect(await f.rpc('google_event_save', [other, operation, claim.lease, evidence])).toMatchObject({ ok: false })
    expect(await f.rpc('google_event_settle', [owner, operation, claim.lease, true])).toMatchObject({ ok: false, status: 409 })
    expect(await f.rpc('google_event_save', [owner, operation, claim.lease, evidence])).toMatchObject({ ok: true, receipt: { active: true } })
    expect(await f.rpc('google_event_settle', [owner, operation, claim.lease, false])).toMatchObject({ ok: false, status: 409 })
    await f.rpc('google_event_release', [owner, operation, claim.lease])
    const otherAccount = await f.enable(other)
    expect(await f.rpc('google_event_claim', [other, otherAccount.accountId, f.product.id, target, revision, digest, fingerprint])).toMatchObject({ ok: false })
  } finally { await f.db.close() }
}, 30000)

it('keeps cancellation tombstones, rejects cancellation during verification and refuses expired leases or reused operation IDs', async () => {
  const f = await googleEventLedgerFixture()
  try {
    expect(await f.checkout('league', 'cancel')).toEqual({ ok: true, state: 'ready' })
    expect(await f.checkout('league')).toEqual({ ok: true, state: 'ready' })
    expect(await f.checkout('league', 'prepare', attempt, other)).toMatchObject({ ok: false, status: 409 })
    expect(await f.checkout('league', 'prepare', revision)).toMatchObject({ start: true })
    const claimed = await f.rpc('google_event_claim', [owner, f.account.accountId, GOOGLE_PLAY_PRODUCTS[2].id, target, operation, digest, 'b'.repeat(64)])
    expect(claimed.ok).toBe(true)
    expect(await f.checkout('league', 'cancel', revision)).toMatchObject({ state: 'pending' })
    expect(await f.rpc('google_event_claim', [owner, f.account.accountId, GOOGLE_PLAY_PRODUCTS[2].id, target, other, digest, 'b'.repeat(64)])).toMatchObject({ ok: false, status: 409 })
    await f.db.exec('reset role')
    await f.db.query("update tenaceiq_google_events.operations set lease_until=clock_timestamp()-interval '1 second' where operation_id=$1", [operation])
    await f.db.exec('set role service_role')
    expect(await f.rpc('google_event_settle', [owner, operation, claimed.lease, true])).toMatchObject({ ok: false, status: 409 })
    expect(await f.rpc('google_event_claim', [owner, f.account.accountId, GOOGLE_PLAY_PRODUCTS[2].id, target, operation, 'f'.repeat(64), 'b'.repeat(64)])).toMatchObject({ ok: false, status: 409 })
    expect(await f.checkout('league', 'cancel', revision)).toEqual({ ok: true, state: 'ready' })
  } finally { await f.db.close() }
}, 30000)

it('shares the bounded verification budget with Pro and preserves the retry status without calling Google', async () => {
  const f = await googleEventLedgerFixture()
  try {
    await f.checkout('league')
    const store = googleEventStore(f.service)
    for (let i = 0; i < 20; i++) {
      const input = { ownerId: owner, accountId: f.account.accountId, targetId: target, productId: GOOGLE_PLAY_PRODUCTS[2].id, operationId: operation, tokenHash: digest, fingerprint: 'b'.repeat(64) }
      const lease = await store.claim(input)
      await store.release({ claim: input, lease })
    }
    const verify = vi.fn(), consume = vi.fn()
    const result = fulfillGoogleEvent({ ownerId: owner, accountId: f.account.accountId, config }, { productId: GOOGLE_PLAY_PRODUCTS[2].id, targetId: target, operationId: operation, purchaseToken: token }, store, { verify, consume })
    await expect(result).rejects.toBeInstanceOf(GoogleEventStoreError)
    await expect(result).rejects.toMatchObject({ status: 429 })
    expect(await f.rpc('google_purchase_claim', [owner, other, 'f'.repeat(64), 'e'.repeat(64)])).toMatchObject({ ok: false, status: 429 })
    expect(verify).not.toHaveBeenCalled()
    expect(consume).not.toHaveBeenCalled()
  } finally { await f.db.close() }
}, 30000)

it('suppresses delivery during account deletion and cascades all event records without modifying another account', async () => {
  const f = await deliveredFixture()
  try {
    await f.run()
    await f.enable(other)
    await f.db.exec(`reset role;insert into account_deletion_requests values('${owner}',true);set role service_role`)
    await expect(f.run()).rejects.toMatchObject({ status: 403 })
    expect(await f.checkout('league', 'status')).toMatchObject({ ok: false, status: 403 })
    await f.db.exec('reset role')
    await f.db.query('delete from auth.users where id=$1', [owner])
    for (const table of ['checkouts', 'purchases', 'operations']) expect((await f.db.query('select * from tenaceiq_google_events.' + table)).rows).toEqual([])
    await f.db.exec('set role service_role')
    expect(await f.rpc('google_purchase_account', [other])).toMatchObject({ ownerId: other, testEnabled: true })
    expect(await f.rpc('account_erasure_catalog_ready')).toBe(true)
  } finally { await f.db.close() }
}, 30000)

it('cleans at most 25 expired retry operations while retaining the active lease and durable checkout', async () => {
  const f = await googleEventLedgerFixture()
  try {
    await f.checkout('league')
    await f.db.exec('reset role')
    await f.db.query(`insert into tenaceiq_google_events.operations(operation_id,owner_id,checkout_id,token_hash,fingerprint,lease_until,created_at)
      select gen_random_uuid(),$1,$2,$3,$4,clock_timestamp()-interval '1 minute',clock_timestamp()-interval '2 days' from generate_series(1,30)`,
      [owner, attempt, digest, 'b'.repeat(64)])
    await f.db.exec('set role service_role')
    expect(await f.rpc('google_event_claim', [owner, f.account.accountId, GOOGLE_PLAY_PRODUCTS[2].id, target, operation, digest, 'b'.repeat(64)])).toMatchObject({ ok: true })
    await f.db.exec('reset role')
    expect((await f.db.query("select count(*)::int n from tenaceiq_google_events.operations where lease_until<=clock_timestamp()")).rows).toEqual([{ n: 5 }])
    expect((await f.db.query("select count(*)::int n from tenaceiq_google_events.operations where lease_until>clock_timestamp()")).rows).toEqual([{ n: 1 }])
    expect((await f.db.query('select count(*)::int n from tenaceiq_google_events.checkouts')).rows).toEqual([{ n: 1 }])
  } finally { await f.db.close() }
}, 30000)
