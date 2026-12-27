import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {parsePushDevice} from '@/lib/mobile-push-device'
import {nativeHitPushConfigured} from '@/lib/native-hit-push'
import {groupPracticePushHeader} from '@/lib/group-practice-contract'
import {partnerPracticeHeader} from '@/lib/partner-practice'
import {scorePushHeader} from '@/lib/match-score-alerts'
import {coachActivityHeader,coachActivityVersion} from '@/lib/coach-activity'

export const runtime = 'nodejs'

export async function GET(request:Request) {
  if (!await verifiedAccount(request)) return accountResponse({ok:false},401)
  return accountResponse({ok:true,available:nativeHitPushConfigured()})
}

export async function POST(request:Request) {
  const account=await verifiedAccount(request)
  if (!account) return accountResponse({ok:false},401)
  const device=parsePushDevice(await readAccountJson(request))
  if (!device) return accountResponse({ok:false},400)
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!key || device.enabled&&!nativeHitPushConfigured()) return accountResponse({ok:false},503)
  try {
    const practices=request.headers.get(groupPracticePushHeader)==='1'
    const scores=practices&&request.headers.get(scorePushHeader)==='1'
    const partner=scores&&request.headers.get(partnerPracticeHeader)==='1'
    const {data,error}=await accountClient(key).rpc(partner?'bind_native_partner_push':scores?'bind_native_score_push':practices?'bind_native_practice_push':'bind_native_hit_push',{
      ...(practices?{p_android:false}:{}),
      p_installation:device.installationId,p_secret_hash:device.secretHash,
      p_profile:account.user.id,p_token:device.token,p_enabled:device.enabled,
      p_coach_activity:request.headers.get(coachActivityHeader)===coachActivityVersion,
    }).retry(false)
    return accountResponse({ok:data===true&&!error},error?503:data===true?200:409)
  } catch { return accountResponse({ok:false},503) }
}
