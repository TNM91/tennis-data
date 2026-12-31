import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {TiqAnswers} from '../../lib/tiq-self-assessment'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {readTakeaway} from './daily-focus'
import {drillHistoryKey,practiceRetryTarget,weeklyPracticePick} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {comparablePracticeDays,monthCoaching} from './month-coaching'
import {matchPatterns,weeklyDrill} from './player-performance'
import {practiceGoals} from './practice-goal'
import {pressurePrefix} from './tiq-development'
import type {ReviewCard} from './tiq-match-review'
import {countedPractices} from './tiq-practice-progress'
import {practiceTarget,retryTarget} from './match-tactics'
import {weekPracticeImpact} from './week-practice-impact'
import {practiceReminder,weeklyMatchPlan} from './weekly-match-focus'
import type {drillWeek} from './weekly-drill-goal'

export type WeekSuggestion={id:string;reason:string;target:string;context:string;completed:number;
 version:'pressure'|'control';action:string;setting?:string;evidence?:string;weekEvidence?:string}

const plainCue=(value:string)=>value.startsWith(pressurePrefix)?value.slice(pressurePrefix.length).trim():value

// Only carry the drill cue into Calendar. Match history, self-ratings and
// explanations stay in My Week. The existing marker opens the right mode.
export function weekCalendarTarget(pick:Pick<WeekSuggestion,'version'|'target'>){
 return (pick.version==='pressure'?pressurePrefix:'')+pick.target
}

