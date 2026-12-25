import { invitationPreview } from '@/lib/invitation-preview'
import { InvitationActions } from '@/app/components/invitation-actions'

export const metadata = invitationPreview('app')

export default function GetApp() {
  return <InvitationActions kind="app" title="Get TenAceIQ" detail="Choose your device to check availability in your store." actions={[
    {label:'iPhone & iPad',href:'https://apps.apple.com/app/id6826324431'},
    {label:'Android',href:'https://play.google.com/store/apps/details?id=com.tenaceiq.app'},
  ]} />
}
