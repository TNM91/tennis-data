import {newPlayerChatInvite,playerChatInviteHref,type PersonalInvite} from '../../lib/player-chats-contract'
import {PlayerChatError,type playerChatTransport} from '../../lib/player-chats-transport'
import {chatSheetHeader,chatSheetButtonIcon} from './chat-sheet-ui'
import {nativeActionIcon} from './native-action-icons'
import {html} from './html'
import {canPickPlayers,canTextPlayer,inviteText,pickPlayers,shareInvitation} from './team-contacts'
import {inviteName,type PersonalInviteNames} from './personal-invite-names'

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

export function phoneInvitationButton(primary=false){
 return canPickPlayers()?`<button type="button" ${primary?'':'class="secondary"'} data-personal-pick>${chatSheetButtonIcon('plus')}Invite from contacts</button>`:''
}

function recipientMarkup(link:PersonalInvite,names:PersonalInviteNames,renew=false){
 const name=names.get(link.id)
 const label=html(name||'Invite '+reference(link.id))
 const expires=html(new Date(link.expiresAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}))
 const available=Date.parse(link.expiresAt)-6*86400000
 const wait=available>Date.now()
 const next=new Date(available).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
 return `<div class="invite-recipient">
   <span class="invite-monogram" aria-hidden="true">${name?html(Array.from(name)[0].toUpperCase()):nativeActionIcon('profile')}</span>
   <span><strong dir="auto">${label}</strong><small>Pending · Expires ${expires}</small></span>
  </div>
  <div class="invite-name-actions">
    ${renew?`<button type="button" class="secondary" data-renew-link="${html(link.id)}" aria-label="Resend invitation for ${label}"${wait?' disabled':''}>Resend</button>`:''}
    <button type="button" class="secondary" data-personal-edit aria-label="${name?'Edit name for':'Add name to'} ${label}">${name?'Edit name':'Add name'}</button>
    <button type="button" class="secondary" data-personal-revoke aria-label="Revoke invitation for ${label}">Revoke</button>
  </div>${wait&&renew?`<small>Resend available ${html(next)}</small>`:''}`
}

export function activeInvitesMarkup(links:PersonalInvite[]=[],names:PersonalInviteNames,expanded?:boolean,renew=false){
 if(!links.length)return ''
 return `<details class="personal-links"${(expanded??links.length<=3)?' open':''}><summary>Active invitations · ${links.length}</summary>
   ${links.map(link=>`<div data-personal-row="${html(link.id)}">${recipientMarkup(link,names,renew)}</div>`).join('')}
   <p data-name-note>${nameNote(names)}</p></details>`
}

const nameNote=(names:PersonalInviteNames)=>names.temporary()
 ?'Names are temporary here. Each link works once.'
 :'Names are private to this device. Each link works once.'

export function bindInviteNames(host:HTMLElement,links:PersonalInvite[],names:PersonalInviteNames,current:()=>boolean,revoke:(id:string)=>void){
 const list=host.querySelector<HTMLDetailsElement>('.personal-links:not(.connection-history)')
 if(!list)return
 for(const row of list.querySelectorAll<HTMLElement>('[data-personal-row]')){
  const link=links.find(item=>item.id===row.dataset.personalRow)
  if(!link)continue
  const active=()=>current()&&row.isConnected
  const restore=()=>{
   row.innerHTML=recipientMarkup(link,names,renew)
   bind()
   row.querySelector<HTMLButtonElement>('[data-personal-edit]')!.focus({preventScroll:true})
  }
  const renew=!!row.querySelector('[data-renew-link]')
  const bind=()=>{
   row.querySelector<HTMLButtonElement>('[data-personal-revoke]')!.onclick=()=>{
    const name=names.get(link.id)||'invite '+reference(link.id)
    if(active()&&confirm('Revoke the link for '+name+'? Existing connections stay in place.'))revoke(link.id)
   }
   row.querySelector<HTMLButtonElement>('[data-personal-edit]')!.onclick=()=>{
    if(!active())return
    const previous=names.get(link.id)
    row.innerHTML=`<form class="invite-name-form">
      <label>Invitation name<input type="text" maxlength="80" autocomplete="off" placeholder="Player name" dir="auto"></label>
      ${canPickPlayers()?'<button type="button" class="secondary" data-name-contact>Choose from contacts</button>':''}
      <p>Only the label changes. Anyone with the link can still accept it once.</p>
      <p role="status"></p>
      <div class="invite-name-actions"><button type="submit">Save</button>
       <button type="button" class="secondary" data-name-cancel>Cancel</button>
       ${previous?'<button type="button" class="secondary" data-name-clear>Clear name</button>':''}
      </div></form>`
    const form=row.querySelector('form')!,field=form.querySelector('input')!
    const status=form.querySelector<HTMLElement>('[role=status]')!
    const picker=form.querySelector<HTMLButtonElement>('[data-name-contact]')
    const clear=form.querySelector<HTMLButtonElement>('[data-name-clear]')
    field.value=previous
    field.focus()
    form.querySelector<HTMLButtonElement>('[data-name-cancel]')!.onclick=restore
    if(picker)picker.onclick=async()=>{
     picker.disabled=true
     status.textContent=''
     try{
      const people=await pickPlayers()
      if(!active()||!form.isConnected||!people.length)return
      const name=people.length===1?inviteName(people[0].player):''
      if(!name){status.textContent='Choose one contact with a name or type a name.';return}
      field.value=name
      field.focus()
     }catch{status.textContent='Contacts are unavailable. Type a name instead.'}
     finally{picker.disabled=false}
    }
    const save=async(name:string)=>{
     if(!active()||!form.isConnected)return
     form.querySelectorAll('button,input').forEach(control=>control.setAttribute('disabled',''))
     await names.set(link.id,name)
     if(!active()||!form.isConnected)return
     list.querySelector<HTMLElement>('[data-name-note]')!.textContent=nameNote(names)
     restore()
    }
    if(clear)clear.onclick=()=>void save('')
    form.onsubmit=event=>{
     event.preventDefault()
     const name=inviteName(field.value)
     if(name)void save(name)
     else{status.textContent='Enter a name without a phone number or email.';field.focus()}
    }
   }
  }
  bind()
 }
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

export function openPersonalInvite(transport:Transport,names:PersonalInviteNames,trigger:HTMLElement,current:()=>boolean,done:(changed:boolean)=>void){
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
  const displayNames=people.map((p,i)=>p.player||'Contact '+(i+1))
  const options=channels.map(c=>c.kind==='share'?(channels.length>1?'Share another way':'Share sheet'):(c.kind==='text'?'Text · ':'Email · ')+c.value)
  dialog.querySelector('.invite-fields')!.innerHTML=inviteField('person','Invite one player',displayNames,index)+inviteField('channel','Send via',options,channel)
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
    const name=inviteName(person.player)
    if(name)await names.set(link.id,name)
    if(!active())return
    const url=playerChatInviteHref(token)
    if(via.kind==='text')await inviteText(via.value,url,'connect')
    else if(via.kind==='email')window.location.href='mailto:'+encodeURIComponent(via.value).replace('%40','@')+'?subject='+encodeURIComponent('Let’s play tennis')+'&body='+encodeURIComponent(intro+'\n'+url)
    else await shareInvitation('connect',{title:'Connect on TenAceIQ',url})
    notice=(name?'The invite for '+name:'Link '+reference(link.id))+' is active. Manage it in My players → Active invitations.'
   }catch(error){
    notice=link?'Your link is ready. Try another way to share or revoke it in My players.':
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
