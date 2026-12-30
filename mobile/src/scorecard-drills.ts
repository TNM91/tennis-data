import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {drillDifficulty,drillHistoryKey,readDrillEvidence} from './drill-progress'
import {html} from './html'
import type {TrainingSession} from './level-up-data'
import {medalHtml,readPracticeAwards,type MedalTarget} from './practice-awards'
import type {GameFormat} from './tiq-match-focus'

export type ScorecardDrill={
 pressure:boolean
 mode:string
 latest?:{score:string;label:string;prior?:string}
 medalTarget?:MedalTarget
}
export type DrillLookup=(id:string,format:GameFormat)=>ScorecardDrill|undefined

// Keep counts, difficulty and the next trophy goal in My Lab's short-lived
// cache. Don't retain practice notes or attach the evidence to a calendar item.
export function scorecardDrills(owner:string,history:TrainingSession[],now:Date,window?:{ids:string[];since:number}){
 const seen=new Set<string>()
 const rows=history.filter(row=>{
  if(row.playerUserId!==owner||!(Date.parse(row.completedAt)<=now.getTime())||seen.has(row.id))return false
  seen.add(row.id)
  return true
 }).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
 const {medals,pressure:days}=readPracticeAwards(owner,rows,now)
 const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000
 const goals=new Map<string,ScorecardDrill>()
 for(const id of window?.ids??tiqSkills.map(s=>s.drill.id)){
  const card=LEVEL_UP_CARDS.find(c=>c.id===id)
  if(!card?.playbook)continue
  const counted=rows.flatMap(row=>{
   // A shorter score comparison must not reset the player's medal history.
   if(drillHistoryKey(row)!==card.id||window&&Date.parse(row.completedAt)<window.since)return []
   const result=readDrillEvidence(card,row)
   return result&&result.recorded===result.rounds?[{row,result}]:[]
  })
  for(const format of ['singles','doubles'] as const){
   const latest=counted.find(({row})=>['alone','partner',format].includes(row.context))
   const step=latest&&drillDifficulty(card,latest.result,latest.row,rows)
   const pressure=step?.pressure??false
   const mode=card.playbook.versions.find(v=>v.id===(pressure?'pressure':'control'))
   if(!mode)continue
   const goal:ScorecardDrill={pressure,mode:mode.label}
   if(latest){
    const {row,result}=latest
    const prior=counted.find(p=>Date.parse(p.row.completedAt)<Date.parse(row.completedAt)&&p.row.context===row.context&&
     p.result.version===result.version&&p.result.attempts===result.attempts)
    goal.latest={score:result.clean+'/'+result.attempts,label:result.label+' · '+trainingContextLabel(row.context),
     prior:prior?prior.result.clean+'/'+prior.result.attempts:undefined}
   }
   // Pinpoint is available in either mode. Pressure Proof requires pressure
   // rounds on separate days of this same drill, never a combined day total.
   const medal=(pressure&&medals.find(m=>m.id==='pressure'&&m.next))||medals.find(m=>m.id==='precision'&&m.next)
   if(medal&&mode.rounds>=2&&mode.reps===10){
    const dates=days.get(card.id)
    const progress=`${dates?.size??0} of ${medal.goal} days${dates?.has(today)?' · Today counted':''}`
    const cue=medal.id==='pressure'?`${progress}. Hit 7/10 or better in two rounds on each day.`:medal.detail
    goal.medalTarget={medal,cardId:card.id,title:card.title,pressure,cue}
   }
   goals.set(format+'/'+card.id,goal)
  }
 }
 return goals
}

export function drillGoalHtml(goal:ScorecardDrill|undefined){
 if(!goal)return ''
 const {latest,medalTarget,mode}=goal
 const progress=latest?`<div class="recap-drill-scores">
  <span>${html(latest.label)}</span>
  ${latest.prior?`<span>Prior <strong>${latest.prior}</strong></span>`:''}
  <span>Last <strong>${latest.score}</strong></span>
 </div>`:''
 const target=medalTarget?`<div class="recap-drill-medal">
  ${medalHtml({id:medalTarget.medal.id,tier:medalTarget.medal.next})}
  <div><span>Next · ${html(mode)}</span><strong>${html(medalTarget.medal.next+' '+medalTarget.medal.name)}</strong></div>
  <span>${html(medalTarget.cue)}</span>
 </div>`:latest?`<span>Next session · ${html(mode)}</span>`:''
 return progress+target
}
