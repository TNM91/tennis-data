import type { Metadata } from 'next'
import cards from './invitation-cards.json'

export type InvitationKind = keyof typeof cards

export const invitationImage = (kind: InvitationKind) => `/brand/social/invites/${kind}-v1.jpg`

// Preview fetches happen before a human opens the link. Only use published,
// static art and copy here. Never resolve, redeem or echo the private token.
export function invitationPreview(kind: InvitationKind): Metadata {
  const card = cards[kind]
  const title = card.headline
  const description = card.description
  const image = invitationImage(kind)
  return {
    title: { absolute: `${title} | TenAceIQ` },
    description,
    robots: { index: false, follow: false, noarchive: true },
    referrer: 'no-referrer',
    alternates: { canonical: null },
    openGraph: {
      type: 'website', siteName: 'TenAceIQ', title, description,
      images: [{ url: image, type: 'image/jpeg', width: 1200, height: 630, alt: `${card.label} · ${title}` }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
