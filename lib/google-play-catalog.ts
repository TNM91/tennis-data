import 'server-only'
import {GOOGLE_PLAY_PACKAGE, GOOGLE_PLAY_PRODUCTS, type GooglePlayProduct} from './google-play-products'
import {googlePublisherAuthorization, type GooglePlayConfiguration} from './google-play-server'

export type GoogleCatalogIssue = 'catalog_unavailable' | 'catalog_forbidden' | 'authentication_unavailable' | 'product_mismatch' | 'unsupported_plan' | 'plan_inactive' | 'us_unavailable' | 'price_mismatch' | 'unexpected_region' | 'future_regions_enabled'
export type GoogleCatalogResult = {productId: string; ready: boolean; issues: GoogleCatalogIssue[]}
const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null

function approvedPrice(value: unknown, cents: number): boolean {
  const money = record(value)
  if (!money || money.currencyCode !== 'USD' || typeof money.units !== 'string' || !/^(0|[1-9]\d{0,8})$/.test(money.units)) return false
  const nanos = money.nanos ?? 0
  return typeof nanos === 'number' && Number.isInteger(nanos) && nanos >= 0 && nanos < 1_000_000_000 && BigInt(money.units) * BigInt(1_000_000_000) + BigInt(nanos) === BigInt(cents) * BigInt(10_000_000)
}

// This checks the catalog only. It cannot certify purchase delivery or notifications.
export function inspectGoogleCatalogProduct(product: GooglePlayProduct, value: unknown): GoogleCatalogResult {
  const issues = new Set<GoogleCatalogIssue>()
  const result = () => ({productId: product.id, ready: issues.size === 0, issues: [...issues]})
  const data = record(value)
  if (!data || data.packageName !== GOOGLE_PLAY_PACKAGE || data.productId !== product.id) {
    issues.add('product_mismatch')
    return result()
  }
  const subscription = product.type === 'subs'
  const plans = data[subscription ? 'basePlans' : 'purchaseOptions']
  if (!Array.isArray(plans) || plans.length !== 1) {
    issues.add('unsupported_plan')
    return result()
  }
  const plan = record(plans[0])
  if (!plan || plan[subscription ? 'basePlanId' : 'purchaseOptionId'] !== (subscription ? product.basePlanId : product.purchaseOptionId)) {
    issues.add('unsupported_plan')
    return result()
  }
  if (plan.state !== 'ACTIVE') issues.add('plan_inactive')
  if (subscription) {
    const renewing = record(plan.autoRenewingBasePlanType)
    // Google returns an empty string when no legacy-compatible offer exists.
    const noLegacyOffer = renewing?.legacyCompatibleSubscriptionOfferId === undefined || renewing.legacyCompatibleSubscriptionOfferId === ''
    if (!renewing || renewing.billingPeriodDuration !== 'P1M' || !noLegacyOffer || plan.prepaidBasePlanType !== undefined || plan.installmentsBasePlanType !== undefined || plan.transitionTargetConfig !== undefined) issues.add('unsupported_plan')
  } else {
    const buy = record(plan.buyOption)
    if (!buy || buy.multiQuantityEnabled !== undefined && buy.multiQuantityEnabled !== false || plan.rentOption !== undefined) issues.add('unsupported_plan')
  }
  const future = plan[subscription ? 'otherRegionsConfig' : 'newRegionsConfig']
  if (future !== undefined) {
    const config = record(future)
    const disabled = config && (subscription ? config.newSubscriberAvailability === undefined || config.newSubscriberAvailability === false : config.availability === 'NO_LONGER_AVAILABLE')
    if (!disabled) issues.add('future_regions_enabled')
  }
  const regions = plan[subscription ? 'regionalConfigs' : 'regionalPricingAndAvailabilityConfigs']
  if (!Array.isArray(regions) || regions.length === 0 || regions.length > 250) {
    issues.add('us_unavailable')
    return result()
  }
  const seen = new Set<string>()
  let us: Record<string, unknown> | null = null
  for (const entry of regions) {
    const region = record(entry)
    if (!region || typeof region.regionCode !== 'string' || !/^[A-Z]{2}$/.test(region.regionCode) || seen.has(region.regionCode)) {
      issues.add('unexpected_region')
      continue
    }
    seen.add(region.regionCode)
    const available = subscription ? region.newSubscriberAvailability === true : region.availability === 'AVAILABLE'
    const disabled = subscription ? region.newSubscriberAvailability === undefined || region.newSubscriberAvailability === false : region.availability === 'NO_LONGER_AVAILABLE'
    if (!available && !disabled || region.regionCode !== 'US' && !disabled) issues.add('unexpected_region')
    if (region.regionCode === 'US') {
      us = region
      if (!available) issues.add('us_unavailable')
    }
  }
  if (!us) issues.add('us_unavailable')
  else if (!approvedPrice(us.price, product.amountCents)) issues.add('price_mismatch')
  return result()
}

async function catalogJson(response: Response): Promise<unknown> {
  if (!response.body) throw Error('catalog_unavailable')
  const reader = response.body.getReader(), decoder = new TextDecoder()
  let bytes = 0, text = ''
  try {
    for (;;) {
      const next = await reader.read()
      if (next.done) break
      bytes += next.value.byteLength
      if (bytes > 65_536) { await reader.cancel(); throw Error('catalog_unavailable') }
      text += decoder.decode(next.value, {stream: true})
    }
    return JSON.parse(text + decoder.decode())
  } finally { reader.releaseLock() }
}

// One short-lived authorization, then three bounded, read-only requests. No retries,
// edits, activation, customer receipts, acknowledgement or consumption are possible.
export async function checkGooglePlayCatalog(config: GooglePlayConfiguration, send: typeof fetch = fetch): Promise<{ready: boolean; products: GoogleCatalogResult[]}> {
  let authorization: string
  try { authorization = await googlePublisherAuthorization(config, send) }
  catch { return {ready: false, products: GOOGLE_PLAY_PRODUCTS.map(product => ({productId: product.id, ready: false, issues: ['authentication_unavailable']}))} }
  const products = await Promise.all(GOOGLE_PLAY_PRODUCTS.map(async (product): Promise<GoogleCatalogResult> => {
    try {
      const resource = product.type === 'subs' ? 'subscriptions' : 'oneTimeProducts'
      const response = await send(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${GOOGLE_PLAY_PACKAGE}/${resource}/${product.id}`, {method: 'GET', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000), headers: {Authorization: authorization}})
      if (response.status !== 200) {
        await response.body?.cancel()
        return {productId: product.id, ready: false, issues: [response.status === 401 || response.status === 403 ? 'catalog_forbidden' : 'catalog_unavailable']}
      }
      return inspectGoogleCatalogProduct(product, await catalogJson(response))
    } catch { return {productId: product.id, ready: false, issues: ['catalog_unavailable']} }
  }))
  return {ready: products.every(product => product.ready), products}
}
