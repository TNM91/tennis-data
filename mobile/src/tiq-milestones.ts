import {shiftCalendarDay} from './calendar-data'
import {milestoneKey as key} from './tiq-progress-keys'
import {evolution} from './tiq-evolution'
import {practiceFollowUp,progressMatches,type CountedPractice} from './tiq-practice-progress'
import type {ReviewCard} from './tiq-match-review'

export const milestoneAwards=[
 {id:'consistency',title:'Three on court',detail:'Finish counted drills on three days within seven days.'},
 {id:'improvement',title:'Raise the bar',detail:'Beat your last full drill score on another day in the same setting and mode.'},
 {id:'performance',title:'Match tested',detail:'Practice a skill marked Needs work, then mark it Held up in your next match in that format.'},
 {id:'record',title:'Finding form',detail:'Name a strength at least twice on different days and more often than in the earlier review group.'}
] as const
export const clearTiqMilestones=(owner:string)=>localStorage.removeItem(key(owner))

export function milestones(owner:string,cards:readonly ReviewCard[],today:string,practices:readonly CountedPractice[]){
 const rows=practices.filter(p=>p.day<=today)
 const days=[...new Set(rows.map(p=>p.day))].sort()
 const steady=days.some((d,i)=>i>=2&&days[i-2]>=shiftCalendarDay(d,-6))
 const better=rows.some((p,i)=>{
  const previous=rows.slice(i+1).find(q=>q.skill.id===p.skill.id&&q.context===p.context&&q.result.version===p.result.version)
  return previous&&previous.day<p.day&&previous.result.attempts===p.result.attempts&&previous.result.clean<p.result.clean
 })
 const matches=progressMatches(cards,today)
 const carried=rows.length>0&&matches.slice(0,12).some(m=>practiceFollowUp(owner,matches,rows,m,today).previous?.answer==='Held up')
 const forming=(['singles','doubles'] as const).some(format=>evolution(owner,matches,today,format)?.changes.some(c=>
  c.column==='held'&&c.difference>0&&c.recent.hits>=2&&c.recent.days>=2))
 const earned={consistency:steady,improvement:better,performance:carried,record:forming}
 let saved=''
 try{saved=localStorage.getItem(key(owner))??''}catch{/* Use current evidence. */}
 const kept=saved.split(',')
 const awards=milestoneAwards.map(m=>({...m,earned:earned[m.id]||kept.includes(m.id)}))
 const unlocked=awards.filter(m=>m.earned).map(m=>m.id).join(',')
 try{if(owner&&unlocked&&saved!==unlocked)localStorage.setItem(key(owner),unlocked)}catch{/* Current visit only. */}
 return awards
}
