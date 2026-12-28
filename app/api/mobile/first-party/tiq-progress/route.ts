import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {readPrivateCopy,readPrivateWrite,readProgressItems,type ProgressWrite} from '@/lib/tiq-private-progress'
import {readSkillBook} from '@/lib/tiq-skill-goals'

export const runtime='nodejs'
const fail=(status:number)=>accountResponse({ok:false},status)
async function progress(request:Request,write:boolean){
 const search=new URL(request.url).search
 const goals=search==='?collection=skill-goals'
 if(search&&!goals)return fail(400)
 const read=goals?readSkillBook:readProgressItems
 const auth=await verifiedAccount(request)
 if(!auth)return fail(401)
 let change:ProgressWrite<unknown>|undefined
 if(write){
  try{
   change=readPrivateWrite<unknown>(await readAccountJson(request,goals?65536:147456),read)
   if(goals&&change.kind==='save'){
    const latest=new Date(Date.now()+14*3600000).toISOString().slice(0,10)
    const items=readSkillBook(change.items)
    if(!Object.keys(items).length||Object.entries(items).some(([month,row])=>
     month>latest.slice(0,7)||row.days.some(day=>day>latest)))return fail(400)
   }
  }catch{return fail(400)}
 }
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)return fail(503)
 const owner=auth.user.id
 try{
  const {data,error}=await accountClient(key).rpc(goals?'native_tiq_skill_goals':'native_tiq_private_progress',{
   p_owner:owner,p_kind:change?.kind??'read',p_expected:change?.expected??null,p_items:change?.kind==='save'?change.items:null
  })
  if(error||data?.status!==200)return fail(!error&&data?.status===409?409:503)
  const copy=readPrivateCopy<unknown>(data.copy,read)
  if(change&&(change.kind==='remove')!==(copy===null))return fail(503)
  return accountResponse({ok:true,releaseScope:'first-party',owner,copy,...(goals?{collection:'skill-goals'}:{})})
 }catch{return fail(503)}
}
export function GET(request:Request){return progress(request,false)}
export function POST(request:Request){return progress(request,true)}
