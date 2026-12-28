import type {SupabaseClient} from '@supabase/supabase-js'
import {uuid} from './school-practice'

export function schoolAlertsEnabled(){
 return process.env.SCHOOL_SAFETY_ALERTS_ENABLED==='true'&&!!process.env.RESEND_API_KEY?.trim()&&
  !!process.env.CRON_SECRET?.trim()&&!!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
}

type Stage='initial'|'escalation'
type Summary={accepted:number;uncovered:boolean;failed:number}

async function notify(stage:Stage,address:string,delivery:string,key:string,send:typeof fetch){
 // A user with multiple school roles may be using a shared device. Do not
 // include the school, report ID, category, names or any access token.
 const subject=stage==='initial'?'School safety review requested':'Overdue school safety review'
 const intro=stage==='initial'?'A guardian report needs review.':'A guardian report has been open for at least 24 hours and needs a second reviewer.'
 const response=await send('https://api.resend.com/emails',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
  headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'school-safety-'+delivery},
  body:JSON.stringify({
   from:process.env.TENACEIQ_EMAIL_FROM?.trim()||'TenAceIQ <notifications@tenaceiq.com>',
   to:[address],subject,
   text:intro+' Sign in to review the latest open reports privately.\n\nhttps://www.tenaceiq.com/admin/school-safety\n\nKeep case details out of email and team chat.',
  }),
 })
 if(!response.ok)return false
 const result:unknown=await response.json()
 return !!result&&typeof result==='object'&&'id' in result&&typeof result.id==='string'&&!!result.id.trim()
}

export async function runSchoolAlerts(service:SupabaseClient,key:string,send:typeof fetch=fetch):Promise<Summary>{
 const summary:Summary={accepted:0,uncovered:false,failed:0}
 const call=async(action:string,token:string|null)=>{
  const {data,error}=await service.rpc('native_school_alerts',{p_action:action,p_token:token}).abortSignal(AbortSignal.timeout(6000))
  if(error||!data)throw Error('Safety alert unavailable')
  return data
 }
 // At most two digests per run. Always give overdue cases the first slot.
 for(const stage of ['escalation','initial'] as const){
  try{
   const job=await call(stage,null)
   if(typeof job.uncovered!=='boolean')throw Error()
   summary.uncovered ||= job.uncovered
   if(job.code==='idle')continue
   if(job.code!=='send'||!uuid(job.token)||!uuid(job.delivery))throw Error()
   let accepted=false
   try{
    if(typeof job.recipient==='string'&&/^[^@\s,;<>]+@[^@\s,;<>]+$/.test(job.recipient))
     accepted=await notify(stage,job.recipient,job.delivery,key,send)
   }catch{ /* The lease and provider key allow a bounded retry. */ }
   const ack=await call(accepted?'accepted':'retry',job.token)
   if(ack.code!=='ok'||!accepted)throw Error()
   summary.accepted++
  }catch{
   // Never include provider payloads or email addresses in logs.
   summary.failed++
  }
 }
 return summary
}
