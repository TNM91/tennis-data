import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { GoogleEventStoreError, type GoogleEventLease, type GoogleEventReceipt, type GoogleEventStore } from './google-event-fulfillment'
import { googleEventWorkspace } from './google-event-workspace'
import { googlePlayProduct } from './google-play-products'

function receipt(value: Record<string, unknown>): GoogleEventReceipt {
  const kind = googlePlayProduct(value.productId)?.kind
  if ((kind !== 'league' && kind !== 'tournament') || (value.environment !== 'Test' && value.environment !== 'Production')) throw new GoogleEventStoreError(503)
  googleEventWorkspace(value, value.environment, kind)
  // The coordinator validates every field before consuming or returning it.
  // Select the public proof fields rather than forwarding database internals.
  return {
    ownerId: value.ownerId as string, targetId: value.targetId as string, productId: value.productId as string,
    accountId: value.accountId as string, profileId: value.profileId as string, tokenHash: value.tokenHash as string,
    environment: value.environment as 'Test'|'Production', delivered: value.delivered as true, active: value.active as boolean,
    consumed: value.consumed as boolean, settled: value.settled as boolean,
    ...(value.environment==='Production'?{publicId:value.publicId as string|null}:{}),
    ...(value.environment==='Test'?{privateId:value.privateId as string|null}:{}),
  }
}
export function googleEventStore(service: SupabaseClient): GoogleEventStore {
  async function call(name: string, args: Record<string, unknown>) {
    const result = await service.rpc(name, args)
    if (result.error || !result.data || result.data.ok !== true) {
      const status = result.error ? 503 : result.data?.status
      throw new GoogleEventStoreError(status === 403 || status === 409 || status === 429 ? status : 503)
    }
    return result.data
  }
  return {
    async claim(input): Promise<GoogleEventLease> {
      const value = await call('google_event_claim', {
        p_owner: input.ownerId, p_account: input.accountId, p_product: input.productId, p_target: input.targetId,
        p_operation: input.operationId, p_token_hash: input.tokenHash, p_fingerprint: input.fingerprint,
      })
      return {
        ownerId: value.ownerId, targetId: value.targetId, productId: value.productId, accountId: value.accountId,
        profileId: value.profileId, tokenHash: value.tokenHash, environment: value.environment,
        lease: value.lease, delivered: value.delivered,
      }
    },
    async save({ claim, lease, evidence }) {
      const value = await call('google_event_save', {
        p_owner: claim.ownerId, p_operation: claim.operationId, p_lease: lease.lease, p_evidence: evidence,
      })
      if (!value.receipt || typeof value.receipt !== 'object' || Array.isArray(value.receipt)) throw new GoogleEventStoreError(503)
      return receipt(value.receipt)
    },
    async settle({ claim, lease, consumed }) {
      const value = await call('google_event_settle', {
        p_owner: claim.ownerId, p_operation: claim.operationId, p_lease: lease.lease, p_consumed: consumed,
      })
      if (!value.receipt || typeof value.receipt !== 'object' || Array.isArray(value.receipt)) throw new GoogleEventStoreError(503)
      return receipt(value.receipt)
    },
    async release({ claim, lease }) {
      const result = await service.rpc('google_event_release', { p_owner: claim.ownerId, p_operation: claim.operationId, p_lease: lease.lease })
      if (result.error) throw new GoogleEventStoreError(503)
    },
  }
}
