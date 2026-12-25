import type { ReactNode } from 'react'
import { invitationPreview } from '@/lib/invitation-preview'

export const metadata = invitationPreview('coach')

export default function CoachInviteLayout({ children }: { children: ReactNode }) {
  return children
}
