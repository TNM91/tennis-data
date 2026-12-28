import websiteUi from '../generated/website-ui.json'
import type {FamilySlot} from './family-roundup'
import {html} from './html'

type Day={date:Date;slots:FamilySlot[]}
type Week={offset:number;days:Day[]}
export type PlannerChoice={view:'all'|'week'|'replies';offset:number;day:number}
export const plannerChoice=():PlannerChoice=>({view:'all',offset:0,day:-1})

// Use local date components for day boundaries. A week can contain a clock change.
const calendarDay=(date:Date)=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000
export function familyWeeks(slots:FamilySlot[],now:Date){
 const weeks=new Map<number,Week>()
 const addWeek=(offset:number)=>{
  const week={offset,days:Array.from({length:7},(_,i)=>({
   date:new Date(now.getFullYear(),now.getMonth(),now.getDate()+offset+i),slots:[] as FamilySlot[],
  }))}
  weeks.set(offset,week)
  return week
 }
 addWeek(0)
 const start=calendarDay(now)
 const time=(slot:FamilySlot)=>slot.items[0].row.at
 for(const slot of [...slots].sort((a,b)=>time(a)-time(b))){
  const {post,at}=slot.items[0].row
  if(!post||at<now.getTime())continue
  const day=calendarDay(new Date(at))-start
  const offset=day-day%7
  const week=weeks.get(offset)??addWeek(offset)
  week.days[day-offset].slots.push(slot)
 }
 return [...weeks.values()]
}

const dateLabel=(date:Date,weekday=false)=>html(date.toLocaleDateString(undefined,{
 month:'short',day:'numeric',weekday:weekday?'short':undefined,
}))
const range=(w:Week)=>dateLabel(w.days[0].date)+' – '+dateLabel(w.days[6].date)

function dayButton({date,slots}:Day,index:number,selected:number,today:boolean){
 const name=html(date.toLocaleDateString(undefined,{weekday:'short'}))
 const pending=slots.reduce((n,s)=>n+s.items.filter(i=>i.row.rsvp==='pending').length,0)
 const cancelled=slots.some(s=>!s.items[0].row.rsvp)
 const label=[dateLabel(date,true),today?'Today':'',slots.length?'':'No events',slots.some(s=>s.heading==='Same start')?'Same start':'',
  cancelled?'Cancellation':'',pending?`${pending} awaiting reply`:'']
  .filter(Boolean).join(' · ')
 return `<button type="button" data-planner-day="${index}" aria-pressed="${selected===index}"
  ${today?'aria-current="date"':''} aria-label="${label}" ${slots.length?'':'disabled'}>
  <span>${name}</span><strong>${date.getDate()}</strong>
  <i aria-hidden="true" ${cancelled?'data-cancelled':''}>${cancelled?'×':pending?'•':slots.length?'–':''}</i></button>`
}

export function weeklyPlanner(weeks:Week[],choice:PlannerChoice,render:(slot:FamilySlot)=>string){
 const index=Math.max(0,weeks.findIndex(w=>w.offset===choice.offset))
 const week=weeks[index]
 if(week.offset!==choice.offset||!week.days[choice.day]?.slots.length)choice.day=-1
 choice.offset=week.offset
 const move=(target:Week|undefined,forward:boolean)=>{
  const name=forward?'Next week with events':'Previous week'
  return `<button type="button" data-planner-offset="${target?.offset??''}" ${target?'':'disabled'}
   aria-label="${name}${target?' · '+range(target):''}">${forward?'›':'‹'}</button>`
 }
 const days=week.days.map((day,i)=>dayButton(day,i,choice.day,!week.offset&&!i)).join('')
 const groups=week.days.map(({date,slots},i)=>{
  if(!slots.length||choice.day!==-1&&i!==choice.day)return ''
  const title=!week.offset&&!i?'Today · '+dateLabel(date):dateLabel(date,true)
  return `<div class="fp-day"><h3>${title}</h3>${slots.map(render).join('')}</div>`
 }).join('')
 return `<div class="family-planner">
  <div class="fp-range">${move(weeks[index-1],false)}
   <strong role="status" tabindex="-1">${range(week)}</strong>${move(weeks[index+1],true)}</div>
  <div class="fp-days" role="group" aria-label="Show events by day">
   ${days}<button type="button" data-planner-day="-1" aria-pressed="${choice.day===-1}">
    <span aria-hidden="true">${websiteUi.icons.calendar}</span>All days</button>
  </div>
  ${groups||'<p role="status">No upcoming events in the next seven days.</p>'}
 </div>`
}
