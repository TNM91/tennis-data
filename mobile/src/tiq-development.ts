import {drillPlaybook} from '../../lib/level-up/drill-playbooks'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {GrowthPlan,PracticeBlock} from '../../lib/tiq-growth'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './match-details'
import type {CountedPractice} from './tiq-practice-progress'

const cue:Record<TiqSkillId,string>={
 serve:'Call wide or T before you start your service motion.',
 return:'Split at contact and aim deep through the middle.',
 rally:'Pick a window and reset your feet after each shot.',
 movement:'Land your split step as the other player makes contact.',
 net:'Split before the feed and keep your first volley compact.',
 points:'At 30–30, call your first two shots before you play.'
}

// Carry the existing training mode in the editable target, just as calendar
// practices do. Match answers and personal history stay out of the saved plan.
export const pressurePrefix='Add pressure · '
export function developmentWeek(drillId:string,reason:string,practices:CountedPractice[],today:string){
 const skill=tiqSkills.find(s=>s.drill.id===drillId)
 const book=drillPlaybook(drillId)
 if(!skill||!book)return
 const since=shiftCalendarDay(today,-27)
 const recent=practices.find(p=>p.skill.id===skill.id&&p.day>=since&&p.day<=today)
 const mode=book.versions.find(v=>v.id===(recent?.result.version??'control'))!
 const reps=mode.rounds*mode.reps,previous=recent?.result.clean
 const target=previous===undefined?undefined:Math.min(previous+1,reps)
 const objective=target===undefined
  ?'Record a first score out of '+reps+'. Match or beat it in the final practice.'
  :target===previous?'Repeat '+reps+' of '+reps+' in the same setting.':
   'Aim for '+target+' of '+reps+' in the same setting.'
 const block:PracticeBlock={version:1,skill:skill.id,sessions:3,reviewDate:shiftCalendarDay(today,7),
  target:(mode.id==='pressure'?pressurePrefix:'')+book.countLabel+'. '+objective+' '+cue[skill.id]}
 return {skill,reason,block,mode:mode.label,setting:recent?trainingContextLabel(recent.context):null,
  metric:book.countLabel,previous,target,reps,players:book.players,
  steps:[
   {day:today,title:'Find your rhythm',copy:mode.rounds+' rounds of '+mode.reps+'. '+mode.focus},
   {day:shiftCalendarDay(today,3),title:'Repeat the pattern',copy:cue[skill.id]},
   {day:shiftCalendarDay(today,6),title:'Check your progress',copy:objective}
  ]}
}
export type DevelopmentWeek=NonNullable<ReturnType<typeof developmentWeek>>

function shortDate(day:string){
 return new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
}
export function practiceMilestones(plan:GrowthPlan){
 if(plan.state!=='active'||plan.sourceAssignment||plan.sessions!==3)return ''
 const start=localCalendarDate(new Date(plan.createdAt))
 const weekly=shiftCalendarDay(start,7)===plan.reviewDate
 const items=['Baseline','Repeat','Compare'].map((title,i)=>{
  const day=weekly?shiftCalendarDay(start,3*i):null
  const done=i<plan.logs.length
  return `<li ${done?'class="done"':i===plan.logs.length?'aria-current="step"':''}>
   ${day?`<time datetime="${day}">${shortDate(day)}</time>`:''}<span>${done?'✓ ':''}${title}</span></li>`
 })
 return `${weekly?'<small class="tiq-dates-label">Suggested practice dates</small>':''}<ol class="tiq-steps" aria-label="Practice milestones">${items.join('')}</ol>`
}
export function developmentHtml(week:DevelopmentWeek){
 const {skill,steps,reason,metric,mode,players,previous,target,reps,setting,block}=week
 return `<section class="tiq-week" aria-label="Suggested training week">
  <small>7-day plan · ${skill.skill}</small><h3>${html(skill.drill.title)}</h3>
  <p>${html(reason)}</p>
  <div class="tiq-week-goal">
   <div><strong>${html(metric)}</strong><span>${html(mode)} · ${setting?html(setting):players===1?'Solo':players+' players'}</span></div>
   <b>${previous===undefined?reps+' reps':previous+' → '+target+' / '+reps}</b>
  </div>
  <ol>${steps.map(step=>`<li><time datetime="${step.day}">${shortDate(step.day)}</time><div><strong>${step.title}</strong><p>${html(step.copy)}</p></div></li>`).join('')}</ol>
  <p>Review ${shortDate(block.reviewDate)} · Suggested dates only</p>
 </section>`
}
