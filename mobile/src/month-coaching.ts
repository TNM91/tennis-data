import {drillPlaybook,type DrillVersionId} from '../../lib/level-up/drill-playbooks'
import {shiftCalendarDay} from './calendar-data'
import type {GoalChoice} from './practice-goal'
import {cue} from './tiq-development'
import type {CountedPractice} from './tiq-practice-progress'
import {weeklyCoaching} from './tiq-week-coaching'

// countedPractices returns the player's full sessions, newest first. Both
// reports use one result per day in the same mode and setting.
export function comparablePracticeDays(practices:CountedPractice[],latest:CountedPractice){
 const cutoff=shiftCalendarDay(latest.day,-28)
 const comparable=practices.filter(p=>p.skill.id===latest.skill.id&&p.day<latest.day&&p.day>=cutoff&&
  p.context===latest.context&&p.result.version===latest.result.version&&p.result.attempts===latest.result.attempts)
 const prior=comparable[0]
 return {prior,third:prior&&comparable.find(p=>p.day<prior.day),comparable}
}

export function monthCoaching(latest:CountedPractice,prior:CountedPractice|undefined,third:CountedPractice|undefined,today:string,goal?:GoalChoice){
 const {skill,result}=latest
 const {version,clean,attempts}=result
 const book=drillPlaybook(skill.drill.id)!
 const tip=cue[skill.id]
 const next=(title:string,reason:string,target:string,mode:DrillVersionId=version,plateau=false,retry=false)=>
  ({title,reason,target,version:mode,plateau,retry})
 const {advice}=weeklyCoaching(skill.id,book,prior?[latest,prior]:[latest],today)
 // A pressure reset takes priority over progression or a player's retry.
 if(advice?.kind==='reset')return next('Rebuild control','Under half your reps were clean on both pressure days.',book.easier,'control')
 if(goal==='close'||goal==='retry')return next('Retry your target',
  goal==='close'?'You marked your last try “Close”.':'You marked your last try “Not yet”.',tip,'control',false,true)
 if(!advice||!prior)return next(prior?'Refresh your baseline':'Start a comparison',
  'Repeat this setup on another day within four weeks.',tip)
 if(advice.kind==='advance')return next('Ready for pressure',
  'You hit '+advice.threshold+'/10 or better in two rounds on both days.',tip,'pressure')
 if(advice.kind==='simplify')return next('Simplify the first round','Both scores were below 50%.',book.easier)
 if('needsPartner' in advice)return next(advice.title,'The pressure version needs a partner.',tip)
 if(clean===attempts)return next('Hold your perfect score','Repeat all '+attempts+' clean reps in this setup.',tip)
 const up=clean>prior.result.clean
 const weak='round' in advice?advice:undefined
 // Use three separate, recent practice dates. One tie alone isn't a plateau.
 const totals=[third?.result.clean??0,prior.result.clean,clean]
 const steady=third&&third.day>=shiftCalendarDay(today,-27)&&Math.max(...totals)-Math.min(...totals)<=1
 if(steady){
  const target=weak?'Aim for '+weak.threshold+'/10 in round '+weak.round+'.':'Try for '+(clean+1)+'/'+attempts+' next time.'
  return next('Break the plateau','Three scores within one rep.',target+' '+tip,version,true)
 }
 if(weak)return next(up?'Build on your gain':advice.title,
  'Round '+weak.round+' was below '+weak.threshold+'/10 both days.','Aim for '+weak.threshold+'/10 in round '+weak.round+'. '+tip)
 if(advice.kind==='hold')return next(advice.title,advice.copy,tip)
 return next(up?'Build on your gain':'Add one clean rep','','Aim for '+(clean+1)+'/'+attempts+'. '+tip)
}
