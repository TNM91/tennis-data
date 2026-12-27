import {getAdminApiAuth} from '@/lib/admin-api-auth'
import {isConcern} from '@/lib/school-guardian'
import {uuid} from '@/lib/school-practice'

export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}
const unavailable=(status:number)=>Response.json({ok:false},{status,headers})
async function review(request:Request,resolve:boolean){
 const auth=await getAdminApiAuth(request)
 if(!auth.ok)return unavailable(auth.response.status)
 let id:string|null=null
 if(resolve){
  const input=await request.json().catch(()=>null)
  if(!uuid(input?.id)||Object.keys(input).length!==1)return unavailable(400)
  id=input.id
 }
 try{
  const {data,error}=await auth.service.rpc('native_school_concerns',{p_reviewer:auth.userId,p_resolve:id})
  if(error||!data)return unavailable(503)
  if(data.code!=='ok')return unavailable(resolve?409:403)
  if(!Array.isArray(data.cases)||data.cases.length>50)return unavailable(503)
  const cases=data.cases.map((entry:Record<string,unknown>)=>{
   const {id,topic,school,created_at,email}=entry
   if(!uuid(id)||!isConcern(topic)||typeof school!=='string'||typeof email!=='string'||
      typeof created_at!=='string'||!Number.isFinite(Date.parse(created_at)))throw Error()
   return {id,topic,school,email,created_at}
  })
  return Response.json({ok:true,cases},{headers})
 }catch{return unavailable(503)}
}
export const GET=(request:Request)=>review(request,false)
export const POST=(request:Request)=>review(request,true)
