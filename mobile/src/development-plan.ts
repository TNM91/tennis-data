import {isValidCalendarDate} from '../../lib/calendar-date'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {drillDifficulty,readDrillEvidence} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {practiceGoals} from './practice-goal'
import {weekTarget} from './week-dates'
import {developmentKey} from './tiq-progress-keys'

type Skill=typeof tiqSkills[number]['id']
export type DevelopmentPlan={start:string;startedAt:number;skill:Skill;pace:number;source?:string;sourceLink?:string}
const validId=(id:unknown)=>typeof id==='string'&&id.trim().length>0&&id.length<=120
const companion:Record<Skill,Skill>={serve:'points',return:'movement',movement:'return',net:'movement',rally:'movement',points:'serve'}
const skillById=(id:Skill)=>tiqSkills.find(skill=>skill.id===id)!
const valid=(value:DevelopmentPlan)=>value&&typeof value.start==='string'&&isValidCalendarDate(value.start)&&
 Number.isSafeInteger(value.startedAt)&&value.startedAt>0&&!!skillById(value.skill)&&[1,2,3].includes(value.pace)&&
 (value.source===undefined&&value.sourceLink===undefined||validId(value.source)&&validId(value.sourceLink))

// The device holds the choice, start time and optional assignment and link IDs. Recover progress from the
// player's saved drills, never from calendar bookings or coach assignments.
export function developmentStore(owner:string){
 const key=developmentKey(owner)
 let raw:string|null=null,saved:DevelopmentPlan|null=null
 try{
  raw=localStorage.getItem(key)
  const value=JSON.parse(raw??'null')
  if(valid(value))saved=value
 }catch{/* Keep the preview available if storage is unavailable. */}
 return {
  get plan(){return saved},
  update(plan:DevelopmentPlan|null){
   try{
    if(!owner||localStorage.getItem(key)!==raw||plan&&!valid(plan))return false
    const next=plan&&JSON.stringify(plan)
    if(next)localStorage.setItem(key,next)
    else localStorage.removeItem(key)
    raw=next
    saved=plan
    return true
   }catch{return false}
  }
 }
}

const planStages=['Set a baseline','Find consistency','Mix it up','Play for points','Repeat your test']
export function planStagesFrom(start:string){
 return planStages.map((title,i)=>({title,from:shiftCalendarDay(start,i*7),to:shiftCalendarDay(start,Math.min(29,i*7+6))}))
}

// Keep recovery between suggested days, including across plan weeks. Never
// turn a missed session into back-to-back catch-up sessions or a booking.
export function planRhythm(start:string,pace:number,completed:string[]=[],today=start){
 const saved=new Set(completed)
 const suggested=new Set<string>()
 const stages=planStagesFrom(start)
 for(const [index,stage] of stages.entries()){
  const days=Array.from({length:index===4?2:7},(_,i)=>shiftCalendarDay(stage.from,i))
  const needed=(index===4?1:pace)-days.filter(day=>saved.has(day)).length
  const candidates=days.filter(day=>day>=today&&!saved.has(day)&&!saved.has(shiftCalendarDay(day,-1)))
  const stride=pace===2?3:2
  for(const day of candidates){
   if(days.filter(d=>suggested.has(d)).length>=needed)break
   if(suggested.has(shiftCalendarDay(day,-1))||stride===3&&suggested.has(shiftCalendarDay(day,-2)))continue
   suggested.add(day)
  }
 }
 return stages.map(stage=>({...stage,dates:[...suggested].filter(day=>day>=stage.from&&day<=stage.to)}))
}

export function developmentProgress(plan:DevelopmentPlan,owner:string,history:TrainingSession[],now:Date,goals=practiceGoals(owner)){
 const today=localCalendarDate(now),skill=skillById(plan.skill)
 const card=LEVEL_UP_CARDS.find(c=>c.id===skill.drill.id)!
 const stages=planStagesFrom(plan.start),end=stages[4].to
 const stage=stages.findIndex(row=>row.from<=today&&today<=row.to)
 const day=Math.round((Date.parse(today)-Date.parse(plan.start))/86400000)+1
 const seen=new Set<string>()
 const mine=history.filter(row=>row.playerUserId===owner)
 const truncated=mine.length>=80&&!mine.some(row=>Date.parse(row.completedAt)<plan.startedAt)
 const results=mine.flatMap(row=>{
  const time=Date.parse(row.completedAt)
  if(!Number.isFinite(time)||time<=plan.startedAt||time>now.getTime()||seen.has(row.id))return []
  const date=localCalendarDate(new Date(time))
  if(date<plan.start||date>end)return []
  const result=readDrillEvidence(card,row)
  if(!result||result.recorded!==result.rounds)return []
  seen.add(row.id)
  return [{row,time,date,result}]
 }).sort((a,b)=>a.time-b.time)
 const first=truncated?undefined:results.find(item=>item.date<stages[4].from)
 const latest=results.at(-1)
 const retest=first&&results.findLast(item=>item.date>=stages[4].from&&item.result.version===first.result.version&&
  item.row.context===first.row.context&&item.result.attempts===first.result.attempts)
 const weeks=stages.slice(0,4).map(range=>{
  const days=new Set(results.filter(item=>item.date>=range.from&&item.date<=range.to).map(item=>item.date)).size
  return {...range,days,met:days>=plan.pace}
 })
 const current=weeks[stage]
 const finalRun=latest&&latest.date>=stages[4].from?latest:undefined
 const done=stage===4&&(first?!!retest:!!finalRun)
 const met=weeks.filter(w=>w.met).length
 const choice=latest&&goals.get(latest.row.id)
 const retry=choice==='retry'||choice==='close'
 const difficulty=latest&&drillDifficulty(card,latest.result,latest.row,results.map(item=>item.row))
 const extra=!!current?.met
 const pick=extra?skillById(companion[skill.id]):skill
 const pressure=stage===4?first?.result.version==='pressure':!extra&&!retry&&!!difficulty?.pressure
 const reason=stage===4?first?'Repeat the same drill mode and setup as your baseline.':'Save a full run to finish. There’s no earlier baseline to compare.':
  extra?'Weekly goal met. Try this supporting drill or take a rest day.':
  !latest?'Finish every round and save your counts to set a baseline.':
  retry?'You marked this target for another try. Repeat it in control.':
  difficulty?.reset?'Rebuild control before adding pressure again.':
  pressure?'Try a match-paced round. Keep the same target.':
  'Aim for 7 out of 10 in two rounds before adding pressure.'
 const next=stage<0||done?null:{...pick.drill,version:pressure?'pressure':'control',reason,
  target:weekTarget(pick.drill.id,pressure)!.target,extra,tip:pick.target}
 const rhythm=planRhythm(plan.start,plan.pace,results.map(item=>item.date),today)
 return {skill,stages,weeks,current,day,stage,end,met,truncated,first,latest,retest,finalRun,next,rhythm}
}
