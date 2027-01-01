import { createCalendarFeedToken, hashCalendarFeedToken } from '@/lib/calendar-feed-tokens'
import { apiServerError } from '@/lib/api-error-response'
import { getCoachApiAuth } from '@/lib/coach-api-auth'

export const runtime = 'nodejs'

type CalendarLinkBody = {
  studentLinkId?: unknown
}

type CoachStudentCalendarLinkRow = {
  id?: string | null
  player_name?: string | null
  player_user_id?: string | null
}

type CoachStudentCalendarFeedStatusRow = {
  scope_id?: string | null
  created_at?: string | null
  last_used_at?: string | null
  updated_at?: string | null
}

function cleanText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export async function GET(request: Request) {
  const auth = await getCoachApiAuth(request, request.method === 'GET' ? 'pro' : 'student')
  if (!auth.ok) return auth.response

  const { data, error } = await auth.supabase
    .from('calendar_feed_tokens')
    .select('scope_id, created_at, last_used_at, updated_at')
    .eq('scope_type', 'coach_student')
    .eq('owner_user_id', auth.userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) {
    return apiServerError('Could not load coach calendar links', error, 'Calendar links are temporarily unavailable.')
  }

  const rows = (data ?? []) as CoachStudentCalendarFeedStatusRow[]
  return Response.json({
    ok: true,
    feeds: rows
      .filter((row) => cleanText(row.scope_id))
      .map((row) => ({
        studentLinkId: cleanText(row.scope_id),
        createdAt: row.created_at ?? null,
        lastUsedAt: row.last_used_at ?? null,
        updatedAt: row.updated_at ?? null,
      })),
  })
}

export async function POST(request: Request) {
  const auth = await getCoachApiAuth(request, request.method === 'GET' ? 'pro' : 'student')
  if (!auth.ok) return auth.response

  let body: CalendarLinkBody
  try {
    body = (await request.json()) as CalendarLinkBody
  } catch {
    return Response.json({ ok: false, message: 'Invalid calendar link request.' }, { status: 400 })
  }

  const studentLinkId = cleanText(body.studentLinkId)
  if (auth.freeSlot && (auth.freeSlot.id !== studentLinkId || auth.freeSlot.paused)) return Response.json({ok:false},{status:402})
  if (!studentLinkId) {
    return Response.json({ ok: false, message: 'Student link id is required.' }, { status: 400 })
  }

  const { data: studentData, error: studentError } = await auth.supabase
    .from('coach_player_links')
    .select('id, player_name, player_user_id')
    .eq('id', studentLinkId)
    .eq('coach_user_id', auth.userId)
    .maybeSingle()

  if (studentError) return apiServerError('Could not load coach student calendar target', studentError, 'That student calendar is temporarily unavailable.')

  const student = studentData as CoachStudentCalendarLinkRow | null
  if (!student?.id) {
    return Response.json({ ok: false, message: 'Student link was not found.' }, { status: 404 })
  }

  const token = createCalendarFeedToken()
  const tokenHash = hashCalendarFeedToken(token)
  const now = new Date().toISOString()

  const { error: revokeError } = await auth.supabase
    .from('calendar_feed_tokens')
    .update({ status: 'revoked', updated_at: now })
    .eq('scope_type', 'coach_student')
    .eq('scope_id', studentLinkId)
    .eq('owner_user_id', auth.userId)
    .eq('status', 'active')

  if (revokeError) {
    return apiServerError('Could not revoke coach calendar link', revokeError, 'The calendar link could not be refreshed.')
  }

  const { error: insertError } = await auth.supabase
    .from('calendar_feed_tokens')
    .insert({
      token_hash: tokenHash,
      scope_type: 'coach_student',
      scope_id: studentLinkId,
      owner_user_id: auth.userId,
      viewer_user_id: student.player_user_id,
      status: 'active',
      updated_at: now,
    })

  if (insertError) {
    return apiServerError('Could not create coach calendar link', insertError, 'The calendar link could not be created.')
  }

  const calendarUrl = new URL(
    `/api/calendar/coach-student/${encodeURIComponent(studentLinkId)}/calendar.ics`,
    request.url,
  )
  calendarUrl.searchParams.set('token', token)

  return Response.json({
    ok: true,
    calendarUrl: calendarUrl.toString(),
    studentName: cleanText(student.player_name) || 'Student',
  })
}

export async function DELETE(request: Request) {
  const auth = await getCoachApiAuth(request, request.method === 'GET' ? 'pro' : 'student')
  if (!auth.ok) return auth.response

  const url = new URL(request.url)
  const studentLinkId = cleanText(url.searchParams.get('studentLinkId'))
  if (auth.freeSlot && (auth.freeSlot.id !== studentLinkId || auth.freeSlot.paused)) return Response.json({ok:false},{status:402})
  if (!studentLinkId) {
    return Response.json({ ok: false, message: 'Student link id is required.' }, { status: 400 })
  }

  const { data: studentData, error: studentError } = await auth.supabase
    .from('coach_player_links')
    .select('id')
    .eq('id', studentLinkId)
    .eq('coach_user_id', auth.userId)
    .maybeSingle()

  if (studentError) return apiServerError('Could not load coach student calendar target', studentError, 'That student calendar is temporarily unavailable.')

  const student = studentData as CoachStudentCalendarLinkRow | null
  if (!student?.id) {
    return Response.json({ ok: false, message: 'Student link was not found.' }, { status: 404 })
  }

  const { error: revokeError } = await auth.supabase
    .from('calendar_feed_tokens')
    .update({ status: 'revoked', updated_at: new Date().toISOString() })
    .eq('scope_type', 'coach_student')
    .eq('scope_id', studentLinkId)
    .eq('owner_user_id', auth.userId)
    .eq('status', 'active')

  if (revokeError) {
    return apiServerError('Could not revoke coach calendar link', revokeError, 'The calendar link could not be revoked.')
  }

  return Response.json({ ok: true })
}
