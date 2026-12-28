import {formatCalendarDay} from '../../lib/calendar-date'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {localCalendarDate} from './calendar-data'
import {html} from './html'
import {growthCoachBlocks} from './tiq-growth-coach'
import type {TrainingCoachWork} from './training-inbox-data'

// Only offer a drill from an open, linked practice block. The player's
// personal goal does not store the assignment, its target text or its owner.
export function coachGoalOffers(work:TrainingCoachWork|null,now=new Date()){
 const today=localCalendarDate(now)
 return growthCoachBlocks(work,null,now).flatMap(({assignment,block,timing})=>{
  if(timing!=='ready'||block.reviewDate<today||assignment.dueDate!==block.reviewDate||
   Object.hasOwn(assignment.assignment,'playerCheckIn')||Object.hasOwn(assignment.assignment,'coachReview'))return []
  const skill=tiqSkills.find(s=>s.id===block.skill)!
  if(assignment.assignment.cardId!==skill.drill.id)return []
  return [{id:assignment.id,skill,block}]
 }).sort((a,b)=>a.block.reviewDate.localeCompare(b.block.reviewDate))
}
export type CoachGoalOffer=ReturnType<typeof coachGoalOffers>[number]
export function coachGoalCaption({block,skill}:CoachGoalOffer){
 return `<div class="skill-coach-note"><small>Coach assignment · Review ${html(formatCalendarDay(block.reviewDate,false))}</small>
  <strong>${html(skill.drill.title)} · ${block.sessions} ${block.sessions===1?'session':'sessions'}</strong>
  <p>${html(block.target)}</p></div>`
}
