import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {drillPlaybook} from '../../lib/level-up/drill-playbooks'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {drillHistoryKey,practiceRetryTarget,weeklyPracticePick} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {comparablePracticeDays,monthCoaching} from './month-coaching'
import {practiceGoals} from './practice-goal'
import {pressurePrefix} from './tiq-development'
import {countedPractices,type CountedPractice} from './tiq-practice-progress'

type Variation={id:string;title:string;setup:string;cue:string}
type DailyDrill={
 id:string;title:string;pressure:boolean;cue:string;reason:string;evidence:string;context:string
 trend:{totals:number[];attempts:number;mode:string;goal:string}|null
 mode?:string;variation?:Variation
}

// Offer a different pattern only after repeated, comparable practice.
// A solo player should never need a hitting partner to accept the switch.
const alternatives:Partial<Record<TiqSkillId,string>>={
 serve:'serve-target-ladder',return:'return-step-in-game',rally:'basket-forehand-crosscourt',
 movement:'return-1-conditioning',net:'volley-punch-target',points:'defense-neutral-attack-rally'
}
function changeOfPattern(latest:CountedPractice,history:TrainingSession[],now:Date):Variation|undefined{
 const id=alternatives[latest.skill.id]
 const card=LEVEL_UP_CARDS.find(c=>c.id===id)
 const book=card?.playbook
 if(!card||!book||latest.context==='alone'&&book.players>1)return
 // Once tried, let the player log another full session on the original
 // drill before suggesting this variation again.
 if(history.some(s=>drillHistoryKey(s)===card.id&&Date.parse(s.completedAt)>=latest.time&&Date.parse(s.completedAt)<=now.getTime()))return
 return {id:card.id,title:card.title,cue:book.versions[0].focus,
  setup:book.players===1?'Solo court':'With a partner'}
}

// Build a private open-day suggestion. A match plan or assigned practice
// still takes priority in My Lab. Session notes never enter the explanation.
export function dailyProgression(owner:string,history:TrainingSession[],now:Date,practices=countedPractices(owner,history,now)):DailyDrill|null{
 const today=localCalendarDate(now),since=shiftCalendarDay(today,-27)
 const rows=history.filter(r=>r.playerUserId===owner&&Date.parse(r.completedAt)<=now.getTime())
 const pick=weeklyPracticePick(owner,rows,now)
 const goals=practiceGoals(owner)
 const seen=new Set<string>()
 const candidates=practices.filter(p=>{
  const id=p.skill.drill.id
  if(p.day<since||seen.has(id))return false
  seen.add(id)
  // A newer unscored attempt can't certify an older session for promotion.
  return !rows.some(r=>drillHistoryKey(r)===id&&Date.parse(r.completedAt)>p.time)
 })
 const retry=candidates.find(p=>['retry','close'].includes(goals.get(p.sessionId)??''))
 const rated=pick&&tiqSkills.some(s=>s.drill.id===pick.id)
 if(pick&&!rated&&(!retry||pick.priority===0)){
  const card=LEVEL_UP_CARDS.find(c=>c.id===pick.id)
  if(card)return {id:card.id,title:card.title,pressure:pick.version==='pressure',cue:pick.target,
   reason:pick.reason,evidence:pick.recentEvidence,trend:pick.trend,context:pick.context}
 }
 const latest=retry??candidates.find(p=>p.skill.drill.id===pick?.id)??candidates[0]
 if(!latest)return null
 const {skill,result,sessionId}=latest
 const {attempts,clean}=result
 const book=drillPlaybook(skill.drill.id)!
 const {prior,third}=comparablePracticeDays(practices.filter(p=>p.day>=since),latest)
 const next=monthCoaching(latest,prior,third,today,goals.get(sessionId))
 const pressure=next.version==='pressure'
 const original=next.retry&&rows.find(row=>row.id===sessionId)
 const target=original&&practiceRetryTarget(original)?.target
 const cue=target?target.replace(pressurePrefix,'').trim()||next.target:
  pressure&&result.version==='control'?book.versions[1].focus:next.target
 const mode=book.versions[pressure?1:0].label
 const label=result.label+' · '+trainingContextLabel(latest.context)
 const context=next.reason||'Repeat this drill in the same setting and aim for one more clean rep.'
 const variation=next.plateau?changeOfPattern(latest,rows,now):undefined
 const scores=[third,prior,latest].filter((p):p is CountedPractice=>!!p)
 return {id:skill.drill.id,title:skill.drill.title,reason:next.title,cue,pressure,mode,context,variation,
  evidence:(prior?prior.result.clean+'/'+attempts+' → ':'')+clean+'/'+attempts,
  trend:prior?{totals:scores.map(p=>p.result.clean),attempts,mode:label,goal:context}:null}
}
