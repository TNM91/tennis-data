import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner} from './captain-scenarios-data'
import {chatManagementPath,chatManagementPrompt,readChatManagement,type ChatManagement,type ChatManagementAction} from '../../lib/chat-management-contract'
import {html} from './html'
import {chatMemberFinderHtml,mountChatMemberFinder,type ChatMemberFind} from './chat-management-members'
import {chatSheetHeader,chatSheetIdentity,chatSheetButtonIcon} from './chat-sheet-ui'

export type ChatManagementResult='none'|'members'|'left'|'deleted'|'hidden'|'access'
export function openChatManagement(client:SupabaseClient,owner:string,room:string,current:()=>boolean,options:{hide:()=>void;invite?:()=>void;closed:(result:ChatManagementResult)=>void}){
 const dialog=document.createElement('dialog');dialog.className='chat-post-dialog chat-management-dialog native-chat-sheet';dialog.setAttribute('aria-label','Manage chat')
 const origin=document.activeElement instanceof HTMLElement?document.activeElement:null
 let disposed=false,busy=false,details:ChatManagement|null=null,pending:ChatManagementAction|null=null,uncertain=false,changed=false,notice='',failed=false,epoch=0
 const memberFind:ChatMemberFind={query:'',filter:'all'}
 let memberTarget='',memberScroll=0
 const active=()=>!disposed&&current()&&dialog.isConnected
 const dispose=()=>{if(disposed)return;disposed=true;epoch++;dialog.remove()}
 const close=(result:ChatManagementResult=uncertain?'access':changed?'members':'none')=>{if(busy||!active())return;dispose();options.closed(result);if(current()&&origin?.isConnected)origin.focus({preventScroll:true})}
 const focus=()=>{dialog.scrollTop=0;dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})}
 const focusMember=(refresh=false)=>{
  const target=refresh?dialog.querySelector<HTMLElement>('[data-management-refresh]'):memberTarget?dialog.querySelector<HTMLElement>(`[data-management-member="${memberTarget}"]`):null
  const fallback=dialog.querySelector<HTMLElement>('[data-management-member-status]')
  if(!target&&!fallback){focus();return}
  dialog.scrollTop=memberScroll;const element=target??fallback!;element.focus({preventScroll:true});element.scrollIntoView({block:'nearest'})
 }
 const request=async(action?:ChatManagementAction)=>{
  const session=await scenarioOwner(client,owner,active)
  const response=await CapacitorHttp.request({url:'https://www.tenaceiq.com'+chatManagementPath+(action?'':'?'+new URLSearchParams({room})),method:action?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',...(action?{'Content-Type':'application/json'}:{})},...(action?{data:action}:{}),responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:20000})
  await scenarioOwner(client,owner,active)
  if(response.status===403)return null
  if(response.status!==200||response.data?.ok!==true||response.data.owner!==owner||response.data.room!==room||response.data.releaseScope!=='first-party'||action&&(response.data.action!==action.action||'target'in action&&response.data.target!==action.target))throw Error('The chat action could not be confirmed. Refresh chat access before continuing.')
  return action?true:readChatManagement(response.data.details,room)
 }
 async function load(keepMembers:false|'member'|'refresh'=false,savedNotice=''){
  if(!active()||busy)return
  const attempt=++epoch;busy=true;failed=false;notice='Checking chat permissions…';render()
  try{const fresh=await request();if(!active()||attempt!==epoch)return;if(!fresh){busy=false;close('access');return}details=fresh as ChatManagement;pending=null;uncertain=false;notice=savedNotice}
  catch{if(active()&&attempt===epoch){failed=true;details=null;notice='Chat permissions could not be checked. Refresh before continuing.'}}
  finally{if(active()&&attempt===epoch){busy=false;render();if(keepMembers)focusMember(keepMembers==='refresh');else focus()}}
 }
 async function save(){
  if(!active()||busy||!details||!pending||uncertain)return
  const action=pending,attempt=++epoch;chatManagementPrompt(details,action);busy=true;notice='Saving chat change…';render()
  try{
   const saved=await request(action);if(!active()||attempt!==epoch)return
   if(!saved){busy=false;close('access');return}
   if(action.action==='delete'||action.action==='leave'){busy=false;close(action.action==='delete'?'deleted':'left');return}
   const member='target'in action?details.members.find(member=>member.id===action.target):null
   const receipt=member?member.name+(action.action==='remove'?' removed from chat.':' added back to chat.'):''
   changed=true;pending=null;busy=false;await load('member',receipt)
  }catch{if(active()&&attempt===epoch){uncertain=true;failed=true;notice='This change may already be saved. Refresh chat access before choosing another action.'}}
  finally{if(active()&&attempt===epoch){busy=false;render();focus()}}
 }
 function render(){
  if(!active())return
  dialog.setAttribute('aria-busy',String(busy))
  const confirmation=details&&pending?chatManagementPrompt(details,pending):null
  const disabled=busy?'disabled':''
  const exit=details&&(details.canLeave||details.canDelete)?`<div class="chat-management-exit">${details.canLeave?'<button type="button" class="secondary" data-management-action="leave">Leave chat</button>':''}${details.canDelete?'<button type="button" class="secondary" data-management-action="delete">Delete for everyone</button>':''}${!details.canLeave&&details.canDelete?'<p>You created this chat. You can hide it for yourself or delete it for everyone.</p>':''}</div>`:''
  dialog.innerHTML=`${chatSheetHeader(confirmation?.title??'Manage chat','CHAT SETTINGS','management',busy)}${details?chatSheetIdentity(details.title,details.kind==='team'?'Team chat':details.kind==='group'?'Group chat':details.kind==='room'?'Team room':'Direct chat',details.kind==='direct'?'profile':'members'):''}<p role="${failed?'alert':'status'}" data-management-notice>${html(notice)}</p>${confirmation?`<section class="chat-management-confirm" data-management-intent="${pending!.action}"><p>${html(confirmation.detail)}</p>${uncertain?'<p>The save has not been confirmed.</p>':`<button type="button" data-management-save ${disabled}>${html(confirmation.button)}</button><button type="button" class="secondary" data-management-cancel ${disabled}>Keep chat unchanged</button>`}</section>`:details?`<div class="chat-management-actions">${details.canInvite&&options.invite?`<button type="button" data-management-invite>${chatSheetButtonIcon('members')}<span>Invite members</span></button>`:''}<button type="button" class="secondary" data-management-hide>Hide from my chats</button><p>Hidden chats stay joined. You may still receive alerts. This view preference is saved on this device.</p></div>${exit}${chatMemberFinderHtml(details,memberFind,busy)}`:''}${confirmation||!details?`<button type="button" class="secondary" data-management-refresh ${disabled}>${uncertain?'Refresh chat access':'Refresh members'}</button>`:''}`
  const bind=(selector:string,handler:(button:HTMLButtonElement)=>void)=>dialog.querySelectorAll<HTMLButtonElement>(selector).forEach(button=>{button.disabled=busy;button.onclick=()=>{if(active()&&!busy&&button.isConnected&&!button.disabled)handler(button)}})
  bind('[data-management-close]',()=>close())
  bind('[data-management-refresh]',()=>{memberScroll=dialog.scrollTop;void load(details&&!pending?'refresh':false)})
  bind('[data-management-cancel]',()=>cancelReview())
  bind('[data-management-save]',()=>{void save()})
  bind('[data-management-hide]',()=>{options.hide();close('hidden')})
  bind('[data-management-invite]',()=>{close('none');if(current())options.invite?.()})
  const choose=(button:HTMLButtonElement)=>{
   if(!active()||busy||!details||!button.isConnected||button.disabled)return
   const action=button.dataset.managementAction??button.dataset.memberAction
   if(action==='delete'||action==='leave')pending={action,room}
   else if((action==='remove'||action==='restore')&&button.dataset.managementMember){memberTarget=button.dataset.managementMember;memberScroll=dialog.scrollTop;pending={action,room,target:memberTarget}}
   if(pending){chatManagementPrompt(details,pending);failed=false;notice='';render();focus()}
  }
  bind('[data-management-action]',choose)
  if(details&&!confirmation)mountChatMemberFinder(dialog,details,owner,memberFind,busy,()=>active()&&!busy,choose)
 }
 function cancelReview(){const members=Boolean(pending&&'target'in pending);pending=null;notice='';render();if(members)focusMember();else focus()}
 const cancel=()=>{if(!busy){if(pending&&!uncertain)cancelReview();else close()}}
 dialog.oncancel=event=>{event.preventDefault();cancel()};document.body.append(dialog);dialog.showModal();void load()
 return {dispose,close:()=>close(),isOpen:()=>!disposed}
}
