import {shiftCalendarDay,type CalendarOccurrence} from './calendar-data'

type Drill={id:string;target:string}
type Event=Pick<CalendarOccurrence,'date'|'time'|'source'|'kind'|'practiceFocus'|'practiceCompletion'|'teamStatus'|'title'>

export function practicePlan(start:string,today:string,clock:string,goal:number,logged:string[],events:Event[],drills:Drill[]){
 const end=shiftCalendarDay(start,6)
 const week=events.filter(e=>e.date>=today&&e.date<=end&&e.teamStatus!=='cancelled')
 const booked=week.filter(e=>e.source==='personal'&&e.kind==='practice'&&e.practiceFocus&&
  e.practiceCompletion?.state!=='completed'&&(e.date>today||!e.time||e.time>=clock))
 const left=Math.max(0,goal-logged.length-booked.length)
 const blocked=new Set([...logged,...week.map(e=>e.date)])
 const available=Array.from({length:7},(_,i)=>shiftCalendarDay(start,i)).filter(day=>day>=today&&!blocked.has(day))
 const choices=drills.filter((d,i)=>drills.findIndex(item=>item.id===d.id)===i)
 const scheduled=new Set<string>(booked.map(item=>item.practiceFocus!.cardId))
 choices.sort((a,b)=>Number(scheduled.has(a.id))-Number(scheduled.has(b.id)))
 const count=Math.min(left,choices.length?available.length:0)
 const suggestions=Array.from({length:count},(_,i)=>({
  date:available[count===1?0:Math.round(i*(available.length-1)/(count-1))],
  drill:choices[i%choices.length]
 }))
 return {booked,suggestions,shortfall:left-count}
}
