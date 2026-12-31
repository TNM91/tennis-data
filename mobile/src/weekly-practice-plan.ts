import {findCoachPracticeStats} from './coach-check-in'
import type {TrainingSession} from './level-up-data'
import {shiftCalendarDay,type CalendarOccurrence} from './calendar-data'
import {trainingAssignmentQueue,type TrainingCoachWork} from './training-inbox-data'
import {trainingInboxLaunches} from './training-inbox-view'
import {assignmentPracticeCalendar} from './assignment-practice-calendar'
import {keys,menu,quickTarget,quickTip} from '../../lib/level-up/weekly-drill-options'
import {playing} from './calendar-planner'
import {getCoachAssignmentPack} from '../../lib/coach-storage'

export function weekAssignments(work:TrainingCoachWork|null,now:Date,end:string,player?:{owner:string;history:TrainingSession[]}){
 if(!work)return []
 const assignments=trainingAssignmentQueue(work,now).active.filter(a=>
  (!a.dueDate||a.dueDate<=end)&&work.links.some(link=>link.id===a.studentLinkId&&link.status==='active'))
 const launches=trainingInboxLaunches([],{...work,assignments})
 return assignments.map(a=>{
  const launch=launches.find(row=>row.checkInAssignmentId===a.id)
  const draft=launch&&assignmentPracticeCalendar(launch.cardId,launch.assignmentRep??null,launch.coachCue??'')
  const ids=getCoachAssignmentPack(a.assignment)?.items.map(item=>item.cardId)??(launch?[launch.cardId]:[])
  const stats=player&&findCoachPracticeStats(a,player.history,player.owner)
  return {id:a.id,updatedAt:a.updatedAt,stats,title:a.title,due:a.dueDate,ids,drill:draft?.target?{id:draft.cardId,target:draft.target}:null}
 })
}


type Drill={id:string;target:string}
type Event=Pick<CalendarOccurrence,'date'|'time'|'source'|'kind'|'practiceFocus'|'practiceCompletion'|'teamStatus'|'title'|'availabilityStatus'|'competitionMatch'|'matchNeedsReply'>&{id?:string;readiness?:string}

export type PracticeTime='full'|'quick'|'rest'
export type PracticeTimes=Partial<Record<string,PracticeTime>>

function quickPractice(id:string){
 const key=keys.find(key=>key===id)
 if(!key||menu[key].fullOnly)return
 return {tip:quickTip(menu[key]),target:quickTarget(menu[key])}
}

function blocksDay(e:Event){
 if(e.kind==='availability')return e.availabilityStatus==='unavailable'
 return playing({...e,readiness:e.readiness??''})
}

export function practiceDays(start:string,today:string,logged:string[],events:Event[],matchDays:string[],times:PracticeTimes){
 const matches=new Set(matchDays)
 const busy=new Map<string,string>()
 for(const e of events){
  if(!blocksDay(e))continue
  const pending=e.matchNeedsReply||/^(Maybe|No reply yet|Proposed)/.test(e.readiness??'')
  if(busy.get(e.date)!=='Booked')busy.set(e.date,pending?'Pending':e.kind==='availability'?'Busy':'Booked')
  if((e.kind==='match'||e.competitionMatch)&&!pending)matches.add(e.date)
 }
 return Array.from({length:7},(_,i)=>{
  const date=shiftCalendarDay(start,i)
  const locked=matches.has(date)?'Match':logged.includes(date)?'Done':date<today?'Past':busy.get(date)??''
  const preMatch=matches.has(shiftCalendarDay(date,1))
  const time:PracticeTime=times[date]??(preMatch?'quick':'full')
  return {date,locked,time,preMatch}
 })
}
export type PracticeDay=ReturnType<typeof practiceDays>[number]

export function practicePlan<T extends Drill>(start:string,today:string,clock:string,goal:number,logged:string[],events:Event[],drills:T[],assignments:ReturnType<typeof weekAssignments>=[],matchDays:string[]=[],times:PracticeTimes={}){
 const end=shiftCalendarDay(start,6)
 const week=events.filter(e=>e.date>=today&&e.date<=end&&e.teamStatus!=='cancelled')
 const booked=week.filter(e=>e.source==='personal'&&e.kind==='practice'&&e.practiceFocus&&
  e.practiceCompletion?.state!=='completed'&&(e.date>today||!e.time||e.time>=clock))
 let left=Math.max(0,goal-logged.length-booked.length)
 const days=practiceDays(start,today,logged,events,matchDays,times)
 const available=days.filter(day=>!day.locked&&day.time!=='rest')
 const claimed=new Set<number>()
 const coach=assignments.map(a=>{
  const drill=a.drill
  const index=drill?booked.findIndex((item,i)=>!claimed.has(i)&&item.practiceFocus?.cardId===drill.id&&item.practiceFocus.target===drill.target):-1
  if(index>=0)claimed.add(index)
  const booking=booked[index]
  // A coach's exact target must survive all the way through check-in.
  const needsSlot=!!drill&&!booking&&!a.stats&&left>0&&(!a.due||a.due>=today)
  const slot=needsSlot?available.findIndex(day=>day.time==='full'&&(!a.due||day.date<=a.due)):-1
  const date=slot>=0?available.splice(slot,1)[0].date:undefined
  if(date)left--
  return {...a,booking,date,needsTime:needsSlot&&!date}
 })
 const reserved=new Set(assignments.flatMap(a=>a.ids))
 const choices=drills.filter((d,i)=>!reserved.has(d.id)&&drills.findIndex(item=>item.id===d.id)===i)
 const scheduled=new Set<string>(booked.map(item=>item.practiceFocus!.cardId))
 choices.sort((a,b)=>Number(scheduled.has(a.id))-Number(scheduled.has(b.id)))
 const quick=choices.filter(d=>quickPractice(d.id))
 const slots=available.filter(day=>day.time==='full'?choices.length:quick.length)
 const count=Math.min(left,slots.length)
 const used=new Set<string>()
 const suggestions=Array.from({length:count},(_,i)=>{
  const {date,time}=slots[count===1?0:Math.round(i*(slots.length-1)/(count-1))]
  const candidates=time==='quick'?quick:choices
  // Leave a full-length-only drill in the rotation for the next full day.
  if(candidates.every(d=>used.has(d.id)))for(const d of candidates)used.delete(d.id)
  const drill=candidates.find(d=>!used.has(d.id))!
  used.add(drill.id)
  return time==='quick'?{date,drill,quick:quickPractice(drill.id)}:{date,drill}
 })
 return {days,coach,booked:booked.filter((_,i)=>!claimed.has(i)),suggestions,shortfall:left-count}
}
