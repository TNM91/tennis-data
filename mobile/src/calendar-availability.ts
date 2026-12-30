import type {CalendarDraft} from '../../lib/native-calendar-contract'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {calendarWindow,localCalendarDate,shiftCalendarDay,type CalendarOccurrence} from './calendar-data'
import {isWeeklySkip} from './calendar-skips'
import {html} from './html'

const dayName=new Intl.DateTimeFormat('en-US',{weekday:'long'})
const dayLabel=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'short',day:'numeric'})
const startLabel=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'})
const weekday=(date:string)=>new Date(date+'T12:00:00').getDay()
const presets=['09:00','17:30','19:00']
const shortDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'})

// Display the actual dates in the open week or month. Never roll a stale tap
// forward to a later week or change a manually entered calendar note.
export function canSkipStart(item:PlayerCalendarItem,date:string,now=new Date()){
 if(item.kind!=='availability'||item.availabilityStatus!=='available'||!item.time||
    item.recurrenceRule!=='FREQ=WEEKLY'||date<item.date||weekday(date)!==weekday(item.date))return false
 const start=new Date(date+'T'+item.time)
 return start>now&&start.toTimeString().slice(0,5)===item.time.slice(0,5)
}

export function weeklyTimeRows(items:PlayerCalendarItem[],events:CalendarOccurrence[],dates:string[],now=new Date()){
 const skips=new Map(items.filter(isWeeklySkip).map(p=>[p.date+'T'+p.time.slice(0,5),p]))
 const blocked=new Set(events.filter(e=>e.availabilityStatus==='unavailable').map(e=>e.date+'T'+e.time.slice(0,5)))
 const week=calendarWindow(localCalendarDate(now),'week')
 const routines=items.filter(p=>p.kind==='availability'&&p.availabilityStatus==='available'&&p.recurrenceRule==='FREQ=WEEKLY'&&p.time)
 return routines.sort((a,b)=>(weekday(a.date)+6)%7-(weekday(b.date)+6)%7||a.time.localeCompare(b.time)).map(p=>{
  const label=weeklyTimeLabel(p)
  const choices=dates.filter(d=>canSkipStart(p,d,now)).map(date=>{
   const key=date+'T'+p.time.slice(0,5)
   const skip=skips.get(key)
   const short=shortDate.format(new Date(date+'T12:00:00'))
   if(!skip&&(blocked.has(key)||blocked.has(date+'T')))return `<small>${short} · Unavailable</small>`
   const current=date>=week.from&&date<=week.to&&dates.length===7
   const action=skip?'Undo skip':current?'Skip this week':'Skip'
   return `<button type="button" class="secondary" data-weekly-date="${date}" data-weekly-series="${html(p.id)}"
    ${skip?`data-weekly-undo="${html(skip.id)}"`:''} aria-label="${action} · ${short} · ${html(label)}">
    <span>${short}${skip?' · Skipped':''}</span>${action}</button>`
  })
  return `<div class="cal-routine">
   <button type="button" class="secondary" data-weekly-edit="${html(p.id)}">${html(label)} <span>Edit</span></button>
   ${choices.join('')}
  </div>`
 }).join('')
}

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
