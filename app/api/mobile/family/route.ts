import {centerIntent} from '@/lib/family-center'
import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {familyChange,familyState,safetyRequest,safetyItems} from '@/lib/family-contract'
import {plannerIntent,dashboardIntent} from '@/lib/school-lineup'
import {schoolRequest,schoolBoard} from '@/lib/school-dashboard'
import {drillIntent} from '@/lib/school-practice'
import {guardianIntent} from '@/lib/school-guardian'

export const runtime='nodejs'
const unavailable=(status:number)=>accountResponse({ok:false},status)

async function handle(request:Request,write:boolean){
 if(new URL(request.url).search)return unavailable(400)
 const account=await verifiedAccount(request)
 if(!account)return unavailable(401)
 const body=write?await readAccountJson(request):null
 const intent=write?familyChange(body)??safetyRequest(body)??schoolRequest(body):{action:'read' as const}
 if(!intent)return unavailable(400)
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)return unavailable(503)
 try{
  if(intent.action==='school'){
   const rpc=intent.intent==='cancelSeen'?'native_guardian_cancellation':
    centerIntent(intent.intent)?'native_family_center':
    guardianIntent(intent.intent)||intent.intent==='drillConsent'?'native_guardian_activity':
    drillIntent(intent.intent)?'native_school_drills':
    plannerIntent(intent.intent)||dashboardIntent(intent.intent)?'native_school_lineup':
    intent.intent==='week'?'native_school_week':intent.intent==='season'?'native_school_season':'native_school_program'
   const {data,error}=await accountClient(key).rpc(rpc,{
    p_owner:account.user.id,p_input:intent
   }).retry(false)
   if(error||!data)return unavailable(503)
   if(data.code!=='ok')return unavailable(data.code==='conflict'?409:403)
   return accountResponse({ok:true,owner:account.user.id,board:schoolBoard(data,intent.scope,intent.intent)})
  }
  if(intent.action==='safety'){
   const {data,error}=await accountClient(key).rpc('native_prior_chat_safety',{
    p_owner:account.user.id,p_action:intent.intent,p_message:intent.id??null
   }).retry(false)
   if(error||!data)return unavailable(503)
   if(data.code!=='ok')return unavailable(403)
   return accountResponse({ok:true,owner:account.user.id,items:intent.intent==='read'?safetyItems(data.items):[]})
  }
  const {action,...input}=intent
  const {data,error}=await accountClient(key).rpc('native_family_access',{
   p_owner:account.user.id,p_action:action,p_input:input,
  }).retry(false)
  if(error||!data)return unavailable(503)
  if(data.code==='unavailable')return unavailable(403)
  if(data.code!=='ok')return unavailable(503)
  return accountResponse({ok:true,owner:account.user.id,...familyState(data)})
 }catch{return unavailable(503)}
}
export const GET=(request:Request)=>handle(request,false)
export const POST=(request:Request)=>handle(request,true)
