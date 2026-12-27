import {accountClient} from '@/lib/mobile-account-auth'
import {runSchoolAlerts} from '@/lib/school-safety-alerts'

export const runtime='nodejs'
export const maxDuration=60
const headers={'Cache-Control':'private, no-store'}
const unavailable=(status:number)=>Response.json({ok:false},{status,headers})

export async function GET(request:Request){
 const secret=process.env.CRON_SECRET?.trim()
 if(!secret||request.headers.get('authorization')!=='Bearer '+secret)return unavailable(401)
 if(process.env.SCHOOL_SAFETY_ALERTS_ENABLED!=='true')return Response.json({ok:true,enabled:false},{headers})
 const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),mailKey=process.env.RESEND_API_KEY?.trim()
 if(!serviceKey||!mailKey)return unavailable(503)
 try{
  const result=await runSchoolAlerts(accountClient(serviceKey),mailKey)
  const ok=!result.failed&&!result.uncovered
  return Response.json({ok,...result},{status:ok?200:503,headers})
 }catch{return unavailable(503)}
}
