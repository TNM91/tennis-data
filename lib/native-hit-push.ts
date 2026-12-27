import 'server-only'
import {eligibleRecipients} from './native-social-access'
import type {SupabaseClient} from '@supabase/supabase-js'
import {deliverActivityNotifications,nativeActivityPushConfiguration} from './native-activity-push-server'
import {nativeActivityPushToken} from './native-activity-push-token'
import {teamChatMessageId} from './team-chat-cursor'

export {nativePushConfigured as nativeHitPushConfigured} from './native-chat-push-server'

type Claim={
  reminder_id:string;attempt_id:string;installation_id:string;profile_id:string;device_token:string;
  updated_at:string;room_id:string;hit_id?:string;practice_id?:string;starts_at:string;offer_until?:string|null;
}
function nativeHitPayload(recipient:string,href:string) {
  return {aps:{alert:{title:'TenAceIQ',body:'Your hitting plan is coming up.'},sound:'default'},recipient,href}
}

function practicePayload(recipient:string,href:string,offer:boolean) {
  const body=offer?'A practice spot is on hold for you. Tap to review it.':'Your group practice is coming up.'
  return {aps:{alert:{title:'TenAceIQ',body},sound:'default'},recipient,href}
}

export const sendDueNativeHitPush=(service:SupabaseClient,hit?:string)=>sendDue(service,'hit',hit)
export const sendDueGroupPracticePush=(service:SupabaseClient,practice?:string)=>sendDue(service,'practice',practice)
export const sendDuePartnerPracticePush=(service:SupabaseClient)=>sendDue(service,'partner')

async function sendDue(service:SupabaseClient,kind:'hit'|'practice'|'partner',eventId?:string) {
  const config=nativeActivityPushConfiguration()
  if (!config) return {attempted:0,failed:0}
  const rpc=kind==='partner'?'partner_practice_push':kind==='practice'?'group_practice_push':'native_hit_push'
  const target=kind==='hit'?'hit_id':'practice_id'
  const args=eventId?{[kind==='practice'?'p_practice':'p_hit']:eventId}:{}
  const claim=await service.rpc('claim_'+rpc,args).abortSignal(AbortSignal.timeout(5000)).retry(false)
  if (claim.error || !Array.isArray(claim.data) || claim.data.length>12) throw Error('Reminder claim unavailable')
  const rows=claim.data as Claim[]
  if (rows.some(row=>!row||![row.reminder_id,row.attempt_id,row.installation_id,row.profile_id,row.room_id,row[target]].every(teamChatMessageId)
      || !nativeActivityPushToken(row.device_token) || !Number.isFinite(Date.parse(row.starts_at))
      || (kind==='practice'&&eventId&&(row.practice_id!==eventId||!row.offer_until))
      || (row.offer_until!=null&&(kind!=='practice'||!Number.isFinite(Date.parse(row.offer_until))||Date.parse(row.offer_until)>Date.parse(row.starts_at)))
      || !Number.isFinite(Date.parse(row.updated_at)))) throw Error('Invalid reminder claim')
  if (!rows.length) return {attempted:0,failed:0}
  const current=await service.rpc(rpc+'_current',{
    p_reminders:rows.map(row=>row.reminder_id),p_attempts:rows.map(row=>row.attempt_id),
    p_device_versions:rows.map(row=>row.updated_at),
  }).abortSignal(AbortSignal.timeout(4000)).retry(false)
  if (current.error || !Array.isArray(current.data) || current.data.length>rows.length) throw Error('Reminder eligibility unavailable')
  const eligible=new Set(current.data.map(row=>row.attempt_id))
  const allowed=await eligibleRecipients(service,rows.filter(row=>eligible.has(row.attempt_id)).map(row=>row.profile_id))
  const offers=new Set<string>()
  const requests=rows.filter(row=>allowed.has(row.profile_id)&&eligible.has(row.attempt_id)
    &&Date.parse(row.offer_until??row.starts_at)>Date.now()).map(row=>{
    const href='/chats?room='+row.room_id+'&'+(kind==='hit'?'hit':'practice')+'='+row[target]
    if(row.offer_until)offers.add(row.profile_id+href)
    return {device:row,href,collapseId:kind==='hit'?row.room_id:row.practice_id!,expiresAt:0}
  })
  const outcomes=await deliverActivityNotifications(requests,config,kind==='partner'
    ?(recipient,href)=>({aps:{alert:{title:'TenAceIQ',body:'Your practice is coming up.'},sound:'default'},recipient,href})
    :kind==='practice'
    ?(recipient,href)=>practicePayload(recipient,href,offers.has(recipient+href)):nativeHitPayload)
  const finished=await Promise.allSettled(outcomes.flatMap(({device,result,expired})=>{
    const code=result.status
    const retry=code===0||code===429||code>=500||code===403
    return retry?[]:[service.rpc('finish_'+rpc,{p_reminder:device.reminder_id,p_installation:device.installation_id,
      p_attempt:device.attempt_id,p_expired_at:expired?device.updated_at:null}).abortSignal(AbortSignal.timeout(4000)).retry(false)]
  }))
  if (finished.some(result=>result.status==='rejected'||result.value.error)) throw Error('Reminder receipt unavailable')
  return {attempted:outcomes.length,failed:outcomes.filter(x=>x.result.status!==200).length}
}
