import type { ReactNode } from 'react'
import { invitationPreview } from '@/lib/invitation-preview'

export const metadata = invitationPreview('team')

export default function TeamInvitationLayout({children}: {children: ReactNode}) {
  return children
}
