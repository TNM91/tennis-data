'use client'

export const dynamic = 'force-dynamic'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import SiteShell from '@/app/components/site-shell'
import { useAuth } from '@/app/components/auth-provider'
import TiqFeatureIcon from '@/components/brand/TiqFeatureIcon'
import { buildProductAccessState } from '@/lib/access-model'
import { privateCoachingNotice } from '@/lib/native-coach-connection-contract'
import type { CoachStudentInvite } from '@/lib/coach-invites'

type InviteStudentPreview = {
  playerName: string | null
  levelLabel: string | null
}

type InvitePreview = Pick<CoachStudentInvite, 'status' | 'inviteEmail' | 'message'>

type InviteResponse = {
  ok?: boolean
  invite?: InvitePreview
  student?: InviteStudentPreview
  message?: string
}

const pageStyles = {
  shell: {
    minHeight: '100vh',
    background:
      'radial-gradient(circle at 8% 0%, rgba(155, 225, 29, 0.16), transparent 30%), linear-gradient(180deg, #071226 0%, #0b1728 52%, #050b16 100%)',
    color: '#f7fbff',
    padding: 'clamp(14px, 4vw, 42px)',
  },
  panel: {
    maxWidth: 1080,
    margin: '0 auto',
    border: '1px solid rgba(155, 225, 29, 0.18)',
    borderRadius: 24,
    overflow: 'hidden',
    background: 'rgba(7, 18, 38, 0.88)',
    boxShadow: '0 28px 90px rgba(0, 0, 0, 0.34)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 18,
    padding: '18px clamp(18px, 4vw, 34px)',
    background: 'rgba(5, 11, 22, 0.82)',
    color: '#fff',
    borderBottom: '1px solid rgba(255,255,255,0.08)',
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    fontWeight: 900,
    letterSpacing: '.08em',
    textTransform: 'uppercase',
  },
  body: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1.08fr) minmax(280px, .92fr)',
    gap: 0,
  },
  main: {
    padding: 'clamp(24px, 5vw, 50px)',
    minWidth: 0,
  },
  rail: {
    display: 'grid',
    alignContent: 'start',
    gap: 14,
    padding: 'clamp(20px, 4vw, 38px)',
    background: 'rgba(255,255,255,0.045)',
    borderLeft: '1px solid rgba(255,255,255,0.09)',
    minWidth: 0,
  },
  eyebrow: {
    color: '#9be11d',
    fontSize: 12,
    fontWeight: 900,
    letterSpacing: '.12em',
    textTransform: 'uppercase',
  },
  title: {
    margin: '12px 0 14px',
    color: '#ffffff',
    fontSize: 'clamp(32px, 6vw, 58px)',
    lineHeight: .96,
    fontWeight: 950,
    letterSpacing: 0,
    maxWidth: 720,
  },
  copy: {
    margin: 0,
    color: '#b8c8dc',
    fontSize: 16,
    lineHeight: 1.62,
    fontWeight: 720,
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 28,
  },
  primaryButton: {
    border: 0,
    borderRadius: 999,
    background: 'linear-gradient(180deg, #eaff9e 0%, #9be11d 100%)',
    color: '#071226',
    padding: '13px 18px',
    fontWeight: 950,
    boxShadow: '0 14px 26px rgba(121, 184, 47, 0.28)',
    cursor: 'pointer',
    textDecoration: 'none',
  },
  secondaryButton: {
    border: '1px solid rgba(255,255,255,0.16)',
    borderRadius: 999,
    background: 'rgba(255,255,255,0.06)',
    color: '#ffffff',
    padding: '12px 18px',
    fontWeight: 900,
    cursor: 'pointer',
    textDecoration: 'none',
  },
  card: {
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 18,
    background: 'rgba(5,11,22,0.38)',
    padding: 16,
    boxShadow: 'none',
    minWidth: 0,
  },
  stat: {
    display: 'grid',
    gap: 6,
    padding: '14px 0',
    borderBottom: '1px solid rgba(15, 37, 67, 0.1)',
  },
  label: {
    color: '#9be11d',
    fontSize: 11,
    fontWeight: 900,
    letterSpacing: '.12em',
    textTransform: 'uppercase',
  },
  value: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 900,
    overflowWrap: 'anywhere',
  },
  note: {
    marginTop: 16,
    borderRadius: 18,
    border: '1px solid rgba(155,225,29,0.2)',
    background: 'rgba(155,225,29,0.08)',
    color: '#dce8f9',
    padding: 18,
    fontSize: 14,
    lineHeight: 1.55,
  },
  nextStepCard: {
    display: 'grid',
    gap: 7,
    marginTop: 22,
    padding: 16,
    borderRadius: 18,
    border: '1px solid rgba(155,225,29,0.28)',
    background: 'rgba(155,225,29,0.09)',
    color: '#dce8f9',
    minWidth: 0,
  },
  nextStepTitle: {
    margin: 0,
    color: '#ffffff',
    fontSize: 20,
    lineHeight: 1.15,
    fontWeight: 950,
  },
  nextStepCopy: {
    margin: 0,
    color: '#b8c8dc',
    fontSize: 14,
    lineHeight: 1.5,
    fontWeight: 760,
    overflowWrap: 'anywhere',
  },
  pathGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))',
    gap: 10,
    marginTop: 22,
  },
  pathCard: {
    display: 'grid',
    gap: 8,
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 18,
    background: 'rgba(255,255,255,0.055)',
    padding: 14,
    color: '#b8c8dc',
    fontSize: 13,
    lineHeight: 1.45,
    fontWeight: 760,
    minWidth: 0,
  },
  pathLabel: {
    color: '#9be11d',
    fontSize: 11,
    fontWeight: 950,
    letterSpacing: '.1em',
    textTransform: 'uppercase',
  },
  setupCheckCard: {
    display: 'grid',
    gap: 10,
    marginTop: 18,
    padding: 16,
    borderRadius: 18,
    border: '1px solid rgba(255,255,255,0.12)',
    background: 'rgba(5,11,22,0.44)',
    minWidth: 0,
  },
  setupCheckGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))',
    gap: 10,
    minWidth: 0,
  },
  setupCheckItem: {
    display: 'grid',
    gap: 5,
    minWidth: 0,
  },
  setupCheckValue: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 1.35,
    fontWeight: 900,
    overflowWrap: 'anywhere',
  },
  finalAcceptCard: {
    display: 'grid',
    gap: 12,
    marginTop: 18,
    padding: 18,
    borderRadius: 20,
    border: '1px solid rgba(155,225,29,0.36)',
    background: 'linear-gradient(135deg, rgba(155,225,29,0.15), rgba(255,255,255,0.045))',
    minWidth: 0,
  },
  finalAcceptList: {
    display: 'grid',
    gap: 8,
    marginTop: 2,
  },
  finalAcceptItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    color: '#dce8f9',
    fontSize: 14,
    lineHeight: 1.4,
    fontWeight: 800,
    minWidth: 0,
  },
  finalAcceptBadge: {
    display: 'inline-grid',
    placeItems: 'center',
    width: 24,
    height: 24,
    borderRadius: 999,
    background: '#9be11d',
    color: '#071226',
    fontSize: 12,
    fontWeight: 950,
    flex: '0 0 auto',
  },
} satisfies Record<string, CSSProperties>

