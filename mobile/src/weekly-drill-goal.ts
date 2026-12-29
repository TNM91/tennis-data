import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import type {TrainingSession} from './level-up-data'

// Only completed weeks inform the target. Logging another drill must never move the finish line.
export function drillWeek(owner:string,history:TrainingSession[],now:Date,upcoming=false){
 const monday=getWeeklyLevelUpPlanWeekStart(now)
 const start=upcoming?shiftCalendarDay(monday,7):monday
 const last=shiftCalendarDay(start,-7),earlier=shiftCalendarDay(start,-14)
 const sessions:TrainingSession[]=[]
 let previous=0,prior=0,loaded=0,hasOlder=false
 for(const row of history){
  if(row.playerUserId!==owner)continue
  loaded++
  const completed=new Date(row.completedAt)
  if(!Number.isFinite(completed.getTime())||completed>now)continue
  const day=localCalendarDate(completed)
  if(day>=start)sessions.push(row)
  else if(day>=last)previous++
  else if(day>=earlier)prior++
  else hasOlder=true
 }
 // The history endpoint returns the latest 80 sessions. Don't average a truncated week.
 const usePace=previous>0&&prior>0&&(loaded<80||hasOlder)
 const suggested=usePace?Math.min(7,Math.round((previous+prior)/2)):2
 const reason=usePace?'Based on '+sessionCount(previous)+(upcoming?' this week so far and '+prior+' last week.':' last week and '+prior+' the week before.'):
  'Auto starts at two sessions and adapts after two active weeks in a row.'
 return {start,sessions,suggested,reason}
}

function sessionCount(value:number){return value+(value===1?' session':' sessions')}

export function weeklyGoalOptions(suggested:number){
 return '<option value="auto">Auto · '+sessionCount(suggested)+'</option>'+
  Array.from({length:7},(_,i)=>'<option value="'+(i+1)+'">'+sessionCount(i+1)+'</option>').join('')
}

const key=(owner:string)=>'tiq:weekly-drills:'+owner
export function weeklyGoalChoice(owner:string){
 try{
  const value=localStorage.getItem(key(owner))
  if(value&&/^[1-7]$/.test(value))return value
 }catch{/* Keep the suggested pace available when device storage is off. */}
 return 'auto'
}

export function saveWeeklyGoal(owner:string,choice:string){
 try{
  if(choice==='auto')localStorage.removeItem(key(owner))
  else if(/^[1-7]$/.test(choice))localStorage.setItem(key(owner),choice)
  else return false
  return true
 }catch{return false}
}
