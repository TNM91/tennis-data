import {weekDateHtml,type WeekDates} from './week-dates'
import {getCoachAssignmentPack} from '../../lib/coach-storage'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {drillHistoryKey,drillStep,readDrillEvidence} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {html} from './match-details'
import {starterResult} from './starter-tiq'
import {trainingAssignmentQueue,type TrainingCoachWork} from './training-inbox-data'

export type Focus=ReturnType<typeof starterResult>['focus']
const shortDay=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
type PickRow={coachCard?:string;title:string;reason:string;coach?:string;card?:string;version?:string;ids:string[]}

export function suggestedWeek(rows:TrainingSession[],work:TrainingCoachWork|null,focus:Focus|null,now:Date){
 const start=getWeeklyLevelUpPlanWeekStart(now),end=shiftCalendarDay(start,6)
 const assignments=work?trainingAssignmentQueue(work,now).active.filter(a=>
  (!a.dueDate||a.dueDate<=end)&&work.links.some(link=>link.id===a.studentLinkId&&link.status!=='paused')):[]
 const logged=rows.filter(row=>{
  const day=localCalendarDate(new Date(row.completedAt))
  return day>=start&&day<=localCalendarDate(now)
 }).length
 const picks:PickRow[]=assignments.slice(0,1).map(a=>{
  const ids=getCoachAssignmentPack(a.assignment)?.items.map(item=>item.cardId)??[]
  if(typeof a.assignment.cardId==='string')ids.push(a.assignment.cardId)
  return {title:a.title,coach:a.id,coachCard:!getCoachAssignmentPack(a.assignment)&&ids.length===1?ids[0]:undefined,ids,reason:a.dueDate?'Coach · '+(a.dueDate<localCalendarDate(now)?'Overdue':'Due')+' '+shortDay(a.dueDate):'Coach assignment'}
 })
 const drill=focus?.drill
 if(drill&&LEVEL_UP_CARDS.some(card=>card.id===drill.id)){
  const overlap=picks.find(p=>p.ids.includes(drill.id))
  const reason='TiQ focus · '+focus.skill
  if(overlap)overlap.reason+=' · '+reason
  else picks.push({title:drill.title,ids:[drill.id],card:drill.id,reason})
 }
 const seen=new Set<string>()
 for(const session of [...rows].sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))){
  const id=drillHistoryKey(session)
  if(seen.has(id))continue
  seen.add(id)
  const card=LEVEL_UP_CARDS.find(c=>c.id===id)
  if(!card)continue
  const result=readDrillEvidence(card,session)
  const step=result&&drillStep(card,result)
  if(!result||!step)continue
  const pick=picks.find(p=>p.ids.includes(id))
  const reason=`${result.clean}/${result.attempts} · ${step.advance?'Add pressure':'Repeat '+result.label}`
  const version=step.advance?'pressure':result.version
  if(pick){
   pick.reason+=' · '+(pick.coach?`Last practice ${result.clean}/${result.attempts}`:reason)
   if(!pick.coach)pick.version=version
  }else if(picks.length<3)picks.push({title:card.title,ids:[id],card:id,version,reason})
  if(picks.length===3&&picks.every(p=>p.ids.every(key=>seen.has(key))))break
 }
 return {start,end,picks,logged,more:Math.max(0,assignments.length-1)}
}

export function suggestedWeekHtml(rows:TrainingSession[],work:TrainingCoachWork|null,focus:Focus|null,now:Date,dates?:WeekDates){
 const {start,end,picks,logged,more}=suggestedWeek(rows,work,focus,now)
 return `<section aria-label="Weekly practice suggestions" class="practice-week">
  <small>${shortDay(start)} – ${shortDay(end)}</small>
  <h2>This week’s priorities</h2>
  ${logged?`<p>${logged}${rows.length===80?'+':''} ${logged===1?'session':'sessions'} logged this week</p>`:''}
  ${picks.map((p,i)=>`<button type="button" class="secondary" data-progress-control="week-pick-${i}" ${p.coach?`data-inbox data-inbox-coach data-week-coach="${html(p.coach)}"`:`data-card="${html(p.card!)}" data-history-version="${p.version??'control'}"`}>
   <span aria-hidden="true">0${i+1}</span><span><strong>${html(p.title)}</strong><small>${html(p.reason)}</small></span><span aria-hidden="true">›</span></button>${(p.card||p.coachCard)&&dates&&dates.start===start?weekDateHtml(dates,(p.card||p.coachCard)!,p.version==='pressure',p.title,p.coach):''}`).join('')}
  ${more?`<button type="button" class="secondary" data-inbox data-inbox-coach>All coach assignments</button>`:''}
  <p>${picks.length?'Scheduling is private. Coach check-ins are separate.':'Complete Your TiQ or log drill rounds to get suggestions.'}</p>
 </section>`
}
