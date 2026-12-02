import { createHash, generateKeyPairSync } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { fulfillGoogleEvent, type GoogleEventClaim, type GoogleEventLease, type GoogleEventReceipt, type GoogleEventStore } from '../google-event-fulfillment'
import { googleEventSettlement, type GoogleSavedEventPermit } from '../google-event-settlement'
import { GOOGLE_PLAY_PRODUCTS } from '../google-play-products'
import { googleEventBinding, verifiedGooglePurchase, type GooglePurchaseExpectation } from '../google-play-verification'

const ownerId = '11111111-1111-4111-8111-111111111111'
const targetId = '22222222-2222-4222-8222-222222222222'
const operationId = '33333333-3333-4333-8333-333333333333'
const leaseId = '44444444-4444-4444-8444-444444444444'
const otherTargetId = '55555555-5555-4555-8555-555555555555'
const accountId = 'a'.repeat(64)
const token = 'synthetic-event-token/with?encoding=needed'
const tokenHash = createHash('sha256').update(token).digest('hex')
const key = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const config = { mode: 'test' as const, email: 'purchase-reader@tenaceiq-test.iam.gserviceaccount.com', key }
const context = { ownerId, accountId, config }

// A durable-store double exercises the delivery coordinator's failure paths.
// Real database ownership, uniqueness, erasure and publication tests are a
// separate gate before the adapter or checkout route may be enabled.
function setup(product = GOOGLE_PLAY_PRODUCTS[1] as typeof GOOGLE_PLAY_PRODUCTS[1] | typeof GOOGLE_PLAY_PRODUCTS[2]) {
  const profileId = googleEventBinding(ownerId, product.kind, targetId, operationId, 'synthetic-event-secret-'.repeat(3))
  const request = { targetId, operationId, productId: product.id, purchaseToken: token }
  let persisted: GoogleEventReceipt | null = null
  let remoteConsumed = false
  let refunded = false
  const calls: string[] = []
  const store = {
    claim: vi.fn(async (claim: GoogleEventClaim): Promise<GoogleEventLease> => {
      calls.push('claim')
      if (persisted && (persisted.targetId !== claim.targetId || persisted.ownerId !== claim.ownerId || persisted.productId !== claim.productId)) throw Error('already_bound')
      return { ...claim, profileId, environment: 'Test', lease: leaseId, delivered: persisted !== null }
    }),
    save: vi.fn(async ({ lease, evidence }: Parameters<GoogleEventStore['save']>[0]): Promise<GoogleEventReceipt> => {
      calls.push('save')
      persisted = { ...lease, delivered: true, active: evidence.active, consumed: persisted?.consumed === true || evidence.consumed, settled: false }
      return { ...persisted }
    }),
    settle: vi.fn(async ({ consumed }: Parameters<GoogleEventStore['settle']>[0]): Promise<GoogleEventReceipt> => {
      calls.push('settle')
      if (!persisted) throw Error('not_delivered')
      persisted = { ...persisted, consumed, settled: true }
      return { ...persisted }
    }),
    release: vi.fn(async () => { calls.push('release') }),
  } satisfies GoogleEventStore
  function resource() {
    return {
      regionCode: 'US', testPurchaseContext: { fopType: 'TEST' },
      obfuscatedExternalAccountId: accountId, obfuscatedExternalProfileId: profileId,
      acknowledgementState: remoteConsumed ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' : 'ACKNOWLEDGEMENT_STATE_PENDING',
      purchaseStateContext: { purchaseState: refunded ? 'CANCELLED' : 'PURCHASED' },
      purchaseCompletionTime: new Date(Date.now() - 1000).toISOString(),
      productLineItem: [{ productId: product.id, productOfferDetails: {
        purchaseOptionId: 'standard', quantity: 1, refundableQuantity: refunded ? 0 : 1,
        consumptionState: remoteConsumed ? 'CONSUMPTION_STATE_CONSUMED' : 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
      } }],
    }
  }
  const verify = vi.fn(async (expected: GooglePurchaseExpectation) => {
    calls.push('verify')
    return verifiedGooglePurchase(resource(), expected)
  })
  const consume = vi.fn(async (purchaseToken: string, permit: GoogleSavedEventPermit) => {
    calls.push('consume')
    expect(purchaseToken).toBe(token)
    expect(persisted?.active).toBe(true)
    expect(permit).toMatchObject({ ownerId, targetId, accountId, profileId, tokenHash, environment: 'Test', saved: true, active: true, lease: leaseId, productId: product.id })
    remoteConsumed = true
  })
  return {
    request, store, verify, consume, calls, resource, profileId,
    receipt: () => persisted,
    setConsumed: () => { remoteConsumed = true },
    refund: () => { refunded = true },
    run: () => fulfillGoogleEvent(context, request, store, { verify, consume }),
  }
}