const invitePathSteps = [
  {
    label: 'Free',
    title: 'Accept the coach link',
    copy: 'Your coach can keep you on their student board and hand you useful printed or digital guide work.',
  },
  {
    label: 'Player',
    title: 'Activate connected follow-through',
    copy: 'Assignments, recaps, coach feedback, and progress history appear in My Lab.',
  },
  {
    label: 'Coach',
    title: 'Keep the loop moving',
    copy: 'Your coach can assign work, review evidence, and message you from Coach Hub.',
  },
] as const

const inviteTrustChecks = [
  'Accepting links this player account to this coach relationship.',
  'The coach can see coach-assigned work, synced proof, recaps, and review status for that relationship.',
  'Private local-only Level Up logs stay off the coach review queue until the player syncs or shares them.',
] as const

const inviteAcceptanceProofChecks = [
  'Invite page shows the expected coach relationship and invited player email.',
  'Accepted status appears after the player signs in and accepts.',
  'Coach Hub shows the linked player before any assigned proof is reviewed.',
] as const

function getSignedInAccountLabel(email: string, userId: string | null) {
  if (email) return email
  if (userId) return `Signed in account ${userId.slice(0, 8)}`
  return 'Not signed in'
}

function getInviteAccountMatch(inviteEmail: string, signedInEmail: string, signedIn: boolean) {
  if (!inviteEmail) return 'No email lock'
  if (signedInEmail && signedInEmail.trim().toLowerCase() === inviteEmail.trim().toLowerCase()) return 'Email matches invite'
  if (signedIn) return 'Signed-in email must match invite before accepting'
  return 'Sign in with invited email'
}

