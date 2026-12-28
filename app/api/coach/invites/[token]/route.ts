import {accountClient, verifiedAccount} from '@/lib/mobile-account-auth'
import {socialAccess} from '@/lib/native-social-access'
import {supabaseKey} from '@/lib/supabase-public-config'
import {acceptCoachInvitation, CoachInviteAcceptanceFault, readCoachInvitationForPlayer} from '@/lib/coach-invite-acceptance'

export const runtime = 'nodejs'

function json(body: unknown, status = 200) {
  return Response.json(body, {status, headers: {
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'Vary': 'Authorization',
  }})
}

type Context = { params: Promise<{ token: string }> }

async function invitation(request: Request, context: Context, accept: boolean) {
  const token = (await context.params).token?.trim() ?? ''
  if (!/^[a-zA-Z0-9_.:-]{1,120}$/.test(token)) return json({ok: false, message: 'Check your invite link.'}, 400)

  // Both verbs require a confirmed email and the same communication check.
  // A link preview, even one with a valid token, must never read the invitation.
  const account = await verifiedAccount(request)
  if (!account) return json({ok: false, message: 'Sign in with your verified account and check your communication settings.'}, 401)
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!key) return json({ok: false, message: 'Coach invites are temporarily unavailable.'}, 503)

  try {
    const service = accountClient(key)
    if (accept) {
      await acceptCoachInvitation(service, token, account.user)
      return json({ok: true})
    }

    const {invite, link, resuming} = await readCoachInvitationForPlayer(service, token, account.user)
    // Never expose a coach's note or roster entry on an open link or to an
    // older account that hasn't completed the age screen.
    const addressed = Boolean(invite.invite_email?.trim())
    const personal = addressed && await socialAccess(accountClient(supabaseKey, account.token), true)
    const student = personal ? link?.data : null
    const accepted = resuming && (!invite.student_link_id || link?.data?.player_user_id === account.user.id)
    return json({
      ok: true,
      invite: {
        status: accepted ? 'accepted' : 'pending',
        inviteEmail: addressed ? account.user.email : '',
        message: personal ? invite.message : '',
      },
      student: student ? {playerName: student.player_name, levelLabel: student.level_label} : null,
    })
  } catch (error) {
    if (error instanceof CoachInviteAcceptanceFault) return json({ok: false, message: error.message}, error.status)
    return json({ok: false, message: 'Refresh the invitation and try again.'}, 503)
  }
}

export function GET(request: Request, context: Context) {
  return invitation(request, context, false)
}

export function POST(request: Request, context: Context) {
  return invitation(request, context, true)
}
