import type {SupabaseClient} from '@supabase/supabase-js'
import {calendarPracticeFocusVersion} from '../../lib/level-up/scorecard-practice'
import {calendarDraft,personalDraft,sameCalendarDraft,type CalendarDraft} from '../../lib/native-calendar-contract'
import {calendarOccurrences,calendarRequest,localCalendarDate,readCalendarItem,shiftCalendarDay,type CalendarOccurrence} from './calendar-data'
import {loadCalendarSources} from './calendar-practices-data'
import {loadTrainingCoachWork} from './training-inbox-data'
import {practiceDays,weekAssignments,type PracticeTimes} from './weekly-practice-plan'

export type WeekPick={
 date:string;title:string;cardId:string;target:string;minutes:number
 coach?:{id:string;updatedAt:string}
}
export type WeekEntry=WeekPick&{id:string;time:string;chosen:boolean;saved:boolean}

export function validPracticeTime(date:string,time:string,now:Date){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return false
 const at=new Date(date+'T'+time)
 // Reject times silently shifted into the next hour by the local DST change.
 return at>now&&localCalendarDate(at)===date&&at.toTimeString().slice(0,5)===time
}

export function pickPracticeTime(date:string,events:CalendarOccurrence[],routine:string,now:Date){
 const available=events.filter(e=>e.date===date&&e.availabilityStatus==='available').map(e=>e.time.slice(0,5)).sort()
 const weekend=[0,6].includes(new Date(date+'T12:00:00Z').getUTCDay())
 const time=[...available,routine,weekend?'09:00':'17:30'].find(value=>validPracticeTime(date,value,now))
 if(time)return time
 // For a same-day practice, leave a little time to get to court.
 const next=new Date(now)
 next.setMinutes(now.getMinutes()<30?60:90,0,0)
 return localCalendarDate(next)===date&&next.getHours()<22?next.toTimeString().slice(0,5):''
}

export function weekDraft(entry:WeekEntry){
 return calendarDraft({id:entry.id,title:entry.title.trim().slice(0,160),date:entry.date,time:entry.time,
  location:'',kind:'practice',recurrenceRule:'',availabilityStatus:'',
  practiceFocus:{cardId:entry.cardId,target:entry.target}})
}

type Booking={
 client:SupabaseClient;owner:string;current:()=>boolean;start:string;times:PracticeTimes
 entries:WeekEntry[];progress:()=>void
}
export type BookingProblem={message:string;entry?:WeekEntry}

function matches(raw:unknown,draft:CalendarDraft){
 const item=readCalendarItem(raw)
 return !!item&&sameCalendarDraft(personalDraft(item),draft)
}

// Use the existing private calendar create contract. One stable ID per row
// lets a retry reconcile a lost response without creating another practice.
export async function bookWeek({client,owner,current,start,times,entries,progress}:Booking):Promise<BookingProblem|undefined>{
 const chosen=entries.filter(e=>e.chosen&&!e.saved)
 if(!chosen.length||!current())return
 const range={from:start,to:shiftCalendarDay(start,7)}
 let pending:WeekEntry|undefined
 try{
  const raw=await calendarRequest(client,owner,current,range)
  if(!current())return
  if(raw.practiceFocusVersion!==calendarPracticeFocusVersion)return {message:'Update Calendar before scheduling drills.'}
  const calendar=await loadCalendarSources(client,owner,current,range,async()=>raw)
  if(!current())return
  if(calendar.practicesUnavailable||calendar.warnings.length)return {message:'Some dates could not be checked. Try again when Calendar is available.'}
  const work=chosen.some(e=>e.coach)?await loadTrainingCoachWork(client,owner,current):null
  if(!current())return
  const now=new Date()
  const tasks=weekAssignments(work,now,shiftCalendarDay(start,6))
  const days=practiceDays(start,localCalendarDate(now),[],calendarOccurrences(calendar),[],times)
  const drafts=new Map<WeekEntry,CalendarDraft>()
  // Validate the whole selection before the first write, even on a retry.
  for(const entry of chosen){
   const draft=weekDraft(entry)
   const existing=calendar.personal.find(item=>item.id===entry.id)
   if(existing&&sameCalendarDraft(personalDraft(existing),draft)){
    entry.saved=true
    progress()
    continue
   }
   const day=days.find(d=>d.date===entry.date)
   if(existing||!day||day.locked||day.time==='rest'||(day.time==='quick'&&entry.minutes>5)){
    return {entry,message:'Your schedule changed. Deselect this date or return to My Week for new suggestions.'}
   }
   if(!validPracticeTime(entry.date,entry.time,now))return {entry,message:'Choose a future start time.'}
   if(entry.coach){
    const task=tasks.find(a=>a.id===entry.coach?.id)
    if(!task||task.updatedAt!==entry.coach.updatedAt||task.drill?.id!==entry.cardId||task.drill.target!==entry.target||
     task.title!==entry.title||task.due&&task.due<entry.date){
     return {entry,message:'Your assignment changed. Deselect it and reopen My Week to check your coach’s update.'}
    }
    if(calendar.personal.some(p=>p.date>=localCalendarDate(now)&&p.date<=days[6].date&&p.practiceFocus?.cardId===entry.cardId&&p.practiceFocus.target===entry.target)){
     return {entry,message:'This assignment is already on your calendar. Deselect it to continue.'}
    }
   }
   drafts.set(entry,draft)
  }
  for(const [entry,item] of drafts){
   if(!current())return
   if(!validPracticeTime(entry.date,entry.time,new Date()))return {entry,message:'Choose a future start time.'}
   pending=entry
   try{
    const result=await calendarRequest(client,owner,current,{}, {action:'create',item,expectedUpdatedAt:''})
    if(!matches(result.item,item))throw Error('Check saved practice')
   }catch{
    if(!current())return
    const result=await calendarRequest(client,owner,current,{item:item.id})
    if(!matches(result.item,item))throw Error('Unconfirmed practice')
   }
   if(!current())return
   entry.saved=true
   pending=undefined
   progress()
  }
 }catch{
  return pending?{entry:pending,message:'Couldn’t confirm this practice. Retry to check Calendar before saving again.'}:
   {message:'Couldn’t check the latest dates and assignments. Try again.'}
 }
}
