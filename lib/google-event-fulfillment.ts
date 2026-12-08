import 'server-only'
import { createHash } from 'node:crypto'
import { appleUuid } from './apple-purchase-contract'
import { googleBinding, googlePlayProduct, googlePurchaseToken } from './google-play-products'
import { googlePurchaseReader, type GooglePlayConfiguration } from './google-play-server'
import { googleEventSettlement, type GoogleSavedEventPermit } from './google-event-settlement'
import type { GooglePurchaseExpectation, VerifiedGooglePurchase } from './google-play-verification'
import {googleLifecycleConfiguration,rememberGooglePurchase} from './google-purchase-tokens'
import { googleEventWorkspace } from './google-event-workspace'

type EventIdentity = {
  ownerId: string
  targetId: string
  productId: string
  accountId: string
  profileId: string
  tokenHash: string
  environment: 'Test'|'Production'
}
export type GoogleEventLease = EventIdentity & { lease: string; delivered: boolean }
export type GoogleEventReceipt = EventIdentity & {
  delivered: true
  active: boolean
  consumed: boolean
  settled: boolean
  publicId?:string|null
  privateId?:string|null
}
export type GoogleEventClaim = {
  ownerId: string
  accountId: string
  targetId: string
  productId: string
  operationId: string
  tokenHash: string
  fingerprint: string
}

// A server-only durable adapter must enforce ownership, draft eligibility,
// event/attempt binding, token uniqueness, account deletion and the live lease
// in the same transaction that saves or revokes publication. No client receipt
// can implement this contract. Raw purchase tokens are never passed to it.
export type GoogleEventStore = {
  claim: (input: GoogleEventClaim) => Promise<GoogleEventLease>
  save: (input: { claim: GoogleEventClaim; lease: GoogleEventLease; evidence: VerifiedGooglePurchase }) => Promise<GoogleEventReceipt>
  settle: (input: { claim: GoogleEventClaim; lease: GoogleEventLease; consumed: boolean }) => Promise<GoogleEventReceipt>
  release: (input: { claim: GoogleEventClaim; lease: GoogleEventLease }) => Promise<void>
}
type Delivery = {
  verify: (expected: GooglePurchaseExpectation) => Promise<VerifiedGooglePurchase>
  consume: (token: string, permit: GoogleSavedEventPermit) => Promise<void>
}
export type GoogleEventContext = { ownerId: string; accountId: string; config: GooglePlayConfiguration;environment?:'Test'|'Production';service?:import('@supabase/supabase-js').SupabaseClient }
export type GoogleEventRequest = { targetId: string; productId: string; operationId: string; purchaseToken: string }
export class GoogleEventStoreError extends Error {
  constructor(readonly status: 403 | 409 | 429 | 503) {
    super(status === 429 ? 'try_later' : 'google_event_unavailable')
  }
}

function sameIdentity(value: EventIdentity, expected: EventIdentity) {
  return value?.ownerId === expected.ownerId && value.targetId === expected.targetId &&
    value.productId === expected.productId && value.accountId === expected.accountId &&
    value.profileId === expected.profileId && value.tokenHash === expected.tokenHash && value.environment === expected.environment
}
function receiptMatches(value: GoogleEventReceipt, lease: GoogleEventLease, active: boolean) {
  const kind = googlePlayProduct(lease.productId)?.kind
  if (kind !== 'league' && kind !== 'tournament') return false
  googleEventWorkspace(value, lease.environment, kind)
  return sameIdentity(value, lease) && value.delivered === true && value.active === active &&
    typeof value.consumed === 'boolean' && typeof value.settled === 'boolean'
}

// Canonical environment and account bindings must match the durable checkout.
// Persist encrypted recovery before provider settlement or public delivery.
export async function fulfillGoogleEvent(
  context: GoogleEventContext, request: GoogleEventRequest, store: GoogleEventStore,
  delivery: Delivery = { verify: googlePurchaseReader(context.config).verify, consume: googleEventSettlement(context.config).consume },
): Promise<GoogleEventReceipt> {
  const product = googlePlayProduct(request?.productId)
  const environment=context.environment??(context.config.mode==='test'?'Test':'Production')
  if (context.config.mode==='production'&&!googleLifecycleConfiguration() || !appleUuid(context.ownerId) || !googleBinding(context.accountId) ||
      !product || product.type !== 'inapp' || !appleUuid(request.targetId) || !appleUuid(request.operationId) ||
      !googlePurchaseToken(request.purchaseToken)) throw Error('google_event_unavailable')

  const tokenHash = createHash('sha256').update(request.purchaseToken).digest('hex')
  const claim: GoogleEventClaim = {
    ownerId: context.ownerId, accountId: context.accountId, targetId: request.targetId,
    productId: product.id, operationId: request.operationId, tokenHash,
    fingerprint: createHash('sha256').update([context.ownerId, product.id, request.targetId, tokenHash].join(':')).digest('hex'),
  }
  let lease: GoogleEventLease | null = null
  try {
    const claimed = await store.claim(claim)
    if (!sameIdentity(claimed, { ...claim, profileId: claimed?.profileId, environment }) ||
        !googleBinding(claimed.profileId) || !appleUuid(claimed.lease) || typeof claimed.delivered !== 'boolean') {
      throw Error('google_event_unavailable')
    }
    lease = claimed
    const verified = await delivery.verify({
      productId: product.id, purchaseToken: request.purchaseToken, accountId: context.accountId,
      profileId: lease.profileId, allowTest: environment==='Test',
    })
    if (verified.productId !== product.id || verified.kind !== product.kind || verified.tokenHash !== tokenHash ||
        verified.accountId !== context.accountId || verified.profileId !== lease.profileId || verified.environment !== environment ||
        verified.subscriptionState !== null || verified.expiresAt !== null || verified.linkedTokenHash !== null ||
        typeof verified.active !== 'boolean' || typeof verified.consumed !== 'boolean' ||
        verified.consumed && !verified.acknowledged) throw Error('google_purchase_mismatch')
    // After remote consumption, only an already persisted delivery can recover.
    // A consumed token must never create a second grant or publish another event.
    if (verified.consumed && !lease.delivered) throw Error('google_event_delivery_missing')

    const saved = await store.save({ claim, lease, evidence: verified })
    if (!receiptMatches(saved, lease, verified.active) || verified.consumed && !saved.consumed ||
        saved.consumed && !verified.consumed && !lease.delivered) throw Error('google_event_unavailable')
    if(context.service)await rememberGooglePurchase(context.service,{...lease},request.purchaseToken,claim.operationId,lease.lease)
    else if(environment==='Production')throw Error('google_event_unavailable')
    let consumed = saved.consumed || verified.consumed
    if (saved.active && !consumed) {
      await delivery.consume(request.purchaseToken, { ...lease, saved: true, active: true })
      consumed = true
    }
    const settled = await store.settle({ claim, lease, consumed })
    if (!receiptMatches(settled, lease, verified.active) || settled.consumed !== consumed || !settled.settled) {
      throw Error('google_event_unavailable')
    }
    return settled
  } catch (error) {
    if (error instanceof GoogleEventStoreError) throw error
    if (error instanceof Error && ['google_purchase_mismatch', 'google_test_purchase'].includes(error.message)) {
      throw Error('google_account_mismatch')
    }
    if (error instanceof Error && ['google_purchase_pending', 'google_event_delivery_missing'].includes(error.message)) throw error
    throw Error('google_event_unavailable')
  } finally {
    if (lease) await store.release({ claim, lease }).catch(() => {})
  }
}
