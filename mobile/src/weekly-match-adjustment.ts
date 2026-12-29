import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {Format} from '../../lib/tiq-performance'
import type {LevelUpCard} from '../../lib/level-up/level-up-types'
import {drillDifficulty} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {trainingContexts} from './level-up-model'
import {practiceGoals} from './practice-goal'
import type {ScorecardPracticeCheck} from './tiq-practice-impact'
import {fitsPractice,type CountedPractice} from './tiq-practice-progress'

function matchCue(skill:TiqSkillId,format:Format,pressure:boolean){
 const cues:Record<TiqSkillId,string>={
  serve:pressure?'Call the zone at 30–40. Keep the same toss and finish.':
   'Pick the T or wide half before each second serve. Repeat your bounce routine.',
  return:(format==='doubles'?'Aim deep crosscourt. ':'Aim deep through the middle. ')+
   (pressure?'Keep that lane as serve pace changes.':'Split on contact and recover after each return.'),
  rally:pressure?'Change wings on each rebound. Find the same window before speeding up.':
   'Reset your feet after each bounce. Keep the same window on both wings.',
  movement:pressure?'Wait for the direction cue. Take one balanced step, then recover.':
   'Time your split to contact. Return to the line before each rep.',
  net:pressure?'Read the feed before turning. Block the first volley deep through the middle.':
   'Split as the feeder hits. Meet the volley out front with a short punch.',
  points:pressure?'Call your first ball before each break point. Count plans followed, even on lost points.':
   'Reset to 30–30. Say your opening plan in five words before each point.'
 }
 return cues[skill]
}

const simplify:Record<TiqSkillId,string>={
 serve:'Call just one half of the box. Take a full breath before each second serve.',
 return:'Ask for steady second serves. Shorten the backswing and send the ball past the service line.',
 rally:'Slow the rebound down. Find the same wall window five times on each side.',
 movement:'Rehearse the split without a direction cue. Land in balance before moving.',
 net:'Ask for predictable feeds. Keep the racket in front and block to the middle.',
 points:'Start at 30–30. Pick one safe opening shot and count each time you stick to it.'
}

// Only explicit skill reviews guide the next drill. A match result alone
// never changes difficulty, a saved plan or a coach assignment.
export function matchAdjustment(owner:string,history:TrainingSession[],practices:CountedPractice[],
 practice:CountedPractice,card:LevelUpCard,format:Format,day:string,feedback?:ScorecardPracticeCheck['after']['state']){
 if(feedback==='To review'||feedback==='Other skills')return
 const {context,skill,result,sessionId,time}=practice
 if(!card.playbook||!trainingContexts(card).some(c=>c===context))return
 // Older solo adaptations can have counts even for two-player playbooks.
 if(context==='alone'&&card.playbook.players>1)return
 if(practices.some(p=>p.skill.id===skill.id&&fitsPractice(p,format)&&p.time>=time&&p.sessionId!==sessionId))return
 const current=history.find(r=>r.id===sessionId&&r.playerUserId===owner&&Date.parse(r.completedAt)===time)
 if(!current)return
 const step=drillDifficulty(card,result,current,history)
 if(!step)return
 const goal=practiceGoals(owner).get(sessionId)
 const threshold=skill.id==='rally'||skill.id==='movement'?8:7
 const ready=result.counts.filter(n=>n!==null&&n>=threshold).length>=2
 const pressure=feedback!=='Needs work'&&step.pressure&&(result.version==='pressure'||(!feedback&&ready))&&goal!=='retry'&&goal!=='close'&&
  !(context==='alone'&&card.playbook.versions.some(v=>v.id==='pressure'&&v.requiresPartner))
 const version=pressure?'pressure':'control'
 const mode=feedback==='Needs work'?'Simplify the drill':
  feedback&&result.version==='pressure'&&!pressure?'Reset to control':
  feedback==='Held up'?'Keep the pattern':feedback==='Mixed'?'Repeat the setup':
  pressure?(step.advance?'Add pressure':'Hold under pressure'):
  result.version==='pressure'?'Reset to control':'Build control'
 const weak=step.form?.weak??-1
 let target=`Aim for ${threshold}/10 in two rounds.`
 if(result.version===version){
  if(weak>=0)target=`Aim for ${threshold}/10 in round ${weak+1}.`
  else if(feedback==='Held up'&&ready)target=`Match your ${result.clean}/${result.attempts} with the same setup.`
 }
 const cue=(feedback==='Needs work'?simplify[skill.id]:matchCue(skill.id,format,pressure))+' '+target
 return {key:`week-pick-rank-adjust-${format}-${day}-${skill.id}`,cardId:card.id,context,version,mode,cue}
}
