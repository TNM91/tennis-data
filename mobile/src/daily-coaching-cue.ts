import {drillPlaybook} from '../../lib/level-up/drill-playbooks'
import {cue} from './tiq-development'
import {plays} from './match-tactics'
import {shiftCalendarDay} from './calendar-data'
import {checkpoint} from './match-practice-proof'
import {comparablePracticeDays} from './month-coaching'
import type {PlayerProfile} from './player-intelligence'
import {progressMatches,type CountedPractice} from './tiq-practice-progress'
import {readReview,type ReviewCard} from './tiq-match-review'

type DailyCue={
 title:string
 tip:string
 check?:{card:ReviewCard;sessionId:string}
}

// The profile has already selected a skill and matched the drill to its
// first later result. Never treat a win or a practice score as a verdict.
export function dailyCoachingCue(owner:string,profile:PlayerProfile,cards:readonly ReviewCard[],
 practices:CountedPractice[],today:string,cutoff=''):DailyCue|undefined{
 const {skill,format,proof,saved}=profile
 if(!skill||saved)return
 const [last,prior]=progressMatches(cards,today).filter(c=>c.format===format)
 if(!last||last.match_date===prior?.match_date||last.match_date<=cutoff)return
 const start=shiftCalendarDay(today,-6)
 if(proof&&proof.practice.day>last.match_date&&proof.practice.day>=start){
  const latest=proof.practice
  const {clean,attempts}=latest.result
  const previous=comparablePracticeDays(practices,latest).prior
  const before=previous?.result.clean
  const metric=drillPlaybook(skill.drill.id)?.countLabel??'Clean reps'
  const delta=before===undefined?0:clean-before
  const title=delta>1?delta+' more '+metric.toLowerCase()+' in practice':
   delta===1?'One more clean rep in practice':
   metric+' · '+clean+'/'+attempts+(before===clean?' both days':delta<0?' after '+before+'/'+attempts:' in practice')
  return {title,tip:delta<0?cue[skill.id]:checkpoint({practice:{skill},format})}
 }
 if(last.match_date<start)return
 // An unanswered check must refer to the exact session and scorecard.
 // A newer correction, a partial history or another match can invalidate it.
 if(proof?.reviewCard===last&&proof.practice.day>cutoff){
  const {practice}=proof
  return {title:'How did your '+skill.skill.toLowerCase()+' hold up?',
   tip:practice.skill.drill.title+' · '+practice.result.clean+'/'+practice.result.attempts,
   check:{card:last,sessionId:practice.sessionId}}
 }
 const review=readReview(owner,last)
 const best=review?.best===skill
 const work=review?.work===skill
 if(best===work)return
 const improved=best&&!cutoff&&proof?.day===last.match_date&&proof.prior==='Needs work'
 const title=improved?'From “Needs work” to “Held up”':best?
  'A strength in your last match':'Your focus from the last match'
 const play=plays[skill.id]
 return {title,tip:best?(format==='doubles'?play.pair:play.next):cue[skill.id]}
}
