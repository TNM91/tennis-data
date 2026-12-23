import {combinedRoster} from './school-roster.mjs'
import {changeGoal,goalFor,playerInsights,targets} from './player-insights.mjs'

// One structured conversation per fictional player and season. Nothing leaves the demo.
const plans=new Map()
const key=(d,id)=>JSON.stringify([d.school,d.season,id])
const staff=(d,id)=>d.me.role==='coach'&&d.supervised&&combinedRoster(d).some(p=>p.id===id)
const self=(d,id)=>d.me.role==='athlete'&&d.supervised&&d.me.id===id
export const conferenceTargets=d=>targets.filter(([,station])=>d.drills?.some(r=>r.id===station))
export const checkIns=d=>d.events.filter(e=>e.kind==='Practice'&&!e.started&&!e.closed&&!e.cancelled)
 .sort((a,b)=>a.starts.localeCompare(b.starts))
export function conferenceFor(d,id){
 if(!staff(d,id)&&!self(d,id))return null
 return plans.get(key(d,id))??null
}
export function checkInChanged(d,plan){
 if(!plan?.practice)return false
 const event=d.events.find(e=>e.id===plan.practice)
 return !event||event.cancelled||event.starts!==plan.starts
}
export function conferenceState(d,id){
 const plan=conferenceFor(d,id)
 if(!plan)return 'new'
 if(plan.link?.stage==='reviewed')return 'reviewed'
 if(plan.stage!=='agreed')return checkInChanged(d,plan)?'reschedule':plan.stage
 const goal=goalFor(d,id)
 if(goal&&plan.link===goal)return goal.stage
 return 'agreed'
}
export function assignmentAction(goal,station){
 if(goal?.station===station&&goal.stage!=='reviewed')return 'use'
 if(goal&&(goal.stage!=='reviewed'||goal.match))return 'review'
 return 'assign'
}
export function updateConference(d,id,expected,action,station,practice){
 if(!staff(d,id)&&!self(d,id))return false
 const old=conferenceFor(d,id)
 if(expected!==old)return false
 const set=next=>{plans.set(key(d,id),Object.freeze(next));return true}
 const valid=conferenceTargets(d).some(([,s])=>s===station)
 if(action==='propose'||action==='reschedule'){
  if(!staff(d,id))return false
  const date=checkIns(d).find(e=>e.id===practice)
  if(practice!=='season'&&!date)return false
  if(action==='reschedule'){
   if(old?.stage!=='agreed'||!checkInChanged(d,old))return false
   return set({...old,practice:date?.id,starts:date?.starts})
  }
  if(old?.stage==='agreed'||!valid)return false
  return set({stage:'proposed',station,practice:date?.id,starts:date?.starts})
 }
 if(!old)return false
 if(action==='withdraw'&&staff(d,id)&&old.stage!=='agreed')return plans.delete(key(d,id))
 const goal=goalFor(d,id)
 if(action==='assign'){
  if(!staff(d,id)||conferenceState(d,id)!=='agreed')return false
  // Never discard another live assignment or clear a court follow-up from this screen.
  const step=assignmentAction(goal,old.station)
  if(step==='review'||step==='assign'&&!changeGoal(d,id,old.station))return false
  return set({...old,link:goalFor(d,id)})
 }
 if(!self(d,id)||old.stage!=='proposed'||checkInChanged(d,old))return false
 if(action==='request'&&valid&&station!==old.station)return set({...old,stage:'requested',request:station})
 if(action!=='agree')return false
 const link=goal?.station===old.station&&goal.stage!=='reviewed'?goal:null
 return set({...old,stage:'agreed',link})
}

export function conferenceSummary(d,id,sessions){
 if(!staff(d,id)&&!self(d,id))return null
 const {trends,drill,current,progress,feedback}=playerInsights(d,id,sessions)
 const strength=trends.find(t=>t.direction==='Improved')??trends.find(t=>t.now>=2&&t.direction!=='Needs attention')
 const focus=trends.find(t=>t.direction==='Needs attention')??trends.find(t=>t.now<2)
 const choices=conferenceTargets(d)
 const target=choices.find(([skill,station])=>focus&&(skill===focus.title||
  d.drills.find(r=>r.id===station)?.title===focus.title))
 const suggested=(current?.stage!=='reviewed'&&current?.station)||target?.[1]||drill?.id
 const evidence=t=>t.title+' · '+t.values.map(v=>t.levels[v]).join(' → ')
 return {
  strength:strength?evidence(strength):current?.match?.strength,
  focus:progress?progress.label+' · '+progress.summary:focus?evidence(focus):feedback,
  suggested:choices.some(([,s])=>s===suggested)?suggested:''
 }
}

export function conferenceQueue(d,people){
 if(!d.supervised||d.me.role!=='coach')return []
 const order=['requested','reschedule','agreed','practiced','proposed','assigned','new','reviewed']
 return people.filter(p=>staff(d,p.id)).map(player=>({player,state:conferenceState(d,player.id)}))
  .sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state))
}
