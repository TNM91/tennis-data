import {timingSafeEqual} from 'node:crypto'
import {runGooglePurchaseLifecycle} from '@/lib/google-purchase-lifecycle'
export const runtime='nodejs'
export const maxDuration=180
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET?.trim(),actual=request.headers.get('authorization')??''
 const expected=secret?'Bearer '+secret:''
 if(!secret||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({ok:false},{status:401,headers:{'Cache-Control':'no-store'}})
 try{
  const result=await runGooglePurchaseLifecycle()
  if(result.enabled&&result.failed)console.warn('Google purchase lifecycle incomplete',{checked:result.checked,failed:result.failed})
  return Response.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}})
 }catch{console.error('Google purchase lifecycle unavailable');return Response.json({ok:false},{status:503,headers:{'Cache-Control':'no-store'}})}
}
