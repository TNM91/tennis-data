import 'server-only'
import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { accountClient } from './mobile-account-auth'
import { deliverActivityNotifications, nativeActivityPushConfiguration } from './native-activity-push-server'
import { nativeActivityPushToken } from './native-activity-push-token'
import { eligibleRecipients } from './native-social-access'
import { updateId, updateTimestamp } from './native-updates-contract'
import { scorePushHref, type ScoreAlertKind } from './match-score-alerts'

type Device = {
  notification_id: string; kind: ScoreAlertKind; profile_id: string
  installation_id: string; device_token: string; updated_at: string
}
const messages = {
  report: 'A court score is ready for your review.',
  returnScore: 'Your captain asked you to check a court score.',
  approve: 'Your captain approved your court score.',
}

export async function sendMatchScorePush(service: SupabaseClient, actor: string, event: string, kind: ScoreAlertKind) {
  const config = nativeActivityPushConfiguration()
  if (!config) return
  if (!updateId(actor) || !updateId(event) || !Object.hasOwn(messages, kind)) throw Error('Invalid score update')
  const result = await service.rpc('claim_match_score_push', {p_actor: actor, p_event: event})
    .abortSignal(AbortSignal.timeout(4000)).retry(false)
  if (result.error || !Array.isArray(result.data) || result.data.length > 12) throw Error('Score claim unavailable')
  const devices = result.data as Device[]
  if (!devices.length) return
  const owners = new Map<string,string>()
  for (const d of devices) {
    if (!d || d.kind !== kind || !updateId(d.notification_id) || !updateId(d.installation_id) ||
        !updateId(d.profile_id) || d.profile_id === actor || !nativeActivityPushToken(d.device_token) ||
        !updateTimestamp(d.updated_at) || (owners.has(d.notification_id) && owners.get(d.notification_id) !== d.profile_id))
      throw Error('Invalid score device')
    owners.set(d.notification_id, d.profile_id)
  }
  if (new Set(devices.map(d => d.installation_id)).size !== devices.length ||
      new Set(devices.map(d => d.device_token)).size !== devices.length ||
      new Set(owners.values()).size !== owners.size || (kind !== 'report' && owners.size !== 1))
    throw Error('Invalid score recipients')
  const eligible = await eligibleRecipients(service, [actor, ...owners.values()])
  if (!eligible.has(actor)) return
  const requests = devices.filter(d => eligible.has(d.profile_id)).map(device => ({
    device, href: scorePushHref(device.notification_id), collapseId: device.notification_id, expiresAt: 0,
  }))
  if (!requests.length) return
  const sent = await deliverActivityNotifications(requests, config, (recipient, href) => ({
    recipient, href, aps: {alert: {title: 'TenAceIQ', body: messages[kind]}, sound: 'default'},
  }))
  await Promise.all(sent.filter(row => row.expired).map(({device}) => service.rpc('expire_match_score_device', {
    p_event: event, p_notice: device.notification_id, p_installation: device.installation_id, p_version: device.updated_at,
  }).abortSignal(AbortSignal.timeout(3000)).retry(false)))
  if (sent.some(row => row.result.status !== 200)) console.warn('match_score_delivery_incomplete')
}

export function scheduleMatchScorePush(actor: string, event: string, kind: ScoreAlertKind) {
  // A provider failure must never turn a committed score into a failed save.
  try {
    after(async () => {
      try {
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        if (key) await sendMatchScorePush(accountClient(key), actor, event, kind)
      } catch { console.warn('match_score_delivery_unavailable') }
    })
  } catch { console.warn('match_score_scheduling_unavailable') }
}
