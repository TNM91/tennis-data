import {shiftCalendarDay} from './calendar-data'
import {practiceOutings,scorecardPractices} from './tiq-practice-impact'
import {fitsPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'
import {readReview,type ReviewCard} from './tiq-match-review'
import {practiceDebrief} from './match-debrief'
import type {WeeklyMatchPlan} from './weekly-match-focus'
import {courtStory} from './court-recap'

type Verdict='Held up'|'Needs work'|'Mixed'
const rated=(s:string|undefined):s is Verdict=>s==='Held up'||s==='Needs work'||s==='Mixed'

// A round measures drill execution. Only an explicit answer from the player
// describes match play. Keep the same first-match rule as the scorecard.
export function weekPracticeImpact(owner:string,plan:WeeklyMatchPlan|undefined,cards:ReviewCard[],
 practices:CountedPractice[],today:string,trainingCutoff=''){
 if(!plan||(plan.step!=='held'&&plan.step!=='practice'))return
 const {skill,format}=plan
 const day=plan.step==='held'?plan.day:plan.date
 const since=shiftCalendarDay(today,-27)
 if(day<shiftCalendarDay(today,-6))return
 const rounds=practices.filter(p=>p.skill.id===skill.id&&fitsPractice(p,format)&&p.day>=since&&p.day>trainingCutoff&&p.day<=today)
 // A newer practice is waiting for its own match. Never apply an older
 // review to it, or guess which came first on the same day.
 if(!rounds.length||rounds.some(p=>p.day>=day))return
 const matches=progressMatches(cards,today)
 const latest=matches[0]
 if(!latest||latest.format!==format||latest.match_date!==day||matches[1]?.match_date===day)return
 const check=scorecardPractices(owner,matches,rounds,latest,today)[0]
 if(!check)return
 const {practice,before,after}=check
 const verdict=plan.step==='held'?'Held up':'Needs work'
 if(after.state!==verdict)return
 // Resolve only approved choices for this precise skill and response.
 const selected=practiceDebrief(skill.id,format,verdict==='Held up'?'best':'work',readReview(owner,latest)?.detail).selected
 const detail=selected&&(verdict==='Held up'?selected.court:selected.target)
 const {clean,attempts}=practice.result
 const previous=before&&rated(before.state)?{day:before.date,answer:before.state}:undefined
 const history:{day:string;answer:Verdict}[]=[]
 const seen=new Set([latest.id])
 for(const pair of practiceOutings(owner,matches,rounds,today,format)){
  if(!pair.match||seen.has(pair.match.id)||!rated(pair.state)||!courtStory(pair.match.score,pair.match.outcome))continue
  seen.add(pair.match.id)
  history.push({day:pair.match.match_date,answer:pair.state})
 }
 // The view and its actions only need dates, drill counts and verdicts.
 return {day,verdict,previous,detail,practice:{day:practice.day,clean,attempts,context:practice.context},
  history:history.sort((a,b)=>b.day.localeCompare(a.day)).slice(0,2)}
}
export type WeekPracticeImpact=NonNullable<ReturnType<typeof weekPracticeImpact>>
