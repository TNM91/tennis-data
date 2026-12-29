import {verifiedAccount,accountClient,accountResponse,readAccountJson} from '@/lib/mobile-account-auth'
import {supabaseKey} from '@/lib/supabase-public-config'
import {challengeBest,challengeQuery,readChallenge,readPartnerVote} from '@/lib/partner-challenge'
import {practiceCompletionView} from '@/lib/practice-completion'
import {CalendarFault} from '@/lib/native-calendar'

export const runtime='nodejs'
export const maxDuration=30

async function handle(request:Request,write:boolean){
 const reply=(body:Record<string,unknown>,status=200)=>accountResponse({...body,releaseScope:'first-party'},status,
  {'Referrer-Policy':'no-referrer','Cache-Control':'private, no-store'})
 const fail=(status:number)=>reply({ok:false},status)
 const account=await verifiedAccount(request)
 if(!account)return fail(401)
 const owner=account.user.id,params=new URL(request.url).searchParams
 let input
 try{
  if(write&&params.size)return fail(400)
  input=write?readPartnerVote(await readAccountJson(request,1024)):challengeQuery(params)
 }catch{return fail(400)}
 try{
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if(!key)return fail(503)
  let verified
  if(input.action==='count'){
   // Never accept a client-supplied session, score, calendar revision or player.
   const view=await practiceCompletionView(accountClient(supabaseKey,account.token),owner,input.event)
   if(view.completion?.state!=='completed'||!view.session)return fail(409)
   verified={session:view.session.id,updatedAt:view.item.updatedAt}
  }
  const {data,error}=await accountClient(key).rpc('native_partner_challenge',{
   p_owner:owner,p_input:{...input,...verified}
  }).retry(false)
  if(error)throw Error()
  if(data?.code==='forbidden')return fail(403)
  if(data?.code==='stale')return fail(409)
  if(data?.code!=='ok')throw Error()
  if(input.action==='medals')return reply({ok:true,owner,best:challengeBest(data)})
  return reply({ok:true,owner,practice:input.practice,event:input.event,challenge:readChallenge(data)})
 }catch(error){
  if(error instanceof CalendarFault)return fail(error.status)
  console.warn('partner-challenge-unavailable')
  return fail(503)
 }
}
export const GET=(request:Request)=>handle(request,false)
export const POST=(request:Request)=>handle(request,true)
