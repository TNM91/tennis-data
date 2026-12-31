import type {SupabaseClient} from '@supabase/supabase-js'
import {html} from './match-details'
import type {CalendarOccurrence} from './calendar-data'
import {notifyCalendarWeeklyRepChange} from './calendar-weekly-reps'
import type {PracticeTimes} from './weekly-practice-plan'
import {bookWeek,pickPracticeTime,validPracticeTime,type WeekEntry,type WeekPick} from './week-booking'
import './week-booking.css'

type Review={
 client:SupabaseClient;owner:string;current:()=>boolean;start:string;times:PracticeTimes
 picks:WeekPick[];events:CalendarOccurrence[];routine:(date:string)=>string
 trigger:HTMLButtonElement;stamp:(date:string)=>string;refresh:()=>void
}
const countLabel=(n:number)=>n+(n===1?' practice':' practices')

export function reviewWeek(options:Review){
 const {owner,client,trigger,picks,routine,events,stamp}=options
 const host=trigger.closest('dialog')
 if(!host?.open||host.querySelector('.week-booking')||!options.current())return
 const now=new Date()
 const entries:WeekEntry[]=picks.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(pick=>({
  ...pick,id:'player-calendar-'+crypto.randomUUID(),chosen:true,saved:false,
  time:pickPracticeTime(pick.date,events,routine(pick.date),now)
 }))
 const sheet=document.createElement('dialog')
 sheet.className='week-booking'
 sheet.setAttribute('aria-labelledby','week-booking-heading')
 let busy=false,finished=false,refresh=false
 const current=()=>options.current()&&sheet.isConnected&&sheet.open&&host.open
 sheet.innerHTML=`<header><div><small>My Week</small><h2 id="week-booking-heading" tabindex="-1">Review practices</h2></div>
  <button type="button" data-week-dismiss aria-label="Close practice review">×</button></header>
  <div class="wb-list">
   <p>Choose drills and start times for your private calendar. No invitations are sent.</p>
   ${entries.map(entry=>{
    const date=stamp(entry.date)
    return `<section class="wb-row">
     <label><input type="checkbox" checked aria-label="Include ${html(entry.title)} on ${date}"><span>${date}</span><b>${entry.coach?'Coach · ':''}${entry.minutes} min</b></label>
     <strong>${html(entry.title)}</strong>
     <p>${html(entry.target.replace(/^5 min · /,''))}</p>
     <label class="wb-when">Start time<input type="time" value="${entry.time}" aria-label="Start time on ${date}" required></label>
     <span class="wb-result"></span>
    </section>`
   }).join('')}
  </div>
  <footer><span role="status"></span><button type="button" data-week-save></button></footer>`
 host.append(sheet)
 const heading=sheet.querySelector('h2')!
 const close=sheet.querySelector<HTMLButtonElement>('[data-week-dismiss]')!
 const save=sheet.querySelector<HTMLButtonElement>('[data-week-save]')!
 const status=sheet.querySelector<HTMLElement>('[role=status]')!
 const rows=Array.from(sheet.querySelectorAll<HTMLElement>('.wb-row'),row=>({
  row,include:row.querySelector<HTMLInputElement>('[type=checkbox]')!,
  time:row.querySelector<HTMLInputElement>('[type=time]')!,result:row.querySelector<HTMLElement>('.wb-result')!
 }))
 const selected=()=>entries.filter(e=>e.chosen&&!e.saved)
 const update=()=>{
  const remaining=selected()
  const done=entries.filter(e=>e.saved).length
  rows.forEach(({row,time,include,result},index)=>{
   const entry=entries[index]
   include.disabled=busy||entry.saved||finished
   time.disabled=busy||entry.saved||!entry.chosen
   row.classList.toggle('is-off',!entry.chosen)
   row.classList.toggle('is-saved',entry.saved)
   if(entry.saved)result.textContent='✓ Saved'
  })
  close.disabled=busy
  const canReturn=finished||!!done&&!remaining.length
  save.disabled=busy||!canReturn&&!remaining.length
  save.textContent=canReturn?'Back to My Week':busy?'Saving…':remaining.length?'Save '+countLabel(remaining.length):'Select a practice'
  status.textContent=finished?countLabel(done)+' saved to Calendar':busy?(done?'Saved '+done+' of '+(done+remaining.length):'Checking dates and assignments…'):
   (done?done+' saved · ':'')+remaining.length+' selected · '+remaining.reduce((sum,e)=>sum+e.minutes,0)+' min'
 }
 const dismiss=()=>{
  if(busy||!current())return
  sheet.close()
  sheet.remove()
  trigger.focus({preventScroll:true})
  if(refresh)options.refresh()
 }
 sheet.oncancel=e=>{e.preventDefault();dismiss()}
 close.onclick=dismiss
 const clearErrors=()=>{
  for(const {row,result,time} of rows){
   row.classList.remove('has-error')
   time.removeAttribute('aria-invalid')
   if(!row.classList.contains('is-saved'))result.textContent=''
  }
 }
 rows.forEach(({include,time},index)=>{
  include.onchange=()=>{entries[index].chosen=include.checked;clearErrors();update()}
  time.oninput=()=>{
   if(entries[index].time===time.value)return
   entries[index].time=time.value
   clearErrors()
   update()
  }
 })
 const flag=(message:string,entry?:WeekEntry)=>{
  const done=entries.filter(e=>e.saved).length
  status.textContent=(done?done+' saved. ':'')+message
  if(!entry){save.focus();return}
  const {row,time}=rows[entries.indexOf(entry)]
  row.classList.add('has-error')
  if(!validPracticeTime(entry.date,entry.time,new Date())){
   time.setAttribute('aria-invalid','true')
   time.focus({preventScroll:true})
  }else row.querySelector('input')?.focus({preventScroll:true})
  row.scrollIntoView({block:'nearest'})
 }
 save.onclick=async()=>{
  if(busy||!current())return
  if(finished||!selected().length&&entries.some(e=>e.saved)){dismiss();return}
  clearErrors()
  rows.forEach(({time},i)=>{if(!entries[i].saved)entries[i].time=time.value})
  const invalid=selected().find(entry=>!validPracticeTime(entry.date,entry.time,new Date()))
  if(invalid){flag('Choose a future start time.',invalid);return}
  if(!selected().length)return
  busy=true
  update()
  const problem=await bookWeek({client,owner,current,entries,start:options.start,times:options.times,progress:update})
  if(!current())return
  busy=false
  refresh=true
  if(entries.some(e=>e.saved))notifyCalendarWeeklyRepChange(owner,true)
  finished=!problem
  update()
  if(problem){flag(problem.message,problem.entry);return}
  const booked=entries.filter(e=>e.saved)
  heading.textContent=booked.length===1?'Practice saved':'Practices saved'
  const list=sheet.querySelector<HTMLElement>('.wb-list')!
  list.innerHTML=`<p>Open Calendar to change a time, add a court or start your drill.</p>
   <ol class="wb-receipt">${booked.map(entry=>{
    const dateTime=entry.date+'T'+entry.time
    const clock=new Date(dateTime).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})
    return `<li><span aria-hidden="true">✓</span><div>
     <time datetime="${dateTime}">${stamp(entry.date)} · ${html(clock)}</time>
     <strong>${html(entry.title)}</strong>
     <small>${entry.coach?'Coach · ':''}${entry.minutes} min</small>
    </div></li>`
   }).join('')}</ol>`
  list.scrollTop=0
  heading.focus()
 }
 update()
 sheet.showModal()
 heading.focus({preventScroll:true})
}
