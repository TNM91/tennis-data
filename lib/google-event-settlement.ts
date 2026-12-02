import 'server-only'
import { createHash } from 'node:crypto'
import { appleUuid } from './apple-purchase-contract'
import { GOOGLE_PLAY_PACKAGE, googleBinding, googlePlayProduct, googlePurchaseToken } from './google-play-products'
import { googlePublisherAuthorization, type GooglePlayConfiguration } from './google-play-server'

export type GoogleSavedEventPermit = {
  saved: true
  active: true
  environment: 'Test'|'Production'
  ownerId: string
  targetId: string
  productId: string
  accountId: string
  profileId: string
  tokenHash: string
  lease: string
}

// Event purchases are consumable: one purchase publishes one event. Consuming
// also acknowledges delivery and permits a later purchase for a different event.
// The coordinator persists owned delivery and encrypted recovery first.
// This module is never called by iOS.
export function googleEventSettlement(config: GooglePlayConfiguration, send: typeof fetch = fetch) {
  return {
    async consume(token: string, permit: GoogleSavedEventPermit) {
      const product = googlePlayProduct(permit?.productId)
      if (!googlePurchaseToken(token) || !product || product.type !== 'inapp' ||
          permit.saved !== true || permit.active !== true || !['Test','Production'].includes(permit.environment) || config.mode==='test'&&permit.environment!=='Test' ||
          !appleUuid(permit.ownerId) || !appleUuid(permit.targetId) || !appleUuid(permit.lease) ||
          !googleBinding(permit.accountId) || !googleBinding(permit.profileId) || !googleBinding(permit.tokenHash) ||
          createHash('sha256').update(token).digest('hex') !== permit.tokenHash) {
        throw Error('google_event_settlement_unavailable')
      }
      try {
        const authorization = await googlePublisherAuthorization(config, send)
        const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${GOOGLE_PLAY_PACKAGE}/purchases/products/${product.id}/tokens/${encodeURIComponent(token)}:consume`
        const response = await send(url, {
          method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
          headers: { Authorization: authorization },
        })
        if (response.status !== 200 && response.status !== 204) throw Error()
      } catch {
        // No provider body, token, authorization header, or key leaves this boundary.
        throw Error('google_event_settlement_unavailable')
      }
    },
  }
}
