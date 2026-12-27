import {getAdminApiAuth} from '@/lib/admin-api-auth'
import {schoolAlertsEnabled} from '@/lib/school-safety-alerts'
import {reviewPageSize,safetyPage,type ReviewAction,type SafetyView} from '@/lib/school-safety'
import {uuid} from '@/lib/school-practice'

export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}
const unavailable=(status:number)=>Response.json({ok:false},{status,headers})
async function review(request:Request,change:boolean){
 const auth=await getAdminApiAuth(request)
 if(!auth.ok)return unavailable(auth.response.status)
 const params=new URL(request.url).searchParams
 let view:SafetyView|ReviewAction
 let id:string|null=null,offset=0
 if(change){
  const input=await request.json().catch(()=>null)
  if(params.size||!uuid(input?.id)||!['contact','review'].includes(input.action)||Object.keys(input).length!==2)
   return unavailable(400)
  id=input.id
  view=input.action
 }else{
  const list=params.get('view')??'open',start=params.get('offset')??'0'
  if((list!=='open'&&list!=='history'&&list!=='links')||
    params.size!==Number(params.has('view'))+Number(params.has('offset'))||
    !/^\d{1,9}$/.test(start)||Number(start)%reviewPageSize!==0)return unavailable(400)
  view=list
  offset=Number(start)
 }
 try{
  const {data,error}=await auth.service.rpc('native_school_safety',{
   p_reviewer:auth.userId,p_view:view,p_report:id,p_offset:offset,
  })
  if(error||!data)return unavailable(503)
  if(data.code!=='ok')return unavailable(data.code==='conflict'?409:403)
  if(view==='review')return Response.json({ok:true},{headers})
  if(view==='contact'){
   if(typeof data.email!=='string'||!data.email.trim())return unavailable(503)
   return Response.json({ok:true,email:data.email},{headers})
  }
  return Response.json({ok:true,page:safetyPage(view,offset,data,schoolAlertsEnabled())},{headers})
 }catch{return unavailable(503)}
}
export const GET=(request:Request)=>review(request,false)
export const POST=(request:Request)=>review(request,true)