function getInviteStatusLabel(status: CoachStudentInvite['status'] | undefined) {
  if (status === 'accepted') return 'Accepted'
  if (status === 'revoked') return 'Revoked'
  if (status === 'expired') return 'Expired'
  if (status === 'pending') return 'Waiting on player'
  return 'Loading'
}

function getInviteStatusBlockMessage(status: CoachStudentInvite['status'] | undefined) {
  if (status === 'expired') return 'This setup link expired. Ask your coach to send a fresh setup link.'
  if (status === 'revoked') return 'This setup link is no longer active. Ask your coach to send a new setup link.'
  return ''
}

function getInviteNextStep({
  authResolved,
  loading,
  status,
  userId,
}: {
  authResolved: boolean
  loading: boolean
  status: CoachStudentInvite['status'] | undefined
  userId: string | null
}) {
  if (!authResolved || loading) {
    return {
      title: 'Checking your setup link',
      copy: 'TenAceIQ is loading the coach connection before you choose the account to use.',
    }
  }

  if (!userId) {
    return {
      title: 'Sign in or create your player account',
      copy: 'Use the email you want tied to your player profile. Your coach does not need your email before sending this setup link.',
    }
  }

  if (status === 'accepted') {
    return {
      title: 'Coach connection is active',
      copy: 'Open My Lab assignments next. If no work is waiting yet, use the request-first-assignment prompt so your coach knows what to send.',
    }
  }

  if (status === 'expired') {
    return {
      title: 'This setup link expired',
      copy: 'Ask your coach to text a fresh TenAceIQ setup link from Coach Hub.',
    }
  }

  if (status === 'revoked') {
    return {
      title: 'This setup link is no longer active',
      copy: 'Ask your coach to send a new setup link if they still want this player account connected.',
    }
  }

  return {
    title: 'Accept the coach connection',
    copy: 'Confirm the signed-in account below, then accept so Coach Hub can send assignments, recaps, and review notes to the right player profile.',
  }
}

export default function CoachInvitePage() {
  return (
    <SiteShell active="/coach">
      <CoachInviteContent />
    </SiteShell>
  )
}

function CoachInviteContent() {
  const params = useParams<{ token?: string | string[] }>()
  const token = useMemo(() => {
    const rawToken = params.token
    return Array.isArray(rawToken) ? rawToken[0] ?? '' : rawToken ?? ''
  }, [params.token])
  const { authResolved, session, userId } = useAuth()
  // Replacing the account or the link must discard the old preview immediately.
  const ready = authResolved && session?.user.id === userId && Boolean(session?.access_token)
  return <InviteReview key={JSON.stringify([token, ready ? userId : null, ready ? session?.user.email : null])} token={token} />
}

