import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {GrowthPlan} from '../../lib/tiq-growth'
import {estimateTiqScore,type TiqAssessment} from '../../lib/tiq-self-assessment'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import {weekComparison,type PlanWeek} from './tiq-agenda'
import {fourWeekBlock} from './tiq-four-week'
import {readReview,type ReviewCard} from './tiq-match-review'
import {progressMatches} from './tiq-practice-progress'

function rating(assessment:TiqAssessment|null){
 return assessment?estimateTiqScore(tiqSkills.map(s=>assessment.answers[s.id])):null
}

function record(matches:ReviewCard[],format:ReviewCard['format']){
 const played=matches.filter(m=>m.format===format)
 const wins=played.filter(m=>m.outcome==='Won').length
 return played.length?{wins,losses:played.length-wins}:null
}

// Only a repeated focus on separate match days can change the suggested skill.
// A stale scorecard fingerprint, a tie or a single match cannot decide it.
function recurringFocus(owner:string,cards:ReviewCard[]){
 const days=cards.map(card=>({date:card.match_date,id:readReview(owner,card)?.work?.id}))
 const ranked=tiqSkills.map(skill=>({skill,count:new Set(days.filter(d=>d.id===skill.id).map(d=>d.date)).size}))
  .sort((a,b)=>b.count-a.count)
 return ranked[0].count>=2&&ranked[0].count>ranked[1].count?ranked[0]:null
}

export function planReport(plan:GrowthPlan,weeks:PlanWeek[],owner:string,before:TiqAssessment|null,after:TiqAssessment|null,
 cards:readonly ReviewCard[],training:TrainingSession[]|null,now:Date){
 if(plan.state!=='reviewed'||plan.sourceAssignment||weeks.length!==4)return
 const start=weeks[0].start,final=weeks[3],skill=weeks[0].skill
 // An early review closes the window. Compare equal numbers of local calendar
 // days, and never include results after the original end in a late review.
 const end=[localCalendarDate(new Date(plan.updatedAt)),localCalendarDate(now),final.end].sort()[0]
 if(end<start)return
 const days=1+(Date.parse(end)-Date.parse(start))/86400000
 const from=shiftCalendarDay(start,-days)
 const matches=progressMatches(cards,end).filter(m=>m.match_date>=from)
 const earlier=matches.filter(m=>m.match_date<start),during=matches.filter(m=>m.match_date>=start)
 const records=(['singles','doubles'] as const).map(format=>({
  format,before:record(earlier,format),during:record(during,format)
 }))
 const pace=weeks[0].goal
 const rhythm=weeks.map(w=>({count:w.logs.filter(log=>log.date<=end).length,
  status:w.start>end?'future':w.end>end?'partial':'full'} as const))
 const total=rhythm.reduce((sum,w)=>sum+w.count,0)
 const met=rhythm.filter(w=>w.count>=pace).length
 const scores=training&&weekComparison({...final,logs:final.logs.filter(log=>log.date<=end)},owner,training,now)
 const trend=recurringFocus(owner,during)
 const weakest=after?[...tiqSkills].sort((a,b)=>after.answers[a.id]-after.answers[b.id]):[]
 const gained=before&&after&&after.answers[skill.id]>before.answers[skill.id]
 const nextSkill=trend?.skill??(gained&&after.answers[weakest[0].id]<after.answers[weakest[1].id]?weakest[0]:skill)
 const nextPace=end===final.end&&met<3?Math.max(1,pace-1):pace
 const block=fourWeekBlock(nextSkill.id,localCalendarDate(now))
 block.sessions=nextPace*4
 let why=trend?`You chose ${nextSkill.skill} for “Needs work” on ${trend.count} match days.`:
  nextSkill.id!==skill.id?'You rated '+skill.skill+' higher. '+nextSkill.skill+' was your lowest skill at review.':
  'Stay with '+skill.drill.title+' and repeat the same setup to track your progress.'
 if(!trend&&nextSkill.id===skill.id&&scores?.prior&&scores.latest&&scores.latest.result.version==='control'){
  const {clean,attempts}=scores.latest.result
  const goal=Math.min(attempts,clean+(clean>scores.prior.result.clean?1:0))
  const aim=(goal>clean?'Aim for ':'Repeat ')+goal+' of '+attempts+' in the same setting.'
  block.target=aim+' Retest in week four.'
  why=aim
 }
 if(nextPace<pace)why+=' Try one fewer practice per week to build a routine.'
 return {start,end,from,early:end<final.end,skill,pace,rhythm,total,met,records,
  before:rating(before),after:rating(after),scores,limited:training?.length===80,
  changes:tiqSkills.map(({id,skill})=>({id,skill,before:before?.answers[id],after:after?.answers[id]})),
  next:{skill:nextSkill,block,why}}
}
export type PlanReport=NonNullable<ReturnType<typeof planReport>>
