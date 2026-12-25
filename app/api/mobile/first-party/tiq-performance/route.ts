import {accountClient,accountResponse,verifiedAccount} from '@/lib/mobile-account-auth'
import {evaluatePerformance} from '@/lib/tiq-performance'

export const runtime='nodejs'

export async function GET(request:Request){
 if(new URL(request.url).search)return accountResponse({ok:false},400)
 try{
  const account=await verifiedAccount(request)
  if(!account)return accountResponse({ok:false},401)
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if(!key)return accountResponse({ok:false},503)
  const owner=account.user.id
  const {data,error}=await accountClient(key).rpc('native_tiq_evidence',{p_owner:owner}).retry(false)
  if(error||!Array.isArray(data?.rows)||typeof data.limited!=='boolean')return accountResponse({ok:false},503)
  const {report}=evaluatePerformance(data.rows,owner,new Date().toISOString().slice(0,10),data.limited)
  return accountResponse({ok:true,owner,report})
 }catch{return accountResponse({ok:false},503)}
}
