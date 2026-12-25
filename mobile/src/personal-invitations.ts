import {newPlayerChatInvite,playerChatInviteHref,type PersonalInvite} from '../../lib/player-chats-contract'
import {PlayerChatError,type playerChatTransport} from '../../lib/player-chats-transport'
import {chatSheetHeader,chatSheetButtonIcon} from './chat-sheet-ui'
import {nativeActionIcon} from './native-action-icons'
import {html} from './html'
import {canPickPlayers,canTextPlayer,inviteText,pickPlayers,shareInvitation} from './team-contacts'

type Person=Awaited<ReturnType<typeof pickPlayers>>[number]
type Transport=ReturnType<typeof playerChatTransport>
const intro='Let’s connect on TenAceIQ and plan our next hit.'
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
   <p>Each link works once. Use the reference shown after you create an invite to find it here.</p>
   ${links.map(link=>`<div><span><strong>${reference(link.id)}</strong>Expires ${html(new Date(link.expiresAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</span>
    <button type="button" class="secondary" data-personal-revoke="${html(link.id)}" aria-label="Revoke ${reference(link.id)}">Revoke</button></div>`).join('')}</details>`
}

// Keep the OS picker and let the selected value wrap, even for long addresses.
function inviteField(field:'person'|'channel',label:string,values:string[],selected:number){
 const choose=values.length>1
 const icon=field==='person'?'profile':'plane'
 return `<div class="invite-field">
   <span class="invite-field-icon" aria-hidden="true">${nativeActionIcon(icon)}</span>
   <span class="invite-field-copy" ${choose?'aria-hidden="true"':''}>
     <span>${label}</span><strong dir="auto">${html(values[selected])}</strong>
   </span>
   ${choose?`<span class="invite-field-chevron" aria-hidden="true">${nativeActionIcon('down')}</span>
   <select aria-label="${label}" data-${field}>${values.map((v,i)=>`<option value="${i}" ${i===selected?'selected':''}>${html(v)}</option>`).join('')}</select>`:''}
 </div>`
}

export function openPersonalInvite(transport:Transport,trigger:HTMLElement,current:()=>boolean,done:(changed:boolean)=>void){
 const dialog=document.createElement('dialog')
 dialog.className='chat-post-dialog chat-management-dialog native-chat-sheet personal-invite'
 dialog.setAttribute('aria-label','Invite a player')
 let disposed=false,busy=false,people:Person[]=[],index=0,channel=0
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
 function renderFields(){
  if(!active())return
  const person=people[index]
  if(!person)return
  const channels=invitationChannels(person,canTextPlayer())
  const via=channels[channel]
  dialog.querySelector('figcaption')!.textContent=via.kind==='email'?intro:'Share one private link to connect.'
  const names=people.map((p,i)=>p.player||'Contact '+(i+1))
  const options=channels.map(c=>c.kind==='share'?(channels.length>1?'Share another way':'Share sheet'):(c.kind==='text'?'Text · ':'Email · ')+c.value)
  dialog.querySelector('.invite-fields')!.innerHTML=inviteField('person','Invite one player',names,index)+inviteField('channel','Send via',options,channel)
  const draft=dialog.querySelector<HTMLButtonElement>('[data-draft]')!
  draft.innerHTML=chatSheetButtonIcon('plane')+(via.kind==='email'?'Open email':via.kind==='text'?'Open Messages':'Share invite')
  const recipient=dialog.querySelector<HTMLSelectElement>('[data-person]')
  if(recipient)recipient.disabled=!!token
  recipient?.addEventListener('change',event=>{
   if(token||busy)return
   index=Number((event.target as HTMLSelectElement).value);channel=0;renderFields()
   dialog.querySelector<HTMLSelectElement>('[data-person]')?.focus()
  })
  dialog.querySelector<HTMLSelectElement>('[data-channel]')?.addEventListener('change',event=>{
   if(busy)return
   channel=Number((event.target as HTMLSelectElement).value);renderFields()
   dialog.querySelector<HTMLSelectElement>('[data-channel]')?.focus()
  })
  draft.onclick=async()=>{
   if(!active()||busy)return
   busy=true
   const status=dialog.querySelector<HTMLElement>('[role=status]')!
   status.textContent='Preparing invitation…'
   let notice=''
   dialog.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(control=>{control.disabled=true})
   try{
    token||=newPlayerChatInvite()
    if(!link){
     const result=await transport.act({action:'personal_invite',token})
     if(!active())return
     if(!result.inviteId||!result.expiresAt)throw Error()
     link={id:result.inviteId,expiresAt:result.expiresAt}
    }
    if(Date.parse(link.expiresAt)<=Date.now()){notice='This invitation expired. Close and choose your contact again.';return}
    const code=reference(link.id)
    const url=playerChatInviteHref(token)
    if(via.kind==='text')await inviteText(via.value,url,'connect')
    else if(via.kind==='email')window.location.href='mailto:'+encodeURIComponent(via.value).replace('%40','@')+'?subject='+encodeURIComponent('Let’s play tennis')+'&body='+encodeURIComponent(intro+'\n'+url)
    else await shareInvitation('connect',{title:'Connect on TenAceIQ',url})
    notice='Link '+code+' is active. Revoke it anytime in My players → Active invitations.'
   }catch(error){
    notice=link?'Link '+reference(link.id)+' is ready. Try another way to share or revoke it in My players.':
     error instanceof PlayerChatError?error.message:'Couldn’t confirm the link. Try again.'
   }finally{
    busy=false
    if(active()){
     dialog.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(control=>{control.disabled=control.hasAttribute('data-person')&&!!token})
     const doneButton=dialog.querySelector<HTMLButtonElement>('[data-done]')!
     doneButton.hidden=!link
     draft.classList.toggle('secondary',!!link)
     status.textContent=notice
     status.focus()
    }
   }
  }
 }
 async function pick(){
  try{
   const selected=await pickPlayers()
   if(!active())return
   if(!selected.length){close();return}
   people=selected
   dialog.innerHTML=`${chatSheetHeader('Invite a player','MY PLAYERS','management')}
    <div class="invite-fields"></div>
    <figure class="personal-preview" aria-label="Invitation preview">
      <img src="brand/social/invites/connect-v1.jpg" alt="Let’s connect" width="1200" height="630">
      <figcaption></figcaption>
    </figure>
    <p class="invite-privacy" id="invite-privacy">Only the first player to accept this private link can connect. Your contacts stay on your phone.</p>
    <p role="status" tabindex="-1" aria-atomic="true"></p>
    <div class="personal-actions"><button type="button" data-draft aria-describedby="invite-privacy"></button>
      <button type="button" data-done hidden>Done</button></div>`
   dialog.querySelector('[data-management-close]')!.addEventListener('click',close)
   dialog.querySelector('[data-done]')!.addEventListener('click',close)
   renderFields()
   document.body.append(dialog)
   dialog.showModal()
   dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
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
