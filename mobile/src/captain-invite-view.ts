import {firstWeek} from './first-week'
import {Clipboard} from '@capacitor/clipboard'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {TeamScope} from './team-room-data'
import {teamLeagueLabel} from '../../lib/private-team-contract'
import {captainInviteUrl,type CaptainInvite} from '../../lib/native-captain-invite-contract'
import {captainInvitesRequest,shareCaptainInvite,CaptainInviteError,type CaptainInviteIntent} from './captain-invite-data'
import {html} from './match-details'
import {chatSheetHeader,chatSheetIdentity,chatSheetButtonIcon} from './chat-sheet-ui'

const inviteState=(invite:CaptainInvite)=>invite.revokedAt?'revoked':Date.parse(invite.expiresAt)<=Date.now()?'expired':invite.active?'active':'inactive'
const inviteDate=(date:string)=>new Date(date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})

export function openCaptainInvites(client:SupabaseClient,owner:string,scope:TeamScope,isCurrent:()=>boolean,closed?:()=>void,planFirst?:()=>void){
 const dialog=document.createElement('dialog');dialog.className='team-invite-dialog captain-invites-dialog native-chat-sheet';dialog.setAttribute('aria-label','Captain team invites');document.body.append(dialog)
 const origin=document.activeElement instanceof HTMLElement?document.activeElement:null
 let disposed=false,busy=false,loaded=false,notice='',failed=false,more=false,invites:CaptainInvite[]=[],selected:CaptainInvite|null=null,pending:CaptainInviteIntent|null=null,confirm:'create'|'revoke'|null=null,selectedVerified=false,listScroll=0,reviewScroll=0,returnId=''
 const current=()=>!disposed&&dialog.isConnected&&isCurrent(),dispose=()=>{if(disposed)return;disposed=true;dialog.remove()}
 const focus=(selector='h2',scroll=0)=>{dialog.scrollTop=scroll;const element=dialog.querySelector<HTMLElement>(selector);element?.focus({preventScroll:true});element?.scrollIntoView({block:'nearest'})}
 const close=()=>{if(disposed||busy&&pending)return;const restore=isCurrent();dispose();closed?.();if(restore&&isCurrent()&&origin?.isConnected)origin.focus({preventScroll:true})}
 const mergeSelected=(invite:CaptainInvite)=>{
  const index=invites.findIndex(row=>row.id===invite.id)
  if(index<0){invites=[invite,...invites];if(invites.length>20){invites=invites.slice(0,20);more=true}}
  else invites=invites.map(row=>row.id===invite.id?invite:row)
  selected=invite;returnId=invite.id;selectedVerified=true;loaded=true
 }
 const load=async()=>{
  if(!current()||busy||pending)return
  busy=true;loaded=false;selectedVerified=false;confirm=null;failed=false;notice='Checking your team invites…';render()
  try{const result=await captainInvitesRequest(client,owner,current,scope,null);if(current()){invites=result.invites;more=result.more;loaded=true;selected=null;selectedVerified=false;notice=''}}
  catch(cause){if(current()){invites=[];selected=null;selectedVerified=false;more=false;failed=true;notice=cause instanceof Error?cause.message:'Invites unavailable.'}}
  finally{if(current()){busy=false;render();focus()}}
 }
 const act=async(intent:CaptainInviteIntent)=>{
  if(!current()||busy)return
  pending=intent;confirm=null;busy=true;failed=false;notice='Saving invite…';render()
  try{
   const result=await captainInvitesRequest(client,owner,current,scope,intent);if(!current())return
   if(!result.invite)throw new CaptainInviteError('The invite receipt could not be confirmed. Retry the same action.',true)
   mergeSelected(result.invite);pending=null
   if(intent.action==='create'&&inviteState(result.invite)==='active')firstWeek.reach(owner,'teams','team','invite')
   notice=intent.action==='create'?(inviteState(result.invite)==='active'?'Share this link only with your teammates.':'This link is no longer active. Create a new link when ready.'):'Invite revoked. Existing team members keep their access.'
  }catch(cause){if(current()){failed=true;notice=cause instanceof Error?cause.message:'Invite unavailable.';if(!(cause instanceof CaptainInviteError&&cause.uncertain)){pending=null;loaded=false;selectedVerified=false}}}
  finally{if(current()){busy=false;render();focus(pending||!selected?'[data-captain-invite-status]':'#captain-selected-heading')}}
 }
 const cancelReview=()=>{
  if(!confirm||busy||pending)return
  const action=confirm;confirm=null;notice='';failed=false;render();focus(action==='create'?'#captain-invite-create':'#captain-invite-revoke',reviewScroll)
 }
 const backToLinks=()=>{
  if(busy||pending)return
  selected=null;confirm=null;notice='';failed=false;render()
  const button=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-captain-invite]')).find(row=>row.dataset.inviteId===returnId)
  dialog.scrollTop=listScroll;if(button){button.closest('details')?.setAttribute('open','');button.focus({preventScroll:true});button.scrollIntoView({block:'nearest'})}else focus()
 }
 const freshSelected=async()=>{
  const id=selected?.id,token=selected?.token
  const result=await captainInvitesRequest(client,owner,current,scope,null)
  if(!current())throw new CaptainInviteError('This invite is no longer open.')
  invites=result.invites;more=result.more;loaded=true
  const invite=invites.find(row=>row.id===id&&row.token===token)
  if(!invite)throw new CaptainInviteError('Invite status could not be confirmed. Refresh your links before sharing.')
  selected=invite;selectedVerified=true
  if(inviteState(invite)!=='active')throw new CaptainInviteError('This invite is no longer active. Refresh your links.')
  return invite
 }
 const canUseSelected=()=>{
  if(!selected||!selectedVerified)return false
  if(inviteState(selected)==='active')return true
  failed=true;notice='This invite is no longer active. Refresh your links.';render();focus('[data-captain-invite-status]');return false
 }
 let sharing=false
 const deliver=async(copy:boolean)=>{
  if(!current()||busy||pending||!canUseSelected())return
  busy=true;confirm=null;selectedVerified=false;failed=false;notice='Checking this link before '+(copy?'copying…':'sharing…');render()
  try{
   const invite=await freshSelected();if(!current())return
   if(copy){await Clipboard.write({string:captainInviteUrl(invite)});if(current())notice='Invite link copied.'}
   else{
    if(document.visibilityState!=='visible')return
    sharing=true
    try{await shareCaptainInvite(invite,scope,current)}finally{sharing=false}
    if(current())notice='Share sheet closed. You can review your links here.'
   }
  }catch(cause){if(current()){if(!selectedVerified)loaded=false;failed=cause instanceof CaptainInviteError||copy;notice=cause instanceof CaptainInviteError?cause.message:!copy&&cause instanceof Error&&cause.message.startsWith('Sharing is unavailable.')?cause.message:copy?'Couldn’t copy. Select the link to copy it.':'Sharing closed. Your invite is unchanged.'}}
  finally{if(current()){busy=false;render();focus(selectedVerified&&selected&&inviteState(selected)==='active'?(copy?'#captain-invite-copy':'#captain-invite-share'):'[data-captain-invite-status]')}}
 }
 function linkRows(active:boolean){
  return invites.map((invite,index)=>({invite,index})).filter(row=>(inviteState(row.invite)==='active')===active).map(({invite,index})=>{
   const state=inviteState(invite),label=state==='active'?'Active':state==='revoked'?'Revoked':state==='expired'?'Expired':'Inactive'
   return `<li><button type="button" class="secondary captain-invite-row" data-captain-invite="${index}" data-invite-id="${invite.id}"><span class="captain-invite-row-copy"><strong>${label} invite</strong><span>Expires ${html(inviteDate(invite.expiresAt))}</span><small>${invite.acceptedCount} ${invite.acceptedCount===1?'join':'joins'} recorded</small></span><span aria-hidden="true">›</span></button></li>`
  }).join('')
 }
 function selectedMarkup(){
  if(!selected)return ''
  const state=inviteState(selected),active=selectedVerified&&state==='active',heading=!selectedVerified?'Check invite status':state==='active'?'Invite ready':state==='revoked'?'Revoked invite':state==='expired'?'Expired invite':'Inactive invite'
  return `<section class="captain-invite-detail" aria-labelledby="captain-selected-heading"><span class="captain-invite-state" data-invite-state="${selectedVerified?state:'unconfirmed'}">${busy?'Checking':selectedVerified?state==='active'?'Active link':state==='revoked'?'Revoked':state==='expired'?'Expired':'Inactive':'Not confirmed'}</span><h3 id="captain-selected-heading" tabindex="-1">${heading}</h3><dl class="captain-invite-facts"><div><dt>Expires</dt><dd>${html(inviteDate(selected.expiresAt))}</dd></div><div><dt>Joins<span class="sr-only"> recorded</span></dt><dd>${selected.acceptedCount}</dd></div></dl>${active&&!pending?`<label class="captain-invite-link">Team invite link<input id="captain-invite-link" type="url" readonly value="${html(captainInviteUrl(selected))}"></label><div class="captain-invite-delivery"><button type="button" id="captain-invite-share">${chatSheetButtonIcon('send')}<span>Share invite</span></button><button type="button" class="secondary" id="captain-invite-copy">Copy link</button></div><button type="button" class="secondary" id="captain-invite-revoke">Review revocation</button>`:!busy&&!pending?'<p>Use an active link or review a new invite before sharing.</p>':''}</section>`
 }
 function render(){
  if(!current())return
  const locked=busy||!!pending,active=invites.filter(invite=>inviteState(invite)==='active').length,past=invites.length-active
  dialog.setAttribute('aria-busy',String(busy))
  const review=confirm?`<section class="captain-invite-review" aria-labelledby="captain-review-heading"><h3 id="captain-review-heading" tabindex="-1">${confirm==='create'?'Create a player invite?':'Revoke this invite?'}</h3>${confirm==='revoke'&&selected?`<p class="captain-invite-review-facts">Expires ${html(inviteDate(selected.expiresAt))} · ${selected.acceptedCount} ${selected.acceptedCount===1?'join':'joins'} recorded</p>`:''}<p>${confirm==='create'?'This creates a 30-day link for the team shown above. Existing links keep working until you revoke them. Nothing is sent until you choose to share it.':'Anyone with this link will no longer be able to join. Your other links and existing teammates are unchanged.'}</p><button type="button" id="captain-invite-confirm">${confirm==='create'?'Create invite':'Revoke this link'}</button><button type="button" class="secondary" id="captain-invite-cancel">Cancel</button></section>`:''
  dialog.innerHTML=`${chatSheetHeader('Invite your team','TEAM ACCESS','invite',Boolean(busy&&pending),Boolean(pending))}${chatSheetIdentity(scope.teamName,[teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}<p role="${failed?'alert':'status'}" tabindex="-1" data-captain-invite-status>${html(notice)}</p>${pending?`<div class="captain-invite-recovery"><p>The save is not yet confirmed. Retry keeps the same invite action.</p><button type="button" id="captain-invite-retry" ${busy?'disabled':''}>${busy?'Saving…':'Retry same '+pending.action}</button></div>`:''}${review||(!pending?selectedMarkup():'')}${!selected&&!confirm&&!pending&&loaded?`<div class="captain-invite-list"><button type="button" id="captain-invite-create" ${locked?'disabled':''}>${chatSheetButtonIcon('plus')}<span>Review new invite</span></button>${invites.length?`<h3>Active links <span>${active}</span></h3><ul>${linkRows(true)||'<li class="captain-invite-empty">No active invite links.</li>'}</ul>${past?`<details class="captain-invite-history"><summary>Past links (${past})</summary><ul>${linkRows(false)}</ul></details>`:''}${more?'<p>Up to 20 links are listed. Refresh for their current status.</p>':''}`:'<p class="captain-invite-empty">You have no invite links for this team yet.</p>'}</div>`:''}${!confirm&&!pending&&selected?`<div class="captain-invite-secondary"><button type="button" class="secondary" id="captain-invite-back" ${locked?'disabled':''}>All invite links</button><button type="button" class="secondary" id="captain-invite-create" ${locked||!loaded?'disabled':''}>Review new invite</button></div>`:''}${!confirm&&!pending?`<button type="button" class="secondary" id="captain-invite-refresh" ${locked?'disabled':''}>Refresh your links</button><details class="captain-invite-help"><summary>About invite links</summary><p>Share only with people you want to join this team. Links expire after 30 days. Revoking a link stops future joins; it does not remove teammates.</p></details>`:''}`
  const bind=(selector:string,handler:(button:HTMLButtonElement)=>void)=>dialog.querySelectorAll<HTMLButtonElement>(selector).forEach(button=>{button.disabled||=busy;button.onclick=()=>{if(current()&&!button.disabled&&button.isConnected&&!busy)handler(button)}})
  const closeButton=dialog.querySelector<HTMLButtonElement>('#captain-invite-close')!;closeButton.onclick=close
  bind('#captain-invite-refresh',()=>{void load()})
  bind('#captain-invite-create',()=>{if(pending||!loaded)return;reviewScroll=dialog.scrollTop;confirm='create';notice='';failed=false;render();focus('#captain-review-heading')})
  bind('#captain-invite-revoke',()=>{if(pending||!canUseSelected())return;reviewScroll=dialog.scrollTop;confirm='revoke';notice='';render();focus('#captain-review-heading')})
  bind('#captain-invite-cancel',cancelReview)
  bind('#captain-invite-confirm',()=>{const intent=confirm==='create'?{action:'create' as const,id:crypto.randomUUID()}:confirm==='revoke'&&selected?{action:'revoke' as const,id:selected.id}:null;if(intent)void act(intent)})
  bind('#captain-invite-retry',()=>{if(pending)void act(pending)})
  bind('[data-captain-invite]',button=>{if(pending||!loaded)return;listScroll=dialog.scrollTop;selected=invites[Number(button.dataset.captainInvite)]??null;if(!selected)return;returnId=selected.id;selectedVerified=true;confirm=null;notice='';failed=false;render();focus('#captain-selected-heading')})
  bind('#captain-invite-back',backToLinks)
  bind('#captain-invite-share',()=>{void deliver(false)})
  bind('#captain-invite-copy',()=>{void deliver(true)})
  if(planFirst&&!locked&&!confirm&&selectedVerified&&selected&&inviteState(selected)==='active'){
   const link=dialog.querySelector('.captain-invite-link')
   if(link&&!failed){
    const details=document.createElement('details')
    details.className='captain-raw-link'
    details.innerHTML='<summary>View invite link</summary>'
    dialog.querySelector('.captain-invite-delivery')?.after(details)
    details.append(link)
   }
   dialog.querySelector('.captain-invite-delivery')?.insertAdjacentHTML('afterend',
    '<button type="button" class="secondary" data-plan-first>Plan first match</button>')
   bind('[data-plan-first]',()=>{close();planFirst()})
  }
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();if(confirm&&!busy&&!pending)cancelReview();else close()})
 render();dialog.showModal();void load()
 // The system share sheet may temporarily background the app. Preserve
 // the handoff and uncertain write IDs, but still recheck before sharing.
 return {dispose,close,isOpen:()=>!disposed,get keepWhileHidden(){return sharing||!!pending}}
}
