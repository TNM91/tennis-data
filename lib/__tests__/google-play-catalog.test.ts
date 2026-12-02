import {generateKeyPairSync} from 'node:crypto'
import {describe, expect, it, vi} from 'vitest'
vi.mock('server-only', () => ({}))
import {GOOGLE_PLAY_PACKAGE, GOOGLE_PLAY_PRODUCTS, type GooglePlayProduct} from '../google-play-products'
import {checkGooglePlayCatalog, inspectGoogleCatalogProduct} from '../google-play-catalog'

function fixture(product: GooglePlayProduct): Record<string, unknown> {
  const price = {currencyCode: 'USD', units: String(Math.floor(product.amountCents / 100)), nanos: product.amountCents % 100 * 10_000_000}
  return product.type === 'subs'
    ? {packageName: GOOGLE_PLAY_PACKAGE, productId: product.id, basePlans: [{basePlanId: product.basePlanId, state: 'ACTIVE', autoRenewingBasePlanType: {billingPeriodDuration: 'P1M'}, regionalConfigs: [{regionCode: 'US', newSubscriberAvailability: true, price}]}]}
    : {packageName: GOOGLE_PLAY_PACKAGE, productId: product.id, purchaseOptions: [{purchaseOptionId: product.purchaseOptionId, state: 'ACTIVE', buyOption: {}, regionalPricingAndAvailabilityConfigs: [{regionCode: 'US', availability: 'AVAILABLE', price}]}]}
}
function plan(data: Record<string, unknown>) { return ((data.basePlans ?? data.purchaseOptions) as Record<string, unknown>[])[0] }
function regions(data: Record<string, unknown>) { const row = plan(data); return (row.regionalConfigs ?? row.regionalPricingAndAvailabilityConfigs) as Record<string, unknown>[] }
describe('approved U.S. Google Play catalog', () => {
  it.each(GOOGLE_PLAY_PRODUCTS)('accepts only the exact approved active configuration for $kind', product => {
    expect(inspectGoogleCatalogProduct(product, fixture(product))).toEqual({productId: product.id, ready: true, issues: []})
  })
  it.each(GOOGLE_PLAY_PRODUCTS)('blocks inactive, mismatched and ambiguous $kind products', product => {
    const data = fixture(product)
    plan(data).state = 'DRAFT'
    expect(inspectGoogleCatalogProduct(product, data).issues).toContain('plan_inactive')
    data.packageName = 'another.app'
    expect(inspectGoogleCatalogProduct(product, data).issues).toContain('product_mismatch')
    const duplicated = fixture(product), key = product.type === 'subs' ? 'basePlans' : 'purchaseOptions'
    ;(duplicated[key] as unknown[]).push(plan(duplicated))
    expect(inspectGoogleCatalogProduct(product, duplicated).issues).toContain('unsupported_plan')
  })
  it.each(GOOGLE_PLAY_PRODUCTS)('catches rounding, wrong currency, fractional cents and malformed money for $kind', product => {
    for (const price of [{currencyCode: 'USD', units: '0', nanos: 990_000_000}, {currencyCode: 'CAD', units: '5'}, {currencyCode: 'USD', units: '5', nanos: 1}, {currencyCode: 'USD', units: '5', nanos: 1_000_000_000}, {currencyCode: 'USD', units: '5', nanos: '0'}, {currencyCode: 'USD', units: '999999999999999999999'}]) {
      const data = fixture(product); regions(data)[0].price = price
      expect(inspectGoogleCatalogProduct(product, data).issues).toContain('price_mismatch')
    }
    if (product.kind !== 'pro') { const data = fixture(product); regions(data)[0].price = {currencyCode: 'USD', units: String(product.amountCents / 100 - 1), nanos: 990_000_000}; expect(inspectGoogleCatalogProduct(product, data).ready).toBe(false) }
  })
  it.each(GOOGLE_PLAY_PRODUCTS)('blocks foreign, duplicate, missing U.S. and future-region availability for $kind', product => {
    const data = fixture(product), foreign = {...regions(data)[0], regionCode: 'CA'}
    regions(data).push(foreign)
    expect(inspectGoogleCatalogProduct(product, data).issues).toContain('unexpected_region')
    regions(data)[1].regionCode = 'US'
    expect(inspectGoogleCatalogProduct(product, data).issues).toContain('unexpected_region')
    const missing = fixture(product); regions(missing)[0].regionCode = 'CA'
    expect(inspectGoogleCatalogProduct(product, missing).issues).toContain('us_unavailable')
    const future = fixture(product); plan(future)[product.type === 'subs' ? 'otherRegionsConfig' : 'newRegionsConfig'] = product.type === 'subs' ? {newSubscriberAvailability: true} : {availability: 'AVAILABLE'}
    expect(inspectGoogleCatalogProduct(product, future).issues).toContain('future_regions_enabled')
  })
  it('allows explicitly unavailable foreign regions but rejects rentals, multi-quantity and annual Pro plans', () => {
    for (const product of GOOGLE_PLAY_PRODUCTS) {
      const data = fixture(product); regions(data).push(product.type === 'subs' ? {regionCode: 'CA', newSubscriberAvailability: false} : {regionCode: 'CA', availability: 'NO_LONGER_AVAILABLE'})
      expect(inspectGoogleCatalogProduct(product, data).ready).toBe(true)
    }
    const pro = fixture(GOOGLE_PLAY_PRODUCTS[0]); plan(pro).autoRenewingBasePlanType = {billingPeriodDuration: 'P1Y'}
    expect(inspectGoogleCatalogProduct(GOOGLE_PLAY_PRODUCTS[0], pro).issues).toContain('unsupported_plan')
    for (const patch of [{rentOption: {}}, {buyOption: {multiQuantityEnabled: true}}, {buyOption: null}]) {
      const data = fixture(GOOGLE_PLAY_PRODUCTS[1]); Object.assign(plan(data), patch)
      expect(inspectGoogleCatalogProduct(GOOGLE_PLAY_PRODUCTS[1], data).issues).toContain('unsupported_plan')
    }
  })
  it.each([undefined, ''])('accepts Google\'s no-offer representation %s without changing draft activation checks', legacyCompatibleSubscriptionOfferId => {
    const product = GOOGLE_PLAY_PRODUCTS[0], data = fixture(product)
    plan(data).autoRenewingBasePlanType = {billingPeriodDuration: 'P1M', legacyCompatible: true, legacyCompatibleSubscriptionOfferId}
    expect(inspectGoogleCatalogProduct(product, data).ready).toBe(true)
    plan(data).state = 'DRAFT'
    expect(inspectGoogleCatalogProduct(product, data).issues).toEqual(['plan_inactive'])
  })
  it.each(['introductory-offer', null, false, 0])('rejects a real or malformed legacy offer %s', legacyCompatibleSubscriptionOfferId => {
    const product = GOOGLE_PLAY_PRODUCTS[0], data = fixture(product)
    plan(data).autoRenewingBasePlanType = {billingPeriodDuration: 'P1M', legacyCompatibleSubscriptionOfferId}
    expect(inspectGoogleCatalogProduct(product, data).issues).toContain('unsupported_plan')
  })
})

