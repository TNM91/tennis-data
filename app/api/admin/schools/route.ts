import {getAdminApiAuth} from '@/lib/admin-api-auth'
import {setupPage,validSetupInput} from '@/lib/school-setup'
import {uuid} from '@/lib/school-practice'

export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}
const unavailable=(status:number,reason='unavailable')=>Response.json({ok:false,reason},{status,headers})

// Keep names, email addresses and verification details out of query strings.
export async function POST(request:Request){
 const auth=await getAdminApiAuth(request)
 if(!auth.ok)return unavailable(auth.response.status)
 const input=await request.json().catch(()=>null)
 if(new URL(request.url).search||!validSetupInput(input))return unavailable(400,'invalid')
 try{
  const {data,error}=await auth.service.rpc(input.action==='lesson'?'native_lesson_setup':'native_school_setup',{p_operator:auth.userId,p_input:input})
  if(error||!data)return unavailable(503)
  if(data.code==='same_name'||data.code==='conflict')return unavailable(409,data.code)
  if(data.code==='invalid')return unavailable(400,'invalid')
  if(data.code!=='ok')return unavailable(403)
  const {action,offset}=input
  if(action==='catalog'||action==='legacy'||action==='duties'||action==='program')
   return Response.json({ok:true,page:setupPage(data,action,offset)},{headers})
  if(!uuid(data.receipt))return unavailable(503)
  return Response.json({ok:true,receipt:data.receipt},{headers})
 }catch{return unavailable(503)}
}
