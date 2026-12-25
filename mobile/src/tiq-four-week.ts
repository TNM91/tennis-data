import {drillPlaybook} from '../../lib/level-up/drill-playbooks'
import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {PracticeBlock} from '../../lib/tiq-growth'
import {shiftCalendarDay} from './calendar-data'
import {html} from './match-details'
import type {PlanWeek} from './tiq-agenda'
import {cue} from './tiq-development'

const date=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}).replaceAll(' ','\u00a0')
const focus=(id:TiqSkillId)=>tiqSkills.find(skill=>skill.id===id)!

export function fourWeekBlock(id:TiqSkillId,today:string):PracticeBlock{
 const skill=focus(id),book=drillPlaybook(skill.drill.id),mode=book?.versions[0]
 const target=book&&mode?`${book.countLabel} · Record a full score out of ${mode.reps*mode.rounds}. Match or beat it in week four using the same setup.`:skill.target
 return {version:1,skill:id,target,sessions:8,reviewDate:shiftCalendarDay(today,28)}
}

function stages(id:TiqSkillId){
 const skill=focus(id),book=drillPlaybook(skill.drill.id)
 return [
  {title:'Set a baseline',tip:'Finish every round of '+skill.drill.title+' and log your first score.'},
  {title:'Build consistency',tip:cue[id]},
  {title:'Add pressure',tip:book?.advance??skill.target},
  {title:'Retest',tip:'Repeat your first drill in the same setting. Compare your scores, then reassess.'}
 ]
}

export function fourWeekTip(week:PlanWeek){
 return week.stage?stages(week.skill.id)[week.stage-1].tip:''
}

export function fourWeekPreview(block:PracticeBlock){
 const skill=focus(block.skill)
 return `<div class="tiq-four" data-four-week>
  <div class="four-cover"><small>Four weeks</small><strong>${html(skill.drill.title)}</strong></div>
  <ol>${stages(block.skill).map(({title},i)=>`<li><span>0${i+1}</span>${title}</li>`).join('')}</ol>
  <p>${block.sessions} practices · <span>Review ${date(block.reviewDate)}</span></p>
 </div>`
}

export function fourWeekRows(weeks:PlanWeek[],today:string,locked:boolean){
 if(!weeks.length)return ''
 const steps=stages(weeks[0].skill.id)
 return `<div class="tiq-four" data-four-week>
  <div class="four-cover"><small>Four-week plan</small><strong>${html(weeks[0].skill.drill.title)}</strong></div>
  ${weeks.map((week,i)=>{
   const current=week.active&&week.start<=today&&today<=week.end
   const review=!week.active||today>week.end||week.logs.length>=week.goal
   return `<button class="secondary" type="button" data-agenda="${week.stage}" ${current?'aria-current="step"':''} ${locked?'disabled':''}>
    <small>Week ${week.stage} <time datetime="${week.start}">${date(week.start)} – ${date(week.end)}</time></small>
    <strong>${steps[i].title}</strong>
    ${current?`<span>${html(steps[i].tip)}</span>`:''}
    <b>${week.logs.length}/${week.goal} logged <em>${review?'Review':'Schedule &amp; review'} <i aria-hidden="true">›</i></em></b>
   </button>`
  }).join('')}
 </div>`
}
