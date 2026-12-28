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

export async function sendGuardianAlert(service:SupabaseClient,actor:string,event:ReturnType<typeof guardianEventKey>){
 if(!event||!updateId(actor))return
 const config=nativeActivityPushConfiguration()
 if(!config)return
 const {data,error}=await service.rpc('claim_guardian_alert',{p_actor:actor,p_input:event})
  .abortSignal(AbortSignal.timeout(4000)).retry(false)
 if(error||!Array.isArray(data))throw Error('Guardian audience unavailable')
 const devices=data as Device[]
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
   if(results.some(r=>r.result.status!==200))console.warn('guardian_delivery_incomplete')
  }
 }
}
