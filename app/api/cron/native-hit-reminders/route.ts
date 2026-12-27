import {accountClient,accountResponse} from '@/lib/mobile-account-auth'
import {sendDueGroupPracticePush,sendDueNativeHitPush,sendDuePartnerPracticePush} from '@/lib/native-hit-push'
import {nativeActivityPushConfiguration} from '@/lib/native-activity-push-server'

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
  if (!nativeActivityPushConfiguration()) return accountResponse({ok:teamsReady,state:'disabled'},teamsReady?200:503)
  // Partner reminders add one indexed claim per existing tick (96/day), capped
  // at 12 installations. Empty queues require no eligibility or receipt writes.
  const db=accountClient(key)
  const jobs=await Promise.allSettled([sendDueNativeHitPush(db),sendDueGroupPracticePush(db),sendDuePartnerPracticePush(db)])
  let attempted=0,failed=0,ok=teamsReady
  for(const [index,job] of jobs.entries()){
    if(job.status==='rejected'){
      console.error(index===2?'Partner reminder delivery unavailable':index?'Practice reminder delivery unavailable':'Hit reminder delivery unavailable')
      ok=false
    }else{
      attempted+=job.value.attempted
      failed+=job.value.failed
    }
  }
  if(failed)console.warn('Reminder delivery incomplete',{failed})
  return accountResponse({ok,attempted,failed},ok?200:503)
}
