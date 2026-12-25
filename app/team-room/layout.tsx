import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { invitationPreview } from '@/lib/invitation-preview'

export const metadata: Metadata = {
  ...invitationPreview('room'),
  title: { absolute: 'Team Room | TenAceIQ' },
  description: 'Your team conversation, match details, availability, and captain updates in one place.',
  robots: { index: false, follow: false },
}

export default function TeamRoomLayout({ children }: { children: ReactNode }) {
  return children
}
