import {isValidCalendarDate} from '../../lib/calendar-date'
import {extractCaptainPracticeFocus} from '../../lib/captain-practice-invite'
import {readTeamCourtScore,type TeamResultEntry} from '../../lib/team-results-contract'
import type {NativePractice} from './captain-practices-data'
import {courtStory} from './court-recap'
import {teamPracticeFocus} from './season-performance'

export const practiceMetrics={
 all:'All courts',decider:'Deciders',pressure:'Close sets',pairs:'Doubles',
}
export type PracticeMetric=keyof typeof practiceMetrics

// Captains can rewrite a drill. Only preselect a metric for an exact saved
// plan, allowing for whitespace changes made by the invitation formatter.
const normalize=(value:string)=>value.trim().replace(/\s+/g,' ')
export function practiceMetric(notes:string):PracticeMetric{
 const focus=normalize(extractCaptainPracticeFocus(notes))
 for(const key of ['decider','pressure','pairs'] as const){
  const plan=teamPracticeFocus(key)
  if(plan&&normalize(plan)===focus)return key
 }
 return 'all'
}

export function pastPractices(records:NativePractice[],today:string){
 return records.filter(p=>p.status!=='cancelled'&&isValidCalendarDate(p.date)&&p.date<today)
  .sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time))
}

function sample(matches:TeamResultEntry[],metric:PracticeMetric){
 let won=0,played=0
 for(const {score} of matches)score?.courtScores?.forEach((value,index)=>{
  const court=readTeamCourtScore(value)
  if(!court||court.defaulted)return
  const story=courtStory(value,court.won?'Won':'Lost')
  if(!story||metric==='decider'&&story.sets.length!==3||metric==='pressure'&&!story.tight)return
  if(metric==='pairs'){
   const ids=new Set(score.courtPlayers?.[index]?.map(p=>p.id).filter(Boolean))
   if(ids.size!==2)return
  }
  played++
  if(court.won)won++
 })
 return {won,played,percent:played?Math.round(100*won/played):null}
}

// Use the nearest five posted team matches on each side, then filter the
// courts. Don't reach further back just to find a favorable score or a pair.
export function practiceImpact(entries:readonly TeamResultEntry[],day:string,today:string,metric:PracticeMetric){
 const rows=entries.filter(row=>row.score&&isValidCalendarDate(row.match.date)&&row.match.date<=today)
  .sort((a,b)=>a.match.date.localeCompare(b.match.date)||a.match.time.localeCompare(b.match.time))
 return {
  before:sample(rows.filter(row=>row.match.date<day).slice(-5),metric),
  after:sample(rows.filter(row=>row.match.date>day).slice(0,5),metric),
 }
}
