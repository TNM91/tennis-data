import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner} from './captain-scenarios-data'
import {chatManagementPath,chatManagementPrompt,readChatManagement,type ChatManagement,type ChatManagementAction} from '../../lib/chat-management-contract'
import {html} from './html'

export type ChatManagementResult='none'|'members'|'left'|'deleted'|'hidden'|'access'
export function openChatManagement(client:SupabaseClient,owner:string,room:string,current:()=>boolean,options:{hide:()=>void;invite?:()=>void;closed:(result:ChatManagementResult)=>void}){
 const dialog=document.createElement('dialog');dialog.className='chat-post-dialog chat-management-dialog';dialog.setAttribute('aria-label','Manage chat')
 const origin=document.activeElement instanceof HTMLElement?document.activeElement:null
 let disposed=false,busy=false,details:ChatManagement|null=null,pending:ChatManagementAction|null=null,uncertain=false,changed=false,notice='',failed=false,epoch=0
 const active=()=>!disposed&&current()&&dialog.isConnected
 const dispose=()=>{if(disposed)return;disposed=true;epoch++;dialog.remove()}
 const close=(result:ChatManagementResult=uncertain?'access':changed?'members':'none')=>{if(busy||!active())return;dispose();options.closed(result);if(current()&&origin?.isConnected)origin.focus({preventScroll:true})}
 const focus=()=>{dialog.scrollTop=0;dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})}
 const request=async(action?:ChatManagementAction)=>{
  const session=await scenarioOwner(client,owner,active)
  const response=await CapacitorHttp.request({url:'https://www.tenaceiq.com'+chatManagementPath+(action?'':'?'+new URLSearchParams({room})),method:action?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',...(action?{'Content-Type':'application/json'}:{})},...(action?{data:action}:{}),responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:20000})
  await scenarioOwner(client,owner,active)
  if(response.status===403)return null
  if(response.status!==200||response.data?.ok!==true||response.data.owner!==owner||response.data.room!==room||response.data.releaseScope!=='first-party'||action&&(response.data.action!==action.action||'target'in action&&response.data.target!==action.target))throw Error('The chat action could not be confirmed. Refresh chat access before continuing.')
  return action?true:readChatManagement(response.data.details,room)
 }
 async function load(){
  if(!active()||busy)return
  const attempt=++epoch;busy=true;failed=false;notice='Checking chat permissions…';render()
  try{const fresh=await request();if(!active()||attempt!==epoch)return;if(!fresh){busy=false;close('access');return}details=fresh as ChatManagement;pending=null;uncertain=false;notice=''}
  catch{if(active()&&attempt===epoch){failed=true;details=null;notice='Chat permissions could not be checked. Refresh before continuing.'}}
  finally{if(active()&&attempt===epoch){busy=false;render();focus()}}
 }
 async function save(){
  if(!active()||busy||!details||!pending||uncertain)return
  const action=pending,attempt=++epoch;chatManagementPrompt(details,action);busy=true;notice='Saving chat change…';render()
  try{
   const saved=await request(action);if(!active()||attempt!==epoch)return
   if(!saved){busy=false;close('access');return}
   if(action.action==='delete'||action.action==='leave'){busy=false;close(action.action==='delete'?'deleted':'left');return}
   changed=true;pending=null;busy=false;await load()
  }catch{if(active()&&attempt===epoch){uncertain=true;failed=true;notice='This change may already be saved. Refresh chat access before choosing another action.'}}
  finally{if(active()&&attempt===epoch){busy=false;render();focus()}}
 }
 function render(){
  if(!active())return
  dialog.setAttribute('aria-busy',String(busy))
  const confirmation=details&&pending?chatManagementPrompt(details,pending):null
  const disabled=busy?'disabled':''
  dialog.innerHTML=`<header class="chat-management-heading"><h2 tabindex="-1">${confirmation?html(confirmation.title):'Manage chat'}</h2><button type="button" class="secondary" data-management-close ${disabled}>Close</button></header>${details?`<p class="chat-management-context">${html(details.title)}</p>`:''}<p role="${failed?'alert':'status'}" data-management-notice>${html(notice)}</p>${confirmation?`<section class="chat-management-confirm" data-management-intent="${pending!.action}"><p>${html(confirmation.detail)}</p>${uncertain?'<p>The save has not been confirmed.</p>':`<button type="button" data-management-save ${disabled}>${html(confirmation.button)}</button><button type="button" class="secondary" data-management-cancel ${disabled}>Keep chat unchanged</button>`}</section>`:details?`<div class="chat-management-actions">${details.canInvite&&options.invite?'<button type="button" class="secondary" data-management-invite>Invite members</button>':''}<button type="button" class="secondary" data-management-hide>Hide from my chats</button><p>Hidden chats stay joined. You may still receive alerts. This view preference is saved on this device.</p></div><h3>Members</h3><ul class="chat-management-members">${details.members.map(member=>`<li><strong>${member.id===owner?'You':html(member.name)}</strong>${member.removed?'<small>Removed from chat</small>':''}${member.canRemove?`<button type="button" class="secondary" data-management-member="${member.id}" data-member-action="remove">Remove<span class="sr-only"> ${html(member.name)}</span></button>`:member.canRestore?`<button type="button" class="secondary" data-management-member="${member.id}" data-member-action="restore">Add back<span class="sr-only"> ${html(member.name)}</span></button>`:''}</li>`).join('')}</ul><div class="chat-management-exit">${details.canLeave?'<button type="button" class="secondary" data-management-action="leave">Leave chat</button>':''}${details.canDelete?'<button type="button" class="secondary" data-management-action="delete">Delete for everyone</button>':''}${!details.canLeave&&details.canDelete?'<p>You created this chat. You can hide it for yourself or delete it for everyone.</p>':''}</div>`:''}<button type="button" class="secondary" data-management-refresh ${disabled}>${uncertain?'Refresh chat access':'Refresh members'}</button>`
  const bind=(selector:string,handler:(button:HTMLButtonElement)=>void)=>dialog.querySelectorAll<HTMLButtonElement>(selector).forEach(button=>{button.disabled=busy;button.onclick=()=>{if(active()&&!busy&&button.isConnected&&!button.disabled)handler(button)}})
  bind('[data-management-close]',()=>close())
  bind('[data-management-refresh]',()=>{void load()})
  bind('[data-management-cancel]',()=>{pending=null;notice='';render();focus()})
  bind('[data-management-save]',()=>{void save()})
  bind('[data-management-hide]',()=>{options.hide();close('hidden')})
  bind('[data-management-invite]',()=>{close('none');if(current())options.invite?.()})
  bind('[data-management-action],[data-management-member]',button=>{
   if(!details)return
   const action=button.dataset.managementAction??button.dataset.memberAction
   if(action==='delete'||action==='leave')pending={action,room}
   else if((action==='remove'||action==='restore')&&button.dataset.managementMember)pending={action,room,target:button.dataset.managementMember}
   if(pending){chatManagementPrompt(details,pending);failed=false;notice='';render();focus()}
  })
 }
 const cancel=()=>{if(!busy){if(pending&&!uncertain){pending=null;render();focus()}else close()}}
 dialog.oncancel=event=>{event.preventDefault();cancel()};document.body.append(dialog);dialog.showModal();void load()
 return {dispose,close:()=>close(),isOpen:()=>!disposed}
}
