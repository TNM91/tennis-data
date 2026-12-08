import { appleUuid } from '@/lib/apple-purchase-contract'
import { accountResponse, readAccountJson } from '@/lib/mobile-account-auth'
import { googlePurchaseContext } from '@/lib/google-purchase-api'
import { googleContextEnvironment } from '@/lib/google-pro-fulfillment'
import { googleBinding, googlePlayProduct, googlePurchaseToken } from '@/lib/google-play-products'
import { fulfillGoogleEvent, GoogleEventStoreError } from '@/lib/google-event-fulfillment'
import { googleEventStore } from '@/lib/google-event-store'
import { googleEventWorkspace } from '@/lib/google-event-workspace'

export const runtime = 'nodejs'
export const maxDuration = 60
const unavailable = () => accountResponse({ ok: false, code: 'google_event_unavailable' }, 503)

async function handle(request: Request) {
  try {
    const loaded = await googlePurchaseContext(request)
    if ('response' in loaded) return loaded.response
    if (!loaded.context) return accountResponse({ ok: true, googleEvents: 1, ownerId: loaded.owner, enabled: false })
    const ctx = loaded.context
    // Ad-hoc events are independent of Pro. Do not use ctx.canPurchase here:
    // it only prevents starting a second Pro subscription.
    const body = request.method === 'POST' ? await readAccountJson(request, 6000) : null
    const params = new URL(request.url).searchParams
    if (request.method === 'POST' && (!body || params.size !== 0)) return accountResponse({ ok: false, code: 'invalid_request' }, 400)
    if (request.method === 'GET' && (params.size !== 2 || !params.has('productId') || !params.has('targetId'))) return accountResponse({ ok: false, code: 'invalid_request' }, 400)
    const product = googlePlayProduct(body ? body.productId : params.get('productId'))
    const targetId = body ? body.targetId : params.get('targetId')
    if (!product || product.type !== 'inapp' || !appleUuid(targetId)) return accountResponse({ ok: false, code: 'invalid_request' }, 400)
    const common = { googleEvents: 1, ownerId: ctx.owner, accountId: ctx.accountId, productId: product.id, targetId, environment: googleContextEnvironment(ctx) }
    if (body?.action === 'reconcile' && Object.keys(body).length === 5) {
      if (!appleUuid(body.operationId) || !googlePurchaseToken(body.purchaseToken)) return accountResponse({ ok: false, code: 'invalid_request' }, 400)
      const receipt = await fulfillGoogleEvent({ ownerId: ctx.owner, accountId: ctx.accountId, config: ctx.config,environment:common.environment,service:ctx.service }, {
        targetId, productId: product.id, operationId: body.operationId, purchaseToken: body.purchaseToken,
      }, googleEventStore(ctx.service))
      return accountResponse({ ...common, ok: true, enabled: true, receipt })
    }
    const action = body?.action ?? 'status'
    if (body && !(action === 'prepare' && Object.keys(body).length === 6 && appleUuid(body.expected) && appleUuid(body.attemptId) && appleUuid(body.cancelKey) ||
      action === 'cancel' && Object.keys(body).length === 5 && appleUuid(body.attemptId) && appleUuid(body.cancelKey))) return accountResponse({ ok: false, code: 'invalid_request' }, 400)
    const result = await ctx.service.rpc('google_event_checkout', {
      p_owner: ctx.owner, p_product: product.id, p_target: targetId, p_action: action,
      p_expected: body?.expected ?? null, p_attempt: body?.attemptId ?? null, p_cancel_key: body?.cancelKey ?? null,
    })
    if (result.error) return unavailable()
    const value = result.data
    if (value?.ok !== true) {
      const status = [400, 403, 409, 429].includes(value?.status) ? value.status : 503
      return accountResponse({ ok: false, code: value?.code === 'settings_changed' ? 'settings_changed' : 'google_event_unavailable' }, status)
    }
    if (!['ready', 'setup', 'pending', 'paid', 'refunded'].includes(value.state)) return unavailable()
    const workspace = googleEventWorkspace(value, common.environment, product.kind as 'league' | 'tournament')
    if (workspace && !['paid','refunded'].includes(value.state)) return unavailable()
    if (['pending', 'paid', 'refunded'].includes(value.state) && (value.ownerId !== ctx.owner || value.targetId !== targetId ||
      value.productId !== product.id || value.accountId !== ctx.accountId || value.environment !== common.environment ||
      !googleBinding(value.profileId) || !appleUuid(value.attemptId) || typeof value.start !== 'boolean' || typeof value.settled !== 'boolean')) return unavailable()
    return accountResponse({ ...common, ok: true, enabled: true, checkout: {
      state: value.state, ...(['pending', 'paid', 'refunded'].includes(value.state) ? {
        attemptId: value.attemptId, accountId: value.accountId, profileId: value.profileId, start: value.start, settled: value.settled,
        ...(common.environment==='Production'?{publicId:value.publicId??null}:{}),
        ...(common.environment==='Test'?{privateId:value.privateId??null}:{}),
      } : {}),
    } })
  } catch (error) {
    if (error instanceof GoogleEventStoreError) return accountResponse({ ok: false, code: error.message }, error.status, error.status === 429 ? { 'Retry-After': '900' } : {})
    if (error instanceof Error && ['google_account_mismatch', 'google_purchase_pending', 'google_event_delivery_missing'].includes(error.message)) return accountResponse({ ok: false, code: error.message }, 409)
    return unavailable()
  }
}
export const GET = handle
export const POST = handle
