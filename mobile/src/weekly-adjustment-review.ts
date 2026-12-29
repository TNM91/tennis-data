import {shiftCalendarDay} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import {reviewFingerprint,type ReviewCard} from './tiq-match-review'
import {recapResult,type ScorecardPracticeCheck} from './tiq-practice-impact'
import {countedPractices,fitsPractice,type CountedPractice} from './tiq-practice-progress'

type Review=ScorecardPracticeCheck['after']
type Setup={id:string;version:string;context:string;adjustedFrom?:string}
const storageKey=(owner:string)=>'tiq:practice-adjustments:v1:'+owner
export const adjustmentSource=(card:ReviewCard,skill:string,state:Review['state'])=>
 JSON.stringify([card.id,reviewFingerprint(card),skill,state])

function savedLinks(owner:string){
 const links=new Map<string,string>()
 try{
  const pairs=JSON.parse(localStorage.getItem(storageKey(owner))??'[]')
  if(Array.isArray(pairs))for(const pair of pairs.slice(-80)){
   if(Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string'))links.set(pair[0],pair[1])
  }
 }catch{/* Device storage is optional. */}
 return links
}

// Only the confirmed save path calls this. The private reference never becomes
// a training note, a coach check-in, or a field in the weekly share card.
export function rememberAdjustment(owner:string,row:TrainingSession,setup:Setup,now=new Date()){
 if(!setup.adjustedFrom||row.cardId!==setup.id||row.context!==setup.context)return
 const [practice]=countedPractices(owner,[row],now)
 if(practice?.result.version!==setup.version)return
 const links=savedLinks(owner)
 links.set(row.id,setup.adjustedFrom)
 try{localStorage.setItem(storageKey(owner),JSON.stringify([...links].slice(-80)))}catch{/* A confirmed save still succeeds. */}
}

type Origin={card:ReviewCard;review:Review}
export function adjustmentReviews(owner:string,practices:CountedPractice[],matches:ReviewCard[],today:string,cutoff:string){
 const links=savedLinks(owner)
 const origins=new Map<string,Origin>()
 const pending:{format:ReviewCard['format'];skill:string;day:string}[]=[]
 if(!links.size)return {origins,pending}
 for(const p of practices){
  const source=links.get(p.sessionId)
  if(!source)continue
  for(const format of ['singles','doubles'] as const){
   if(!fitsPractice(p,format))continue
   if(practices.some(other=>other!==p&&other.time===p.time&&other.skill.id===p.skill.id&&fitsPractice(other,format)))continue
   // The source can be on the practice day because the player opened the
   // drill from that scorecard. A second match that day makes order unclear.
   const card=matches.find(m=>m.format===format&&m.match_date<=p.day)
   if(!card||card.match_date<=cutoff||card.match_date<shiftCalendarDay(p.day,-28))continue
   if(matches.some(m=>m!==card&&m.format===format&&m.match_date===card.match_date))continue
   const review=recapResult(owner,card,p.skill)
   if(!review||review.state==='To review'||review.state==='Other skills'||
     source!==adjustmentSource(card,p.skill.id,review.state))continue
   origins.set(p.sessionId,{card,review})
   if(today<=shiftCalendarDay(p.day,28)&&!matches.some(m=>m.format===format&&m.match_date>p.day)&&
    !practices.some(other=>other.skill.id===p.skill.id&&other.time>=p.time&&other!==p&&fitsPractice(other,format))){
    pending.push({format,skill:p.skill.skill,day:p.day})
   }
   break
  }
 }
 return {origins,pending}
}
