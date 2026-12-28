'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useAuth } from '@/app/components/auth-provider'
import type { AgeBand, AgeChoice } from '@/lib/family-contract'
import shared from '@/app/chats/player-chats.module.css'
import styles from './check.module.css'

const choices = { under13: 'Under 13', teen: '13–17', adult: '18 or older' } as const
const messages = {
  adult: 'Your age check is complete. Both people must be eligible for private coaching. Return to the app and refresh, or reopen your invitation.',
  teen: 'Your age check is complete. Private coaching is off. Ask your guardian about supervised practice.',
  under13: 'Private coaching is off. Please ask a parent or guardian to contact support for help with this account.',
  review: 'Your account needs a review. Contact support if you need help.',
}

// Reuse the app service. Reading status must never start or change screening.
async function check(owner: string, token: string, choice?: AgeChoice, signal?: AbortSignal): Promise<AgeBand> {
  const response = await fetch('/api/mobile/family', {
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    method: choice ? 'POST' : 'GET',
    body: choice ? JSON.stringify({ action: 'declare', band: choice }) : undefined,
    cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error()
  const data = await response.json()
  if (data?.ok !== true || data.owner !== owner || typeof data.band !== 'string' ||
    (data.band !== 'unknown' && !Object.hasOwn(messages, data.band)) ||
    (choice && data.band !== choice)) throw Error()
  return data.band
}

function Decision({ owner, token, email }: { owner: string, token: string, email: string }) {
  const [state, setState] = useState<AgeBand | 'loading' | 'saving' | 'failed'>('loading')
  const [selected, select] = useState<AgeChoice | null>(null)
  const [reviewing, review] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    check(owner, token, undefined, controller.signal).then(band => {
      if (!controller.signal.aborted) setState(band)
    }).catch(() => {
      if (!controller.signal.aborted) setState('failed')
    })
    return () => controller.abort()
  }, [owner, token])

  async function save() {
    if (!selected || !reviewing || state !== 'unknown') return
    setState('saving')
    try { setState(await check(owner, token, selected)) }
    catch { setState('failed') }
  }
  if (state === 'loading' || state === 'saving') return <p role="status">{state === 'loading' ? 'Checking your account…' : 'Saving your choice…'}</p>
  if (state === 'failed') return <>
    <p role="alert">We couldn’t confirm your settings. Check again before trying to save.</p>
    <button className={shared.secondary} onClick={() => location.reload()}>Check again</button>
  </>
  if (state !== 'unknown') return <p role="status">{messages[state]}</p>
  return <>
    <p className={styles.email}>{email}</p>
    {reviewing && selected ? <>
      <p role="status">Your selection is <strong>{choices[selected]}</strong>. This sets communication access across your devices. Changes after saving require help from support.</p>
      <div className={shared.actions}>
        <button className={shared.primary} onClick={save}>Save age range</button>
        <button className={shared.secondary} onClick={() => review(false)}>Go back</button>
      </div>
    </> : <>
      <fieldset className={styles.choices}>
        <legend>Which age range are you in?</legend>
        {(Object.keys(choices) as AgeChoice[]).map(key => <label key={key}>
          <input type="radio" name="age" checked={selected === key} onChange={() => select(key)} />
          {choices[key]}
        </label>)}
      </fieldset>
      <p>We use your range to set communication permissions. Your answer stays private.</p>
      <div className={shared.actions}>
        <button className={shared.primary} disabled={!selected} onClick={() => review(true)}>Continue</button>
        <Link className={shared.secondary} href="/login?switchAccount=1&next=%2Fage-check">Switch account</Link>
      </div>
    </>}
  </>
}

export default function AccountCheck() {
  const { authResolved, session, userId } = useAuth()
  if (!authResolved) return <p role="status">Checking sign-in…</p>
  if (!session?.access_token || !userId || userId !== session.user.id || !session.user.email) return <>
    <p>Use the same TenAceIQ account as on your phone.</p>
    <Link href="/login?next=%2Fage-check" prefetch={false} className={shared.primary}>Sign in</Link>
  </>
  return <Decision key={userId} owner={userId} token={session.access_token} email={session.user.email} />
}
