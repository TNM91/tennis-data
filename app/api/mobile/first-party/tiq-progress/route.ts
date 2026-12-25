import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {readProgressCopy,readProgressWrite,type ProgressWrite} from '@/lib/tiq-private-progress'

export const runtime='nodejs'
const fail=(status:number)=>accountResponse({ok:false},status)
async function progress(request:Request,write:boolean){
 if(new URL(request.url).search)return fail(400)
 const auth=await verifiedAccount(request)
 if(!auth)return fail(401)
 let change:ProgressWrite|undefined
 if(write){
  try{change=readProgressWrite(await readAccountJson(request,147456))}catch{return fail(400)}
 }
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)return fail(503)
 const owner=auth.user.id
 try{
  const {data,error}=await accountClient(key).rpc('native_tiq_private_progress',{
   p_owner:owner,p_kind:change?.kind??'read',p_expected:change?.expected??null,p_items:change?.kind==='save'?change.items:null
  })
  if(error||data?.status!==200)return fail(!error&&data?.status===409?409:503)
  const copy=readProgressCopy(data.copy)
  if(change&&(change.kind==='remove')!==(copy===null))return fail(503)
  return accountResponse({ok:true,releaseScope:'first-party',owner,copy})
 }catch{return fail(503)}
}
export function GET(request:Request){return progress(request,false)}
export function POST(request:Request){return progress(request,true)}
