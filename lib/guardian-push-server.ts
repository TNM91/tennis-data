import 'server-only'
import type {SupabaseClient} from '@supabase/supabase-js'
import {deliverActivityNotifications,nativeActivityPushConfiguration} from './native-activity-push-server'
import {nativeActivityPushToken} from './native-activity-push-token'
import {eligibleRecipients} from './native-social-access'
import {updateId,updateTimestamp} from './native-updates-contract'
import {guardianAlertHref,type guardianEventKey} from './guardian-alert'

type Device={installation_id:string;device_token:string;profile_id:string;updated_at:string;routing:string}
// Keep the provider payload identical across schools, private lessons and topics.
export const guardianPayload=(recipient:string,href:string)=>({
 recipient,href,aps:{alert:{title:'TenAceIQ',body:'Open the app to review an update.'},sound:'default'}
})

export async function testGuardianPhone(service:SupabaseClient,owner:string,id:string,device:Device){
 const config=nativeActivityPushConfiguration()
 if(!config||!device||device.profile_id!==owner||device.installation_id!==id||!updateId(device.routing)||
  !nativeActivityPushToken(device.device_token)||!updateTimestamp(device.updated_at)||
  !(await eligibleRecipients(service,[owner])).has(owner))return false
 const [result]=await deliverActivityNotifications([{device,href:guardianAlertHref(device.routing),
  collapseId:'test-'+device.routing,expiresAt:0}],config,(recipient,href)=>({
   recipient,href,aps:{alert:{title:'TenAceIQ',body:'Test alert. This phone is connected.'},sound:'default'}
  }))
 return result?.result.status===200
}

export async function sendGuardianAlert(service:SupabaseClient,actor:string,event:ReturnType<typeof guardianEventKey>,
 retry?:Map<string,Device>){
 if(!event||!updateId(actor))return
 const config=nativeActivityPushConfiguration()
 if(!config)return
 const {data,error}=await service.rpc('claim_guardian_alert',{p_actor:actor,
  p_input:retry?{...event,retryRoutes:[...retry.keys()]}:event})
  .abortSignal(AbortSignal.timeout(4000)).retry(false)
 if(error||!Array.isArray(data))throw Error('Guardian audience unavailable')
 const devices=(data as Device[]).filter(d=>{
  if(!retry)return true
  const prior=retry.get(d.routing)
  return prior&&prior.profile_id===d.profile_id&&prior.installation_id===d.installation_id&&
   prior.device_token===d.device_token&&prior.updated_at===d.updated_at
 })
 if(!devices.length)return
 if(devices.some(d=>!d||!updateId(d.routing)||!updateId(d.installation_id)||!updateId(d.profile_id)||
   actor===d.profile_id||!nativeActivityPushToken(d.device_token)||!updateTimestamp(d.updated_at))||
   new Set(devices.map(d=>d.installation_id)).size!==devices.length||
   new Set(devices.map(d=>d.device_token)).size!==devices.length)throw Error('Invalid guardian devices')
 // Bound each provider call and recheck account eligibility before delivery.
 for(let i=0;i<devices.length;i+=120){
  const page=devices.slice(i,i+120)
  const eligible=await eligibleRecipients(service,[actor,...page.map(d=>d.profile_id)])
  if(!eligible.has(actor))return
  const requests=page.filter(d=>eligible.has(d.profile_id)).map(device=>({
   device,href:guardianAlertHref(device.routing),collapseId:device.routing,expiresAt:0
  }))
  for(let offset=0;offset<requests.length;offset+=12){
   const results=await deliverActivityNotifications(requests.slice(offset,offset+12),config,guardianPayload)
   await Promise.all(results.filter(r=>r.expired).map(({device})=>service.rpc('expire_guardian_device',{
    p_routing:device.routing,p_installation:device.installation_id,p_version:device.updated_at
   }).abortSignal(AbortSignal.timeout(3000)).retry(false)))
   const failed=results.filter(r=>r.result.status!==200&&!r.expired)
   const transient=retry?[]:failed.filter(r=>[500,502,503,504].includes(r.result.status))
   if(failed.length>transient.length)console.warn('guardian_delivery_incomplete')
   if(transient.length){
    await new Promise(resolve=>setTimeout(resolve,750))
    await sendGuardianAlert(service,actor,event,new Map(transient.map(r=>[r.device.routing,r.device])))
   }
  }
 }
}
