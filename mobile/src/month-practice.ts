import {eventCalendarStart} from '../../lib/calendar-date'
import {weeklySkipTimes} from './calendar-skips'
import type {NativeCalendar} from '../../lib/native-calendar-contract'
import {calendarOccurrences,localCalendarDate,shiftCalendarDay} from './calendar-data'
import type {TrainingSession} from './level-up-data'

type Session=Pick<TrainingSession,'completedAt'|'playerUserId'|'elapsedSeconds'>
type Slot={date:string;time:string;reason:'available'|'routine'|'open'}
export type PracticeChoices={slots:Slot[];message:string}
export type PracticeDatePicker=(calendar:NativeCalendar,now:Date)=>PracticeChoices

const weekday=(date:string)=>new Date(date+'T12:00:00Z').getUTCDay()
const weekend=(date:string)=>[0,6].includes(weekday(date))

// Count distinct practice days, not rounds saved back to back. Session start
// times are estimates, so only suggest a half-hour window seen at least twice.
export function recentRoutine(owner:string,history:Session[],now:Date){
 const days=new Map<string,Set<string>>()
 const cutoff=shiftCalendarDay(localCalendarDate(now),-56)
 for(const row of history){
  if(row.playerUserId!==owner)continue
  const end=Date.parse(row.completedAt)
  if(!Number.isFinite(end)||end>now.getTime())continue
  const day=localCalendarDate(new Date(end))
  if(day<cutoff)continue
  const times=days.get(day)??new Set<string>()
  days.set(day,times)
  if(!Number.isFinite(row.elapsedSeconds)||row.elapsedSeconds<60||row.elapsedSeconds>10800)continue
  const start=new Date(end-row.elapsedSeconds*1000)
  const minutes=Math.round((start.getHours()*60+start.getMinutes())/30)*30
  if(minutes<360||minutes>1260||localCalendarDate(start)!==day)continue
  times.add(String(Math.floor(minutes/60)).padStart(2,'0')+(minutes%60?':30':':00'))
 }
 function time(date:string){
  const counts=new Map<string,number>()
  for(const [day,times] of days){
   if(weekend(day)!==weekend(date))continue
   for(const value of times)counts.set(value,(counts.get(value)??0)+1)
  }
  return [...counts].filter(([,count])=>count>=2).sort(([a,x],[b,y])=>y-x||a.localeCompare(b))[0]?.[0]??''
 }
 return {days,time}
}

export function practiceDates(owner:string,history:Session[],calendar:NativeCalendar,now:Date,through?:string):PracticeChoices{
 const today=localCalendarDate(now)
 if(calendar.owner!==owner||calendar.range.from!==today||calendar.practicesUnavailable||calendar.warnings.length){
  return {slots:[],message:'Some calendar dates couldn’t be checked. Choose a date after checking your schedule.'}
 }
 const routine=recentRoutine(owner,history,now)
 const busy=new Set(routine.days.keys())
 const available=new Map<string,string>()
 const skipped=weeklySkipTimes(calendar.personal)
 for(const item of calendarOccurrences(calendar)){
  if(item.teamStatus==='cancelled')continue
  if(item.source==='personal'&&item.availabilityStatus==='available'){
   if(!available.get(item.date)||item.time&&item.time<available.get(item.date)!)available.set(item.date,item.time)
   continue
  }
  if(item.availabilityStatus==='unavailable'&&skipped.has(item.date+'T'+item.time.slice(0,5)))continue
  busy.add(item.date)
  if(item.timeZone&&item.time){
   const local=eventCalendarStart(item.date,item.time,item.timeZone)
   if(local)busy.add(localCalendarDate(local))
  }
 }
 const candidates:Slot[]=[]
 for(let i=0;i<14;i++){
  const date=shiftCalendarDay(today,i)
  if(date>calendar.range.to||through&&date>through)break
  if(busy.has(date))continue
  const time=available.get(date)?.slice(0,5)||routine.time(date)
  if(time&&skipped.has(date+'T'+time))continue
  if(!time&&i===0)continue
  if(time&&new Date(date+'T'+time).getTime()<now.getTime()+90*60000)continue
  candidates.push({date,time,reason:available.has(date)?'available':time?'routine':'open'})
 }
 if(!candidates.length)return {slots:[],message:'No open days found in this window. Check your schedule and choose a date.'}
 // Prioritize explicit availability, then a familiar time, without skipping an entire week.
 const endOfWeek=shiftCalendarDay(today,6)
 const rank=(slot:Slot)=>(slot.date>endOfWeek?3:0)+(slot.reason==='available'?0:slot.reason==='routine'?1:2)
 const first=candidates.slice().sort((a,b)=>rank(a)-rank(b)||a.date.localeCompare(b.date))[0]
 const slots=[first,...candidates.filter(row=>row!==first).slice(0,2)]
 return {slots,message:'Choose one date or enter your own. Only you can see this practice.'}
}
