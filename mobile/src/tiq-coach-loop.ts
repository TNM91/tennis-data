import {getPlayerAssignmentCheckIn} from '../../lib/coach-storage'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {TiqCoach} from '../../lib/tiq-self-assessment'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {reviewAnswers} from './tiq-dna'
import type {ReviewCard} from './tiq-match-review'
import {plays} from './match-tactics'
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
  if(!skill||row.assignment.levelUpPack||row.assignment.tactics||row.assignment.tacticsBoard)return []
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
  const {held,work,missing}=reviewAnswers(owner,sample)
  const stats=(answers:typeof held)=>({
   hits:answers.filter(a=>a.skill===skill).length,total:answers.length,days:new Set(answers.map(a=>a.day)).size
  })
  const counts={held:stats(held),work:stats(work)}
  const tally=({hits,total}:typeof counts.held)=>total?hits+' of '+total:''
  return {played:sample.length,counts,held:tally(counts.held),work:tally(counts.work),missing}
 }
 const before=window(matches.filter(m=>m.match_date<day))
 const after=window(matches.filter(m=>m.match_date>day).reverse())
 const highlights=([['held','Held up'],['work','Needs work']] as const).flatMap(([key,label])=>
  after[key]?[{key,label,text:label+' · '+(before[key]?before[key]+' before, ':'')+after[key]+' after'}]:[])
 // Compare answer rates, never raw wins, ratings or counts with unlike
 // denominators. A tournament day alone can't establish a trend.
 function change(key:'held'|'work'){
  const a=before.counts[key],b=after.counts[key]
  if(a.days<2||b.days<2||!(a.hits||b.hits))return
  const delta=Math.sign(b.hits*a.total-a.hits*b.total)
  return key==='held'?delta:-delta
 }
 const held=change('held'),work=change('work')
 const trend=!highlights.length?'pending':held===undefined&&work===undefined?'early':
  held&&work&&held!==work?'mixed':(held||work||0)>0?'up':(held||work||0)<0?'down':'steady'
 const summary=trend==='pending'?after.played?'Ready for review':'Waiting for a match':
  trend==='early'?'Early read':trend==='mixed'?'Mixed signals':trend==='steady'?'Similar results':
  held?(held>0?'Held up more often':'Held up less often'):work===1?'Needed work less often':'Needed work more often'
 const note=trend==='pending'?after.played?'Rate what held up and what needs work.':'No completed '+format+' matches in the four weeks after check-in.':
  trend==='early'?(!before.played?'No earlier '+format+' matches to compare.':
   'A comparison needs answers on two different match days on each side of check-in and a mention of this skill.'):
  trend==='mixed'?'Your strength and practice picks point in different directions. Compare what happened under pressure.':
  trend==='steady'?'Your picks were consistent. '+plays[skill.id].reset:
  trend==='up'?'Next match · '+plays[skill.id][format]:'Try this reset · '+plays[skill.id].reset
 const metric:'held'|'work'|undefined=held?'held':work?'work':undefined
 return {before,after,highlights,trend,summary,note,metric}
}

// Keep the link and assignment private. The match plan needs only the
// reviewed skill and its answer counts, with no free text or coach identity.
export function matchPracticeCue(owner:string,cards:readonly ReviewCard[],today:string,format:ReviewCard['format'],date:string,
 work:TrainingCoachWork|undefined,coaches:readonly TiqCoach[],cutoff=''){
 if(!work||!coaches.length||date<today||date>shiftCalendarDay(today,6))return
 const drills=linkedDrills(work,coaches,today).filter(d=>d.day&&work.links.some(l=>l.id===d.coach.id&&l.status==='active'))
 const latest=drills[0]
 if(!latest||latest.day>=today||date>shiftCalendarDay(latest.day,28)||cutoff>=shiftCalendarDay(latest.day,-28))return
 // Multiple exercises on the same date have no reliable order.
 if(drills.some(d=>d.day===latest.day&&d.skill!==latest.skill))return
 const result=coachMatchProgress(owner,cards,today,format,latest)
 if(!result||!result.metric||!(result.trend==='up'||result.trend==='down'))return
 const {summary,metric,trend}=result
 return {skill:latest.skill,format,date,summary,trend,metric,before:result.before[metric],after:result.after[metric]}
}
export type MatchPracticeCue=NonNullable<ReturnType<typeof matchPracticeCue>>
export type PracticeForMatch=(date:string,format:ReviewCard['format'])=>MatchPracticeCue|undefined

export const comparisonIntro='My match reviews within four weeks of check-in'
export const comparisonQuestion='What should I try in my next match?'

// Only selected aggregate lines may leave the report. Keep assignment text,
// dates, opponent details, scores and IDs out of the editable message.
export function coachMatchDraft(format:ReviewCard['format'],drill:LinkedDrill,
 progress:ReturnType<typeof coachMatchProgress>,checked:string[]){
 const lines=progress?.highlights.filter(h=>checked.includes(h.key)).map(h=>h.text)
 if(!lines?.length)return ''
 return [drill.skill.drill.title+' · '+format,comparisonIntro,...lines,comparisonQuestion].join('\n')
}
