import type {CalendarDraft} from '../../lib/native-calendar-contract'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'

const dayName=new Intl.DateTimeFormat('en-US',{weekday:'long'})
const dayLabel=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'short',day:'numeric'})
const startLabel=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'})
const weekday=(date:string)=>new Date(date+'T12:00:00').getDay()
const presets=['09:00','17:30','19:00']

// Keep the weekday stable when an earlier time rolls today's first hit to next week.
export function nextWeeklyDate(day:number,time:string,now=new Date()){
 const today=localCalendarDate(now)
 const offset=(day-now.getDay()+7)%7
 const passedToday=offset===0&&time&&time<=now.toTimeString().slice(0,5)
 return shiftCalendarDay(today,passedToday?7:offset)
}

export function weeklyTimeLabel(item:Pick<CalendarDraft,'date'|'time'>){
 const date=new Date(item.date+'T12:00:00')
 return dayName.format(date)+'s · '+startLabel.format(new Date('2026-01-01T'+item.time.slice(0,5)))
}

export function weeklyTimeEditor(draft:CalendarDraft){
 const day=weekday(draft.date)
 return `<form class="cal-form cal-week-time">
  <h2 tabindex="-1">When do you play?</h2>
  <p>Pick a weekly start for Quick Play and rematches. Only you see your routine.</p>
  <input type="hidden" name="title" value="${html(draft.title)}">
  <input type="hidden" name="date" value="${html(draft.date)}">
  <input type="hidden" name="availabilityStatus" value="available">
  <div role="group" aria-label="Day of the week" class="cal-play-days">
   ${[1,2,3,4,5,6,0].map(i=>{
    const label=dayName.format(new Date(2026,10,1+i))
    return `<button type="button" class="secondary" data-play-day="${i}" aria-label="${label}" aria-pressed="${i===day}">${label.slice(0,3)}</button>`
   }).join('')}
  </div>
  <label>Start time · local<input type="time" name="time" required value="${html(draft.time)}"></label>
  <div class="cal-play-days" role="group" aria-label="Suggested starts">
   ${presets.map(t=>`<button type="button" class="secondary" data-play-time="${t}" aria-pressed="${draft.time===t}">${startLabel.format(new Date('2026-01-01T'+t))}</button>`).join('')}
  </div>
  <p data-play-first aria-live="polite"></p>
  <button type="submit">Review weekly time</button>
  <button type="button" class="secondary" data-cal-cancel>Cancel</button>
 </form>`
}

export function bindWeeklyTime(form:HTMLFormElement,editable:()=>boolean){
 const date=form.querySelector<HTMLInputElement>('[name=date]')!
 const time=form.querySelector<HTMLInputElement>('[name=time]')!
 let day=weekday(date.value)
 const days=form.querySelectorAll<HTMLButtonElement>('[data-play-day]')
 const presets=form.querySelectorAll<HTMLButtonElement>('[data-play-time]')
 const update=()=>{
  if(!editable())return
  date.value=nextWeeklyDate(day,time.value)
  for(const b of days)b.setAttribute('aria-pressed',String(Number(b.dataset.playDay)===day))
  for(const b of presets)b.setAttribute('aria-pressed',String(b.dataset.playTime===time.value))
  form.querySelector('[data-play-first]')!.textContent=time.value?'Starts '+dayLabel.format(new Date(date.value+'T12:00:00'))+' · Repeats weekly':'Choose a start time.'
 }
 for(const b of days)b.onclick=()=>{
  day=Number(b.dataset.playDay)
  time.dispatchEvent(new Event('input',{bubbles:true}))
 }
 for(const b of presets)b.onclick=()=>{
  time.value=b.dataset.playTime!
  time.dispatchEvent(new Event('input',{bubbles:true}))
 }
 time.addEventListener('input',update)
 time.addEventListener('change',update)
 form.addEventListener('submit',update)
 update()
}
