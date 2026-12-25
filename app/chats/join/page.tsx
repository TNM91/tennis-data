import PlayerChatsEntry from '../player-chats-entry'
import { invitationPreview } from '@/lib/invitation-preview'

type Props = {searchParams: Promise<{invite?: string|string[], group?: string|string[]}>}

// The display hint chooses art only. The invitation service decides what
// the signed-in recipient can join, after their explicit confirmation.
export async function generateMetadata({searchParams}: Props) {
  return invitationPreview((await searchParams).group === '1' ? 'group' : 'connect')
}

export default async function ChatInvitePage({searchParams}: Props) {
  const {invite}=await searchParams
  return <PlayerChatsEntry invite={typeof invite === 'string' ? invite : ''}/>
}
