import type { Metadata } from 'next'
import { invitationImage, type InvitationKind } from './invitation-preview'

export const CAPTAIN_SHARE_KINDS = [
  'lineup',
  'final-result',
  'availability',
  'practice',
  'live-scorecard',
  'team-room',
  'team-invite',
] as const

export type CaptainShareKind = (typeof CAPTAIN_SHARE_KINDS)[number]

const captainCards = {
  lineup: 'lineup', availability: 'availability', practice: 'practice',
  'live-scorecard': 'live', 'team-room': 'room', 'team-invite': 'team',
} satisfies Record<Exclude<CaptainShareKind, 'final-result'>, InvitationKind>

type CaptainShareConfig = {
  eyebrow: string
  title: string
  description: string
  action: string
  accent: string
  secondaryAccent: string
}

const SHARE_CONFIG: Record<CaptainShareKind, CaptainShareConfig> = {
  lineup: {
    eyebrow: 'Captain lineup',
    title: 'Your lineup is ready',
    description: 'Open the court assignments, match details, and team conversation.',
    action: 'Open lineup',
    accent: '#9BE11D',
    secondaryAccent: '#C8F56B',
  },
  'final-result': {
    eyebrow: 'Final scorecard',
    title: 'The final result is in',
    description: 'Review every court, the final score, and the team recap.',
    action: 'Open final result',
    accent: '#60A5FA',
    secondaryAccent: '#93C5FD',
  },
  availability: {
    eyebrow: 'Availability check',
    title: 'Are you in for the match?',
    description: 'Reply In, Out, or Maybe so your captain can build the lineup.',
    action: 'Reply now',
    accent: '#FACC15',
    secondaryAccent: '#FDE68A',
  },
  practice: {
    eyebrow: 'Practice RSVP',
    title: 'Are you in for practice?',
    description: 'See the practice details, who is coming, and claim your spot.',
    action: 'Open practice',
    accent: '#34D399',
    secondaryAccent: '#A7F3D0',
  },
  'live-scorecard': {
    eyebrow: 'Match day live',
    title: 'Follow the live scorecard',
    description: 'Open the active courts and keep up with the match as it happens.',
    action: 'Open live scorecard',
    accent: '#FB7185',
    secondaryAccent: '#FECDD3',
  },
  'team-room': {
    eyebrow: 'Team Room',
    title: 'Your team conversation',
    description: 'Open announcements, availability, lineup updates, and match-week conversation.',
    action: 'Open Team Room',
    accent: '#A78BFA',
    secondaryAccent: '#DDD6FE',
  },
  'team-invite': {
    eyebrow: 'Team invitation',
    title: 'Join your team on TenAceIQ',
    description: 'Accept the secure invitation to join the roster and Team Room.',
    action: 'Accept invitation',
    accent: '#F59E0B',
    secondaryAccent: '#FDE68A',
  },
}

export function isCaptainShareKind(value: string): value is CaptainShareKind {
  return CAPTAIN_SHARE_KINDS.includes(value as CaptainShareKind)
}

export function getCaptainShareConfig(kind: CaptainShareKind) {
  return SHARE_CONFIG[kind]
}

export function getCaptainFinalScore(detail: string, teamName = '') {
  const value = detail.trim()
  const scoreText = teamName && value.startsWith(teamName) ? value.slice(teamName.length).trim() : value
  const score = scoreText.match(/^(?:won\s+|lost\s+)?(\d{1,2})\s*[-–—]\s*(\d{1,2})(?=\s|$)/i)
  return score ? `${Number(score[1])}–${Number(score[2])}` : null
}

export function buildCaptainShareHref(input: {
  kind: CaptainShareKind
  targetHref: string
  teamName?: string | null
  opponent?: string | null
  matchDate?: string | null
  detail?: string | null
}) {
  const params = new URLSearchParams()
  params.set('to', safeCaptainShareTarget(input.targetHref))
  if (input.teamName?.trim()) params.set('team', input.teamName.trim())
  if (input.opponent?.trim()) params.set('opponent', input.opponent.trim())
  if (input.matchDate?.trim()) params.set('date', input.matchDate.trim())
  if (input.detail?.trim()) params.set('detail', input.detail.trim())
  if (input.kind === 'final-result') params.set('preview', 'score-v2')
  return `/share/captain/${input.kind}?${params.toString()}`
}

export function safeCaptainShareTarget(value: string | null | undefined) {
  const candidate = value?.trim() || ''
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return '/team-room'
  return candidate
}

export function buildCaptainShareMetadata(input: {
  kind: CaptainShareKind
  teamName?: string
  opponent?: string
  detail?: string
  sharePath?: string
}): Metadata {
  const config = getCaptainShareConfig(input.kind)
  const matchup = [input.teamName, input.opponent ? `vs ${input.opponent}` : ''].filter(Boolean).join(' ')
  const title = matchup ? `${config.eyebrow}: ${matchup}` : config.title
  const description = input.detail?.trim() || config.description
  const path = safeCaptainSharePath(input.sharePath, input.kind)
  const finalScore = input.kind === 'final-result' ? getCaptainFinalScore(input.detail || '', input.teamName) : null
  const selectedImage = input.kind === 'final-result'
    ? `/share/captain/final-result/score-image?${new URLSearchParams({
        ...(finalScore ? { score: finalScore } : {}),
        ...(input.teamName ? { team: input.teamName } : {}),
        ...(input.opponent ? { opponent: input.opponent } : {}),
      }).toString()}`
    : invitationImage(captainCards[input.kind])

  return {
    title: { absolute: `${title} | TenAceIQ` },
    description,
    robots: { index: false, follow: false },
    openGraph: {
      type: 'website',
      siteName: 'TenAceIQ',
      title,
      description,
      url: path,
      images: [{ url: selectedImage, width: 1200, height: 630, alt: `${config.eyebrow} from TenAceIQ` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [selectedImage],
    },
  }
}

function safeCaptainSharePath(value: string | undefined, kind: CaptainShareKind) {
  const candidate = value?.trim() || ''
  return candidate.startsWith('/') && !candidate.startsWith('//')
    ? candidate
    : `/share/captain/${kind}`
}

export async function createCaptainShortShareUrl(input: {
  kind: CaptainShareKind
  targetHref: string
  accessToken: string
  teamName?: string | null
  opponent?: string | null
  matchDate?: string | null
  detail?: string | null
}) {
  const response = await fetch('/api/captain/share-links', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.accessToken}`,
    },
    body: JSON.stringify(input),
  })
  const payload = await response.json().catch(() => null) as { shareUrl?: string; message?: string } | null
  if (!response.ok || !payload?.shareUrl) {
    throw new Error(payload?.message || 'The short share link could not be created.')
  }
  return payload.shareUrl
}
