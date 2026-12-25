import type {Format} from '../../lib/tiq-performance'
import {shiftCalendarDay} from './calendar-data'
import {readReview,type ReviewCard} from './tiq-match-review'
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
