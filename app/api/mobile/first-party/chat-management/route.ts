import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {readChatManagement,readChatManagementAction} from '@/lib/chat-management-contract'
import {teamChatMessageId} from '@/lib/team-chat-cursor'

export const runtime='nodejs'
export const maxDuration=20
const reply=(body:object,status=200)=>accountResponse({releaseScope:'first-party',...body},status,{'Referrer-Policy':'no-referrer'})
async function handle(request:Request,write:boolean){
 const account=await verifiedAccount(request)
 if(!account)return reply({ok:false,message:'Sign in again to manage Chats.'},401)
 let action:ReturnType<typeof readChatManagementAction>|undefined,room:string
 try{
  const query=new URL(request.url).searchParams
  if(write){if(query.size)throw Error();action=readChatManagementAction(await readAccountJson(request,1000));room=action.room}
  else{if(query.size!==1||query.getAll('room').length!==1||!teamChatMessageId(query.get('room')))throw Error();room=query.get('room')!.toLowerCase()}
 }catch{return reply({ok:false,message:'Choose a chat action.'},400)}
 try{
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if(!key)throw Error()
  const {data,error}=await accountClient(key).rpc('native_chat_management',{p_owner:account.user.id,p_room:room,p_action:action?.action??'view',p_target:action&&'target'in action?action.target:null}).retry(false)
  if(error)throw Error()
  if(data?.code!=='ok')return reply({ok:false,message:data?.code==='forbidden'?'This chat or action is no longer available.':'Chat details changed. Refresh before continuing.'},data?.code==='forbidden'?403:409)
  return reply({ok:true,owner:account.user.id,room,...(action?{action:action.action,...('target'in action?{target:action.target}:{})}:{details:readChatManagement(data.details,room)})})
 }catch{return reply({ok:false,message:'The chat action could not be confirmed. Refresh chat access before trying again.'},503)}
}
export const GET=(request:Request)=>handle(request,false)
export const POST=(request:Request)=>handle(request,true)
