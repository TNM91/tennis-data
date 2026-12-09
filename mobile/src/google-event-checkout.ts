import type { SupabaseClient } from '@supabase/supabase-js'
import { appleUuid } from '../../lib/apple-purchase-contract'
import { googleBinding, googleTransaction, GOOGLE_PLAY_PRODUCTS, type GooglePlayTransaction } from '../../lib/google-play-products'
import { NativeGooglePlay, type GooglePlayStore } from './google-play-purchases'
import { getNativeAuthStorage } from '../../lib/native-auth-storage'
import type { SupportedStorage } from '@supabase/auth-js'
import type { ScenarioSend } from './captain-scenarios-data'
import { googleEventWorkspace } from '../../lib/google-event-workspace'

type Checkout = { state: 'ready' | 'setup' | 'pending' | 'paid' | 'refunded'; attemptId?: string; accountId?: string; profileId?: string; start?: boolean; settled?: boolean;publicId?:string|null;privateId?:string|null }
type Intent = { attemptId: string; cancelKey: string; phase: 'unstarted' | 'may_open' }
export type GoogleEventView = { enabled: boolean | null; busy: boolean; checkout: Checkout | null; price: string; notice: string; stale: boolean; otherPurchase: boolean;environment:'Test'|'Production'|null }
const errorCode = (error: unknown) => {
  const value = error as { code?: unknown; message?: unknown } | null
  return typeof value?.code === 'string' ? value.code : typeof value?.message === 'string' ? value.message : 'google_unavailable'
}
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('google_unavailable')
  return value as Record<string, unknown>
}
const hash = async (token: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))), byte => byte.toString(16).padStart(2, '0')).join('')

