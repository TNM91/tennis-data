import {drillPlaybook} from '../../lib/level-up/drill-playbooks'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {GrowthPlan,PracticeBlock} from '../../lib/tiq-growth'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './match-details'
import {progressMatches,type CountedPractice} from './tiq-practice-progress'
import {matchInsights,type ReviewCard} from './tiq-match-review'
import {weeklyCoaching} from './tiq-week-coaching'

export const cue:Record<TiqSkillId,string>={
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
export function developmentWeek(drillId:string,reason:string,practices:CountedPractice[],today:string,exercise?:string){
 const skill=tiqSkills.find(s=>s.drill.id===drillId)
 const book=drillPlaybook(drillId)
 if(!skill||!book)return
 const {latest,advice:trend}=weeklyCoaching(skill.id,book,practices,today)
 // An explicit debrief exercise starts in control mode, as on the scorecard.
 const advice=exercise?undefined:trend
 const original=latest?.result.version??'control'
 const recommended=exercise?'control':advice?.kind==='advance'?'pressure':advice?.kind==='reset'?'control':original
 const drafts=book.versions.map(mode=>{
  const fresh=mode.id!==original||advice?.kind==='simplify'
  const reps=mode.rounds*mode.reps,previous=fresh?undefined:latest?.result.clean
  const hold=advice?.kind==='hold'||recommended!==original
  const target=previous===undefined?undefined:Math.min(previous+(hold?0:1),reps)
  // The calendar can use this target for a single session as well as a plan.
  const objective=target===undefined?'Record a first score out of '+reps+'.'
   :target===previous?'Repeat '+target+' of '+reps+' in the same setting.':
    'Aim for '+target+' of '+reps+' in the same setting.'
  const easier=advice?.kind==='simplify'||(advice?.kind==='reset'&&mode.id==='control')
  const block:PracticeBlock={version:1,skill:skill.id,sessions:3,reviewDate:shiftCalendarDay(today,7),
   target:exercise??((mode.id==='pressure'?pressurePrefix:'')+book.countLabel+'. '+objective+' '+(easier?'Start with the easier setup.':cue[skill.id]))}
  const players=mode.requiresPartner&&book.players===1?2:book.players
  return {block,mode:mode.label,players,previous,target,reps,
   steps:[
    {day:today,title:easier?'Reset the pattern':'Find your rhythm',copy:easier?book.easier:mode.rounds+' rounds of '+mode.reps+'. '+mode.focus},
    {day:shiftCalendarDay(today,3),title:'Repeat the pattern',copy:exercise??cue[skill.id]},
    {day:shiftCalendarDay(today,6),title:'Check your progress',copy:target===undefined?'Match or beat your first score out of '+reps+'.':objective}
   ]}
 })
 const index=recommended==='pressure'?1:0
 return {skill,reason,advice,setting:latest?trainingContextLabel(latest.context):null,
  metric:book.countLabel,...drafts[index],
  alternative:exercise||original===recommended?undefined:drafts[1-index],usingOriginal:false}
}
export type DevelopmentWeek=NonNullable<ReturnType<typeof developmentWeek>>

export function toggleWeekMode(week:DevelopmentWeek):DevelopmentWeek{
 const {alternative,block,mode,players,previous,target,reps,steps}=week
 if(!alternative)return week
 return {...week,...alternative,usingOriginal:!week.usingOriginal,alternative:{block,mode,players,previous,target,reps,steps}}
}

// A new week can switch skills on repeated match feedback or a pattern in
// completed sets. A lone review can't displace the player's last plan.
export function followupWeek(owner:string,cards:readonly ReviewCard[],practices:CountedPractice[],today:string,skillId:TiqSkillId){
 const cutoff=shiftCalendarDay(today,-27)
 const matches=progressMatches(cards,today).filter(c=>c.match_date>=cutoff)
 const {repeated,form}=matchInsights(owner,matches)
 const skill=tiqSkills.find(s=>s.id===skillId)!
 const id=repeated?.skill.drill.id??form.suggestion?.id??skill.drill.id
 const reason=repeated?.title??form.suggestion?.reason??'Continue your last practice focus.'
 return developmentWeek(id,reason,practices,today)
}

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
 return `${weekly?'<small class="tiq-dates-label">Original target dates</small>':''}<ol class="tiq-steps" aria-label="Practice milestones">${items.join('')}</ol>`
}
export function developmentHtml(week:DevelopmentWeek){
 const {skill,steps,reason,metric,mode,players,previous,target,reps,setting,block,advice,alternative}=week
 const comparison=advice?`<div class="tiq-week-coaching" role="group" aria-label="Practice trend">
   <div><span>${html(advice.latest.result.label)} · ${html(setting??'')}</span>
    <strong>${advice.earlier.result.clean} → ${advice.latest.result.clean} / ${advice.latest.result.attempts}</strong></div>
   <h4>${html(advice.title)}</h4><p>${html(advice.copy)}</p>
   <details><summary>Compare rounds</summary>
    ${[advice.earlier,advice.latest].map(({day,result})=>`<div class="tiq-week-rounds"><time datetime="${day}">${shortDate(day)}</time>
     ${result.counts.map((n,i)=>`<span role="img" aria-label="Round ${i+1}, ${n} of 10">${n}/10
      <svg aria-hidden="true" viewBox="0 0 100 4" preserveAspectRatio="none">
       <rect width="100" height="4" fill="#29486d"/><rect width="${Number(n)*10}" height="4" fill="#82d6ff"/>
      </svg></span>`).join('')}</div>`).join('')}
   </details>
  </div>`:''
 return `<section class="tiq-week" aria-label="Suggested training week">
  <small>7-day plan · ${skill.skill}</small><h3>${html(skill.drill.title)}</h3>
  <p>${html(reason)}</p>
  ${comparison}
  <div class="tiq-week-goal">
   <div><strong>${html(metric)}</strong><span>${html(mode)} · ${setting?html(setting):players===1?'Solo':players+' players'}</span></div>
   <b>${previous===undefined?reps+' reps':target===previous?'Repeat '+target+' / '+reps:previous+' → '+target+' / '+reps}</b>
  </div>
  ${alternative?`<button type="button" class="secondary" data-week-mode>${week.usingOriginal?'Use suggested mode':'Keep current mode'} · ${html(alternative.mode)}</button>`:''}
  <ol>${steps.map(step=>`<li><time datetime="${step.day}">${shortDate(step.day)}</time><div><strong>${step.title}</strong><p>${html(step.copy)}</p></div></li>`).join('')}</ol>
  <p>Review ${shortDate(block.reviewDate)} · Suggested dates only</p>
 </section>`
}
