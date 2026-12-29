import {findCoachPracticeStats} from './coach-check-in'
import type {TrainingSession} from './level-up-data'
import {shiftCalendarDay,type CalendarOccurrence} from './calendar-data'
import {trainingAssignmentQueue,type TrainingCoachWork} from './training-inbox-data'
import {trainingInboxLaunches} from './training-inbox-view'
import {assignmentPracticeCalendar} from './assignment-practice-calendar'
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
type Event=Pick<CalendarOccurrence,'date'|'time'|'source'|'kind'|'practiceFocus'|'practiceCompletion'|'teamStatus'|'title'>&{id?:string}

export function practicePlan<T extends Drill>(start:string,today:string,clock:string,goal:number,logged:string[],events:Event[],drills:T[],assignments:ReturnType<typeof weekAssignments>=[],matchDays:string[]=[]){
 const end=shiftCalendarDay(start,6)
 const week=events.filter(e=>e.date>=today&&e.date<=end&&e.teamStatus!=='cancelled')
 const booked=week.filter(e=>e.source==='personal'&&e.kind==='practice'&&e.practiceFocus&&
  e.practiceCompletion?.state!=='completed'&&(e.date>today||!e.time||e.time>=clock))
 let left=Math.max(0,goal-logged.length-booked.length)
 const blocked=new Set([...logged,...matchDays,...week.map(e=>e.date)])
 const available=Array.from({length:7},(_,i)=>shiftCalendarDay(start,i)).filter(day=>day>=today&&!blocked.has(day))
 const claimed=new Set<number>()
 const coach=assignments.map(a=>{
  const drill=a.drill
  const index=drill?booked.findIndex((item,i)=>!claimed.has(i)&&item.practiceFocus?.cardId===drill.id&&item.practiceFocus.target===drill.target):-1
  if(index>=0)claimed.add(index)
  const booking=booked[index]
  const day=drill&&!booking&&!a.stats&&left>0&&available.length&&(!a.due||available[0]<=a.due)?available.shift():undefined
  if(day)left--
  return {...a,booking,date:day}
 })
 const reserved=new Set(assignments.flatMap(a=>a.ids))
 const choices=drills.filter((d,i)=>!reserved.has(d.id)&&drills.findIndex(item=>item.id===d.id)===i)
 const scheduled=new Set<string>(booked.map(item=>item.practiceFocus!.cardId))
 choices.sort((a,b)=>Number(scheduled.has(a.id))-Number(scheduled.has(b.id)))
 const count=Math.min(left,choices.length?available.length:0)
 const suggestions=Array.from({length:count},(_,i)=>({
  date:available[count===1?0:Math.round(i*(available.length-1)/(count-1))],
  drill:choices[i%choices.length]
 }))
 return {coach,booked:booked.filter((_,i)=>!claimed.has(i)),suggestions,shortfall:left-count}
}