export function createGoogleEventCheckout(
  kind: 'league' | 'tournament', client: SupabaseClient, owner: string, targetId: string, revision: string,
  send: ScenarioSend, current: () => boolean,
  options: { store?: GooglePlayStore; storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>; proofStorage?: SupportedStorage } = {},
) {
  const product = GOOGLE_PLAY_PRODUCTS.find(row => row.kind === kind)!
  const store = options.store ?? NativeGooglePlay
  const storage = options.storage ?? localStorage
  const proofStorage = options.proofStorage ?? getNativeAuthStorage()
  const endpoint = 'https://www.tenaceiq.com/api/mobile/google-events'
  let key = `google-event:Test:${owner}:${product.id}:${targetId}`
  let proofKey = `purchase-proof:${key}`
  let disposed = false, accountId: string | null = null
  let confirmationAction: 'purchase' | 'restore' | null = null
  let view: GoogleEventView = { enabled: null, busy: false, checkout: null, price: '', notice: '', stale: false, otherPurchase: false,environment:null }
  const observers = new Set<() => void>(), operations = new Map<string, string>()
  function update(patch: Partial<GoogleEventView>) {
    view = { ...view, ...patch }
    if (!disposed && current()) for (const observer of observers) { try { observer() } catch { /* Display updates never interrupt payment. */ } }
  }
  async function session() {
    if (disposed || !current()) throw Error('owner_changed')
    const result = await client.auth.getSession()
    if (disposed || !current() || result.error || result.data.session?.user.id !== owner) throw Error('owner_changed')
    return result.data.session
  }
  function savedIntent(): Intent | null {
    try {
      const saved = JSON.parse(storage.getItem(key) ?? 'null')
      return appleUuid(saved?.attemptId) && appleUuid(saved?.cancelKey) && ['unstarted', 'may_open'].includes(saved?.phase) ? saved : null
    } catch { return null }
  }
  function remember(intent: Intent | null) {
    if (intent) storage.setItem(key, JSON.stringify(intent))
    else storage.removeItem(key)
  }
  async function request(body?: Record<string, unknown>) {
    const auth = await session()
    const response = await send({
      url: body ? endpoint : endpoint + '?' + new URLSearchParams({ productId: product.id, targetId }),
      method: body ? 'POST' : 'GET', responseType: 'json', disableRedirects: true, webFetchExtra: { cache: 'no-store' },
      headers: { Authorization: 'Bearer ' + auth.access_token, 'Cache-Control': 'no-store', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { data: { ...body, productId: product.id, targetId } } : {}), connectTimeout: 12000, readTimeout: body?.action === 'reconcile' ? 55000 : 15000,
    })
    await session()
    const data = object(response.data)
    if (response.status !== 200 || data.ok !== true) throw Error(response.status === 409 && data.code === 'settings_changed' ? 'settings_changed' :
      ['google_account_mismatch', 'google_purchase_pending', 'google_event_delivery_missing', 'try_later'].includes(String(data.code)) ? String(data.code) : 'google_unavailable')
    if (data.googleEvents !== 1 || data.ownerId !== owner) throw Error('google_unavailable')
    if (data.enabled === false && !body) { update({ enabled: false, checkout: null }); return data }
    if (data.enabled !== true || data.productId !== product.id || data.targetId !== targetId || data.environment !== 'Test'&&data.environment!=='Production' || view.environment!==null&&data.environment!==view.environment || !googleBinding(data.accountId) || accountId !== null && data.accountId !== accountId) throw Error('google_account_mismatch')
    accountId = data.accountId
    view={...view,environment:data.environment as 'Test'|'Production'}
    key=`google-event:${view.environment}:${owner}:${product.id}:${targetId}`;proofKey=`purchase-proof:${key}`
    if (body?.action !== 'reconcile') {
      const checkout = object(data.checkout)
      if (!['ready', 'setup', 'pending', 'paid', 'refunded'].includes(String(checkout.state)) ||
          ['pending', 'paid', 'refunded'].includes(String(checkout.state)) && (!appleUuid(checkout.attemptId) || checkout.accountId !== accountId || !googleBinding(checkout.profileId) || typeof checkout.start !== 'boolean' || typeof checkout.settled !== 'boolean')) throw Error('google_unavailable')
      const workspace = googleEventWorkspace(checkout, view.environment!, kind)
      if(workspace&&!['paid','refunded'].includes(String(checkout.state)))throw Error('google_unavailable')
      update({ enabled: true, checkout: checkout as Checkout })
    }
    return data
  }
  async function native<T>(action: () => Promise<T>) {
    await session()
    const value = await action()
    await session()
    return value
  }
  async function cancel(intent: Intent) {
    const result = await request({ action: 'cancel', attemptId: intent.attemptId, cancelKey: intent.cancelKey })
    const checkout = object(result.checkout)
    if (checkout.state === 'ready' || ['paid', 'refunded'].includes(String(checkout.state))) remember(null)
  }
  async function deliver(tx: GooglePlayTransaction) {
    const checkout = view.checkout
    if (!googleTransaction(tx) || tx.state !== 'purchased' || tx.productId !== product.id || tx.accountId !== accountId || tx.profileId !== checkout?.profileId) throw Error('google_account_mismatch')
    if (!proofStorage) throw Error('google_secure_storage_unavailable')
    // Consumables disappear from Google's device inventory after consumption.
    // Persist the token using OS-backed encryption before the server can consume.
    await proofStorage.setItem(proofKey, JSON.stringify({ owner, targetId, productId: product.id, transaction: tx }))
    const digest = await hash(tx.purchaseToken)
    await session()
    let operationId = operations.get(digest)
    if (!operationId) { operationId = crypto.randomUUID(); operations.set(digest, operationId) }
    const result = await request({ action: 'reconcile', operationId, purchaseToken: tx.purchaseToken })
    const receipt = object(result.receipt)
    if (receipt.ownerId !== owner || receipt.targetId !== targetId || receipt.productId !== product.id || receipt.accountId !== accountId || receipt.profileId !== tx.profileId || receipt.tokenHash !== digest || receipt.environment !== view.environment || receipt.delivered !== true || receipt.settled !== true || typeof receipt.active !== 'boolean' || typeof receipt.consumed !== 'boolean' || receipt.active && !receipt.consumed || receipt.active&&!googleEventWorkspace(receipt,view.environment!,kind)) throw Error('google_purchase_sync_pending')
    operations.delete(digest)
    await proofStorage.removeItem(proofKey)
    remember(null)
  }
  async function recover() {
    const pending = object(await native(() => store.pending()))
    if (!Array.isArray(pending.transactions) || pending.transactions.length > 50 || pending.transactions.some(tx => !googleTransaction(tx))) throw Error('google_unavailable')
    const seen = new Set<string>()
    let otherPurchase = false
    for (const tx of pending.transactions as GooglePlayTransaction[]) {
      if (seen.has(tx.purchaseToken)) throw Error('google_unavailable')
      seen.add(tx.purchaseToken)
    }
    for (const tx of pending.transactions as GooglePlayTransaction[]) {
      if (tx.productId !== product.id) continue
      if (tx.accountId !== accountId || tx.profileId !== view.checkout?.profileId) { otherPurchase = true; continue }
      if (tx.state === 'purchased') await deliver(tx)
    }
    update({ otherPurchase })
    await request()
  }
  async function price() {
    if (view.checkout?.state !== 'ready' || view.otherPurchase) return
    const result = object(await native(() => store.products({ productId: product.id })))
    if (result.available !== true || !Array.isArray(result.products) || result.products.length !== 1) throw Error('google_products_unavailable')
    const item = object(result.products[0])
    if (item.id !== product.id || item.type !== 'inapp' || item.currency !== 'USD' || item.micros !== product.amountCents * 10000 || typeof item.price !== 'string' || !item.price.trim() || item.price.length > 80) throw Error('google_products_unavailable')
    update({ price: item.price })
  }
  async function load() {
    await request()
    if (!view.enabled) return
    const intent = savedIntent()
    if (intent?.phase === 'unstarted') await cancel(intent)
    if (proofStorage) {
      const raw = await proofStorage.getItem(proofKey)
      await session()
      if (raw !== null) {
        if (raw.length > 7000) throw Error('google_purchase_sync_pending')
        const proof = object(JSON.parse(raw))
        if (proof.owner !== owner || proof.targetId !== targetId || proof.productId !== product.id) throw Error('google_account_mismatch')
        if (proof.transaction !== null) {
          if (!googleTransaction(proof.transaction)) throw Error('google_purchase_sync_pending')
          await deliver(proof.transaction)
          await request()
        } else if (view.checkout?.settled) await proofStorage.removeItem(proofKey)
      }
    }
    await recover()
    await price()
  }
  async function buy() {
    await load()
    if (!view.enabled || view.stale || view.checkout?.state !== 'ready' || view.otherPurchase || !view.price) return
    const intent: Intent = { attemptId: crypto.randomUUID(), cancelKey: crypto.randomUUID(), phase: 'unstarted' }
    remember(intent)
    try {
      await request({ action: 'prepare', expected: revision, attemptId: intent.attemptId, cancelKey: intent.cancelKey })
    } catch (error) {
      if (errorCode(error) === 'settings_changed') remember(null)
      else if (!disposed && current()) await cancel(intent)
      throw error
    }
    const checkout = view.checkout
    if (checkout?.state !== 'pending' || checkout.start !== true || checkout.attemptId !== intent.attemptId || !checkout.profileId || accountId === null) return
    await session()
    try {
      if (!proofStorage) throw Error('google_secure_storage_unavailable')
      await proofStorage.setItem(proofKey, JSON.stringify({ owner, targetId, productId: product.id, transaction: null }))
      await session()
    } catch (error) {
      if (errorCode(error) !== 'owner_changed') await cancel(intent)
      throw error
    }
    // From this point a payment might exist. Never silently clear this attempt
    // after an uncertain SDK failure or create another invoice during recovery.
    remember({ ...intent, phase: 'may_open' })
    let result: unknown
    try { result = await native(() => store.purchase({ productId: product.id, accountId: accountId!, profileId: checkout.profileId! })) }
    catch (error) {
      if (['google_products_unavailable', 'google_invalid_product', 'google_existing_purchase'].includes(errorCode(error)) && !disposed && current()) await cancel(intent)
      throw error
    }
    const value = object(result)
    if (value.state === 'cancelled') { await cancel(intent); await proofStorage!.removeItem(proofKey); update({ notice: 'Purchase canceled.' }); return }
    if (value.state === 'pending') { await request(); return }
    if (!googleTransaction(value)) throw Error('google_purchase_sync_pending')
    await deliver(value)
    await request()
  }
  async function run(action: () => Promise<void>, confirmation?: 'purchase' | 'restore') {
    if (view.busy || disposed || !current()) return
    if (confirmation) confirmationAction = confirmation
    update({ busy: true, notice: '' })
    try {
      await action()
      const workspace = view.environment && view.checkout ? googleEventWorkspace(view.checkout, view.environment, kind) : null
      if (!view.stale && view.checkout?.state === 'paid' && view.checkout.settled && workspace && confirmationAction) {
        update({ notice: (confirmationAction === 'restore' ? 'Purchase restored. ' : 'Purchase confirmed. ') +
          (view.environment === 'Test' ? 'This test event stays private.' : 'Your event is ready.') })
      } else if (view.enabled === false || view.checkout?.state === 'ready' || view.checkout?.state === 'setup' || view.checkout?.state === 'refunded') confirmationAction = null
    } catch (error) {
      const code = errorCode(error)
      if (code === 'owner_changed') { confirmationAction = null; return }
      update({ stale: view.stale || code === 'settings_changed', notice:
        code === 'settings_changed' ? 'Your draft changed. Reopen it before continuing.' :
        code === 'try_later' ? 'Too many checks. Try again in 15 minutes.' :
        code === 'google_account_mismatch' ? 'Use the TenAceIQ account that started this purchase.' :
        code === 'google_secure_storage_unavailable' ? 'Secure purchase recovery is unavailable. Try again shortly.' :
        code === 'google_products_unavailable' ? 'Google Play pricing is unavailable. Try again shortly.' :
        view.checkout?.state === 'pending' || code === 'google_purchase_pending' ? 'Waiting for Google Play. Check the purchase again shortly.' :
        'Couldn’t check Google Play. Your purchase can be restored here.' })
    } finally { update({ busy: false }) }
  }
  return {
    state: () => ({ ...view }), load: () => run(load), buy: () => run(buy, 'purchase'), restore: () => run(load, 'restore'),
    subscribe(observer: () => void) { observers.add(observer); return () => observers.delete(observer) },
    dispose() { disposed = true; confirmationAction = null; operations.clear(); observers.clear() },
  }
}
