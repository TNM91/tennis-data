import {shiftCalendarDay} from './calendar-data'
import {courtStory} from './court-recap'
import {practiceTarget,plays,retryTarget} from './match-tactics'
import {readReview,type ReviewCard} from './tiq-match-review'
import {fitsPractice,practiceFollowUp,progressMatches,type CountedPractice} from './tiq-practice-progress'

// Respond to the newest review only. A second match on the same date
// cannot establish order. A newer positive or mixed review resets that skill.
function repeatedFocus(owner:string,cards:ReviewCard[],practices:readonly CountedPractice[],today:string){
 const newest=cards[0]
 const start=shiftCalendarDay(today,-27)
 if(!newest||newest.match_date<start||cards[1]?.match_date===newest.match_date)return
 const {format,match_date:date}=newest
 const skill=readReview(owner,newest)?.work
 if(!skill)return
 const same=cards.filter(c=>c.format===format&&c.match_date>=start)
 const days:string[]=[]
 for(const [i,card] of same.slice(0,5).entries()){
  if(same[i+1]?.match_date===card.match_date||!courtStory(card.score,card.outcome))break
  const review=readReview(owner,card)
  if(review?.best===skill)break
  if(review?.work===skill)days.push(card.match_date)
 }
 if(days.length<2)return
 const latest=practices.filter(p=>p.skill.id===skill.id&&p.day<=today&&fitsPractice(p,format))
  .sort((a,b)=>b.time-a.time)[0]
 if(latest?.day===date)return
 const base={skill,format,date}
 const reason='You flagged your '+skill.skill.toLowerCase()+' in '+days.length+' '+format+' matches.'
 const due=latest&&latest.day>date?shiftCalendarDay(latest.day,7):undefined
 if(latest&&due&&today<due){
  const result={day:latest.day,clean:latest.result.clean,attempts:latest.result.attempts}
  return {...base,step:'play' as const,result,revisit:{reason,due,cue:plays[skill.id][format]}}
 }
 const reset=latest&&latest.day>days[1]&&latest.day<date
 const last=latest&&(reset||due)?{day:latest.day,clean:latest.result.clean,attempts:latest.result.attempts}:undefined
 return {...base,step:'practice' as const,revisit:{reason,due,last,
  cue:reset?retryTarget(skill.id,format):practiceTarget(skill.id,format,'work')}}
}

export function practiceReminder(plan:WeeklyMatchPlan|undefined){
 if(!plan||!('revisit' in plan)||!plan.revisit)return
 return plan
}

export function revisitTiming(plan:NonNullable<ReturnType<typeof practiceReminder>>){
 if(plan.step==='play'){
  const due=new Date(plan.revisit.due+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
  return 'No match? Revisit '+due+'.'
 }
 const {last}=plan.revisit
 if(last){
  const date=new Date(last.day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
  return 'Last drill · '+last.clean+'/'+last.attempts+' on '+date
 }
 return 'Practice before your next '+plan.format+' match.'
}

// Dates, rather than week boundaries, determine whether a practice followed
// a match. Reuse the scorecard's rules for ties, format and completed rounds.
export function weeklyMatchPlan(owner:string,recent:readonly ReviewCard[],practices:readonly CountedPractice[],today:string,allowReminder=true){
 const since=shiftCalendarDay(today,-6)
 const cards=progressMatches(recent,today)
 const repeat=allowReminder&&repeatedFocus(owner,cards,practices,today)
 if(repeat)return repeat
 const newest=cards[0]
 if(!newest||newest.match_date<since||newest.match_date===cards[1]?.match_date)return
 for(const match of cards){
  if(match.match_date<since)break
  const review=readReview(owner,match)
  const skill=review?.work
  if(!skill||skill===review.best)continue
  if(!courtStory(match.score,match.outcome)||cards.some(c=>c!==match&&c.match_date===match.match_date))return
  const base={skill,date:match.match_date,format:match.format}
  const follow=practiceFollowUp(owner,cards,practices,match,today).next
  if(!follow){
   if(practices.some(p=>p.skill===skill&&fitsPractice(p,match.format)&&p.day>match.match_date))return
   return {...base,step:'practice' as const}
  }
  const {drill,after,answer}=follow
  const result={day:drill.day,clean:drill.result.clean,attempts:drill.result.attempts}
  if(!after)return {...base,step:'play' as const,result}
  if(cards.find(c=>c.format===match.format)!==after||!courtStory(after.score,after.outcome))return
  if(answer==='Held up')return {...base,step:'held' as const,result,day:after.match_date}
  const rated=readReview(owner,after)
  if(rated?.best||rated?.work)return
  // Keep names, notes and places out of the plan and all sharing paths.
  const {id,match_date,format,outcome,score,calendar_match_id}=after
  return {...base,step:'review' as const,result,card:{id,match_date,format,outcome,score,calendar_match_id}}
 }
}
export type WeeklyMatchPlan=NonNullable<ReturnType<typeof weeklyMatchPlan>>
