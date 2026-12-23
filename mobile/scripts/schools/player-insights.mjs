import {practiceTrends} from './practice-summary.mjs'

export const targets=[
 ['Serve','serve-target-call','Call the target and land six of ten serves in it.',6,10,'Serves on target'],
 ['Return','return-depth-lane','Send six of ten returns beyond the service line.',6,10,'Deep returns'],
 ['Groundstrokes','crosscourt-consistency','Keep eight balls in a crosscourt rally twice.',2,2,'Eight-ball rallies'],
 ['Net play','volley-ready-split','Split before contact on eight of ten volleys.',8,10,'On-time splits'],
 ['Footwork','split-step-rhythm','Finish eight of ten first steps in balance.',8,10,'Balanced starts'],
 ['Doubles positioning','switch-call-drill','Call the switch before crossing on five lobs.',5,5,'Early switch calls'],
 ['Pressure points','30-30-pressure-game','Choose a target before each of six pressure points.',6,6,'Targets chosen']
]
const goals=new Map()
let nextGoalId=0
export const strengths={
 serve:'Accurate first serves',depth:'Deep returns',rally:'Steady rallies',
 movement:'Quick recovery steps',net:'Decisive volleys',teamwork:'Clear partner calls',poise:'Composure under pressure'
}
const coach=d=>d.me.role==='coach'&&d.supervised
const canView=(d,id)=>coach(d)||d.me.role==='athlete'&&id===d.me.id
export function goalFor(d,id){
 return canView(d,id)?goals.get(id):undefined
}
export function changeGoal(d,id,command,replace=false){
 if(!canView(d,id))return false
 const goal=goals.get(id)
 if(command==='practice'&&d.me.role==='athlete'&&goal?.stage==='assigned')goal.stage='practiced'
 else if(command==='review'&&coach(d)&&goal?.stage==='practiced')goal.stage='reviewed'
 else {
  if(!coach(d)||goal?.match&&(!replace||goal.stage==='practiced'))return false
  if(command==='remove')return goals.delete(id)
  const target=targets.find(([,station])=>station===command)
  if(!target||!d.drills.some(x=>x.id===command))return false
  goals.set(id,{skill:target[0],station:target[1],cue:target[2],stage:'assigned'})
 }
 return true
}
export function fromCourt(goal,event,line){
 const match=goal?.match
 return !!match&&match.event===event.id&&match.rev===event.rev&&match.key===line.key
}
export function assignCourtGoal(d,event,line,id,station,strength,replace=false){
 if(!coach(d)||event.kind!=='Dual'||!event.started||event.cancelled||!d.events.includes(event)||
  !['Won','Lost'].includes(line.result)||!line.players.includes(id)||!Object.hasOwn(strengths,strength))return false
 const current=goalFor(d,id)
 if(current&&(!replace||current.stage==='practiced'||
  (fromCourt(current,event,line)&&current.station===station&&current.match.strength===strengths[strength])))return false
 const target=targets.find(([,key])=>key===station)
 if(!target||!changeGoal(d,id,station,replace))return false
 // Keep only the coach's observation and match context. Scores can be corrected later.
 const [,,,needed,total,label]=target
 goals.get(id).match={assignment:++nextGoalId,needed,total,label,event:event.id,rev:event.rev,key:line.key,day:event.starts.slice(0,10),
  title:event.title,line:line.title,strength:strengths[strength]}
 return true
}
// One observation per practice. A corrected entry replaces that practice's count.
// Reassigning the same drill starts a fresh comparison, even on the same court.
export function matchProgress(d,id,sessions){
 const goal=goalFor(d,id)
 if(!goal?.match)return null
 const {assignment,needed,total,label}=goal.match
 const values=[]
 for(const rows of sessions){
  const note=rows.findLast(r=>r.player.id===id&&r.station===goal.station&&r.goalId===assignment)
  if(Number.isInteger(note?.hits)&&note.hits>=0&&note.hits<=total)values.push(note.hits)
 }
 if(!values.length)return null
 const latest=values.at(-1),prior=values.at(-2)
 const score=latest+'/'+total
 const met=latest>=needed
 return {label,needed,total,latest,prior,met,score,count:values.length,
  summary:(prior===undefined?'':prior+'/'+total+' → ')+score+' · '+(met?'Target met':(needed-latest)+' short')}
}
export function matchCheck(d,id,station,old){
 if(!coach(d))return null
 const goal=goalFor(d,id)
 if(!goal?.match||goal.station!==station||old&&old.goalId!==goal.match.assignment)return null
 return goal
}
// Suggest practice partners only from the same active squad and an actual athlete RSVP.
// The coach still checks attendance before starting the rotation.
export function matchPracticeGroups(d,squads,start,today){
 if(!coach(d))return []
 const next=d.events.filter(e=>e.kind==='Practice'&&!e.started&&!e.cancelled&&!e.closed&&e.starts.slice(0,10)>=today)
  .sort((a,b)=>a.starts.localeCompare(b.starts))[0]
 const replies=new Map(next?.answers?.filter(a=>a.role==='athlete').map(a=>[a.actor,a.answer]))
 const plans=[]
 for(const [side,people] of squads.slice(0,2).entries()){
  const groups=new Map()
  for(const p of people){
   const goal=goalFor(d,p.id)
   if(!goal?.match||goal.stage!=='assigned'||goal.match.day<start||goal.match.day>today||replies.get(p.id)==='Unavailable')continue
   const drill=d.drills.find(x=>x.id===goal.station)
   if(!drill)continue
   if(!groups.has(drill.id))groups.set(drill.id,{station:drill.id,skill:goal.skill,drill,side,cue:goal.cue,focus:[],practice:next?.starts})
   groups.get(drill.id).focus.push(p)
  }
  const partners=people.filter(p=>replies.get(p.id)==='Going'&&goalFor(d,p.id)?.stage!=='assigned')
  for(const group of groups.values()){
   const courts=Math.ceil(group.focus.length/4)
   const need=Math.max(0,Math.max(2,group.drill.players)*courts-group.focus.length)
   const suggestions=partners.slice(0,need)
   plans.push({...group,courts,players:[...group.focus,...suggestions],missing:need-suggestions.length,
    unconfirmed:group.focus.filter(p=>replies.get(p.id)!=='Going')})
  }
 }
 return plans.sort((a,b)=>b.focus.length-a.focus.length)
}
export function playerInsights(d,id,sessions){
 if(!canView(d,id))return null
 const records=d.records.filter(r=>r.student===id)
 const assessments=records.filter(r=>r.kind==='Assessment'&&r.skill&&d.development.levels.includes(r.level))
 const notes=sessions.flat().filter(r=>r.player.id===id)
 const tracks=new Map()
 const add=(key,title,value,levels)=>{
  if(!tracks.has(key))tracks.set(key,{title,levels,values:[]})
  tracks.get(key).values.push(value)
 }
 for(const a of [...assessments].reverse())add('skill:'+a.skill,a.skill,d.development.levels.indexOf(a.level),d.development.levels)
 for(const r of notes){
  const drill=d.drills.find(x=>x.id===r.station)
  if(drill)add('drill:'+r.station,drill.title,r.rating,['Needs reps','Building','Match ready'])
 }
 const trends=[...tracks.values()].reverse().map(({title,values,levels})=>{
  const now=values.at(-1),prev=values.at(-2)
  return {title,values:values.slice(-4),levels,now,prev,direction:prev==null?'First rating':prev<now?'Improved':prev===now?'Steady':'Needs attention'}
 })
 const current=goalFor(d,id)
 const [pending]=practiceTrends(sessions.map(rows=>rows.filter(r=>r.player.id===id)),[]).pending.slice(-1)
 const assignment=records.find(r=>r.kind==='Assignment'&&r.drill&&!r.completed)
 const needs=[...notes].reverse().find((r,i,all)=>r.rating<2&&all.findIndex(a=>a.station===r.station)===i)
 const target=targets.find(([skill])=>skill===assessments[0]?.skill)
 const pick=current?.station??pending?.follow??needs?.station??assignment?.drill??target?.[1]
 const cue=current?.cue??pending?.cue??needs?.cue??assignment?.body??assessments[0]?.body
 const feedback=notes.at(-1)?.cue??assessments[0]?.body
 return {trends,current,drill:d.drills.find(r=>r.id===pick),cue,feedback,progress:matchProgress(d,id,sessions)}
}
