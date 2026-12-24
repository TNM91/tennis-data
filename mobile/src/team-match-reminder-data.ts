import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {matchReminderLimit, matchReminderQuery, type MatchReminderReview, type MatchReminderSend} from '../../lib/native-team-match-reminder-contract'
import {fixtureId} from '../../lib/team-fixtures-contract'
import type {TeamMatchRoom} from './team-room-data'

export class ReminderChanged extends Error {}

// The single-match dialog and season kickoff share the same session, room
// and receipt checks. A retry always uses the original recipient IDs and key.
export function matchReminderData(client:SupabaseClient,owner:string,room:TeamMatchRoom,
  revision:string,active:()=>boolean,lineupVersion?:string,season=false) {
  async function checkedSession() {
    const {data, error} = await client.auth.getSession()
    if (error || !active() || data.session?.user.id !== owner || !data.session.access_token) throw new ReminderChanged()
    return data.session
  }

  async function request(delivery?: MatchReminderSend) {
    const session = await checkedSession()
    const options = {
      url: 'https://www.tenaceiq.com/api/mobile/first-party/team-match-reminder?' + matchReminderQuery(room, revision, lineupVersion, season),
      headers: {Authorization: 'Bearer ' + session.access_token, 'Cache-Control': 'no-store', 'Content-Type': 'application/json'},
      responseType: 'json' as const, disableRedirects: true, connectTimeout: 12000, readTimeout: 20000,
      webFetchExtra: {cache: 'no-store' as const},
    }
    const result = delivery ? await CapacitorHttp.post({...options, data: delivery}) : await CapacitorHttp.get(options)
    await checkedSession()
    if ([400, 401, 403, 404, 409].includes(result.status)) throw new ReminderChanged()
    const value = result.data
    if (result.status !== 200 || value?.ok !== true || value.releaseScope !== 'first-party' ||
        value.owner !== owner || value.roomId !== room.id || value.revision !== revision ||
        (value.season===true)!==season || value.lineupVersion !== lineupVersion) throw Error('Reminder unavailable')
    return value
  }

  return {
    async review():Promise<MatchReminderReview> {
      const value = await request()
      if (typeof value.alreadySent !== 'boolean' || !Array.isArray(value.recipients) ||
          value.recipients.length > matchReminderLimit ||
          value.recipients.some((item: MatchReminderReview['recipients'][number]) =>
            !fixtureId(item?.id) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 100) ||
          new Set(value.recipients.map((item: MatchReminderReview['recipients'][number]) => item.id.toLowerCase())).size !== value.recipients.length ||
          value.alreadySent && value.recipients.length) throw Error('Invalid recipient list')
      const recipients: MatchReminderReview['recipients'] = value.recipients
      return {alreadySent:value.alreadySent,recipients}
    },
    async send(pending:MatchReminderSend):Promise<number> {
      const value = await request(pending)
      if (value.requestId !== pending.requestId || !Number.isInteger(value.count) ||
          value.count < 1 || value.count > pending.recipientIds.length) throw Error('Send not confirmed')
      return value.count
    },
  }
}
