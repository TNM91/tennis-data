import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {shiftCalendarDay} from './calendar-data'
import {plays} from './match-tactics'
import {progressMatches} from './tiq-practice-progress'
import {readReview,scorecardRecommendation,type ReviewCard} from './tiq-match-review'
import type {GameFormat} from './tiq-match-focus'

// Keep the first point identical to the scorecard prompt. Only a completed
// practice can supply a replay. The other two cues can use a recent review.
export function matchPriorities(owner:string,cards:readonly ReviewCard[],today:string,format:GameFormat,
 focus:TiqSkillId,replay?:{label:string;court:string}){
 const start=shiftCalendarDay(today,-6)
 const matches=progressMatches(cards,today).filter(m=>m.format===format&&m.match_date>=start)
 const [last,other]=matches
 const review=last&&last.match_date!==other?.match_date?readReview(owner,last):undefined
 const strength=review?.best
 // A single strong day shouldn't displace the follow-up to the opening shot.
 // Require the same strength on a second, unambiguous day this week.
 const useStrength=strength&&strength!==review?.work&&strength.id!==focus&&matches.some((m,i)=>{
  if(!i||matches[i-1].match_date===m.match_date||matches[i+1]?.match_date===m.match_date)return false
  const prior=readReview(owner,m)
  return prior?.best===strength&&prior.work!==strength
 })?strength:undefined
 const play=plays[focus],pair=format==='doubles'
 const first={label:replay?'First game · '+replay.label:'First game',cue:replay?.court??play[format]}
 const next=useStrength?{
  label:(pair?'With your partner':'Held up')+' · '+useStrength.skill,
  cue:plays[useStrength.id][format]
 }:pair?{label:'With your partner',cue:play.pair}:{label:'Next ball',cue:play.next}
 const reset=review?.pressure==='Rushed'?{
  label:'Under pressure · Slow down',
  cue:pair?'At 30–30, take a breath together. Call the target and who covers the middle.':
   'At 30–30, step back and exhale. Pick one big target before the next point.'
 }:{label:'Under pressure',cue:play.reset}
 // A fresh detail can guide the warm-up immediately, even before a full
 // session gives us evidence to carry it into the first point.
 const debrief=!replay&&review?.detail?scorecardRecommendation(owner,last,[last],review):undefined
 const warm=debrief?.next?.id===focus?debrief.debrief?.selected?.court:undefined
 return {priorities:[first,next,reset] as const,warm:warm??play.warm}
}
