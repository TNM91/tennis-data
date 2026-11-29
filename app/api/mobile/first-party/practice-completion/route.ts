import {verifiedAccount,accountClient,accountResponse,readAccountJson} from '@/lib/mobile-account-auth'
import {supabaseKey} from '@/lib/supabase-public-config'
import {CalendarFault} from '@/lib/native-calendar'
import {practiceEventId,practiceSessionId,readPracticeCompletionWrite} from '@/lib/practice-completion-contract'
import {practiceCompletionView,confirmPracticeCompletion} from '@/lib/practice-completion'
export const runtime='nodejs'
export const maxDuration=30
async function handle(request:Request,write:boolean){
 const json=(body:Record<string,unknown>,status=200)=>accountResponse({...body,releaseScope:'first-party'},status,{'Referrer-Policy':'no-referrer'})
 const account=await verifiedAccount(request)
 if(!account)return json({ok:false},401)
 const owner=account.user.id,params=new URL(request.url).searchParams
 let intent,eventId,preferred=''
 try{
  if(write){if(params.size)throw Error();intent=readPracticeCompletionWrite(await readAccountJson(request,2048))}
  else{
   if([...params.keys()].some(key=>!['event','session'].includes(key)||params.getAll(key).length!==1))throw Error()
   eventId=practiceEventId(params.get('event'));if(params.has('session'))preferred=practiceSessionId(params.get('session'))
  }
 }catch{return json({ok:false,message:'Choose a saved practice and review its session.'},400)}
 try{
  const client=accountClient(supabaseKey,account.token)
  const value=intent?await confirmPracticeCompletion(client,owner,intent):await practiceCompletionView(client,owner,eventId!,preferred)
  return json({ok:true,owner,...value})
 }catch(error){if(!(error instanceof CalendarFault))console.error('practice-completion-request-unavailable');return json({ok:false,owner,message:error instanceof CalendarFault?error.message:'Practice completion is unavailable. Refresh to check the saved result.'},error instanceof CalendarFault?error.status:503)}
}
export const GET=(request:Request)=>handle(request,false)
export const POST=(request:Request)=>handle(request,true)
