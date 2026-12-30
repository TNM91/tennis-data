import {partnerState,type PartnerRequest,type PartnerStatus,type PartnerTimes} from '../../lib/partner-times'
import {hitOption} from '../../lib/chat-hit-contract'
import {PlayerChatError} from '../../lib/player-chats-transport'
import {localCalendarDate} from './calendar-data'
import type {hitCalendarForChat} from './chat-hit-calendar'
import {chatHitWhen} from './chat-hit-times'
import {html} from './html'

type ReadCalendar=ReturnType<typeof hitCalendarForChat>['partnerWindow']
const when=(start:string)=>html(chatHitWhen({startsAt:start}))
const localClock=new Intl.DateTimeFormat('en-US',{weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
function pick(start:string){
 const d=new Date(start)
 return {start,local:localCalendarDate(d)+'T'+d.toTimeString().slice(0,5)}
}

export function openPartnerTimes(person:{id:string;name:string},trigger:HTMLButtonElement,
 request:(action:PartnerRequest)=>Promise<PartnerTimes>,readCalendar:ReadCalendar,active:()=>boolean,
 done:(status?:PartnerStatus,start?:string)=>void){
 const dialog=document.createElement('dialog')
 dialog.className='chat-post-dialog chat-management-dialog native-chat-sheet personal-invite pair-times'
 dialog.setAttribute('aria-label','Find a time with '+person.name)
 const id=person.id
 let data:PartnerTimes|undefined,check:Awaited<ReturnType<ReadCalendar>>
 let busy=false,writing=false,notice='',status:PartnerStatus|undefined
 const open=()=>dialog.isConnected&&dialog.open&&active()
 const selected=new Set<string>()
 const custom=new Set<string>()
 function dispose(){
  document.removeEventListener('visibilitychange',visibility)
  dialog.close();dialog.remove();dialog.replaceChildren();data=undefined;check=undefined;selected.clear();custom.clear()
 }
 function close(start?:string){
  if(!open()||writing)return
  dispose()
  if(trigger.isConnected)trigger.focus({preventScroll:true})
  done(status,start)
 }
 function slot(start:string,kind:'choice'|'mine'|'shared'){
  const text=when(start)
  const hint=localClock.resolvedOptions().timeZone!=='America/Chicago'?html(localClock.format(new Date(start))):
    kind==='choice'?check?.preferred.has(start)?'Your availability':custom.has(start)?'Added by you':'Suggested':''
  if(kind==='mine')return `<div class="invite-field"><span class="invite-field-copy"><strong>${text}</strong>${hint}</span></div>`
  const shared=kind==='shared',chosen=selected.has(start)
  return `<button type="button" class="secondary invite-field" ${shared?`data-pair-draft="${start}"`:`data-pair-option="${start}" aria-pressed="${chosen}"`}>
    <span class="invite-field-copy"><strong>${text}</strong>${hint}</span>
    <span>${shared?'Review ›':chosen?'✓':'＋'}</span></button>`
 }
 function contents(){
  if(!data||!status)return ''
  const cooldown=data.retryAt&&Date.parse(data.retryAt)>Date.now()
  const mine=data.mine.filter(s=>Date.parse(s)>Date.now())
  const shared=data.shared.filter(s=>check?.clear(s))
  const waiting=status==='waiting'
  const title=mine.length?shared.length?'You both picked':waiting?'Waiting for a reply':data.shared.length?'Check your calendar':'No overlap yet':
    cooldown?'Comparison stopped':
    status==='invited'?'Compare your times':'Find a time'
  const headline=shared.length?'Review a club and propose a hit. Your partner still needs to confirm.':
   mine.length?waiting?'They’ll see a request in Contacts. Only matching times are revealed.':
    data.shared.length?'A shared time is too close or conflicts with your calendar.':'You chose different times. Your other choices stay private.':
   cooldown?'Your picks are no longer visible. You can still plan a hit in chat.':
   'Choose up to three starts in the next seven days. Your partner sees a request and only the times you both pick.'
  const canPick=!mine.length&&!cooldown&&check
  const options=[...new Set([...(check?.options??[]),...custom])].sort()
  return `<section class="quick-play"><small>QUICK PLAY</small><h3>${title}</h3><p>${headline}</p></section>
    ${!check?'<p role="alert">Your calendar couldn’t be checked. Refresh to compare times.</p>':''}
    ${shared.length?`<div class="invite-fields">${shared.map(s=>slot(s,'shared')).join('')}</div><p>Court reservations are separate.</p>`:''}
    ${mine.length?`<details ${shared.length?'':'open'}><summary>My picks · ${mine.length}</summary>
      <div class="invite-fields">${mine.map(s=>slot(s,'mine')).join('')}</div></details>
      <button type="button" class="secondary" data-pair-stop>Stop comparing</button>`:''}
    ${canPick?`${options.length?`<div class="invite-fields">${options.map(s=>slot(s,'choice')).join('')}</div>`:''}
      <details><summary>Add a time</summary>
        <label>Local start<input data-pair-custom type="datetime-local" step="60" min="${pick(new Date(Date.now()+1800000).toISOString()).local}" max="${pick(new Date(Date.now()+604800000).toISOString()).local}"></label>
        <button type="button" class="secondary" data-pair-add>Add to my picks</button>
        <p role="alert"></p>
      </details>
      <p>One set every 24 hours with this player. Picks expire as they pass. Stop comparing anytime.</p>
      <button type="button" data-pair-save ${selected.size?'':'disabled'}>Compare${selected.size?' '+selected.size+' time'+(selected.size===1?'':'s'):' times'}</button>`
      :''}
    ${cooldown&&data.retryAt?`<p>New choices available ${when(data.retryAt)}.</p>`:''}`
 }
 function render(focus?:string){
  if(!open())return
  dialog.innerHTML=`<header class="chat-sheet-heading"><h2 tabindex="-1"><bdi>${html(person.name)}</bdi></h2>
    <button type="button" class="secondary chat-sheet-close" data-pair-close ${writing?'disabled':''}>Close</button></header>
    <div role="status" data-management-notice>${html(notice)}</div>
    ${busy?'':contents()+'<button type="button" class="secondary" data-pair-refresh>Refresh</button>'}`
  if(focus)dialog.querySelector<HTMLElement>(focus)?.focus({preventScroll:true})
  else {dialog.scrollTop=0;dialog.querySelector('h2')?.focus({preventScroll:true})}
 }
 async function update(mode:'read'|'save'|'stop'){
  if(!open()||busy)return
  busy=true;writing=mode!=='read'
  notice=mode==='read'?'Checking times…':mode==='save'?'Checking your calendar…':'Stopping comparison…'
  render()
  try{
   if(mode==='save'&&data&&selected.size){
    const latest=await readCalendar()
    if(!open())return
    check=latest
    if(!latest||[...selected].some(s=>!latest.clear(s)||!custom.has(s)&&!latest.options.includes(s))){
     notice='Your times changed. Please choose again. Nothing was shared.'
     return
    }
    data=await request({action:'time_pick',id,revision:data.revision,picks:[...selected].sort().map(pick)})
   }else if(mode==='stop'&&data?.revision){
    data=await request({action:'time_stop',id,revision:data.revision})
   }else{
    const [result,calendar]=await Promise.all([request({action:'time_check',id}),readCalendar()])
    data=result;check=calendar
   }
   status=partnerState(data)
   notice=mode==='stop'?'Your choices were removed. Existing plans stay in place.':''
  }catch(error){
   data=undefined;check=undefined
   if(error instanceof PlayerChatError&&error.status===403)status=undefined
   notice=error instanceof PlayerChatError&&error.status<500?error.message:
     mode==='read'?'Couldn’t load times. Refresh to try again.':'Couldn’t confirm that change. Refresh to check your choices.'
  }finally{
   busy=false;writing=false;selected.clear();custom.clear();render()
  }
 }
 function visibility(){
  if(document.hidden){dialog.hidden=true;return}
  dialog.hidden=false
  void update('read')
 }
 dialog.onclick=event=>{
  const button=event.target instanceof Element?event.target.closest('button'):null
  if(!button||!open()||button.disabled||!dialog.contains(button))return
  if(button.hasAttribute('data-pair-close')){close();return}
  if(busy)return
  const option=button.dataset.pairOption,start=button.dataset.pairDraft
  if(button.hasAttribute('data-pair-add')&&check){
   const input=dialog.querySelector<HTMLInputElement>('[data-pair-custom]')!
   const warning=dialog.querySelector('details [role=alert]')!
   if(selected.size>=3){warning.textContent='Remove a pick first.';return}
   try{
    const at=hitOption(new Date(input.value).toISOString()).startsAt
    if(pick(at).local!==input.value||!check.clear(at))throw Error()
    if(!check.options.includes(at))custom.add(at)
    selected.add(at)
    notice=''
    render(`[data-pair-option="${at}"]`)
    dialog.querySelector<HTMLElement>(`[data-pair-option="${at}"]`)?.scrollIntoView({block:'nearest'})
   }catch{
    warning.textContent='Choose a clear time at least 30 minutes ahead in the next seven days.'
   }
  }else if(option&&(check?.options.includes(option)||custom.has(option))){
   if(selected.has(option)){selected.delete(option);custom.delete(option)}
   else if(selected.size<3)selected.add(option)
   else {dialog.querySelector('[role=status]')!.textContent='Choose up to three times. Tap a selection to remove it.';return}
   notice=''
   render(check?.options.includes(option)?`[data-pair-option="${option}"]`:'summary')
  }else if(start&&data?.shared.includes(start)&&check?.clear(start))close(start)
  else if(button.hasAttribute('data-pair-save'))void update('save')
  else if(button.hasAttribute('data-pair-stop'))void update('stop')
  else void update('read')
 }
 dialog.oncancel=event=>{event.preventDefault();close()}
 document.body.append(dialog);dialog.showModal()
 document.addEventListener('visibilitychange',visibility)
 void update('read')
 return {isOpen:open,close:()=>close(),dispose}
}
