import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {parsePushDevice} from '@/lib/mobile-push-device'
import {updateId} from '@/lib/native-updates-contract'
import {validPhoneChoices} from '@/lib/guardian-alert'

export const runtime='nodejs'
const fail=(status:number)=>accountResponse({ok:false},status)

export async function POST(request:Request){
 if(new URL(request.url).search)return fail(400)
 const account=await verifiedAccount(request)
 if(!account)return fail(401)
 const input=await readAccountJson(request)
 if(!input||Object.keys(input).length!==(input.action==='save'?5:4)||!updateId(input.target)||
    typeof input.action!=='string'||!['read','enable','disable','open','settings','save','test'].includes(input.action)||
    input.action==='save'&&!validPhoneChoices(input.choices))return fail(400)
 const device=parsePushDevice({installationId:input.installationId,secret:input.secret,enabled:false})
 if(!device)return fail(400)
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)return fail(503)
 try{
  const owner=account.user.id
  const extended=['settings','save','test'].includes(input.action)
  const service=accountClient(key)
  const {data,error}=await service.rpc(extended?'guardian_alert_controls':'native_guardian_device',{
   ...(extended?{p_choices:input.choices??null}:{}),
   p_owner:owner,p_installation:device.installationId,p_secret_hash:device.secretHash,
   p_action:input.action,p_target:input.target
  }).retry(false)
  if(error||!data)return fail(503)
  if(data.code==='limited')return fail(429)
  if(data.code!=='ok'||typeof data.enabled!=='boolean'||!updateId(data.scope)||
     (input.action==='open'?!data.enabled:data.scope!==input.target))return fail(403)
  if(extended&&(!data.enabled||!validPhoneChoices(data.choices)))return fail(403)
  if(input.action==='test'){
   const {testGuardianPhone}=await import('@/lib/guardian-push-server')
   if(!await testGuardianPhone(service,owner,device.installationId,data.device))return fail(503)
  }
  return accountResponse({ok:true,owner,scope:data.scope,enabled:data.enabled,...(extended?{choices:data.choices}:{})})
 }catch{return fail(503)}
}
