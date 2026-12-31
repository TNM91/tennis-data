import {trainingContextLabel} from '../../lib/level-up/training-context'
import {tiqSkills,tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import type {monthPerformance} from './month-performance'
import type {MonthCourtReport} from './month-court-report'
import type {MonthImpact} from './month-impact'
import {assignmentQuestion} from './coach-practice-request'

type Skill=typeof tiqSkills[number]
type Performance=ReturnType<typeof monthPerformance>
type Format='singles'|'doubles'
export type MonthPriority={skill:Skill;reason:string;format?:Format}

// Never fill empty slots with random skills. Prefer recurring match reviews,
// then match patterns, a current self-rating and repeatable drill evidence.
export function monthPriorities(report:Performance,court?:MonthCourtReport,impact:MonthImpact=[]){
 const picks:MonthPriority[]=[]
 const add=(skill:Skill,reason:string,format?:Format)=>{
  if(picks.length<3&&!picks.some(p=>p.skill.id===skill.id))picks.push({skill,reason,format})
 }
 if(!court?.partialMatches&&!court?.missingMatches){
  for(const row of impact.flatMap(group=>group.skills).filter(r=>r.priority&&!r.limited)
   .sort((a,b)=>b.work-a.work||b.latest.localeCompare(a.latest))){
   add(row.skill,'You flagged your '+row.skill.skill.toLowerCase()+' in '+row.work+' of '+row.rated+' rated '+row.format+' matches after practice.',row.format)
  }
  const pattern=court?.form.suggestion
  const skill=tiqSkills.find(s=>s.drill.id===pattern?.id)
  if(pattern&&skill)add(skill,pattern.reason,court?.form.formats.length===1?court.form.formats[0].format:undefined)
 }
 const rated=report.skills.slice().sort((a,b)=>a.value-b.value||a.delta-b.delta||a.played-b.played)
 for(const skill of rated){
  if(skill.value<2||skill.delta<0||(!picks.length&&skill===report.focus)){
   add(skill,'Self-rated · '+tiqSkillLevels[skill.value]+'. '+skill.target)
  }
 }
 for(const row of report.results){
  if(!row.prior||row.latest.clean>=row.prior.clean&&!row.coaching.plateau)continue
  const {prior,latest}=row
  add(row.skill,prior.clean===latest.clean?row.coaching.reason:
   'Your last two comparable drills went from '+prior.clean+' to '+latest.clean+' clean reps out of '+latest.attempts+'.')
 }
 return picks
}

// Celebrate a specific result, never attribute a win to a drill or present
// the best score from a limited history as a personal record.
export function monthMoment(report:Performance,court?:MonthCourtReport,impact:MonthImpact=[],streak=0){
 if(court?.limited)return
 const held=impact.flatMap(r=>r.skills).find(r=>r.milestone&&!r.limited)
 if(held)return {title:held.skill.skill+' held up',detail:'You marked it as a strength in '+held.held+' '+held.format+' matches after practice.'}
 const best=report.results.find(r=>r.monthBest)
 if(best)return {title:'Month’s best',detail:best.skill.drill.title+' · '+best.latest.clean+'/'+best.latest.attempts+' clean reps · '+best.mode+' · '+trainingContextLabel(best.context)}
 for(const row of report.results){
  const {latest,prior}=row
  if(prior&&latest.clean>prior.clean)return {title:row.skill.skill+' progress',
   detail:row.skill.drill.title+' · '+prior.clean+' → '+latest.clean+' of '+latest.attempts+' clean reps.'}
 }
 if(streak>=2)return {title:streak+' days in a row',detail:'Your longest stretch of tennis this month.'}
 if(report.improved)return {title:report.improved.skill+' moved up',detail:'You rated this skill higher in your latest assessment.'}
 if(court?.totals.matches===1)return {title:'First match logged',detail:'Your first result this month is in the books.'}
}

export function monthSkillEvidence(report:Performance){
 // A counted drill provides context, never extra rating points.
 return report.skills.map(skill=>({
  skill:skill.skill,level:tiqSkillLevels[skill.value],
  before:skill.delta?tiqSkillLevels[skill.value-skill.delta]:undefined,
  scored:report.results.some(r=>r.skill.id===skill.id)
 }))
}

// Only allow the selected skill's aggregate counts into the existing private
// draft. Never serialize the full report or the priority's private reason.
export function monthRequest(report:Performance,impact:MonthImpact,pick:MonthPriority,format:Format){
 const skill=pick.skill
 const row=impact.find(group=>group.format===format)?.skills.find(r=>r.skill.id===skill.id)
 const result=report.results.find(r=>r.skill.id===skill.id&&
  (r.context==='alone'||r.context==='partner'||r.context===format))
 const items=[{id:'focus',text:'I’m working on my '+skill.skill.toLowerCase()+' this month.'}]
 if(result)items.push({id:'practice',text:'I hit '+result.latest.clean+' of '+result.latest.attempts+' clean reps in my last drill.'})
 if(row&&!row.limited&&row.rated){
  const counts=[row.held&&row.held+' held up',row.work&&row.work+' need work',row.mixed&&row.mixed+' mixed'].filter(Boolean)
  items.push({id:'reviews',text:'My '+format+' reviews after practice · '+counts.join(', ')+'.'})
 }
 return {items,draft:(selected:string[])=>[assignmentQuestion(skill,format),
  ...items.filter(i=>selected.includes(i.id)).map(i=>i.text)].join('\n')}
}
