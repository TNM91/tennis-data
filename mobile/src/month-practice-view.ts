import {formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {html} from './html'
import type {PracticeChoices} from './month-practice'

const reasons={
 available:'You marked this day available.',
 routine:'Time suggested from your recent practices.',
 open:'No other tennis events on this day.'
}

export function practiceChoiceHtml(choices:PracticeChoices){
 const {slots,message}=choices
 if(!slots.length)return `<p class="practice-date-help">${html(message)}</p>`
 return `<div class="practice-dates" role="group" aria-label="Suggested practice dates">
  <strong>Suggested dates</strong>
  <div class="practice-slots">${slots.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(slot=>{
   const {date,time}=slot
   const index=slots.indexOf(slot)
   const day=new Date(date+'T12:00:00')
   const weekday=day.toLocaleDateString('en-US',{weekday:'short'})
   const stamp=day.toLocaleDateString('en-US',{month:'short',day:'numeric'})
   return `<button type="button" class="secondary" data-practice-slot="${index}" aria-pressed="false">
    <span>${weekday}</span><b>${stamp}</b><span>${time?html(formatCaptainPracticeTime(time)):'All day'}</span>
   </button>`
  }).join('')}</div>
  <p data-practice-reason role="status"></p>
 </div>`
}

export function bindPracticeChoices(form:HTMLFormElement,choices:PracticeChoices,editable:()=>boolean,sync:()=>void){
 const date=form.querySelector<HTMLInputElement>('[name=date]')!
 const time=form.querySelector<HTMLInputElement>('[name=time]')!
 date.required=true
 const target=form.querySelector<HTMLTextAreaElement>('textarea[name=practiceTarget]')
 // Let the text wrap on a phone while keeping the saved court cue on one line.
 target?.addEventListener('input',()=>{
  if(!target.value.includes('\n'))return
  const {selectionStart,selectionEnd}=target
  target.value=target.value.replace(/\n/g,' ')
  target.setSelectionRange(selectionStart,selectionEnd)
 })
 const note=form.querySelector<HTMLElement>('[data-practice-reason]')
 if(!note)return
 const buttons=form.querySelectorAll<HTMLButtonElement>('[data-practice-slot]')
 const paint=()=>{
  const selected=choices.slots.findIndex(s=>s.date===date.value&&s.time===time.value)
  buttons.forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.practiceSlot)===selected)))
  note.textContent=selected<0?'Custom date · Private practice.':reasons[choices.slots[selected].reason]
 }
 buttons.forEach(button=>button.onclick=()=>{
  if(!editable())return
  const slot=choices.slots[Number(button.dataset.practiceSlot)]
  date.value=slot.date
  time.value=slot.time
  sync()
  paint()
 })
 for(const field of [date,time]){
  field.addEventListener('input',paint)
  field.addEventListener('change',paint)
 }
 paint()
}
