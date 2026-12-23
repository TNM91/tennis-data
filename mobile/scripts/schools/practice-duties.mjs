// Fictional staff only. A duty does not change who supervises either squad.
const jobs=[
 {id:'setup',phase:'Before practice',title:'Set up courts',detail:'Place a ball basket and target cones on each open court.'},
 {id:'roll',phase:'Arrival',title:'Take attendance',detail:'Check in both squads and flag any missing players to the lead coach.'},
 {id:'warm',phase:'First 10 min',title:'Lead warm-up',detail:'Start with movement, then play mini tennis inside the service boxes.'},
 {id:'wrap',phase:'Last 5 min',title:'Lead cool-down',detail:'Walk together, collect the balls and ask each squad for one takeaway.'}
]
const allowed=d=>d.supervised&&d.me.role==='coach'&&d.coaches.some(c=>c.id===d.me.id)
const stamp=e=>JSON.stringify([e.id,e.rev,e.starts,e.venue,e.minutes])
const active=e=>!e.cancelled&&!e.closed&&!e.started&&!e.pastDay
export function staffPlan(d,e,info,previous){
 if(!allowed(d)||!active(e)||info?.issues.length!==0)return null
 const lead=d.me.id
 const other=info.sides.find(s=>s.players.length&&s.coach.id!==lead)?.coach.id
 const courts=info.sides.map(s=>s.players.length?{coach:s.coach.id,numbers:s.courts.slice()}:null)
 if(courts.some(c=>c&&!d.coaches.some(m=>m.id===c.coach)))return null
 const same=previous?.stamp===stamp(e)&&previous.lead===lead
 const layoutChanged=!same||JSON.stringify(previous.courts)!==JSON.stringify(courts)
 const tasks=jobs.map(({id},index)=>{
  const old=same&&previous.tasks.find(t=>t.id===id)
  const owner=old&&d.coaches.some(m=>m.id===old.owner)?old.owner:(index%2===0&&other)||lead
  if(old&&old.owner===owner&&!(layoutChanged&&id==='setup'))return {...old}
  return {id,owner,status:owner===lead?'accepted':'pending'}
 })
 return {stamp:stamp(e),lead,courts,tasks}
}

function valid(d,e,plan,actor){
 return allowed(d)&&active(e)&&plan?.lead===d.me.id&&plan.stamp===stamp(e)&&d.coaches.some(c=>c.id===actor)
}
export function staffView(d,e,plan,actor){
 if(!valid(d,e,plan,actor))return null
 const lead=actor===plan.lead
 const tasks=plan.tasks.filter(t=>lead||t.owner===actor).map(t=>({...jobs.find(j=>j.id===t.id),...t}))
 const courts=plan.courts.flatMap((s,i)=>s&&(lead||s.coach===actor)?[{side:i,numbers:s.numbers.slice(),coach:s.coach}]:[])
 return {lead,tasks,courts,done:tasks.filter(t=>t.status==='done').length,
  pending:tasks.filter(t=>t.status==='pending').length,help:tasks.filter(t=>t.status==='help').length}
}

const transitions={
 pending:{accept:'accepted',help:'help'},
 accepted:{finish:'done',help:'help'},
 help:{accept:'accepted'},
 done:{reopen:'accepted'}
}
export function changeDuty(d,e,plan,actor,id,action,next){
 if(!valid(d,e,plan,actor))return false
 const task=plan.tasks.find(t=>t.id===id)
 if(!task)return false
 if(action==='assign'){
  if(actor!==plan.lead||task.owner===next||task.status==='done'||!d.coaches.some(c=>c.id===next))return false
  task.owner=next
  task.status=next===actor?'accepted':'pending'
  return true
 }
 if(task.owner!==actor||!Object.hasOwn(transitions[task.status],action)||actor===plan.lead&&action==='help')return false
 task.status=transitions[task.status][action]
 return true
}
