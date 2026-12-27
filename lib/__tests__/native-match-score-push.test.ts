import { beforeEach, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { scheduleMatchScorePush, sendMatchScorePush } from '../native-match-score-push'
import { readScorePush, scorePushHref } from '../match-score-alerts'

const state = vi.hoisted(() => ({ deliver: vi.fn(), after: vi.fn(), configured: true }))
vi.mock('server-only', () => ({}))
vi.mock('next/server', () => ({ after: state.after }))
vi.mock('../native-activity-push-server', () => ({
  nativeActivityPushConfiguration: () => state.configured ? {} : null,
  deliverActivityNotifications: state.deliver,
}))

const id = (n: number) => '11111111-1111-4111-8111-' + String(n).padStart(12, '0')
const [actor, recipient, event, notice, installation] = [1,2,3,4,5].map(id)
const device = {
  notification_id: notice, kind: 'report', installation_id: installation, profile_id: recipient,
  device_token: 'a'.repeat(64), updated_at: '2026-12-27T00:00:00.123456+00:00',
}
const other = {
  ...device, profile_id: id(6), notification_id: id(7), installation_id: id(8), device_token: 'fcm:' + 'B'.repeat(64),
}
let devices: (typeof device)[], denied: string
const calls: {name: string; body: Record<string, unknown>}[] = []
const service = () => createClient('https://synthetic.invalid', 'synthetic', {
  auth: { persistSession: false },
  global: { fetch: async (raw, init) => {
    const name = new URL(String(raw)).pathname.split('/').at(-1)!
    const body = JSON.parse(String(init?.body))
    calls.push({ name, body })
    if (name === 'claim_match_score_push') return Response.json(devices)
    if (name === 'native_eligible_recipients') return Response.json(body.p_members.filter((p: string) => p !== denied))
    return new Response(null, { status: 204 })
  } },
})
beforeEach(() => {
  calls.length = 0
  denied = ''
  devices = [device]
  state.configured = true
  state.deliver.mockReset().mockResolvedValue([])
  state.after.mockReset()
})

it.each([
  ['report', 'A court score is ready for your review.'],
  ['approve', 'Your captain approved your court score.'],
  ['returnScore', 'Your captain asked you to check a court score.'],
] as const)('sends only a generic %s message with an account-bound inbox link', async (kind, body) => {
  devices = [{ ...device, kind }]
  await sendMatchScorePush(service(), actor, event, kind)
  expect(calls[0]).toEqual({ name: 'claim_match_score_push', body: { p_actor: actor, p_event: event } })
  const [requests, , payload] = state.deliver.mock.calls[0]
  const href = scorePushHref(notice)
  expect(requests).toEqual([{ device: devices[0], href, collapseId: notice, expiresAt: 0 }])
  const data = payload(recipient, href)
  expect(data).toEqual({ recipient, href, aps: { alert: { title: 'TenAceIQ', body }, sound: 'default' } })
  expect(readScorePush(data, recipient)).toBe(notice)
  expect(readScorePush(data, actor)).toBeNull()
  expect(readScorePush({ ...data, href: href + '&extra=true' }, recipient)).toBeNull()
})

it('rechecks both sides before sending and isolates each captain’s devices', async () => {
  devices = [device, other]
  denied = actor
  await sendMatchScorePush(service(), actor, event, 'report')
  expect(state.deliver).not.toHaveBeenCalled()
  denied = recipient
  await sendMatchScorePush(service(), actor, event, 'report')
  expect(state.deliver.mock.calls[0][0]).toEqual([{
    device: other, href: scorePushHref(other.notification_id), collapseId: other.notification_id, expiresAt: 0,
  }])
})

it('rejects mismatched claims before contacting a provider', async () => {
  for (devices of [
    [device, device], [device, { ...other, notification_id: notice }], [{ ...device, kind: 'approve' }],
    [{ ...device, profile_id: actor }], [{ ...device, device_token: '' }],
  ]) await expect(sendMatchScorePush(service(), actor, event, 'report')).rejects.toThrow()
  devices = [device, other].map(d => ({ ...d, kind: 'approve' }))
  await expect(sendMatchScorePush(service(), actor, event, 'approve')).rejects.toThrow()
  expect(state.deliver).not.toHaveBeenCalled()
})

it('expires only the device version that failed and contains scheduler errors', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    state.deliver.mockResolvedValue([{ device, expired: true, result: { status: 410 } }])
    await sendMatchScorePush(service(), actor, event, 'report')
    expect(calls.at(-1)).toEqual({ name: 'expire_match_score_device', body: {
      p_event: event, p_notice: notice, p_installation: installation, p_version: device.updated_at,
    } })
    state.after.mockImplementationOnce(() => { throw Error('synthetic') })
    expect(() => scheduleMatchScorePush(actor, event, 'report')).not.toThrow()
    expect(warn).toHaveBeenCalledWith('match_score_scheduling_unavailable')
  } finally { warn.mockRestore() }
})

it('skips unconfigured transports and empty or already claimed updates', async () => {
  state.configured = false
  await sendMatchScorePush(service(), actor, event, 'report')
  expect(calls).toHaveLength(0)
  state.configured = true
  devices = []
  await sendMatchScorePush(service(), actor, event, 'report')
  expect(calls).toHaveLength(1)
  expect(state.deliver).not.toHaveBeenCalled()
})
