import type {Format} from '../../lib/tiq-performance'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {shiftCalendarDay} from './calendar-data'
import {readReview,scorecardRecommendation,reviewFingerprint,type ReviewCard} from './tiq-match-review'
import {courtStory} from './court-recap'
import {progressMatches,fitsPractice,type CountedPractice} from './tiq-practice-progress'

function signal(owner:string,card:ReviewCard,skill:CountedPractice['skill']):'Held up'|'Needs work'|'Mixed'|'Other skills'|'To review'{
 const {best,work}=readReview(owner,card)??{}
 if(best===skill&&work===skill)return 'Mixed'
 if(best===skill)return 'Held up'
 if(work===skill)return 'Needs work'
 if(best&&work)return 'Other skills'
 return 'To review'
}

// Resolve the first *date* before reading a review. An ambiguous day, a
// skipped answer or a loss must never move the check to a later match.
export type Outing={practice:CountedPractice}&(
 {match:ReviewCard;state:ReturnType<typeof signal>}|{match:undefined;state:'Waiting'|'No match'|'Same day'})

export function practiceOutings(owner:string,cards:readonly ReviewCard[],practices:readonly CountedPractice[],today:string,format:Format){
 const matches=progressMatches(cards,today).filter(m=>m.format===format).reverse()
 return outingsFromMatches(owner,matches,practices,today,format)
}

function outingsFromMatches(owner:string,matches:ReviewCard[],practices:readonly CountedPractice[],today:string,format:Format){
 return practices.flatMap<Outing>(practice=>{
  if(!fitsPractice(practice,format)||practice.day>today)return []
  const limit=shiftCalendarDay(practice.day,28)
  const index=matches.findIndex(m=>m.match_date>practice.day)
  const next=matches[index]
  if(!next||next.match_date>limit){
   return [{practice,state:today<=limit?'Waiting':'No match',match:undefined}]
  }
  if(matches[index+1]?.match_date===next.match_date){
   return [{practice,state:'Same day',match:undefined}]
  }
  return [{practice,match:next,state:signal(owner,next,practice.skill)}]
 })
}

export function recapResult(owner:string,match:ReviewCard,skill:CountedPractice['skill']){
 const opening=courtStory(match.score,match.outcome)?.sets[0]
 if(!opening)return
 return {date:match.match_date,outcome:match.outcome,opener:opening.us+'–'+opening.them,wonOpener:opening.us>opening.them,state:signal(owner,match,skill)}
}

// Both the scorecard and the weekly report compare the immediately preceding
// match. Two matches on its date make the order unknowable.
function previousResult(owner:string,matches:ReviewCard[],index:number,practice:CountedPractice){
 const prior=matches[index-1]
 if(!prior||prior.match_date>=practice.day||prior.match_date<shiftCalendarDay(practice.day,-28)||
  matches[index-2]?.match_date===prior.match_date)return
 return recapResult(owner,prior,practice.skill)
}

// Only the player's own recent choice can turn a drill result into a cue.
// A counted round establishes practice, never success on a match point.
function courtChoice(owner:string,match:ReviewCard,date:string){
 if(match.match_date<shiftCalendarDay(date,-27))return
 const review=readReview(owner,match)
 if(!review?.detail)return
 const {next,debrief}=scorecardRecommendation(owner,match,[match],review)
 if(next&&debrief?.selected)return {skill:next,detail:debrief.selected}
}

export function courtReplay(owner:string,cards:readonly ReviewCard[],practices:readonly CountedPractice[],today:string,format:Format,date=today){
 if(!practices.length||date<today)return
 const [last,prior]=progressMatches(cards,today).filter(m=>m.format===format)
 if(!last||last.match_date===prior?.match_date)return
 const choice=courtChoice(owner,last,date)
 if(!choice)return
 const proof=practiceProof(owner,cards,practices,today,format,choice.skill.drill.id,date)
 if(!proof||proof.day||proof.practice.day<=last.match_date)return
 return {...choice,proof,format}
}

