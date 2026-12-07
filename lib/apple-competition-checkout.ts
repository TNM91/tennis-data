import type { AppleEnvironment } from './apple-purchase-contract'

/** Sandbox workspace IDs are additive: older installed clients require publicId to remain null. */
export function appleCompetitionCheckout(checkout: Record<string, unknown>, environment: AppleEnvironment) {
  if (environment !== 'Sandbox' || !checkout.publicId) return checkout
  return { ...checkout, publicId: null, privateId: checkout.publicId }
}
