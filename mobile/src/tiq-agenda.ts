import {eventCalendarStart} from '../../lib/calendar-date'
import {weeklySkipTimes} from './calendar-skips'
import {matchTargetLimit,readScorecardPractice} from '../../lib/level-up/scorecard-practice'
import type {NativeCalendar} from '../../lib/native-calendar-contract'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {GrowthPlan} from '../../lib/tiq-growth'
import {calendarOccurrences,localCalendarDate,shiftCalendarDay} from './calendar-data'
import {playing} from './calendar-planner'
import type {TrainingSession} from './level-up-data'
import {countedPractices,drillComparison} from './tiq-practice-progress'

function calendarWeek(plan:GrowthPlan,start:string,goal:number,stage?:number){
 const skill=tiqSkills.find(s=>s.id===plan.skill)
 if(!skill)return
 const end=shiftCalendarDay(start,6)
 const target=plan.target.replace(/\p{Cc}+/gu,' ').trim()
 if(!target)return
 const shortened=target.length>matchTargetLimit
 const focus=readScorecardPractice({cardId:skill.drill.id,target:shortened?
  target.slice(0,matchTargetLimit-1).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+'…':target})
 const logs=plan.logs.filter(log=>log.date>=start&&log.date<=end).sort((a,b)=>a.date.localeCompare(b.date))
 const priorLogs=stage?plan.logs.filter(log=>log.date>=shiftCalendarDay(plan.reviewDate,-28)&&log.date<start):[]
 return {start,end,skill,focus,shortened,logs,priorLogs,goal,stage,active:plan.state==='active',
  range:{from:shiftCalendarDay(start,-1),to:shiftCalendarDay(start,7)}}
}
export type PlanWeek=NonNullable<ReturnType<typeof calendarWeek>>

export function planWeek(plan:GrowthPlan){
 if(plan.sourceAssignment||plan.sessions!==3)return
 const start=localCalendarDate(new Date(plan.createdAt))
 if(shiftCalendarDay(start,7)===plan.reviewDate)return calendarWeek(plan,start,3)
}

// Keep the dates anchored to review day, and only adapt 28-day personal plans.
export function fourWeekStart(plan:Pick<GrowthPlan,'sourceAssignment'|'sessions'|'reviewDate'|'createdAt'>){
 if(plan.sourceAssignment||![4,8,12].includes(plan.sessions))return
 const start=shiftCalendarDay(plan.reviewDate,-28)
 const created=localCalendarDate(new Date(plan.createdAt))
 if(created===start)return start
}

export function fourWeekSchedule(plan:GrowthPlan):PlanWeek[]{
 const start=fourWeekStart(plan)
 if(!start)return []
 const windows:PlanWeek[]=[]
 for(let i=0;i<4;i++){
  const segment=calendarWeek(plan,shiftCalendarDay(start,i*7),plan.sessions/4,i+1)
  if(segment)windows.push(segment)
 }
 return windows
}

// Include adjacent days when translating a club's clock to the player's local day.
// Days with play are reserved in full. Many events have no reliable finish time.
export function practiceAgenda(week:PlanWeek,calendar:NativeCalendar,now:Date){
 const {start,end,logs,focus}=week
 const today=localCalendarDate(now)
 const items=calendar.personal.filter(item=>item.date>=start&&item.date<=end&&
  item.kind==='practice'&&!item.recurrenceRule&&item.practiceFocus?.cardId===focus.cardId&&item.practiceFocus.target===focus.target)
  .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
 const blocked=new Set(logs.map(log=>log.date))
 const preferred=new Map<string,string[]>()
 const skipped=weeklySkipTimes(calendar.personal)
 let incomplete=calendar.warnings.length>0||calendar.range.from>week.range.from||calendar.range.to<week.range.to
 for(const event of calendarOccurrences(calendar)){
  if(event.kind==='availability'){
   if(event.availabilityStatus==='available')preferred.set(event.date,[...(preferred.get(event.date)??[]),event.time])
   else if(!skipped.has(event.date+'T'+event.time.slice(0,5)))blocked.add(event.date)
   continue
  }
  if(!playing(event))continue
  blocked.add(event.date)
  if(event.timeZone&&event.time){
   for(const time of [event.time,event.endTime]){
    if(!time)continue
    const stamp=eventCalendarStart(event.date,time.slice(0,5),event.timeZone)
    if(!stamp){incomplete=true;continue}
    blocked.add(localCalendarDate(stamp))
   }
  }
 }
 const planned=new Set(items.filter(item=>item.date>=today&&item.practiceCompletion?.state!=='completed'&&
  (!item.time||Date.parse(item.date+'T'+item.time)>now.getTime())&&!logs.some(log=>log.date===item.date)).map(item=>item.date))
 const remaining=Math.max(0,week.goal-logs.length-planned.size)
 const suggestions:{date:string;time:string;preferred:boolean}[]=[]
 if(week.active&&!incomplete&&remaining){
  const days=Array.from({length:7},(_,i)=>shiftCalendarDay(start,i))
  const candidates=days.flatMap((date,index)=>{
   if(date<today||blocked.has(date))return []
   const weekend=[0,6].includes(new Date(date+'T12:00:00').getDay())
   const marked=preferred.get(date)
   const times=marked&&!marked.includes('')?marked.sort():weekend?['09:00','14:00','17:30']:['17:30','19:00']
   const time=times.find(t=>!skipped.has(date+'T'+t)&&Date.parse(date+'T'+t)>now.getTime()+1800000)
   return time?[{date,index,time,preferred:preferred.has(date)}]:[]
  })
  // Keep sessions spread across the week. A saved date takes the nearest milestone.
  const goals=week.goal===1?[3]:week.goal===2?[1,5]:[0,3,6]
  for(const date of [...logs.map(log=>log.date),...planned]){
   const distance=(n:number)=>Math.abs(n-days.indexOf(date))
   goals.sort((a,b)=>distance(a)-distance(b)).shift()
  }
  for(const day of goals.sort((a,b)=>a-b)){
   const pick=candidates.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||
    Math.abs(a.index-day)-Math.abs(b.index-day)||a.index-b.index).shift()
   if(pick)suggestions.push({date:pick.date,time:pick.time,preferred:pick.preferred})
  }
  suggestions.sort((a,b)=>a.date.localeCompare(b.date))
 }
 return {items,suggestions,incomplete,remaining}
}

// Only compare complete rounds the player explicitly added to this plan.
export function weekComparison(week:PlanWeek,owner:string,rows:TrainingSession[],now:Date){
 const ids=new Map([...week.priorLogs,...week.logs].map(log=>[log.id,log.date]))
 const linked=rows.filter(row=>row.cardId===week.focus.cardId&&ids.get(row.id.replace(/^level-up-/,''))===localCalendarDate(new Date(row.completedAt)))
 const practices=countedPractices(owner,linked,now)
 const result=drillComparison(practices,week.focus.cardId)
 if(!result.latest||result.latest.day<week.start)return {latest:undefined,prior:undefined}
 // Retest against the first complete score, not the most recent pressure drill.
 if(week.stage===4){
  const baseline=practices.at(-1)
  const comparable=baseline&&baseline.day<week.start&&baseline.result.version===result.latest.result.version&&
   baseline.context===result.latest.context&&baseline.result.attempts===result.latest.result.attempts
  return {latest:result.latest,prior:comparable?baseline:undefined}
 }
 return result
}