describe('Android event delivery preparation', () => {
  it.each([GOOGLE_PLAY_PRODUCTS[1], GOOGLE_PLAY_PRODUCTS[2]])('saves %s publication before consuming and settles the same bound receipt', async product => {
    const f = setup(product)
    const result = await f.run()
    expect(result).toMatchObject({ ownerId, targetId, productId: product.id, accountId, profileId: f.profileId, tokenHash, environment: 'Test', active: true, consumed: true, delivered: true, settled: true })
    expect(f.calls).toEqual(['claim', 'verify', 'save', 'consume', 'settle', 'release'])
    expect(JSON.stringify(result)).not.toContain(token)
    expect(JSON.stringify(f.store.claim.mock.calls)).not.toContain(token)
    expect(JSON.stringify(f.store.save.mock.calls)).not.toContain(token)
    expect(f.consume).toHaveBeenCalledWith(token, expect.objectContaining({ saved: true, active: true, targetId, profileId: f.profileId, productId: product.id, tokenHash }))
    const replay = await f.run()
    expect(replay).toMatchObject({ active: true, consumed: true, settled: true })
    expect(f.consume).toHaveBeenCalledOnce()
  })

  it('recovers a remote success followed by a lost response without consuming twice', async () => {
    const f = setup()
    f.consume.mockImplementationOnce(async () => { f.setConsumed(); throw Error('lost_response') })
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(f.receipt()).toMatchObject({ active: true, delivered: true, settled: false })
    expect(f.store.settle).not.toHaveBeenCalled()
    expect(await f.run()).toMatchObject({ active: true, consumed: true, settled: true })
    expect(f.consume).toHaveBeenCalledOnce()
    expect(f.verify).toHaveBeenCalledTimes(2)
    expect(f.store.release).toHaveBeenCalledTimes(2)
  })

  it('recovers a database interruption after consumption with a fresh canonical read', async () => {
    const f = setup()
    f.store.settle.mockRejectedValueOnce(Error('database_interrupted'))
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(await f.run()).toMatchObject({ active: true, consumed: true, settled: true })
    expect(f.consume).toHaveBeenCalledOnce()
    expect(f.verify).toHaveBeenCalledTimes(2)
  })

  it('never consumes if durable delivery fails', async () => {
    const f = setup()
    f.store.save.mockRejectedValueOnce(Error('database_unavailable'))
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(f.consume).not.toHaveBeenCalled()
    expect(f.store.settle).not.toHaveBeenCalled()
    expect(f.store.release).toHaveBeenCalledOnce()
    expect(await f.run()).toMatchObject({ active: true, consumed: true, settled: true })
  })

  it('rechecks a refund instead of trusting an older successful receipt', async () => {
    const f = setup()
    await f.run()
    f.refund()
    expect(await f.run()).toMatchObject({ active: false, consumed: true, settled: true })
    expect(f.receipt()?.active).toBe(false)
    expect(f.consume).toHaveBeenCalledOnce()
  })

  it('records a canceled purchase without consuming or claiming paid access', async () => {
    const f = setup()
    f.refund()
    expect(await f.run()).toMatchObject({ active: false, consumed: false, settled: true })
    expect(f.consume).not.toHaveBeenCalled()
  })

  it('does not recreate a missing grant from an already consumed token', async () => {
    const f = setup()
    f.setConsumed()
    await expect(f.run()).rejects.toThrow('google_event_delivery_missing')
    expect(f.store.save).not.toHaveBeenCalled()
    expect(f.consume).not.toHaveBeenCalled()
    expect(f.store.release).toHaveBeenCalledOnce()
  })

  it('preserves a pending purchase without saving, consuming or exposing provider errors', async () => {
    const f = setup()
    f.verify.mockImplementationOnce(async expected => verifiedGooglePurchase({ ...f.resource(), purchaseStateContext: { purchaseState: 'PENDING' } }, expected))
    await expect(f.run()).rejects.toThrow('google_purchase_pending')
    f.verify.mockRejectedValueOnce(Error('private provider error ' + token))
    await expect(f.run()).rejects.toThrow(/^google_event_unavailable$/)
    expect(f.store.save).not.toHaveBeenCalled()
    expect(f.consume).not.toHaveBeenCalled()
  })

  it.each(['ownerId', 'accountId', 'targetId', 'productId', 'tokenHash', 'environment', 'profileId', 'lease'] as const)('rejects an invalid stored %s before consulting Google', async field => {
    const f = setup()
    const original = f.store.claim.getMockImplementation()!
    f.store.claim.mockImplementationOnce(async claim => ({ ...await original(claim), [field]: 'invalid' }))
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(f.verify).not.toHaveBeenCalled()
    expect(f.consume).not.toHaveBeenCalled()
  })

  it.each([{ accountId: 'b'.repeat(64) }, { profileId: 'b'.repeat(64) }, { environment: 'Production' }, { tokenHash: 'b'.repeat(64) }, { kind: 'pro' }])('rejects mismatched canonical evidence %s before delivery', async patch => {
    const f = setup()
    f.verify.mockImplementationOnce(async expected => ({ ...verifiedGooglePurchase(f.resource(), expected), ...patch }) as ReturnType<typeof verifiedGooglePurchase>)
    await expect(f.run()).rejects.toThrow('google_account_mismatch')
    expect(f.store.save).not.toHaveBeenCalled()
    expect(f.consume).not.toHaveBeenCalled()
    expect(f.store.release).toHaveBeenCalledOnce()
  })

  it('does not consume a receipt for a different event or let an old receipt undo a refund', async () => {
    const f = setup()
    const original = f.store.save.getMockImplementation()!
    f.store.save.mockImplementationOnce(async value => ({ ...await original(value), targetId: otherTargetId }))
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(f.consume).not.toHaveBeenCalled()
    f.refund()
    f.store.save.mockImplementationOnce(async value => ({ ...await original(value), active: true }))
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    expect(f.consume).not.toHaveBeenCalled()
  })

  it('refuses a second target for the same delivered token', async () => {
    const f = setup()
    await f.run()
    await expect(fulfillGoogleEvent(context, { ...f.request, targetId: otherTargetId }, f.store, { verify: f.verify, consume: f.consume })).rejects.toThrow('google_event_unavailable')
    expect(f.consume).toHaveBeenCalledOnce()
    expect(f.verify).toHaveBeenCalledOnce()
  })

  it('does not report success before settlement is persisted and preserves success if lease cleanup fails', async () => {
    const f = setup()
    const original = f.store.settle.getMockImplementation()!
    f.store.settle.mockImplementationOnce(async value => ({ ...await original(value), settled: false }))
    await expect(f.run()).rejects.toThrow('google_event_unavailable')
    f.store.release.mockRejectedValueOnce(Error('release_unavailable'))
    expect(await f.run()).toMatchObject({ active: true, consumed: true, settled: true })
    expect(f.consume).toHaveBeenCalledOnce()
  })

  it('keeps production and Pro out of the unfinished event path', async () => {
    const f = setup()
    await expect(fulfillGoogleEvent({ ...context, config: { ...config, mode: 'production' } }, f.request, f.store, { verify: f.verify, consume: f.consume })).rejects.toThrow('google_event_unavailable')
    await expect(fulfillGoogleEvent(context, { ...f.request, productId: GOOGLE_PLAY_PRODUCTS[0].id }, f.store, { verify: f.verify, consume: f.consume })).rejects.toThrow('google_event_unavailable')
    expect(f.store.claim).not.toHaveBeenCalled()
    expect(f.consume).not.toHaveBeenCalled()
  })
})

