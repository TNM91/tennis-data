import { Capacitor } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NativeGooglePlay } from './google-play-purchases'
import { createGoogleEventCheckout } from './google-event-checkout'
import type { ScenarioSend } from './captain-scenarios-data'
import { html } from './match-details'

export function mountCompetitionPublish(
  kind: 'league' | 'tournament', host: HTMLElement, client: SupabaseClient, owner: string, id: string, revision: string | null,
  active: () => boolean, send: ScenarioSend, _onOpen: (id: string) => void,
  setLocked: (locked: boolean, published: boolean, canStartAnother: boolean) => void,
) {
  if (!revision || Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('TiqGooglePurchases')) return
  void _onOpen
  let disposed = false
  let pendingRefresh = false
  const current = () => !disposed && active() && host.isConnected
  const service = createGoogleEventCheckout(kind, client, owner, id, revision, send, current)
  const label = kind === 'league' ? 'league season' : 'tournament'
  function render() {
    if (!current()) return
    const view = service.state(), state = view.checkout?.state
    setLocked(view.busy || state === 'pending', false, false)
    if (view.enabled === false) { host.replaceChildren(); return }
    const status = view.busy ? 'Checking Google Play…' : view.notice || (view.otherPurchase ? 'An earlier Google Play purchase is unfinished. Open its draft to finish it.' : {
      setup: `Update your ${label} dates before checkout.`,
      ready: `Try Google Play checkout. This ${label} stays private.`,
      pending: 'Waiting for Google Play to confirm this purchase.',
      paid: view.checkout?.settled ? `Test purchase verified. This ${label} stays private.` : 'Finalizing Google Play confirmation. Restore the purchase to continue.',
      refunded: `Google Play refunded this test purchase.`,
    }[state ?? 'ready'])
    host.innerHTML = `<section class="entry-receipts" aria-label="Google Play ${kind} checkout"><article>
      <strong>Test ${kind} checkout</strong><p role="status">${html(status)}</p>
      ${!view.busy && state === 'ready' && !view.stale && !view.otherPurchase && view.price ? `<button type="button" data-google-event-buy>Test checkout · ${html(view.price)}</button>` : ''}
      ${!view.busy ? `<button type="button" class="secondary" data-google-event-restore>${state === 'ready' ? 'Check purchases' : 'Restore purchase'}</button>` : ''}
    </article></section>`
    host.querySelector('[data-google-event-buy]')?.addEventListener('click', () => { void service.buy() })
    host.querySelector('[data-google-event-restore]')?.addEventListener('click', () => { void service.restore() })
  }
  const unsubscribe = service.subscribe(() => {
    render()
    if (!service.state().busy && pendingRefresh) { pendingRefresh = false; queueMicrotask(recover) }
  })
  const recover = () => { if (current()) { if (service.state().busy) pendingRefresh = true; else void service.restore() } }
  const resume = () => { if (document.visibilityState === 'visible') recover() }
  let listener: Awaited<ReturnType<typeof NativeGooglePlay.addListener>> | undefined
  void NativeGooglePlay.addListener('transactionsChanged', recover).then(value => { if (disposed) void value.remove(); else listener = value }).catch(() => {})
  window.addEventListener('online', recover)
  document.addEventListener('visibilitychange', resume)
  void service.load()
  return () => {
    disposed = true; unsubscribe(); service.dispose(); void listener?.remove()
    window.removeEventListener('online', recover)
    document.removeEventListener('visibilitychange', resume)
  }
}
