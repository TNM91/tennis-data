import {Share} from '@capacitor/share'
import {newPlayerChatInvite,playerChatInviteHref,playerAppLinks,type PersonalInvite} from '../../lib/player-chats-contract'
import {PlayerChatError,type playerChatTransport} from '../../lib/player-chats-transport'
import {chatSheetHeader,chatSheetIdentity,chatSheetButtonIcon} from './chat-sheet-ui'
import {html} from './html'
import {canPickPlayers,canTextPlayer,inviteText,pickPlayers} from './team-contacts'

type Person=Awaited<ReturnType<typeof pickPlayers>>[number]
type Transport=ReturnType<typeof playerChatTransport>
const intro='Let’s play tennis! Connect with me on TenAceIQ to chat and plan our next match.'
const reference=(id:string)=>id.slice(0,6).toUpperCase()

// Never send selected address-book data to the player chat service.
function invitationChannels(person:Person,sms:boolean){
 const phones=sms?person.phones.filter(value=>/^\+?[\d ().-]+$/.test(value)&&/^\+?\d{7,15}$/.test(value.replace(/[ ().-]/g,''))):[]
 const emails=person.emails.filter(value=>value.length<=254&&/^[a-zA-Z0-9._+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(value))
 return [...phones.map(value=>({kind:'text',value})),...emails.map(value=>({kind:'email',value})),{kind:'share',value:''}]
}

export function phoneInvitationButton(){
 return canPickPlayers()?`<button type="button" class="secondary" data-personal-pick>${chatSheetButtonIcon('plus')}Invite from contacts</button>`:''
}

export function activeInvitesMarkup(links:PersonalInvite[]=[]){
 if(!links.length)return ''
 return `<details class="personal-links"><summary>Active invitations · ${links.length}</summary>
   <p>Each link works for one player. Match the code in your message to revoke a link.</p>
   ${links.map(link=>`<div><span><strong>${reference(link.id)}</strong>Expires ${html(new Date(link.expiresAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</span>
    <button type="button" class="secondary" data-personal-revoke="${html(link.id)}" aria-label="Revoke ${reference(link.id)}">Revoke</button></div>`).join('')}</details>`
}

export function openPersonalInvite(transport:Transport,trigger:HTMLElement,current:()=>boolean,done:(changed:boolean)=>void){
 const dialog=document.createElement('dialog')
 dialog.className='chat-post-dialog chat-management-dialog native-chat-sheet personal-invite'
 dialog.setAttribute('aria-label','Invite a player')
 let disposed=false,busy=false,people:Person[]=[],index=0,channel=0,notice=''
 let token='',link:PersonalInvite|undefined
 const active=()=>!disposed&&current()
 function dispose(){
  disposed=true
  people=[];token='';link=undefined
  dialog.remove()
  dialog.replaceChildren()
 }
 function close(){
  if(!active()||busy)return
  const changed=!!token
  dispose()
  if(trigger.isConnected)trigger.focus({preventScroll:true})
  done(changed)
 }
 function render(){
  if(!active())return
  const person=people[index]
  if(!person)return
  const channels=invitationChannels(person,canTextPlayer())
  const recipient=people.length>1?`<label>Invite one player<select data-person ${token?'disabled':''}>${people.map((p,i)=>`<option value="${i}" ${index===i?'selected':''}>${html(p.player||'Contact '+(i+1))}</option>`).join('')}</select></label>`:
   chatSheetIdentity(person.player||'Selected contact','Private connection','profile')
  const via=channels[channel]
  dialog.innerHTML=`${chatSheetHeader('Invite a player','MY PLAYERS','management',busy)}
   ${recipient}
   ${channels.length>1?`<label>Send via<select data-channel ${busy?'disabled':''}>${channels.map((c,i)=>`<option value="${i}" ${channel===i?'selected':''}>${c.kind==='share'?'Share another way':(c.kind==='text'?'Text · ':'Email · ')+html(c.value)}</option>`).join('')}</select></label>`:''}
   <div class="personal-preview"><strong>Invitation preview</strong><p>${intro}</p>
    <span>Includes a single-use connection link and both app download links.</span></div>
   <p>Send privately. The first player to accept joins your contacts. Your phone contacts stay on this device.</p>
   <p role="status">${busy?'Preparing invitation…':html(notice)}</p>
   <button type="button" data-draft ${busy?'disabled':''}>${chatSheetButtonIcon('send')}${via.kind==='email'?'Open email':via.kind==='text'?'Open Messages':'Share invite'}</button>
   ${link?'<button type="button" class="secondary" data-done>Done</button>':''}`
  dialog.querySelector('[data-management-close]')!.addEventListener('click',close)
  dialog.querySelector('[data-done]')?.addEventListener('click',close)
  dialog.querySelector<HTMLSelectElement>('[data-person]')?.addEventListener('change',event=>{
   if(token||busy)return
   index=Number((event.target as HTMLSelectElement).value);channel=0;render()
   dialog.querySelector<HTMLSelectElement>('[data-person]')?.focus()
  })
  dialog.querySelector<HTMLSelectElement>('[data-channel]')?.addEventListener('change',event=>{
   channel=Number((event.target as HTMLSelectElement).value);render()
   dialog.querySelector<HTMLSelectElement>('[data-channel]')?.focus()
  })
  dialog.querySelector('[data-draft]')!.addEventListener('click',async()=>{
   if(!active()||busy)return
   busy=true;notice=''
   token||=newPlayerChatInvite()
   render()
   try{
    if(!link){
     const result=await transport.act({action:'personal_invite',token})
     if(!active())return
     if(!result.inviteId||!result.expiresAt)throw Error()
     link={id:result.inviteId,expiresAt:result.expiresAt}
    }
    if(Date.parse(link.expiresAt)<=Date.now()){notice='This invitation expired. Close and choose your contact again.';return}
    const code=reference(link.id)
    const message=intro+'\n\nConnection '+code+'\n'+playerChatInviteHref(token)+'\n\nGet the app where available\n'+playerAppLinks
    if(via.kind==='text')await inviteText(via.value,message)
    else if(via.kind==='email')window.location.href='mailto:'+encodeURIComponent(via.value).replace('%40','@')+'?subject='+encodeURIComponent('Let’s play tennis')+'&body='+encodeURIComponent(message)
    else await Share.share({title:'Connect on TenAceIQ',text:message})
    notice='Link '+code+' is active. You can revoke it in My players.'
   }catch(error){
    notice=link?'Link ready. Choose another way to share or revoke it in My players.':
     error instanceof PlayerChatError?error.message:'Couldn’t confirm the link. Try again.'
   }finally{busy=false;render()}
  })
 }
 async function pick(){
  try{
   const selected=await pickPlayers()
   if(!active())return
   if(!selected.length){close();return}
   people=selected
   render()
   document.body.append(dialog)
   dialog.showModal()
  }catch{
   if(!active())return
   dialog.innerHTML=chatSheetHeader('Invite a player','MY PLAYERS','management')+'<p>Contacts are unavailable. Use Invite by link instead.</p>'
   dialog.querySelector('[data-management-close]')!.addEventListener('click',close)
   document.body.append(dialog)
   dialog.showModal()
  }
 }
 dialog.oncancel=event=>{event.preventDefault();close()}
 void pick()
 return {dispose,close,isOpen:()=>!disposed}
}