describe('Google event consumption boundary', () => {
  const permit: GoogleSavedEventPermit = {
    saved: true, active: true, environment: 'Test', ownerId, targetId, productId: GOOGLE_PLAY_PRODUCTS[1].id,
    accountId, profileId: 'b'.repeat(64), tokenHash, lease: leaseId,
  }
  const transport = () => vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.cache).toBe('no-store')
    return String(input).includes('oauth2')
      ? Response.json({ access_token: 'synthetic-access-token-1234', token_type: 'Bearer', expires_in: 3600 })
      : new Response(null, { status: 204 })
  })

  it.each([GOOGLE_PLAY_PRODUCTS[1], GOOGLE_PLAY_PRODUCTS[2]])('consumes only the saved %s with an empty request body and a pinned encoded URL', async product => {
    const send = transport()
    await googleEventSettlement(config, send).consume(token, { ...permit, productId: product.id })
    expect(send).toHaveBeenCalledTimes(2)
    const [url, init] = send.mock.calls[1]
    expect(url).toBe(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.tenaceiq.app/purchases/products/${product.id}/tokens/${encodeURIComponent(token)}:consume`)
    expect(init).toMatchObject({ method: 'POST', cache: 'no-store', redirect: 'error' })
    expect(init?.body).toBeUndefined()
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it.each([{ saved: false }, { active: false }, { environment: 'Production' }, { tokenHash: 'c'.repeat(64) }, { profileId: null }, { targetId: 'invalid' }, { lease: 'invalid' }, { productId: GOOGLE_PLAY_PRODUCTS[0].id }])('rejects invalid permits %s without any network calls', async patch => {
    const send = transport()
    await expect(googleEventSettlement(config, send).consume(token, { ...permit, ...patch } as GoogleSavedEventPermit)).rejects.toThrow('google_event_settlement_unavailable')
    expect(send).not.toHaveBeenCalled()
  })

  it('does not treat a provider failure or unexpected success status as consumed, and redacts its body', async () => {
    for (const status of [201, 400, 403, 409, 500]) {
      const send = transport()
      send.mockImplementationOnce(async () => Response.json({ access_token: 'synthetic-access-token-1234', token_type: 'Bearer', expires_in: 3600 }))
      send.mockImplementationOnce(async () => new Response('private provider body ' + token, { status }))
      await expect(googleEventSettlement(config, send).consume(token, permit)).rejects.toThrow(/^google_event_settlement_unavailable$/)
      expect(send).toHaveBeenCalledTimes(2)
    }
    const send = transport()
    await expect(googleEventSettlement({ ...config, mode: 'production' }, send).consume(token, permit)).rejects.toThrow('google_event_settlement_unavailable')
    expect(send).not.toHaveBeenCalled()
  })
})