// Reuse the weekly report's first match rule. For each skill, show the
// latest completed session before this match, regardless of its score.
export function scorecardPractices(owner:string,cards:readonly ReviewCard[],practices:readonly CountedPractice[],match:ReviewCard,today:string){
 if(!practices.length||match.match_date>today||!isValidCalendarDate(match.match_date))return []
 const start=shiftCalendarDay(match.match_date,-28)
 const recent=practices.filter(p=>p.day>=start&&p.day<match.match_date)
 if(!recent.length)return []
 const matches=progressMatches(cards,today).filter(m=>m.format===match.format).reverse()
 const index=matches.findIndex(m=>m.id===match.id&&reviewFingerprint(m)===reviewFingerprint(match))
 if(index<0)return []
 const seen=new Set<string>()
 return outingsFromMatches(owner,matches,recent,today,match.format)
  .sort((a,b)=>b.practice.time-a.practice.time)
  .flatMap(({match:next,practice})=>{
   const {skill}=practice
   if(next!==matches[index]||seen.has(skill.id))return []
   const after=recapResult(owner,match,skill)
   if(!after)return []
   seen.add(skill.id)
   const before=previousResult(owner,matches,index,practice)
   const choice=before&&courtChoice(owner,matches[index-1],match.match_date)
   const replay=choice?.skill===skill?choice.detail:undefined
   return [{practice,before,after,...(replay?{replay}:{})}]
  })
}
export type ScorecardPracticeCheck=ReturnType<typeof scorecardPractices>[number]

// Keep the preparation card and the private scorecard on the same drill.
// A newer, unreviewed session takes precedence over an older verdict.
export function practiceProof(owner:string,cards:readonly ReviewCard[],practices:readonly CountedPractice[],today:string,format:Format,drillId:string,date=today){
 if(date<today||!practices.length)return
 const start=shiftCalendarDay(date,-27)
 const practice=practices.filter(p=>p.skill.drill.id===drillId&&p.day>=start&&p.day<=today&&fitsPractice(p,format))
  .sort((a,b)=>b.time-a.time)[0]
 if(!practice)return
 const outing=practiceOutings(owner,cards,[practice],today,format)[0]
 if(!outing||outing.state==='Same day'||outing.state==='No match')return
 const match=outing.match
 const check=match&&scorecardPractices(owner,cards,practices,match,today)
  .find(c=>c.practice.sessionId===practice.sessionId)
 if(match&&!check)return
 const prior=check?.before?.state
 const answer=check?.after.state
 const review=match&&readReview(owner,match)
 return {practice,format,day:match?.match_date,answer,
  prior:prior==='Held up'||prior==='Needs work'?prior:undefined,
  reviewCard:answer==='To review'&&!review?.best&&!review?.work?match:undefined}
}
export type PracticeProof=NonNullable<ReturnType<typeof practiceProof>>

export function practiceImpact(outings:readonly Outing[],selected:Outing,today:string){
 const cutoff=shiftCalendarDay(today,-89)
 const distinct=new Map<string,Outing>()
 for(const item of outings){
  if(!item.match||item.match.match_date<cutoff||item.practice.skill.id!==selected.practice.skill.id)continue
  const previous=distinct.get(item.match.id)
  if(!previous||previous.practice.time<item.practice.time)distinct.set(item.match.id,item)
 }
 const history=[...distinct.values()].sort((a,b)=>b.match!.match_date.localeCompare(a.match!.match_date))
 const held=history.filter(h=>h.state==='Held up').length
 const work=history.filter(h=>h.state==='Needs work').length
 return {selected,history,held,work,other:history.length-held-work}
}

