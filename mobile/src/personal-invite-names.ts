import type { SupportedStorage } from '@supabase/auth-js'
import type { PersonalInvite } from '../../lib/player-chats-contract'
import { teamChatMessageId } from '../../lib/team-chat-cursor'

export function inviteName(value: unknown) {
  if (typeof value !== 'string') return ''
  const name = value.replace(/[\s\p{Cc}]+/gu,' ').replace(/[\u202a-\u202e\u2066-\u2069]/g,'').trim()
  // Some address books use an address or number as the display name.
  if (!name || name.includes('@') || /(?:\d[\s+().-]*){7}/.test(name)) return ''
  return Array.from(name).slice(0,80).join('')
}

// Only the owner and the complete non-secret invitation ID identify a label.
// No contact ID, address, invitation URL or bearer token is stored.
export function personalInviteNames(owner: string, storage?: SupportedStorage) {
  const key = 'player-invite-names-v1-'+owner
  const names = new Map<string,string>()
  let loaded = false, temporary = !storage
  let queue = Promise.resolve()

  function update(change: () => boolean) {
    queue = queue.then(async () => {
      if (!loaded && storage) {
        try {
          const rows: unknown = JSON.parse(await storage.getItem(key) || '[]')
          if (Array.isArray(rows)) for (const row of rows.slice(-120)) {
            const name = inviteName(row?.name)
            if (name && teamChatMessageId(row?.id)) names.set(row.id,name)
          }
        } catch {
          // Leave unreadable storage alone. The rest of Chats must still work.
          temporary = true
          storage = undefined
        }
      }
      loaded = true
      if (!change() || !storage) return
      try {
        if (!names.size) await storage.removeItem(key)
        else await storage.setItem(key, JSON.stringify(Array.from(names,([id,name])=>({id,name})).slice(-120)))
        temporary = false
      } catch { temporary = true }
    })
    return queue
  }

  return {
    get: (id: string) => names.get(id) || '',
    temporary: () => temporary,
    set(id: string, value: string) {
      return update(() => {
        if (!teamChatMessageId(id)) return false
        const name = inviteName(value)
        if (!name) return names.delete(id)
        names.set(id,name)
        return true
      })
    },
    // Called only with a successfully loaded, complete personal invitation list.
    reconcile(links: PersonalInvite[] = [],expired:PersonalInvite[] = []) {
      const active = new Set(links.filter(link=>Date.parse(link.expiresAt)>Date.now()).map(link=>link.id))
      for(const link of expired)if(Date.parse(link.expiresAt)>Date.now()-30*86400000)active.add(link.id)
      return update(() => {
        const size = names.size
        for (const id of names.keys()) if (!active.has(id)) names.delete(id)
        return size !== names.size
      })
    },
  }
}
export type PersonalInviteNames = ReturnType<typeof personalInviteNames>
