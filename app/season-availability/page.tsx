import { invitationPreview } from '@/lib/invitation-preview'
import { AuthProvider } from '@/app/components/auth-provider'
import SeasonAvailabilityClient from './season-availability-client'

export const metadata = invitationPreview('season')
export default function SeasonAvailabilityPage() {
  return <AuthProvider><SeasonAvailabilityClient /></AuthProvider>
}
