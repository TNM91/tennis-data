import {isValidCalendarDate} from '../../lib/calendar-date'
import {readTeamCourtScore,type TeamResultEntry} from '../../lib/team-results-contract'
import type {NativePractice} from './captain-practices-data'
import {courtStory} from './court-recap'
import {practicePlans,savedPracticePlan,type PlanKey,type TrainingGoal} from './team-practice-plans'

export const practiceMetrics={
 all:'All courts',decider:'Deciders',pressure:'Close sets',pairs:'Doubles',
}
export type PracticeMetric=keyof typeof practiceMetrics

export function practiceMetric(notes:string):PracticeMetric{
 const plan=savedPracticePlan(notes)
 return plan?practicePlans[plan].metric:'all'
}

export function pastPractices(records:NativePractice[],today:string){
 return records.filter(p=>p.status!=='cancelled'&&isValidCalendarDate(p.date)&&p.date<today)
  .sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time))
}

function tally(){
 return {won:0,played:0,fixtures:new Set<string>(),losses:new Set<string>(),wins:new Set<string>()}
}
function sample(matches:TeamResultEntry[]){
 const totals={all:tally(),decider:tally(),pressure:tally(),pairs:tally()}
 for(const {fixtureId,score} of matches)score?.courtScores?.forEach((value,index)=>{
  const court=readTeamCourtScore(value)
  if(!court||court.defaulted)return
  const story=courtStory(value,court.won?'Won':'Lost')
  if(!story)return
  const add=(metric:PracticeMetric)=>{
   const item=totals[metric]
   item.played++
   if(court.won)item.won++
   item.fixtures.add(fixtureId)
   if(fixtureId)(court.won?item.wins:item.losses).add(fixtureId)
  }
  add('all')
  if(story.sets.length===3)add('decider')
  if(story.tight)add('pressure')
  if(new Set(score.courtPlayers?.[index]?.map(p=>p.id).filter(Boolean)).size===2)add('pairs')
 })
 return totals
}

function record({won,played}:ReturnType<typeof tally>){
 return {won,played,percent:played?Math.round(100*won/played):null}
}

const variations={decider:'finish',pressure:'returns',pairs:'net'} as const
const courtNames={decider:'deciders',pressure:'courts with a 7–5 set or tiebreak',pairs:'doubles courts'}
type Sample=ReturnType<typeof sample>
export type PracticeSuggestion={key:PlanKey;label:string;reason:string}

function suggest(before:Sample,after:Sample,metric:PracticeMetric,prior:PlanKey|undefined):PracticeSuggestion|undefined{
 const trained=prior&&practicePlans[prior].metric
 const goals:TrainingGoal[]=metric==='all'?['decider','pressure','pairs']:[metric]
 const next=(goal:TrainingGoal)=>prior===goal?variations[goal]:goal
 // One court can qualify for several views. Rank them independently, never
 // add overlapping losses. A single bad team match isn't a recurring pattern.
 const weakness=goals.filter(goal=>{
  const row=after[goal]
  return row.losses.size>=2&&row.won*2<row.played
 }).sort((a,b)=>after[b].losses.size-after[a].losses.size||
  (after[b].played-2*after[b].won)-(after[a].played-2*after[a].won)||
  Number(b===trained)-Number(a===trained))[0]
 if(weakness){
  const {won,played,fixtures}=after[weakness]
  return {
   key:next(weakness),label:trained===weakness?'Try a variation':'Next focus',
   reason:`Your team lost ${played-won} of ${played} ${courtNames[weakness]} across ${fixtures.size} matches since practice.`,
  }
 }
 // Progression needs comparable evidence for the actual drill, even if the
 // captain is browsing all courts. Don't attribute the change to attendance.
 if(!trained||!goals.includes(trained))return
 const a=before[trained],b=after[trained]
 if(a.played<3||b.played<3||a.fixtures.size<2||b.wins.size<2||
  b.won*2<=b.played||b.won*a.played<=a.won*b.played)return
 return {
  key:next(trained),label:'Keep building',
  reason:`Your team won ${b.won} of ${b.played} ${courtNames[trained]} after practice, up from ${a.won} of ${a.played} before.`,
 }
}

// Compare the nearest five posted matches each way. Older sessions can
// still be reviewed, but their first five matches no longer reflect current form.
export function practiceImpact(entries:readonly TeamResultEntry[],day:string,today:string,metric:PracticeMetric,
 context?:{notes:string;more:boolean}){
 const rows=entries.filter(row=>row.score&&isValidCalendarDate(row.match.date)&&row.match.date<=today)
  .sort((a,b)=>a.match.date.localeCompare(b.match.date)||a.match.time.localeCompare(b.match.time))
 const later=rows.filter(row=>row.match.date>day)
 const before=sample(rows.filter(row=>row.match.date<day).slice(-5)),after=sample(later.slice(0,5))
 const suggestion=context&&!context.more&&later.length<=5&&isValidCalendarDate(day)&&day<today
  ?suggest(before,after,metric,savedPracticePlan(context.notes)):undefined
 return {before:record(before[metric]),after:record(after[metric]),suggestion}
}
