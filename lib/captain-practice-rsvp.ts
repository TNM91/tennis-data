import { compactAvailabilityToken, expandAvailabilityToken } from './availability-short-links'

export type PracticeResponseStatus = 'in' | 'out' | 'maybe' | 'unanswered'
export type PracticeDisplayStatus = PracticeResponseStatus | 'waitlist'

export type PracticeInvitee = {
  id: string
  playerName: string
  responseStatus: PracticeResponseStatus
  respondedAt: string
  captainConfirmedAt: string
  displayStatus: PracticeDisplayStatus
}

export function normalizePracticeName(value: unknown) {
  return typeof value === 'string'
    ? value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160)
    : ''
}

export function practiceRsvpPath(token: string) {
  const code = compactAvailabilityToken(token)
  return code ? `/pr/${code}` : `/practice/${encodeURIComponent(token)}`
}

export function resolvePracticeToken(value: string) {
  const cleaned = value.trim()
  return expandAvailabilityToken(cleaned)
    || (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cleaned) ? cleaned : '')
}

export function assignPracticeDisplayStatuses<T extends {
  responseStatus: PracticeResponseStatus
  respondedAt: string
  captainConfirmedAt?: string
}>(rows: T[], capacity: number | null) {
  const confirmed = rows
    .filter((row) => row.responseStatus === 'in')
    .sort((a, b) => {
      const confirmationDifference = Number(Boolean(b.captainConfirmedAt)) - Number(Boolean(a.captainConfirmedAt))
      if (confirmationDifference !== 0) return confirmationDifference
      const timeDifference = Date.parse(a.respondedAt || '') - Date.parse(b.respondedAt || '')
      return Number.isFinite(timeDifference) && timeDifference !== 0 ? timeDifference : 0
    })
  const captainConfirmedCount = confirmed.filter((row) => Boolean(row.captainConfirmedAt)).length
  const confirmedIds = new Set(
    (capacity ? confirmed.slice(0, Math.max(capacity, captainConfirmedCount)) : confirmed).map((row) => row),
  )

  return rows.map((row) => ({
    ...row,
    displayStatus: row.responseStatus === 'in' && !confirmedIds.has(row) ? 'waitlist' as const : row.responseStatus,
  }))
}

export function buildPracticeGoogleCalendarHref(input: {
  title?: string
  teamName: string
  scheduledDate: string
  scheduledTime: string
  scheduledEndTime?: string
  facility: string
  notes?: string
}) {
  const range = buildPracticeCalendarRange(input.scheduledDate, input.scheduledTime, input.scheduledEndTime)
  if (!range) return ''
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: input.title?.trim() || `${input.teamName || 'Team'} practice`,
    dates: `${range.start}/${range.end}`,
    location: input.facility.trim(),
    details: input.notes?.trim() || 'Team practice coordinated in TenAceIQ.',
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

export function buildPracticeIcs(input: {
  title?: string
  uid: string
  teamName: string
  scheduledDate: string
  scheduledTime: string
  scheduledEndTime?: string
  facility: string
  notes?: string
}) {
  const range = buildPracticeCalendarRange(input.scheduledDate, input.scheduledTime, input.scheduledEndTime)
  if (!range) return ''
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TenAceIQ//Team Practice//EN',
    'BEGIN:VEVENT',
    `UID:${escapeIcs(input.uid)}@tenaceiq.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${range.start}`,
    `DTEND:${range.end}`,
    `SUMMARY:${escapeIcs(input.title?.trim() || `${input.teamName || 'Team'} practice`)}`,
    `LOCATION:${escapeIcs(input.facility)}`,
    `DESCRIPTION:${escapeIcs(input.notes?.trim() || 'Team practice coordinated in TenAceIQ.')}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export function buildPracticeCalendarRange(dateValue: string, timeValue: string, endTimeValue = '') {
  const date = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const time = timeValue.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!date || !time) return null
  const day = new Date(`${dateValue.trim()}T00:00:00Z`)
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== dateValue.trim()) return null
  const hour = Number(time[1])
  const minute = Number(time[2])
  if (hour > 23 || minute > 59) return null
  const dateStamp = `${date[1]}${date[2]}${date[3]}`
  const startMinutes = hour * 60 + minute
  const requestedEnd = endTimeValue.trim().match(/^(\d{1,2}):(\d{2})$/)
  const requestedEndHour = requestedEnd ? Number(requestedEnd[1]) : -1
  const requestedEndMinute = requestedEnd ? Number(requestedEnd[2]) : -1
  const requestedEndMinutes = requestedEndHour * 60 + requestedEndMinute
  const endMinutes = requestedEnd && requestedEndHour <= 23 && requestedEndMinute <= 59 && requestedEndMinutes > startMinutes
    ? requestedEndMinutes
    : Math.min(startMinutes + 90, (24 * 60) - 1)
  if (endMinutes <= startMinutes) return null
  const stamp = (minutes: number) => `${dateStamp}T${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}00`
  return { start: stamp(startMinutes), end: stamp(endMinutes) }
}

function escapeIcs(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}
