import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {Format} from '../../lib/tiq-performance'
import {shiftCalendarDay} from './calendar-data'
import {readReview,type ReviewCard} from './tiq-match-review'
import {progressMatches,type CountedPractice} from './tiq-practice-progress'

type Skill=typeof tiqSkills[number]
type Answer={skill:Skill;day:string}

// A repeated answer must lead outright and come from more than one match day.
// A busy tournament day shouldn't decide someone's playing style on its own.
export function recurring(answers:Answer[]){
 if(answers.length<3)return
 const counts=tiqSkills.map(skill=>{
  const hits=answers.filter(a=>a.skill===skill)
  return {skill,count:hits.length,days:new Set(hits.map(a=>a.day)).size}
 }).sort((a,b)=>b.count-a.count)
 const [top,second]=counts
 if(top.count>second.count&&top.days>=2&&top.count*3>=answers.length)return top.skill
}

export function tennisDna(owner:string,cards:readonly ReviewCard[],today:string,format:Format){
 const start=shiftCalendarDay(today,-89)
 const sample=progressMatches(cards,today).filter(card=>card.format===format&&card.match_date>=start).slice(0,12)
 const {held,work,reviewed,missing}=reviewAnswers(owner,sample)
 const rows=tiqSkills.map(skill=>({
  skill,held:held.filter(a=>a.skill===skill).length,work:work.filter(a=>a.skill===skill).length
 }))
 const weapon=recurring(held),priority=recurring(work)
 const mixed=!!weapon&&weapon===priority
 const style=mixed?undefined:weapon
 const focus=priority??work[0]?.skill??style??held[0]?.skill
 return {format,start,played:sample.length,reviewed,missing,rows,held:held.length,work:work.length,
  style,priority,mixed,focus}
}

export function reviewAnswers(owner:string,sample:readonly ReviewCard[]){
 const held:Answer[]=[],work:Answer[]=[]
 let reviewed=0,missing:ReviewCard|undefined
 for(const card of sample){
  const review=readReview(owner,card)
  const {best,work:need}=review??{}
  if(!best||!need||best===need)missing??=card
  if(best===need)continue
  reviewed++
  if(best)held.push({skill:best,day:card.match_date})
  if(need)work.push({skill:need,day:card.match_date})
 }
 return {held,work,reviewed,missing}
}
export type TennisDna=ReturnType<typeof tennisDna>

// Drills inform the practice suggestion, never the match profile.
export function dnaDrill(profile:TennisDna,skill:TiqSkillId,practices:readonly CountedPractice[]){
 return practices.find(p=>p.skill.id===skill&&p.day>=profile.start&&
  (p.context==='alone'||p.context==='partner'||p.context===profile.format))
}