function InviteReview({token}: {token: string}) {
  const { authResolved, entitlements, role, session, userId } = useAuth()
  const bearer = authResolved && userId && session?.user.id === userId ? session.access_token : ''
  const access = useMemo(() => buildProductAccessState(userId ? role : 'public', entitlements), [entitlements, role, userId])
  const [invite, setInvite] = useState<InvitePreview | null>(null)
  const [student, setStudent] = useState<InviteStudentPreview | null>(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [accepting, setAccepting] = useState(false)

  const nextHref = `/coach/invite/${encodeURIComponent(token)}`
  const signupParams = new URLSearchParams({
    plan: 'player_plus',
    next: nextHref,
  })
  const playerHref = `/join?${signupParams.toString()}`
  const loginParams = new URLSearchParams({ next: nextHref })
  if (userId) loginParams.set('switchAccount', '1')
  const loginHref = `/login?${loginParams.toString()}`
  const signedInEmail = session?.user?.email ?? ''
  const invitedEmailLabel = invite?.inviteEmail || 'Open invite'
  const signedInAccountLabel = getSignedInAccountLabel(signedInEmail, userId)
  const inviteAccountMatch = getInviteAccountMatch(invite?.inviteEmail ?? '', signedInEmail, Boolean(userId))
  const inviteNotPending = Boolean(invite?.status && invite.status !== 'pending' && invite.status !== 'accepted')
  const inviteEmailMismatch = Boolean(
    invite?.inviteEmail &&
    userId &&
    signedInEmail.trim().toLowerCase() !== invite.inviteEmail.trim().toLowerCase(),
  )
  const acceptBlockedMessage = inviteNotPending
    ? getInviteStatusBlockMessage(invite?.status)
    : inviteEmailMismatch
      ? `This setup link is for ${invite?.inviteEmail}. Sign in with that email to accept the coach connection.`
      : ''
  const acceptButtonDisabled = accepting || Boolean(acceptBlockedMessage)
  const readyToAccept = authResolved && !loading && Boolean(userId) && invite?.status === 'pending' && !acceptBlockedMessage
  const inviteUnavailable = authResolved && Boolean(bearer) && !loading && !invite

  const loadInvite = useCallback(async (signal: AbortSignal) => {
    if (!bearer || !token) return
    setLoading(true)
    setMessage('')
    try {
      const response = await fetch(`/api/coach/invites/${encodeURIComponent(token)}`, {
        headers: { Authorization: `Bearer ${bearer}` }, signal, cache: 'no-store', referrerPolicy: 'no-referrer',
      })
      const json = (await response.json()) as InviteResponse
      if (signal.aborted) return
      if (!response.ok || !json.ok || !json.invite) {
        throw new Error(json.message || 'This coach invite could not be loaded.')
      }
      setInvite(json.invite)
      setStudent(json.student ?? null)
    } catch (error) {
      if (signal.aborted) return
      setInvite(null)
      setStudent(null)
      setMessage(error instanceof Error ? error.message : 'This coach invite could not be loaded.')
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }, [bearer, token])

  useEffect(() => {
    const controller = new AbortController()
    void loadInvite(controller.signal)
    return () => controller.abort()
  }, [loadInvite])

  const acceptInvite = async () => {
    if (!session?.access_token || !token) {
      setMessage('Sign in to accept this coach invite.')
      return
    }

    if (acceptBlockedMessage) {
      setMessage(acceptBlockedMessage)
      return
    }

    setAccepting(true)
    setMessage('')
    try {
      const response = await fetch(`/api/coach/invites/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const json = (await response.json()) as InviteResponse
      if (!response.ok || !json.ok) {
        throw new Error(json.message || 'This coach invite could not be accepted.')
      }
      setInvite((current) => (current ? { ...current, status: 'accepted' } : current))
      setMessage('Coach connected. Open My Lab assignments next; if the list is empty, request your first assignment from your coach.')
    } catch (error) {
      setInvite(null)
      setStudent(null)
      setMessage(error instanceof Error ? error.message : 'This coach invite could not be accepted.')
    } finally {
      setAccepting(false)
    }
  }

  if (!bearer) return (
    <main style={pageStyles.shell} className="coach-invite-shell">
      <section style={{...pageStyles.panel, maxWidth: 540, marginTop: 'clamp(16px, 7vh, 80px)'}}>
        <header style={{...pageStyles.header, justifyContent: 'flex-start', gap: 10}}>
          <TiqFeatureIcon name="myLab" size="sm" variant="ghost" />
          <span style={pageStyles.eyebrow}>Coach invitation</span>
        </header>
        <div style={{padding: 'clamp(20px, 5vw, 34px)'}}>
          {authResolved ? <>
            <h1 style={{...pageStyles.title, fontSize: 'clamp(29px, 7vw, 40px)', lineHeight: 1.08, marginTop: 0}}>Connect with your coach</h1>
            <p style={pageStyles.copy}>Sign in to review the invitation before you accept. If it came by email, use that address.</p>
            <div style={{...pageStyles.actions, display: 'grid', textAlign: 'center'}}>
              <Link href={loginHref} referrerPolicy="no-referrer" prefetch={false} style={pageStyles.primaryButton}>Sign in to review</Link>
              <Link href={playerHref} referrerPolicy="no-referrer" prefetch={false} style={pageStyles.secondaryButton}>Create account</Link>
            </div>
          </> : <p role="status" style={pageStyles.copy}>Checking your account…</p>}
        </div>
      </section>
    </main>
  )
  const studentName = student?.playerName || 'Player'
  const statusLabel = inviteUnavailable ? 'Unavailable' : getInviteStatusLabel(invite?.status)
  const nextStep = inviteUnavailable
    ? {
        title: 'Check your account or link',
        copy: 'Use the account your coach invited. If the link has expired, ask your coach for a new one.',
      }
    : getInviteNextStep({
        authResolved,
        loading,
        status: invite?.status,
        userId,
      })

  return (
    <main style={pageStyles.shell} className="coach-invite-shell">
      <section style={pageStyles.panel}>
        <div style={pageStyles.header} className="coach-invite-header">
          <div style={pageStyles.brand}>
            <TiqFeatureIcon name="myLab" size="sm" variant="ghost" />
            <span>TenAceIQ Coach Connect</span>
          </div>
          <span style={{ color: '#9be11d', fontSize: 12, fontWeight: 900, letterSpacing: '.14em', textTransform: 'uppercase' }}>
            Coach-linked setup
          </span>
        </div>

        <div style={pageStyles.body} className="coach-invite-grid">
          <div style={pageStyles.main}>
            <span style={pageStyles.eyebrow}>Coach invite</span>
            <h1 style={pageStyles.title}>Finish the player setup your coach started.</h1>
            <p style={pageStyles.copy}>
              Open this link, create or sign into your player account, add the email you want tied to your profile,
              then accept the coach connection so assignments and recaps land in the right place.
            </p>
            <div style={pageStyles.nextStepCard} aria-label="Coach invite next step">
              <span style={pageStyles.eyebrow}>Next step</span>
              <h2 style={pageStyles.nextStepTitle}>{nextStep.title}</h2>
              <p style={pageStyles.nextStepCopy}>{nextStep.copy}</p>
            </div>
            <div style={pageStyles.pathGrid} aria-label="Coach invite path">
              {invitePathSteps.map((step) => (
                <div key={step.label} style={pageStyles.pathCard}>
                  <span style={pageStyles.pathLabel}>{step.label}</span>
                  <strong style={{ color: '#ffffff' }}>{step.title}</strong>
                  <span>{step.copy}</span>
                </div>
              ))}
            </div>

            {message ? (
              <p style={{ ...pageStyles.note, background: message.includes('connected') || message.includes('Coach connected') ? '#102a21' : '#071226' }}>
                {message}
                {message === privateCoachingNotice && (
                  <Link href="/age-check" referrerPolicy="no-referrer" prefetch={false} style={{ ...pageStyles.secondaryButton, marginTop: 12 }}>Check my account</Link>
                )}
              </p>
            ) : null}
            {acceptBlockedMessage ? (
              <p style={{ ...pageStyles.note, background: '#2a1710', borderColor: 'rgba(255,185,125,0.32)' }}>
                {acceptBlockedMessage}
              </p>
            ) : null}

            {authResolved && !loading && invite ? (
              <div style={pageStyles.setupCheckCard} aria-label="Coach invite mobile setup check">
                <span style={pageStyles.eyebrow}>Setup check</span>
                <div style={pageStyles.setupCheckGrid}>
                  <div style={pageStyles.setupCheckItem}>
                    <span style={pageStyles.label}>Player</span>
                    <span style={pageStyles.setupCheckValue}>{studentName}</span>
                  </div>
                  <div style={pageStyles.setupCheckItem}>
                    <span style={pageStyles.label}>Invited email</span>
                    <span style={pageStyles.setupCheckValue}>{invitedEmailLabel}</span>
                  </div>
                  <div style={pageStyles.setupCheckItem}>
                    <span style={pageStyles.label}>Signed-in account</span>
                    <span style={pageStyles.setupCheckValue}>{signedInAccountLabel}</span>
                  </div>
                  <div style={pageStyles.setupCheckItem}>
                    <span style={pageStyles.label}>Acceptance check</span>
                    <span style={pageStyles.setupCheckValue}>{inviteAccountMatch}</span>
                  </div>
                </div>
              </div>
            ) : null}

            {invite?.status === 'accepted' ? (
              <div style={pageStyles.setupCheckCard} aria-label="Coach invite accepted handoff">
                <span style={pageStyles.eyebrow}>Coach connected</span>
                <h2 style={pageStyles.nextStepTitle}>Ask for the first assignment if My Lab is empty.</h2>
                <p style={pageStyles.nextStepCopy}>
                  My Lab now knows this coach-player connection. Open assignments, then use the request-first-assignment
                  prompt if your coach has not sent work yet.
                </p>
              </div>
            ) : null}

            {readyToAccept ? (
              <div style={pageStyles.finalAcceptCard} aria-label="Coach invite final accept checklist">
                <span style={pageStyles.eyebrow}>Ready to connect</span>
                <h2 style={pageStyles.nextStepTitle}>Tap Accept coach connection to finish.</h2>
                <p style={pageStyles.nextStepCopy}>
                  You are signed in as {signedInAccountLabel}. This final tap links {studentName} to the coach who sent
                  this setup link.
                </p>
                <div style={pageStyles.finalAcceptList}>
                  <div style={pageStyles.finalAcceptItem}>
                    <span style={pageStyles.finalAcceptBadge}>1</span>
                    <span>Player account is signed in.</span>
                  </div>
                  <div style={pageStyles.finalAcceptItem}>
                    <span style={pageStyles.finalAcceptBadge}>2</span>
                    <span>Invite check is clear: {inviteAccountMatch}.</span>
                  </div>
                  <div style={pageStyles.finalAcceptItem}>
                    <span style={pageStyles.finalAcceptBadge}>3</span>
                    <span>Use the button below to activate Coach Hub assignments for this player.</span>
                  </div>
                </div>
              </div>
            ) : null}

            <div style={pageStyles.actions} className="coach-invite-actions">
              {!authResolved || loading ? (
                <span style={pageStyles.secondaryButton}>Loading invite</span>
              ) : inviteUnavailable ? (
                <>
                  <Link href={loginHref} style={pageStyles.primaryButton}>
                    Switch account
                  </Link>
                  <Link href="/contact" style={pageStyles.secondaryButton}>
                    Contact TenAceIQ
                  </Link>
                </>
              ) : invite?.status === 'accepted' ? (
                access.canUseAdvancedPlayerInsights ? (
                  <>
                    <Link href="/mylab#coach-assignments" style={pageStyles.primaryButton}>
                      Open My Lab assignments
                    </Link>
                    <Link href="/player-development" style={pageStyles.secondaryButton}>
                      Open development paths
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href="/mylab#coach-assignments" style={pageStyles.primaryButton}>
                      Open My Lab assignments
                    </Link>
                    <Link href={playerHref} style={pageStyles.secondaryButton}>
                      Unlock Player
                    </Link>
                  </>
                )
              ) : inviteNotPending ? (
                <>
                  <Link href="/player-development" style={pageStyles.primaryButton}>
                    Open development paths
                  </Link>
                  <Link href="/contact" style={pageStyles.secondaryButton}>
                    Contact TenAceIQ
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={acceptInvite}
                    disabled={acceptButtonDisabled}
                    title={acceptBlockedMessage || undefined}
                    style={{
                      ...pageStyles.primaryButton,
                      opacity: acceptButtonDisabled ? 0.62 : 1,
                      cursor: acceptButtonDisabled ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {accepting ? 'Connecting' : 'Accept coach connection'}
                  </button>
                  {acceptBlockedMessage ? (
                    <Link href={loginHref} style={pageStyles.secondaryButton}>
                      Sign in with invited email
                    </Link>
                  ) : null}
                  {!access.canUseAdvancedPlayerInsights ? (
                    <Link href={playerHref} style={pageStyles.secondaryButton}>
                      Upgrade to Player
                    </Link>
                  ) : null}
                </>
              )}
            </div>
          </div>

          <aside style={pageStyles.rail}>
            <div style={pageStyles.card}>
              <div style={pageStyles.stat}>
                <span style={pageStyles.label}>Player</span>
                <span style={pageStyles.value}>{loading ? 'Loading' : inviteUnavailable ? 'Unavailable' : studentName}</span>
              </div>
              <div style={pageStyles.stat}>
                <span style={pageStyles.label}>Invite status</span>
                <span style={pageStyles.value}>{statusLabel}</span>
              </div>
              <div style={pageStyles.stat}>
                <span style={pageStyles.label}>Invited email</span>
                <span style={pageStyles.value}>{inviteUnavailable ? 'Unavailable' : invite?.inviteEmail || 'Open invite'}</span>
              </div>
              <div style={{ ...pageStyles.stat, borderBottom: 0 }}>
                <span style={pageStyles.label}>Development lane</span>
                <span style={pageStyles.value}>{student?.levelLabel || 'Player development'}</span>
              </div>
            </div>

            {invite?.message ? (
              <div style={pageStyles.note}>
                <strong style={{ color: '#9be11d' }}>Coach note</strong>
                <br />
                {invite.message}
              </div>
            ) : null}

            <div style={{ ...pageStyles.card, marginTop: 18 }} aria-label="Coach link proof">
              <span style={pageStyles.eyebrow}>Linking proof</span>
              <h2 style={{ margin: '8px 0 10px', color: '#ffffff', fontSize: 22, lineHeight: 1.12 }}>
                Know what your coach can see.
              </h2>
              <ul style={{ margin: 0, paddingLeft: 18, color: '#b8c8dc', fontSize: 14, lineHeight: 1.65, fontWeight: 760 }}>
                {inviteTrustChecks.map((check) => (
                  <li key={check}>{check}</li>
                ))}
              </ul>
            </div>

            <div style={{ ...pageStyles.card, marginTop: 18 }} aria-label="Coach invite acceptance proof">
              <span style={pageStyles.eyebrow}>Acceptance proof</span>
              <h2 style={{ margin: '8px 0 10px', color: '#ffffff', fontSize: 22, lineHeight: 1.12 }}>
                Confirm the link before testing assignments.
              </h2>
              <ul style={{ margin: 0, paddingLeft: 18, color: '#b8c8dc', fontSize: 14, lineHeight: 1.65, fontWeight: 760 }}>
                {inviteAcceptanceProofChecks.map((check) => (
                  <li key={check}>{check}</li>
                ))}
              </ul>
            </div>

            <div style={{ ...pageStyles.card, marginTop: 18 }} aria-label="Coach invite account check">
              <span style={pageStyles.eyebrow}>Account check</span>
              <h2 style={{ margin: '8px 0 10px', color: '#ffffff', fontSize: 22, lineHeight: 1.12 }}>
                Confirm the account before accepting.
              </h2>
              <div style={{ display: 'grid', gap: 10, color: '#b8c8dc', fontSize: 14, lineHeight: 1.45, fontWeight: 760 }}>
                <div>
                  <strong style={{ color: '#ffffff' }}>Invite:</strong> {statusLabel} for {studentName}
                </div>
                <div>
                  <strong style={{ color: '#ffffff' }}>Invited email:</strong> {invitedEmailLabel}
                </div>
                <div>
                  <strong style={{ color: '#ffffff' }}>Signed-in account:</strong> {signedInAccountLabel}
                </div>
                <div>
                  <strong style={{ color: '#ffffff' }}>Acceptance check:</strong> {inviteAccountMatch}
                </div>
              </div>
            </div>

            <p style={{ ...pageStyles.copy, marginTop: 18, fontSize: 14 }}>
              Your coach invite unlocks assigned Level Up work and check-ins from that coach. Player unlocks the
              full self-guided layer across your own training; print backups stay available when paper helps.
            </p>
          </aside>
        </div>
      </section>

      <style jsx>{`
        @media (max-width: 820px) {
          .coach-invite-shell {
            padding: 10px !important;
          }
          .coach-invite-header {
            align-items: flex-start !important;
            flex-direction: column !important;
          }
          .coach-invite-grid {
            grid-template-columns: 1fr !important;
          }
          .coach-invite-grid > aside {
            border-left: 0 !important;
            border-top: 1px solid rgba(255, 255, 255, 0.09) !important;
          }
          .coach-invite-actions {
            display: grid !important;
            grid-template-columns: 1fr !important;
          }
          .coach-invite-actions a,
          .coach-invite-actions button,
          .coach-invite-actions span {
            width: 100% !important;
            text-align: center !important;
            box-sizing: border-box !important;
          }
        }
      `}</style>
    </main>
  )
}
