import {getPlayerAssignmentCheckIn} from '../../lib/coach-storage'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {TiqCoach} from '../../lib/tiq-self-assessment'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {reviewAnswers} from './tiq-dna'
import type {ReviewCard} from './tiq-match-review'
import {progressMatches} from './tiq-practice-progress'
import type {TrainingCoachWork} from './training-inbox-data'

export function matchFocusFields(id:string,now=new Date()){
 const skill=tiqSkills.find(s=>s.id===id)
 if(!skill)return
 return {assessmentDrill:skill.id,title:'Match Day · '+skill.skill,focus:skill.skill,
  dueDate:shiftCalendarDay(localCalendarDate(now),7),
  instructions:skill.target+' Try this focus in your next match.',
  evidence:'Check in after practice with one adjustment you want to take into your match.'}
}

// Join through the active player link and the exact, structured drill ID.
// Titles, free text and unrelated practice packs cannot establish a priority.
export function linkedDrills(work:TrainingCoachWork,coaches:readonly TiqCoach[],today:string){
 const earliest=shiftCalendarDay(today,-89)
 return work.assignments.flatMap(row=>{
  const coach=coaches.find(c=>c.id===row.studentLinkId)
  if(!coach||!work.links.some(l=>l.id===coach.id&&l.status!=='paused'))return []
  if(coaches.filter(c=>c.name.trim().toLowerCase()===coach.name.trim().toLowerCase()).length!==1)return []
  const skill=tiqSkills.find(s=>s.drill.id===row.assignment.cardId)
  if(!skill||row.assignment.levelUpPack||row.assignment.tactics)return []
  const check=getPlayerAssignmentCheckIn(row.assignment)
  let day=''
  if(row.status==='completed'){
   if(!check||!Number.isFinite(Date.parse(check.completedAt)))return []
   day=localCalendarDate(new Date(check.completedAt))
   if(day>today||day<earliest)return []
  }else if(row.status!=='assigned'||check)return []
  return [{row,coach,skill,day}]
 }).sort((a,b)=>Number(!!a.day)-Number(!!b.day)||b.day.localeCompare(a.day)||
  Date.parse(b.row.updatedAt)-Date.parse(a.row.updatedAt))
}
export type LinkedDrill=ReturnType<typeof linkedDrills>[number]

export function sameDrill(a:LinkedDrill,b:LinkedDrill){
 return a.coach.id===b.coach.id&&a.coach.name===b.coach.name&&a.coach.updatedAt===b.coach.updatedAt&&
  a.row.id===b.row.id&&a.row.updatedAt===b.row.updatedAt&&a.row.status===b.row.status&&a.skill===b.skill&&a.day===b.day
}

// Use the player's explicit check-in as the boundary. Don't infer the time of
// practice or the order of scorecards that share a date at the sample limit.
export function coachMatchProgress(owner:string,cards:readonly ReviewCard[],today:string,format:ReviewCard['format'],drill:LinkedDrill){
 const {day,skill}=drill
 if(!day)return
 const first=shiftCalendarDay(day,-28),last=shiftCalendarDay(day,28)
 const matches=progressMatches(cards,today).filter(m=>m.format===format&&m.match_date>=first&&m.match_date<=last)
 function window(rows:ReviewCard[]){
  const cutoff=rows[4]?.match_date
  const sample=cutoff&&cutoff===rows[5]?.match_date?rows.slice(0,5).filter(m=>m.match_date!==cutoff):rows.slice(0,5)
  const {held,work}=reviewAnswers(owner,sample)
  const tally=(answers:typeof held)=>answers.length?answers.filter(a=>a.skill===skill).length+' of '+answers.length:''
  return {played:sample.length,held:tally(held),work:tally(work)}
 }
 const before=window(matches.filter(m=>m.match_date<day))
 const after=window(matches.filter(m=>m.match_date>day).reverse())
 const highlights=([['held','Held up'],['work','Needs work']] as const).flatMap(([key,label])=>
  after[key]?[{key,label,text:label+' · '+(before[key]?before[key]+' before, ':'')+after[key]+' after'}]:[])
 return {before,after,highlights}
}

// Only selected aggregate lines may leave the report. Keep assignment text,
// dates, opponent details, scores and IDs out of the editable message.
export function coachMatchDraft(format:ReviewCard['format'],drill:LinkedDrill,
 progress:ReturnType<typeof coachMatchProgress>,checked:string[]){
 const lines=progress?.highlights.filter(h=>checked.includes(h.key)).map(h=>h.text)
 if(!lines?.length)return ''
 return [drill.skill.drill.title+' · '+format,'My match reviews within four weeks of check-in',...lines,
  'What should I try in my next match?'].join('\n')
}
