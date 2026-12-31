import {shiftCalendarDay} from './calendar-data'
import type {PracticeDay,PracticeTime,PracticeTimes} from './weekly-practice-plan'

const key=(owner:string)=>'tiq:practice-time:'+owner
function valid(value:unknown):value is PracticeTime{
 return value==='rest'||value==='quick'||value==='full'
}

// Store only explicit time choices for the two weeks the player can plan.
// Bookings, match information and the automatic pre-match rule stay live.
export function readPracticeTimes(owner:string,today:string){
 const times:PracticeTimes={}
 try{
  const stored=JSON.parse(localStorage.getItem(key(owner))||'{}')
  const end=shiftCalendarDay(today,13)
  for(const [date,value] of Object.entries(stored)){
   if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>=today&&date<=end&&valid(value))times[date]=value
  }
 }catch{/* Keep the editor usable without storage. */}
 return times
}

const weekday=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})
const labels={rest:'Rest',quick:'5 min',full:'Full drill'}

export function practiceTimeEditor(root:HTMLElement,owner:string,today:string,current:()=>boolean,replan:()=>void){
 const times=readPracticeTimes(owner,today)
 const details=root.querySelector('details')!
 const rail=root.querySelector<HTMLElement>('[data-time-rail]')!
 const status=root.querySelector<HTMLElement>('[data-time-status]')!
 const rows=root.querySelector<HTMLElement>('[data-time-rows]')!
 let saved=true
 let rowLayout=''
 const render=(days:PracticeDay[]|null,count:number)=>{
  root.hidden=!days
  if(!days)return
  const open=days.filter(day=>!day.locked)
  const note=days.find(day=>!day.locked&&day.preMatch&&day.time==='quick')
  const match=days.find(day=>day.locked==='Match'&&day.date>=today)
  const free=open.filter(d=>d.time!=='rest').length
  const quick=open.filter(d=>d.time==='quick').length
  const available=free?free+' open day'+(free===1?'':'s'):'No open days'
  const extra=match?'Match '+weekday(match.date):quick?quick+' short':open.length>free?(open.length-free)+' rest':''
  status.textContent=note?'5 min '+weekday(note.date)+' · Match '+weekday(shiftCalendarDay(note.date,1)):
   [available,extra].filter(Boolean).join(' · ')
  const hint=root.querySelector<HTMLElement>('[data-time-hint]')!
  hint.textContent=(saved?'On this device':'Changes last until you close My Week')+' · '+count+' suggested '+(count===1?'session':'sessions')
  rail.innerHTML=days.map(day=>{
   const kind=day.locked||day.time
   return `<span data-day="${kind}"${day.date===today?' data-today':''}>${weekday(day.date)[0]}<b>${Number(day.date.slice(8))}</b></span>`
  }).join('')
  // Keep the native picker and its focus when only the selected time changes.
  const layout=JSON.stringify(days.map(({date,locked,preMatch})=>[date,locked,preMatch]))
  if(layout===rowLayout)return
  rowLayout=layout
  const focus=rows.querySelector<HTMLSelectElement>('select:focus')?.dataset.timeOn
  rows.innerHTML=days.map(({date,time,locked,preMatch})=>{
   const stamp=weekday(date)+' '+Number(date.slice(8))
   if(locked)return `<div><span>${stamp}${date===today?' · Today':''}</span><b>${locked}</b></div>`
   const auto=preMatch?'quick':'full'
   return `<label><span>${stamp}${date===today?' · Today':''}</span><select data-time-on="${date}" aria-label="Practice time on ${stamp}">
    <option value="auto" ${!times[date]?'selected':''}>Auto · ${auto==='quick'?'5 min':'full'}</option>
    ${Object.entries(labels).map(([value,label])=>`<option value="${value}" ${times[date]&&time===value?'selected':''}>${label}</option>`).join('')}
   </select></label>`
  }).join('')
  if(focus)(rows.querySelector<HTMLElement>(`[data-time-on="${focus}"]`)??details.querySelector('summary'))?.focus({preventScroll:true})
 }
 rows.onchange=event=>{
  const select=event.target
  if(!current()||!(select instanceof HTMLSelectElement)||!rows.contains(select))return
  const date=select.dataset.timeOn
  if(!date)return
  if(valid(select.value))times[date]=select.value
  else if(select.value==='auto')delete times[date]
  else return
  try{localStorage.setItem(key(owner),JSON.stringify(times));saved=true}catch{saved=false}
  replan()
 }
 return {times,render}
}

export const practiceTimeMarkup=`<div class="week-time" hidden>
 <details>
  <summary><span>Practice time</span><span data-time-rail aria-hidden="true"></span><span data-time-status></span></summary>
  <p>Auto suggests five minutes before match day. Bookings stay put.</p>
  <div data-time-rows></div>
  <small data-time-hint role="status"></small>
 </details>
</div>`
