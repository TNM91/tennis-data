import { Capacitor } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NativeGooglePlay } from './google-play-purchases'
import { createGoogleEventCheckout } from './google-event-checkout'
import type { ScenarioSend } from './captain-scenarios-data'
import { html } from './match-details'

export function mountCompetitionPublish(
  kind: 'league' | 'tournament', host: HTMLElement, client: SupabaseClient, owner: string, id: string, revision: string | null,
  active: () => boolean, send: ScenarioSend, onOpen: (id: string) => void,
  setLocked: (locked: boolean, published: boolean, canStartAnother: boolean) => void,
) {
  if (!revision || Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('TiqGooglePurchases')) return
  let disposed = false
  let pendingRefresh = false
  const current = () => !disposed && active() && host.isConnected
  const service = createGoogleEventCheckout(kind, client, owner, id, revision, send, current)
  const label = kind === 'league' ? 'league season' : 'tournament'
  function render() {
    if (!current()) return
    const view = service.state(), state = view.checkout?.state
    const test=view.environment==='Test',published=state==='paid'&&view.checkout?.settled===true&&!!view.checkout.publicId
    setLocked(view.busy || state === 'pending'||published, published, published)
    if (view.enabled === false) { host.replaceChildren(); return }
    const status = view.busy ? 'Checking Google Play…' : view.notice || (view.otherPurchase ? 'An earlier Google Play purchase is unfinished. Open its draft to finish it.' : {
      setup: `Update your ${label} dates before checkout.`,
      ready: test?`Try Google Play checkout. This ${label} stays private.`:`Publish your ${label} and open registration.`,
      pending: 'Waiting for Google Play to confirm this purchase.',
      paid: view.checkout?.settled ? test?`Test purchase verified. This ${label} stays private.`:`Your ${label} is published.` : 'Finalizing Google Play confirmation. Restore the purchase to continue.',
      refunded: test?'Google Play refunded this test purchase.':`Google Play refunded this purchase. Your ${label} is no longer listed.`,
    }[state ?? 'ready'])
    host.innerHTML = `<section class="entry-receipts" aria-label="Google Play ${kind} checkout"><article>
      <strong>${test?'Test checkout':`Publish ${label}`}</strong><p role="status">${html(status)}</p>
      ${!view.busy && state === 'ready' && !view.stale && !view.otherPurchase && view.price ? `<button type="button" data-google-event-buy>${test?'Test checkout':'Publish'} · ${html(view.price)}</button>` : ''}
      ${published?`<button type="button" data-google-event-open>Open ${label}</button>`:''}
      ${!view.busy ? `<button type="button" class="secondary" data-google-event-restore>${state === 'ready' ? 'Check purchases' : 'Restore purchase'}</button>` : ''}
    </article></section>`
    host.querySelector('[data-google-event-buy]')?.addEventListener('click', () => { void service.buy() })
    host.querySelector('[data-google-event-restore]')?.addEventListener('click', () => { void service.restore() })
    host.querySelector('[data-google-event-open]')?.addEventListener('click',()=>{const id=service.state().checkout?.publicId;if(id)onOpen(id)})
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
