import type {SupabaseClient} from '@supabase/supabase-js'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {calendarPracticeFocusVersion,readScorecardPractice,scorecardFocusOptions} from '../../lib/level-up/scorecard-practice'
import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {calendarMatchExport,calendarOccurrences,calendarRequest,localCalendarDate,readCalendar,readCalendarItem,shiftCalendarDay} from './calendar-data'
import {html} from './match-details'
import {exportCoachFile} from './native-coach-files'

export type WeekDates={items:PlayerCalendarItem[];start:string;occupied?:Set<string>;incomplete?:boolean}
export async function loadWeekDates(client:SupabaseClient,owner:string,current:()=>boolean):Promise<WeekDates>{
 const start=getWeeklyLevelUpPlanWeekStart()
 const range={from:start,to:shiftCalendarDay(start,6)}
 const data=await calendarRequest(client,owner,current,range)
 if(data.practiceFocusVersion!==calendarPracticeFocusVersion)throw Error('Calendar unavailable')
 const calendar=readCalendar(data,owner,range)
 const occupied=new Set(calendarOccurrences(calendar).filter(event=>event.teamStatus!=='cancelled').map(event=>event.date))
 const items=calendar.personal.filter(item=>item.kind==='practice'&&item.practiceFocus&&!item.recurrenceRule&&item.date>=start&&item.date<=range.to)
 return {items,start,occupied,incomplete:calendar.warnings.length>0}
}
export function weekTarget(id:string,pressure:boolean){
 const target=tiqSkills.find(skill=>skill.drill.id===id)?.target??scorecardFocusOptions.find(option=>option.cardId===id)?.target
 if(!target)return null
 return readScorecardPractice({cardId:id,target:(pressure?'Add pressure · ':'')+target})
}
export function weekDateHtml(dates:WeekDates,id:string,pressure:boolean,title:string,assignment?:string,suggested?:string){
 if(!weekTarget(id,pressure))return ''
 const items=dates.items.filter(item=>item.practiceFocus?.cardId===id).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
 if(!items.length){
  const day=suggested?new Date(suggested+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}):''
  return `<button type="button" class="secondary" aria-label="Schedule practice for ${html(title)}${day?' · Suggested '+html(day):''}" data-week-book="${html(id)}" data-pressure="${pressure}" ${assignment?`data-book-assignment="${html(assignment)}"`:''} ${day?`data-week-day="${suggested}"`:''}>${day?`<b>${html(day)}</b> Schedule practice`:'Schedule practice'}</button>`
 }
 return items.map(item=>{
  const key=html(item.id),done=item.practiceCompletion?.state==='completed'
  const day=new Date(item.date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
  const when=item.time?new Date(item.date+'T'+item.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):''
  return `<div class="week-booking" role="group" aria-label="${html(item.title)} · ${html(day)} ${html(when)}"><strong>${done?'Completed':item.practiceCompletion?.state==='changed'?'Date changed':item.practiceCompletion?.state==='unavailable'?'Status unavailable':'Scheduled'} · ${html(day)}${when?' · '+html(when):''}</strong>
    <small>${html(item.title)}${item.location?' · '+html(item.location):''}</small>
    ${done?'':`<button type="button" class="secondary" data-week-edit="${key}">Edit practice date</button>
    ${item.time&&new Date(item.date+'T'+item.time).getTime()>Date.now()+1800000?`<button type="button" class="secondary" data-week-remind="${key}">Export 30-min reminder</button>`:''}`}
    ${item.date<=localCalendarDate()||done?`<button type="button" class="secondary" data-week-review="${key}">${done?'View completion':'Review completion'}</button>`:''}
   </div>`
 }).join('')
}
export function practiceAlarm(item:PlayerCalendarItem,zone:string){
 if(!item.time||!item.practiceFocus||item.kind!=='practice'||item.recurrenceRule||item.practiceCompletion?.state==='completed')throw Error()
 const feed=calendarMatchExport({...item,key:'practice-'+item.id},zone)
 if(!feed||!feed.includes('\r\nEND:VEVENT'))throw Error()
 return feed.replace('\r\nEND:VEVENT','\r\nBEGIN:VALARM\r\nTRIGGER:-PT30M\r\nACTION:DISPLAY\r\nDESCRIPTION:Tennis practice\r\nEND:VALARM\r\nEND:VEVENT')
}
export async function exportPracticeAlarm(client:SupabaseClient,owner:string,current:()=>boolean,item:PlayerCalendarItem){
 const data=await calendarRequest(client,owner,current,{item:item.id})
 const saved=readCalendarItem(data.item)
 if(!current()||!saved||saved.id!==item.id||saved.updatedAt!==item.updatedAt||saved.time!==item.time||saved.date!==item.date||new Date(saved.date+'T'+saved.time).getTime()<=Date.now()+1800000)throw Error()
 const alarm=practiceAlarm(saved,Intl.DateTimeFormat().resolvedOptions().timeZone)
 await exportCoachFile(owner,current,new Blob([alarm],{type:'text/calendar'}),'TenAceIQ-practice.ics')
}