export function adaptiveWeek(owner:string,history:TrainingSession[],now:Date,week:Pick<ReturnType<typeof drillWeek>,'start'|'sessions'>,
 matches:readonly ReviewCard[],partial:boolean,answers?:TiqAnswers,cutoff?:string,trainingCutoff=''){
 const today=localCalendarDate(now),since=shiftCalendarDay(today,-27)
 const {sessions,start}=week
 const previousStart=shiftCalendarDay(start,-7)
 const completed=(id:string)=>sessions.filter(row=>row.playerUserId===owner&&drillHistoryKey(row)===id).length
 const goals=practiceGoals(owner)
 const practices=countedPractices(owner,history,now)
 const trained=new Map<string,WeekSuggestion>()
 const retries=new Set<string>()
 for(const latest of practices){
  const {skill,result,sessionId,day}=latest
  const id=skill.drill.id
  if(day<since||trained.has(id))continue
  const {prior,third,comparable}=comparablePracticeDays(practices,latest)
  // Difficulty uses the two latest days. Week-to-week starts at the last
  // comparable session of the previous calendar week, if there was one.
  const lastWeek=day>=start?comparable.find(p=>p.day<start&&p.day>=previousStart):undefined
  const total=result.clean+'/'+result.attempts
  const compare=(row:typeof latest)=>row.result.clean+'/'+row.result.attempts+' → '+total
  const goal=goals.get(sessionId)
  const advice=monthCoaching(latest,prior,third,today,goal)
  const {retry}=advice
  const row=retry&&history.find(s=>s.playerUserId===owner&&s.id===sessionId)
  const original=row&&practiceRetryTarget(row)?.target
  const target=(original&&plainCue(original))||advice.target
  if(retry)retries.add(id)
  trained.set(id,{id,reason:advice.title,context:advice.reason,version:advice.version,setting:latest.context,
   completed:completed(id),target,evidence:prior?compare(prior):total,weekEvidence:lastWeek&&compare(lastWeek),
   action:retry?'Retry drill':advice.version===result.version?'Repeat drill':advice.version==='pressure'?'Add pressure':'Build control'})
 }
 // Preserve scorecard drills outside the six rated skills.
 const priorPick=weeklyPracticePick(owner,history,now)
 if(priorPick&&!tiqSkills.some(s=>s.drill.id===priorPick.id)){
  const {id,reason,target,context,action,evidence}=priorPick
  trained.set(id,{id,reason,target:plainCue(target)||target,context,action,evidence,completed:completed(id),
   version:priorPick.version==='pressure'?'pressure':'control'})
  if(priorPick.priority===0)retries.add(id)
 }

 // The log puts the current team result ahead of its private copy.
 const seen=new Set<string>()
 const recent=matches.filter(match=>{
  const key=match.calendar_match_id||match.id
  if(seen.has(key))return false
  seen.add(key)
  return match.match_date>=since&&match.match_date<=today
 }).sort((a,b)=>b.match_date.localeCompare(a.match_date))
 const form=matchPatterns(recent)
 const suggestion=partial?null:form.suggestion
 const choices=new Map<string,WeekSuggestion>()
 const add=(pick:WeekSuggestion|undefined)=>{if(pick&&!choices.has(pick.id))choices.set(pick.id,pick)}
 const basic=(id:string,reason:string,target:string,context=''):WeekSuggestion=>({
  id,reason,target,context,completed:completed(id),version:'control',action:completed(id)?'Repeat drill':'Open drill'
 })
 // A saved warm-up still takes precedence over a suggested drill. Avoid
 // inferring progress when the loaded page may omit a match in this window.
 const focusStart=shiftCalendarDay(today,-6)
 const complete=!partial||!!cutoff&&cutoff<focusStart
 let matchPlan=complete?weeklyMatchPlan(owner,recent,practices,today,!partial):undefined
 for(const match of recent){
  if(match.match_date<focusStart)break
  const saved=weeklyDrill(readTakeaway(owner,match.id),match.format,null,undefined,sessions)
  if(saved&&match.match_date>=start){
   add(basic(saved.id,saved.reason,saved.target))
   if(matchPlan?.step==='practice'&&matchPlan.skill.drill.id!==saved.id)matchPlan=undefined
   break
  }
  if(matchPlan?.step==='practice'&&match.match_date===matchPlan.date)break
 }
 const reminder=practiceReminder(matchPlan)
 const impact=partial||choices.size?undefined:weekPracticeImpact(owner,matchPlan,recent,practices,today,trainingCutoff)
 if(matchPlan?.step==='practice'){
  const {skill,format}=matchPlan
  const id=skill.drill.id
  const reason='Match review · '+skill.skill
  const target=practiceTarget(skill.id,format,'work')
  const pick=trained.get(id)??basic(id,reason,target)
  // A match-day setback calls for a control round, even when practice
  // totals alone would normally advance the player to pressure.
  if(impact?.verdict==='Needs work'&&pick.action!=='Retry drill'){
   add({...basic(id,reason,impact.detail??retryTarget(skill.id,format)),setting:impact.practice.context,action:'Build control'})
  }else if(reminder?.step==='practice'&&pick.action!=='Retry drill'){
   add({...basic(id,reason,reminder.revisit.cue),context:reminder.revisit.reason,
    setting:pick.setting==='singles'||pick.setting==='doubles'?format:pick.setting})
  }else add({...pick,target:pick.action==='Retry drill'?pick.target:target,reason,context:'You picked this skill to work on.'})
 }
 const savedPick=choices.size>0
 if(suggestion){
  const match=weeklyDrill(null,undefined,suggestion,undefined,sessions)!
  const pick=trained.get(match.id)??basic(match.id,'',match.target)
  add({...pick,reason:match.reason,context:match.context})
 }
 for(const id of retries)add(trained.get(id))
 if(priorPick)add(trained.get(priorPick.id))
 const lowerSkills=answers?[...tiqSkills].sort((a,b)=>answers[a.id]-answers[b.id]||
  completed(a.drill.id)-completed(b.drill.id)):[]
 const focus=lowerSkills[0]
 const assessed=(skill:typeof tiqSkills[number])=>basic(skill.drill.id,'Self-rated TiQ · '+skill.skill,skill.target)
 if(focus)add(trained.get(focus.drill.id)??assessed(focus))
 for(const pick of trained.values())add(pick)
 // Give a fresh drill a chance to show up in play before suggesting it
 // again. The player can still choose it explicitly in the rotation.
 if(!savedPick&&reminder?.step==='play')choices.delete(reminder.skill.drill.id)
 // Let a strength rest for this pick. Keep it available for swaps and
 // preserve any retry the player deliberately requested.
 const held=impact?.verdict==='Held up'?matchPlan?.skill.drill.id:undefined
 const keep=held&&!retries.has(held)?choices.get(held):undefined
 if(keep)choices.delete(keep.id)
 let next=choices.values().next().value
 // Fill remaining open days with a varied rotation, giving less practiced
 // skills the first chance once the player's priorities have been covered.
 const rotation=lowerSkills.length?lowerSkills:[...tiqSkills]
 rotation.sort((a,b)=>completed(a.drill.id)-completed(b.drill.id))
 for(const skill of rotation){
  if(keep?.id===skill.drill.id)continue
  add(answers?assessed(skill):basic(skill.drill.id,'Skill rotation · '+skill.skill,skill.target))
 }
 if(keep){
  if(!next)next=choices.values().next().value
  add(keep)
 }
 return {next,suggestions:[...choices.values()],form,suggestion,recent,matchPlan,impact}
}
