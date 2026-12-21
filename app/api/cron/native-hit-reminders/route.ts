import {accountClient,accountResponse} from '@/lib/mobile-account-auth'
import {nativeHitPushConfigured,sendDueNativeHitPush} from '@/lib/native-hit-push'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function GET(request: Request) {
  const secret=process.env.CRON_SECRET?.trim()
  if (!secret || request.headers.get('authorization')!=='Bearer '+secret) return accountResponse({ok:false},401)
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!key) return accountResponse({ok:false},503)
  // Reuse the existing 15-minute tick. This runs even when OS push is disabled.
  let teamsReady=false
  try {
    const {data,error}=await accountClient(key).rpc('deliver_team_alert_batch').retry(false)
    teamsReady=!error&&Number.isInteger(data?.shortages)&&Number.isInteger(data?.teams)
  } catch { teamsReady=false }
  if(!teamsReady)console.error('Team match reminders unavailable')
  if (!nativeHitPushConfigured()) return accountResponse({ok:teamsReady,state:'disabled'},teamsReady?200:503)
  try {
    const result=await sendDueNativeHitPush(accountClient(key))
    if (result.failed) console.warn('Hit reminder delivery incomplete',{failed:result.failed})
    return accountResponse({ok:teamsReady,...result},teamsReady?200:503)
  } catch {
    console.error('Hit reminder delivery unavailable')
    return accountResponse({ok:false},503)
  }
}
