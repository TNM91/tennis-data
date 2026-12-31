import type {SupabaseClient} from '@supabase/supabase-js'
import {html} from './match-details'
import {notifyCalendarWeeklyRepChange} from './calendar-weekly-reps'
import {movePractice,type MoveContext,type PracticeMove} from './week-move'
import './week-move.css'

type Stamp=(date:string)=>string
function clock(date:string,time:string){
 return new Date(date+'T'+time).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})
}
function when(date:string,time:string,stamp:Stamp){
 return html(stamp(date)+(time?' · '+clock(date,time):''))
}

export function movePrompts(moves:PracticeMove[],stamp:Stamp){
 if(!moves.length)return ''
 const cards=moves.map(({item,options,reason,coach},i)=>{
  const next=options[0]
  return `<section class="wm-prompt">
   <small>${reason} · ${stamp(item.date)}</small>
   <strong>${html(item.title)}</strong>
   ${next?`<span>Try ${when(next.date,next.time,stamp)}</span>
    <button type="button" class="secondary" data-review-move="${i}" aria-haspopup="dialog" aria-label="Review move for ${html(item.title)} on ${stamp(item.date)}">Review move <span aria-hidden="true">›</span></button>`:
    `<span>${coach?.due?'No opening by '+stamp(coach.due)+'. Check with your coach.':'No opening fits in the next seven days. Check Practice time.'}</span>`}
  </section>`
 })
 return `<div class="wm-prompts">${cards[0]}${cards.length>1?`<details><summary>${cards.length-1} more to review</summary>${cards.slice(1).join('')}</details>`:''}</div>`
}

type Host={client:SupabaseClient;current:()=>boolean;context:MoveContext;trigger:HTMLButtonElement;move:PracticeMove;stamp:Stamp;refresh:()=>void}
export function reviewMove({client,current,context,trigger,move,stamp,refresh}:Host){
 const host=trigger.closest('dialog')
 if(!move.options.length||!host?.open||host.querySelector('.week-booking')||!current())return
 const {item,coach}=move
 const options=move.options.slice(0,3).map(slot=>({...slot}))
 const sheet=document.createElement('dialog')
 sheet.className='week-booking week-move'
 sheet.setAttribute('aria-labelledby','wm-title')
 sheet.innerHTML=`<header><div><small>My Week</small><h2 id="wm-title" tabindex="-1">Move practice</h2></div>
  <button type="button" data-week-dismiss aria-label="Close move review">×</button></header>
  <div class="wb-list">
   <div class="wm-original">
    <small>${move.reason}</small>
    <strong>${html(item.title)}</strong>
    <span>${when(item.date,item.time,stamp)}</span>
    ${item.location?`<span>${html(item.location)}</span>`:''}
    ${coach?.due?`<span>Coach · Due ${stamp(coach.due)}</span>`:''}
   </div>
   <fieldset><legend>Choose an opening</legend>
    ${options.map((slot,i)=>`<label>
     <input type="radio" name="wm-day" value="${slot.date}" ${i===0?'checked':''}>
     <span>${stamp(slot.date)}<small>${slot.reason}</small></span>
     <b>${html(clock(slot.date,slot.time))}</b>
    </label>`).join('')}
   </fieldset>
   <label class="wm-time">New start time<input type="time" required value="${options[0].time}"></label>
   <p>Only your private calendar changes. Court reservations and partner plans stay as they are.</p>
  </div>
  <footer><span role="status"></span><button type="button" data-week-save>Move practice</button></footer>`
 host.append(sheet)
 const active=()=>current()&&host.open&&sheet.open&&sheet.isConnected
 const heading=sheet.querySelector('h2')!
 const close=sheet.querySelector<HTMLButtonElement>('[data-week-dismiss]')!
 const save=sheet.querySelector<HTMLButtonElement>('[data-week-save]')!
 const note=sheet.querySelector<HTMLElement>('[role=status]')!
 const list=sheet.querySelector<HTMLElement>('.wb-list')!
 const field=sheet.querySelector<HTMLInputElement>('input[type=time]')!
 const buttons=sheet.querySelectorAll<HTMLInputElement>('input[type=radio]')
 let index=0,busy=false,done=false,refreshNeeded=false
 const dismiss=()=>{
  if(busy||!active())return
  sheet.close()
  sheet.remove()
  trigger.focus({preventScroll:true})
  if(refreshNeeded)refresh()
 }
 const update=()=>{
  field.removeAttribute('aria-invalid')
  const date=options[index].date
  buttons[index].closest('label')!.querySelector('b')!.textContent=field.value?clock(date,field.value):'Set time'
  note.textContent=field.value?'Move to '+stamp(date)+' · '+clock(date,field.value):'Choose a start time.'
 }
 buttons.forEach((button,i)=>button.onchange=()=>{
  if(!button.checked||busy)return
  options[index].time=field.value
  index=i
  field.value=options[i].time
  update()
 })
 field.oninput=update
 close.onclick=dismiss
 sheet.oncancel=e=>{e.preventDefault();dismiss()}
 update()
 save.onclick=async()=>{
  if(busy||!active())return
  if(done){dismiss();return}
  const date=options[index].date,time=field.value
  busy=true
  close.disabled=save.disabled=field.disabled=true
  buttons.forEach(b=>b.disabled=true)
  note.textContent='Checking your calendar…'
  const result=await movePractice({client,current:active,context,move,date,time})
  if(!active())return
  busy=false
  close.disabled=save.disabled=false
  if(result!=='invalid')refreshNeeded=true
  if(result==='saved'){
   done=true
   notifyCalendarWeeklyRepChange(context.owner,true)
   heading.textContent='Practice moved'
   list.innerHTML=`<ol class="wb-receipt"><li><span aria-hidden="true">✓</span><div>
    <time datetime="${date}T${time}">${when(date,time,stamp)}</time>
    <strong>${html(item.title)}</strong><small>${html(item.practiceFocus!.target)}</small>
    ${item.location?`<p>${html(item.location)}</p>`:''}</div></li></ol>
    <p>Moved from ${when(item.date,item.time,stamp)}. Your drill target stays the same.</p>`
   list.scrollTop=0
   note.textContent='Updated in Calendar'
   save.textContent='Back to My Week'
   heading.focus()
   return
  }
  done=result==='changed'||result==='unknown'||result==='blocked'
  const messages={
   changed:'Your practice or match changed. Reopen My Week to review the latest details.',
   unknown:'Couldn’t confirm the move. Check Calendar before trying again.',
   blocked:'That day is no longer open. Return to My Week for new times.',
   invalid:'Choose a future start time.',
   unavailable:'Couldn’t check your schedule. Try again.',
   retry:'Your original time is still saved. Try again.'
  }
  note.textContent=messages[result]
  if(done){
   heading.textContent=result==='unknown'?'Check Calendar':'Review your week'
   list.querySelectorAll('fieldset,.wm-time,p').forEach(el=>el.remove())
   list.scrollTop=0
  }
  save.textContent=done?'Back to My Week':'Move practice'
  if(!done){buttons.forEach(b=>b.disabled=false);field.disabled=false}
  if(result==='invalid'){field.setAttribute('aria-invalid','true');field.focus()}
  else save.focus()
 }
 sheet.showModal()
 heading.focus({preventScroll:true})
}
