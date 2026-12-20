import {weekDateHtml,weekTarget,type WeekDates} from './week-dates'
import {getCoachAssignmentPack} from '../../lib/coach-storage'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {practiceGoals} from './practice-goal'
import {drillHistoryKey,savedDrillChallenge} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {html} from './match-details'
import {monthlyGoal,goalDrill} from './monthly-goal'
import {starterResult} from './starter-tiq'
import {trainingAssignmentQueue,type TrainingCoachWork} from './training-inbox-data'
import {assignmentDrillId,isCoachChallenge} from './coach-challenge'

export type Focus=ReturnType<typeof starterResult>['focus']
const shortDay=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
type PickRow={due?:string;coachCard?:string;title:string;reason:string;coach?:string;card?:string;version?:string;ids:string[]}

export function suggestedWeek(rows:TrainingSession[],work:TrainingCoachWork|null,focus:Focus|null,now:Date){
 const start=getWeeklyLevelUpPlanWeekStart(now),end=shiftCalendarDay(start,6)
 const assignments=work?trainingAssignmentQueue(work,now).active.filter(a=>
  (!a.dueDate||a.dueDate<=end)&&work.links.some(link=>link.id===a.studentLinkId&&link.status!=='paused')):[]
 const logged=rows.filter(row=>{
  const day=localCalendarDate(new Date(row.completedAt))
  return day>=start&&day<=localCalendarDate(now)
 }).length
 const featured=assignments.slice(0,1)
 const challenge=assignments.find(isCoachChallenge)
 if(challenge&&challenge!==featured[0])featured.push(challenge)
 const picks:PickRow[]=featured.map(a=>{
  const ids=getCoachAssignmentPack(a.assignment)?.items.map(item=>item.cardId)??[]
  const drillId=assignmentDrillId(a)
  if(typeof drillId==='string')ids.push(drillId)
  const reason=a.dueDate?'Coach · '+(a.dueDate<localCalendarDate(now)?'Overdue':'Due')+' '+shortDay(a.dueDate):'Coach assignment'
  return {title:a.title,due:a.dueDate||undefined,coach:a.id,coachCard:!getCoachAssignmentPack(a.assignment)&&ids.length===1?ids[0]:undefined,ids,reason}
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
  const goal=practiceGoals(session.playerUserId).get(session.id)
  const step=savedDrillChallenge([session,...rows],card,goal)
  if(!step)continue
  const result=step.latest
  const pick=picks.find(p=>p.ids.includes(id))
  const reason=`${result.clean}/${result.attempts} · ${step.advance?'Add pressure':step.reset||goal==='close'||goal==='retry'?'Build control':'Repeat '+result.label}`
  const version=step.version
  if(pick){
   pick.reason+=' · '+(pick.coach?`Last practice ${result.clean}/${result.attempts}`:reason)
   if(!pick.coach)pick.version=version
  }else if(picks.length<3)picks.push({title:card.title,ids:[id],card:id,version,reason})
  if(picks.length===3&&picks.every(p=>p.ids.every(key=>seen.has(key))))break
 }
 return {start,end,picks,logged,more:assignments.length-featured.length}
}

export function weeklyPace(goal:ReturnType<typeof monthlyGoal>,dates?:WeekDates){
 const {target,count,earned,month,days,now,max}=goal
 if(!target)return null
 const today=localCalendarDate(now),start=getWeeklyLevelUpPlanWeekStart(now)
 const booked=new Set(dates?.start===start?dates.items.filter(item=>item.practiceCompletion?.state!=='completed').map(item=>item.date):[])
 const week=Array.from({length:7},(_,i)=>{
  const date=shiftCalendarDay(start,i)
  const status=!date.startsWith(month)?'outside':days.has(Number(date.slice(-2)))?'logged':
   date<today?'past':booked.has(date)?'scheduled':dates?.start===start&&dates.occupied?.has(date)?'busy':'open'
  return {date,status} as const
 })
 const remaining=earned?0:Math.max(0,target-count)
 const scheduled=week.filter(day=>day.status==='scheduled').length
 const open=week.filter(day=>day.status==='open')
 const available=max-count
 // Spread remaining days over the rest of the month, including today if unlogged.
 const pace=available?Math.ceil(remaining*(open.length+scheduled)/available):0
 const needed=dates?.incomplete?0:Math.min(open.length,Math.max(0,pace-scheduled))
 // Keep practice days apart when possible. A booked day takes the place
 // of its nearest suggestion, leaving the rest of the plan stable.
 const slots=week.filter(day=>day.status==='open'||day.status==='scheduled')
 const total=needed+scheduled
 const targets=Array.from({length:total},(_,i)=>Math.floor(i*slots.length/total))
 const nearest=(positions:number[],index:number)=>positions.reduce((a,b)=>Math.abs(b-index)<Math.abs(a-index)?b:a)
 slots.forEach((day,i)=>{
  if(day.status==='scheduled')targets.splice(targets.indexOf(nearest(targets,i)),1)
 })
 const free=slots.flatMap((day,i)=>day.status==='open'?[i]:[])
 const suggestions=targets.map(index=>{
  const slot=nearest(free,index)
  free.splice(free.indexOf(slot),1)
  return slots[slot].date
 }).sort()
 return {week,remaining,scheduled,suggestions,short:remaining>available,earned,target,count}
}

function paceHtml(plan:NonNullable<ReturnType<typeof weeklyPace>>){
 const {week,remaining,scheduled,suggestions,short,earned,target,count}=plan
 const days=(n:number)=>n+(n===1?' day':' days')
 const labels={busy:'Calendar event',outside:'Outside goal month',logged:'Logged',past:'Past',scheduled:'Scheduled',open:'No drill planned',suggested:'Suggested'}
 return `<div class="week-pace" role="group" aria-label="Monthly practice goal">
  <strong>${earned?'Monthly goal met':count+' of '+days(target)+' this month'}</strong>
  <div class="week-track">${week.map(({date,status},i)=>{
   const state=suggestions.includes(date)?'suggested':status
   return `<span role="img" aria-label="${shortDay(date)} · ${labels[state]}" data-state="${state}"><span>${'MTWTFSS'[i]}</span><b>${Number(date.slice(-2))}</b></span>`
  }).join('')}</div>
  <p class="week-key"><span>Logged</span><span>Scheduled</span><span>Suggested</span></p>
  ${earned?'':`<p>${short?'Time is tight. Adjust your goal in the Trophy Case.':days(remaining)+' left this month.'}
  ${scheduled?days(scheduled)+' scheduled this week.':''}
  ${suggestions.length?'Aim for '+suggestions.map(shortDay).join(', ')+'.':''}</p>`}
 </div>`
}

export function practiceWeekPlan(rows:TrainingSession[],work:TrainingCoachWork|null,focus:Focus|null,now:Date,dates?:WeekDates,owner?:string){
 const goal=owner?monthlyGoal(owner,rows,now):null
 const plan=goal&&weeklyPace(goal,dates)
 const {start,end,picks,logged,more}=suggestedWeek(rows,work,focus,now)
 if(goal&&plan&&!plan.earned&&!picks.length){
  const drill=goalDrill(goal)
  picks.push({card:drill.cardId,title:drill.title,version:drill.pressure?'pressure':'control',ids:[drill.cardId],reason:drill.cue})
 }
 const days=new Map<string,string>()
 if(dates?.start===start&&!dates.incomplete){
  const today=localCalendarDate(now)
  const loggedDays=new Set(rows.map(row=>localCalendarDate(new Date(row.completedAt))))
  const free=Array.from({length:7},(_,i)=>shiftCalendarDay(start,i)).filter(day=>
   day>=today&&!dates.occupied?.has(day)&&!dates.items.some(item=>item.date===day))
  const ordered=picks.slice().sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'))
  const remaining=ordered.filter(p=>{
   const id=p.card||p.coachCard
   return id&&weekTarget(id,p.version==='pressure')&&!dates.items.some(item=>item.practiceFocus?.cardId===id)
  })
  for(const [index,pick] of remaining.entries()){
   const id=(pick.card||pick.coachCard)!
   if(days.has(id))continue
   const urgent=pick.due&&pick.due<=today
   const options=free.filter(day=>(!pick.due||day<=pick.due||urgent&&day===today)&&(!loggedDays.has(day)||urgent))
   if(!options.length)continue
   const paced=plan?.suggestions.find(day=>options.includes(day))
   const spaced=options.find(day=>![...days.values()].includes(shiftCalendarDay(day,-1)))
   const day=pick.due?options[0]:paced??(options.length>remaining.length-index?spaced:undefined)??options[0]
   days.set(id,day)
   free.splice(free.indexOf(day),1)
  }
 }
 return {start,end,picks,logged,more,plan,days}
}

export function suggestedWeekHtml(...args:Parameters<typeof practiceWeekPlan>){
 const rows=args[0],dates=args[4]
 const {start,end,picks,logged,more,plan,days}=practiceWeekPlan(...args)
 return `<section aria-label="Weekly practice suggestions" class="practice-week">
  <small>${shortDay(start)} – ${shortDay(end)}</small>
  <h2>This week’s priorities</h2>
  ${plan?paceHtml(plan):''}
  ${days.size?'<p>Choose a date below to review or change it.</p>':dates?.incomplete?'<p>Some events are unavailable. Check your calendar before choosing a day.</p>':''}
  ${logged?`<p>${logged}${rows.length===80?'+':''} ${logged===1?'session':'sessions'} logged this week</p>`:''}
  ${picks.map((p,i)=>`<button type="button" class="secondary" data-progress-control="week-pick-${i}" ${p.coach?`data-inbox data-inbox-coach data-week-coach="${html(p.coach)}"`:`data-card="${html(p.card!)}" data-history-version="${p.version??'control'}"`}>
   <span aria-hidden="true">0${i+1}</span><span><strong>${html(p.title)}</strong><small>${html(p.reason)}</small></span><span aria-hidden="true">›</span></button>${(p.card||p.coachCard)&&dates&&dates.start===start?weekDateHtml(dates,(p.card||p.coachCard)!,p.version==='pressure',p.title,p.coach,days.get((p.card||p.coachCard)!)):''}`).join('')}
  ${more?`<button type="button" class="secondary" data-inbox data-inbox-coach>All coach assignments</button>`:''}
  <p>${picks.length?'Scheduling is private. Coach check-ins are separate.':'Complete Your TiQ or log drill rounds to get suggestions.'}</p>
 </section>`
}
