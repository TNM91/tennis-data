import {isValidCalendarDate} from '../../lib/calendar-date'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {inferTiqBestOfThreeWinner} from '../../lib/tiq-scoring'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {drillHistoryKey,readDrillEvidence} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {matchPatterns} from './player-performance'
import {readReview,type ReviewCard} from './tiq-match-review'

// Use the same counted rounds as drill history. A free-text note or a partial
// session doesn't establish a practice date for a match comparison.
export function countedPractices(owner:string,rows:TrainingSession[],now:Date){
 const seen=new Set<string>()
 return rows.flatMap(row=>{
  const time=Date.parse(row.completedAt)
  if(row.playerUserId!==owner||seen.has(row.id)||!Number.isFinite(time)||time>now.getTime())return []
  const skill=tiqSkills.find(s=>s.drill.id===drillHistoryKey(row))
  if(!skill)return []
  const card=LEVEL_UP_CARDS.find(c=>c.id===skill.drill.id)
  const result=card&&readDrillEvidence(card,row)
  if(!result||result.recorded!==result.rounds)return []
  seen.add(row.id)
  return [{sessionId:row.id,skill,time,day:localCalendarDate(new Date(time)),result,context:row.context}]
 }).sort((a,b)=>b.time-a.time)
}
export type CountedPractice=ReturnType<typeof countedPractices>[number]

export function fitsPractice(p:CountedPractice,format:ReviewCard['format']){
 return p.context==='alone'||p.context==='partner'||p.context===format
}

export function drillComparison(practices:CountedPractice[],id:string){
 const [latest,...older]=practices.filter(s=>s.skill.drill.id===id)
 const prior=older.find(s=>s.result.version===latest.result.version&&s.context===latest.context)
 return {latest,prior}
}

// Preserve the log's preference for the current team result over a private
// copy, even when the current result no longer qualifies for comparison.
export function progressMatches(cards:readonly ReviewCard[],today:string){
 const seen=new Set<string>()
 return cards.filter(card=>{
  const id=card.calendar_match_id||card.id
  if(seen.has(id))return false
  seen.add(id)
  return card.match_date<=today&&isValidCalendarDate(card.match_date)&&!!inferTiqBestOfThreeWinner(card.score)
 }).sort((a,b)=>b.match_date.localeCompare(a.match_date))
}

// Compare consecutive, completed scorecards in one format. Never choose a
// result by its outcome or guess the order of matches played on the same day.
export function practiceFollowUp(owner:string,cards:readonly ReviewCard[],practices:readonly CountedPractice[],match:ReviewCard,today:string){
 if(!practices.length)return {}
 const matches=progressMatches(cards,today).filter(card=>card.format===match.format)
 const index=matches.findIndex(card=>card.id===match.id&&card.match_date===match.match_date&&
  card.score===match.score&&card.outcome===match.outcome)
 if(index<0)return {}
 function pair(i:number){
  const before=matches[i],after:ReviewCard|undefined=i>0?matches[i-1]:undefined
  if(!before||matches[i+1]?.match_date===before.match_date||after&&
   (after.match_date===before.match_date||matches[i-2]?.match_date===after.match_date))return
  const focus=readReview(owner,before)?.work
  if(!focus)return
  const last=shiftCalendarDay(before.match_date,28)
  const first=shiftCalendarDay(after?.match_date??today,-28)
  const drill=practices.find(p=>p.skill.id===focus.id&&
   fitsPractice(p,before.format)&&p.day>before.match_date&&p.day<=last&&
   p.day>=first&&p.day<=today&&(!after||p.day<after.match_date))
  if(!drill)return
  const review=after&&readReview(owner,after)
  const held=review?.best===focus,work=review?.work===focus
  const answer=held&&work?'Mixed':held?'Held up':work?'Needs work':undefined
  return {focus,drill,before,after,answer}
 }
 return {previous:pair(index+1),next:pair(index)}
}
export type PracticeFollowUp=ReturnType<typeof practiceFollowUp>

function summarize(owner:string,cards:ReviewCard[],practice:CountedPractice){
 const reviews=cards.map(card=>readReview(owner,card))
 function count(key:'best'|'work'){
  const answered=reviews.flatMap(r=>r?.[key]&&r.best!==r.work?[r[key]]:[])
  return {hits:answered.filter(s=>s.id===practice.skill.id).length,total:answered.length}
 }
 return {
  played:cards.length,won:cards.filter(c=>c.outcome==='Won').length,starts:matchPatterns(cards).starts,
  held:count('best'),work:count('work'),
  missing:cards.find((_,i)=>!reviews[i]?.work||reviews[i]?.work===reviews[i]?.best)
 }
}

// Scores have dates but no reliable time of day. Skip the practice date
// and compare the nearest five played matches on either side.
function windows(matches:readonly ReviewCard[],practice:CountedPractice,format?:ReviewCard['format']){
 const from=shiftCalendarDay(practice.day,-28),until=shiftCalendarDay(practice.day,28)
 const eligible=matches.filter(m=>(!format||format===m.format)&&m.match_date>=from&&m.match_date<=until)
 const earlier=eligible.filter(m=>m.match_date<practice.day).slice(0,5)
 const later=eligible.filter(m=>m.match_date>practice.day).slice(-5)
 return {earlier,later}
}

// Start with the latest comparable session. Neither wins nor reviews decide
// which session is shown, and newer sessions stay in the picker.
export function initialPractice(practices:CountedPractice[],matches:ReviewCard[]){
 const index=practices.findIndex(practice=>{
  const {earlier,later}=windows(matches,practice)
  return earlier.length>0&&later.length>0
 })
 return Math.max(index,0)
}

export function comparePractice(owner:string,matches:readonly ReviewCard[],practice:CountedPractice,format?:ReviewCard['format']){
 const {earlier,later}=windows(matches,practice,format)
 const before=summarize(owner,earlier,practice),after=summarize(owner,later,practice)
 const mixed=new Set([...earlier,...later].map(c=>c.format)).size>1
 const skill=practice.skill.skill
 let insight=''
 if(!after.played&&!before.played)insight='No completed scorecards in this window. Try another session or load older matches.'
 else if(!after.played)insight='No completed scorecards yet for the four weeks after practice.'
 else if(!before.played)insight='No completed scorecards for the four weeks before practice.'
 else if(mixed)insight='Choose Singles or Doubles above to compare the same format.'
 else if(Math.min(before.work.total,after.work.total)>=3){
  const delta=after.work.hits*before.work.total-before.work.hits*after.work.total
  insight=delta===0?skill+' came up just as often in “Needs work”.':
   skill+' came up '+(delta<0?'less':'more')+' often in “Needs work” after practice.'
 }else insight='Compare “Needs work” once you have three answers on each side of practice.'
 return {before,after,insight,missing:after.missing??before.missing}
}
