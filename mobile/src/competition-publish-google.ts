import { Capacitor } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NativeGooglePlay } from './google-play-purchases'
import { createGoogleEventCheckout } from './google-event-checkout'
import type { ScenarioSend } from './captain-scenarios-data'
import { html } from './match-details'
import { googleEventWorkspace } from '../../lib/google-event-workspace'

export function mountCompetitionPublish(
  kind: 'league' | 'tournament', host: HTMLElement, client: SupabaseClient, owner: string, id: string, revision: string | null,
  active: () => boolean, send: ScenarioSend, onOpen: (id: string,privateTest?:true) => void,
  setLocked: (locked: boolean, published: boolean, canStartAnother: boolean,privateTest?:true) => void,
) {
  if (!revision || Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('TiqGooglePurchases')) return
  let disposed = false
  let pendingRefresh = false
  let opening = false
  const current = () => !disposed && active() && host.isConnected
  const service = createGoogleEventCheckout(kind, client, owner, id, revision, send, current)
  const label = kind === 'league' ? 'league season' : 'tournament'
  function render() {
    if (!current()) return
    const view = service.state(), state = view.checkout?.state
    const test=view.environment==='Test',workspace=view.environment&&view.checkout?googleEventWorkspace(view.checkout,view.environment,kind):null
    const published=state==='paid'&&view.checkout?.settled===true&&!!workspace
    const completed=(state==='paid'&&view.checkout?.settled===true)||state==='refunded'
    setLocked(view.busy || state === 'pending'||completed, published, completed,test?true:undefined)
    if (view.enabled === false) { host.replaceChildren(); return }
    const status = view.busy ? 'Checking Google Play…' : view.notice || (view.otherPurchase ? 'An earlier Google Play purchase is unfinished. Open its draft to finish it.' : {
      setup: `Update your ${label} dates before checkout.`,
      ready: test?`Try Google Play checkout. This ${label} stays private.`:`Publish your ${label} and open registration.`,
      pending: 'Waiting for Google Play to confirm this purchase.',
      paid: view.checkout?.settled ? workspace
        ? test ? `Your private test ${label} is ready.` : `Your ${label} is published.`
        : `${test ? 'Test purchase' : 'Purchase'} verified. Restore purchase to finish opening your ${label}.`
        : 'Finalizing Google Play confirmation. Restore the purchase to continue.',
      refunded: test?'Google Play refunded this test purchase.':`Google Play refunded this purchase. Your ${label} is no longer listed.`,
    }[state ?? 'ready'])
    host.innerHTML = `<section class="entry-receipts" aria-label="Google Play ${kind} checkout"><article>
      <strong>${test?'Test checkout':`Publish ${label}`}</strong><p role="status">${html(status)}</p>
      ${!view.busy && state === 'ready' && !view.stale && !view.otherPurchase && view.price ? `<button type="button" data-google-event-buy>${test?'Test checkout':'Publish'} · ${html(view.price)}</button>` : ''}
      ${published?`<button type="button" data-google-event-open>Open ${test?'test ':''}${label}</button>`:''}
      ${!view.busy ? `<button type="button" class="secondary" data-google-event-restore>${state === 'ready' ? 'Check purchases' : 'Restore purchase'}</button>` : ''}
    </article></section>`
    host.querySelector('[data-google-event-buy]')?.addEventListener('click', () => { void service.buy() })
    host.querySelector('[data-google-event-restore]')?.addEventListener('click', () => { void service.restore() })
    host.querySelector('[data-google-event-open]')?.addEventListener('click',()=>{void openWorkspace()})
  }
  async function openWorkspace(){
    if(opening||!current())return
    opening=true
    try{
      const session=await client.auth.getSession(),latest=service.state()
      if(!current()||session.error||session.data.session?.user.id!==owner||latest.busy||latest.checkout?.state!=='paid'||!latest.checkout.settled||!latest.environment)return
      const id=googleEventWorkspace(latest.checkout,latest.environment,kind)
      if(id)onOpen(id,latest.environment==='Test'?true:undefined)
    }catch{/* Account changes or unavailable sessions never open a workspace. */}
    finally{opening=false}
  }
  const unsubscribe = service.subscribe(() => {
    render()
    if (!service.state().busy && pendingRefresh) { pendingRefresh = false; queueMicrotask(recover) }
  })
  const recover = () => { if (current()) { if (service.state().busy) pendingRefresh = true; else void service.load() } }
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
