import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {parsePushDevice} from '@/lib/mobile-push-device'
import {updateId} from '@/lib/native-updates-contract'

export const runtime='nodejs'
const fail=(status:number)=>accountResponse({ok:false},status)

export async function POST(request:Request){
 if(new URL(request.url).search)return fail(400)
 const account=await verifiedAccount(request)
 if(!account)return fail(401)
 const input=await readAccountJson(request)
 if(!input||Object.keys(input).length!==4||!updateId(input.target)||
    typeof input.action!=='string'||!['read','enable','disable','open'].includes(input.action))return fail(400)
 const device=parsePushDevice({installationId:input.installationId,secret:input.secret,enabled:false})
 if(!device)return fail(400)
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)return fail(503)
 try{
  const owner=account.user.id
  const {data,error}=await accountClient(key).rpc('native_guardian_device',{
   p_owner:owner,p_installation:device.installationId,p_secret_hash:device.secretHash,
   p_action:input.action,p_target:input.target
  }).retry(false)
  if(error||!data)return fail(503)
  if(data.code!=='ok'||typeof data.enabled!=='boolean'||!updateId(data.scope)||
     (input.action==='open'?!data.enabled:data.scope!==input.target))return fail(403)
  return accountResponse({ok:true,owner,scope:data.scope,enabled:data.enabled})
 }catch{return fail(503)}
}