// The most recent follow-up in the report week takes priority over
// practice still awaiting a match. Never choose by the result.
export function weekOuting(outings:readonly Outing[],start:string){
 return outings.filter(o=>o.match&&o.match.match_date>=start)
  .sort((a,b)=>b.match!.match_date.localeCompare(a.match!.match_date)||b.practice.time-a.practice.time)[0]
  ??outings.find(o=>o.practice.day>=start&&o.state==='Waiting')
}

// Use the latest setup for each skill, even if another setup would show a
// bigger gain. Count completed reps, not the average of rounded percentages.
function weeklyAccuracy(outings:readonly Outing[],latest:CountedPractice,start:string){
 if(latest.day<start)return
 const previousStart=shiftCalendarDay(start,-7)
 const current={clean:0,attempts:0,sessions:0},prior={clean:0,attempts:0,sessions:0}
 let changedSetup=false
 let followUp:Outing|undefined
 for(const outing of outings){
  const p=outing.practice
  if(p.day<previousStart||p.skill.drill.id!==latest.skill.drill.id)continue
  if(p.context!==latest.context||p.result.version!==latest.result.version||p.result.attempts!==latest.result.attempts){
   changedSetup=true
   continue
  }
  const totals=p.day>=start?current:prior
  totals.clean+=p.result.clean
  totals.attempts+=p.result.attempts
  totals.sessions++
  if(totals===current&&outing.match&&(!followUp||p.time>followUp.practice.time))followUp=outing
 }
 const rate=(row:typeof current)=>({...row,percent:Math.round(100*row.clean/row.attempts)})
 const recent=rate(current),previous=prior.attempts?rate(prior):undefined
 return {latest,recent,previous,changedSetup,followUp,
  change:previous?recent.percent-previous.percent:undefined}
}

// Each drill can contribute once per match. The report total counts the
// match once even when several different skills were practiced before it.
export function weeklyDrillReport(owner:string,cards:readonly ReviewCard[],practices:readonly CountedPractice[],
 week:{format:Format;start:string;today:string}){
 const {format,start,today}=week
 const matches=progressMatches(cards,today).filter(m=>m.format===format).reverse()
 const outings=outingsFromMatches(owner,matches,practices,today,format)
 const recent=outings.filter(o=>o.match?o.match.match_date>=start:o.practice.day>=start)
  .sort((a,b)=>b.practice.time-a.practice.time)
 const ids=new Set<string>()
 const skills=new Set(recent.map(o=>o.practice.skill.id))
 const drills=Array.from(skills).flatMap(id=>{
  const rows=recent.filter(o=>o.practice.skill.id===id)
  // Even when two matches share a date, the drill still counts toward practice.
  const latest=weekOuting(rows,start)??rows[0]
  if(!latest)return []
  const accuracy=weeklyAccuracy(outings,rows[0].practice,start)
  const seen=new Set<string>()
  const changes=new Map<string,string>()
  let held=0,work=0,paired=0,beforeWins=0,afterWins=0
  let pending:ReviewCard|undefined
  for(const {match,practice,state} of rows){
   if(!match||seen.has(match.id))continue
   seen.add(match.id)
   ids.add(match.id)
   if(state==='Held up')held++
   else if(state==='Needs work')work++
   else if(!pending&&(state==='To review'||state==='Mixed'))pending=match
   const before=previousResult(owner,matches,matches.indexOf(match),practice)
   const after=recapResult(owner,match,practice.skill)
   if(!before||!after)continue
   paired++
   if(before.wonOpener)beforeWins++
   if(after.wonOpener)afterWins++
   if((before.state==='Needs work'&&state==='Held up')||(before.state==='Held up'&&state==='Needs work')){
    changes.set(match.id,before.state+' → '+state)
   }
  }
  return [{latest,accuracy,held,work,unclear:seen.size-held-work,changes,paired,beforeWins,afterWins,pending}]
 })
 return {outings,drills,matchCount:ids.size}
}
export type WeeklyDrill=ReturnType<typeof weeklyDrillReport>['drills'][number]
