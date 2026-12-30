import {
  playerChatEndpoint,readPlayerChatInbox,readPlayerChatInvitation,readPlayerChatRoom,type PlayerChatAction,
} from './player-chats-contract'
import { teamChatMessageId } from './team-chat-cursor'
import {readPartnerTimes,type PartnerRequest} from './partner-times'
import { updateTimestamp } from './native-updates-contract'

type ChatCall = (input: { query?: URLSearchParams; action?: PlayerChatAction }) => Promise<{ status: number; data: unknown }>

export const playerChatApiUrl = (query?: URLSearchParams) => playerChatEndpoint + (query?.size ? '?' + query : '')

export class PlayerChatError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export function playerChatTransport(owner: string, call: ChatCall) {
  async function request(input: Parameters<ChatCall>[0]) {
    const {data,status} = await call(input)
    const row = data as Record<string,unknown> | null
    if (status !== 200 || row?.ok !== true || row?.releaseScope !== 'first-party' || row?.owner !== owner) {
      const message = status === 401 ? 'Confirm your email and sign in again to continue.' :
        typeof row?.message === 'string' && row.releaseScope === 'first-party' ? row.message : 'Chats are unavailable. Try again.'
      throw new PlayerChatError(message,status)
    }
    return row
  }
  return {
    inbox: async () => readPlayerChatInbox(await request({})),
    times: async (action:PartnerRequest)=>readPartnerTimes((await request({action})).times,action.id),
    room: async (id: string,before = '') => {
      const query = new URLSearchParams({room:id})
      if (before) query.set('before',before)
      return readPlayerChatRoom((await request({ query })).room,id)
    },
    preview: async (token: string) => readPlayerChatInvitation((await request({action:{action:'preview',token}})).invite),
    act: async (action: PlayerChatAction) => {
      const row = await request({action})
      if (action.action === 'send' && row.messageId !== action.id) throw new PlayerChatError('The send couldn’t be confirmed.',503)
      if(action.action==='personal_invite'&&(!teamChatMessageId(row.inviteId)||!updateTimestamp(row.expiresAt)))throw new PlayerChatError('The invitation couldn’t be confirmed.',503)
      return { roomId:teamChatMessageId(row.roomId)?row.roomId:undefined,
        inviteId:teamChatMessageId(row.inviteId)?row.inviteId:undefined,
        contact:teamChatMessageId(row.contact)?row.contact:undefined,
        expiresAt:updateTimestamp(row.expiresAt)?row.expiresAt:undefined }
    },
  }
}
