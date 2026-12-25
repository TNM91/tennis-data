import { notFound } from 'next/navigation'
import { listedHittingClub, stLouisHittingClubs } from '@/lib/hitting-clubs'
import { invitationPreview } from '@/lib/invitation-preview'
import { InvitationActions } from '@/app/components/invitation-actions'

export const metadata = invitationPreview('play')
export const dynamicParams = false

export function generateStaticParams() {
  return stLouisHittingClubs.map(({id}) => ({club:id}))
}

export default async function HitDirections({params}: {params: Promise<{club:string}>}) {
  const club = listedHittingClub((await params).club)
  if (!club) notFound()
  const address = encodeURIComponent(club.destination)
  return <InvitationActions kind="play" title={club.name} detail={club.destination} actions={[
    {label:'Apple Maps',href:`https://maps.apple.com/?daddr=${address}`},
    {label:'Google Maps',href:`https://www.google.com/maps/dir/?api=1&destination=${address}`},
  ]} />
}
