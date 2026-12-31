import { InvitationActions } from '@/app/components/invitation-actions'
import { invitationPreview } from '@/lib/invitation-preview'

const base=invitationPreview('availability')
const title='Can you sub? | TenAceIQ'
const description='Check the match time and offer to play. The league coordinator confirms your spot.'

export const metadata={
  ...base,title:{absolute:title},description,
  openGraph:{...base.openGraph,title,description},
  twitter:{...base.twitter,title,description},
}

export default function SubInvitation(){
  return <InvitationActions kind="availability" title="Can you sub?" detail="Open the original link in TenAceIQ to review the match. New here? Get the app, sign in for free and tap the invitation again. You can also paste the full link in Compete → Leagues → League subs. The coordinator confirms your spot." actions={[
    {label:'Get TenAceIQ',href:'/get-app'},
  ]}/>
}