describe('bounded read-only catalog inspection', () => {
  const key = generateKeyPairSync('rsa', {modulusLength: 2048}).privateKey.export({type: 'pkcs8', format: 'pem'}).toString()
  const config = {email: 'play-billing@tenaceiq-test.iam.gserviceaccount.com', key, mode: 'test' as const}
  const auth = () => Response.json({access_token: 'synthetic-publisher-token-1234', token_type: 'Bearer', expires_in: 3600})
  it('requests one scoped token and exactly the three approved catalog resources without mutations', async () => {
    const send = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === 'https://oauth2.googleapis.com/token') return auth()
      const product = GOOGLE_PLAY_PRODUCTS.find(row => url.endsWith('/' + row.id))!
      return Response.json(fixture(product))
    })
    expect((await checkGooglePlayCatalog(config, send)).ready).toBe(true)
    expect(send).toHaveBeenCalledTimes(4)
    for (const [input, init] of send.mock.calls.slice(1) as unknown as [string, RequestInit][]) {
      expect(String(input)).toMatch(/^https:\/\/androidpublisher\.googleapis\.com\/androidpublisher\/v3\/applications\/com\.tenaceiq\.app\/(subscriptions|oneTimeProducts)\/com\.tenaceiq\.app\./)
      expect(init).toMatchObject({method: 'GET', cache: 'no-store', redirect: 'error'})
      expect(init.body).toBeUndefined()
    }
  })
  it('redacts authentication and provider failures, reports forbidden access, and refuses oversized JSON', async () => {
    const denied = await checkGooglePlayCatalog(config, async () => new Response('private provider details', {status: 403}))
    expect(denied.products.every(row => row.issues.includes('authentication_unavailable'))).toBe(true)
    const forbidden = await checkGooglePlayCatalog(config, async input => String(input).includes('oauth2') ? auth() : new Response('private order details', {status: 403}))
    expect(forbidden.products.every(row => row.issues.includes('catalog_forbidden'))).toBe(true)
    const oversized = await checkGooglePlayCatalog(config, async input => String(input).includes('oauth2') ? auth() : new Response('x'.repeat(65_537)))
    expect(oversized.products.every(row => row.issues.includes('catalog_unavailable'))).toBe(true)
    expect(JSON.stringify([denied, forbidden, oversized])).not.toMatch(/private|synthetic-publisher|BEGIN PRIVATE KEY/)
  })
})
