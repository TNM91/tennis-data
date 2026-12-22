import {practiceTrends} from './practice-summary.mjs'

export const targets=[
 ['Serve','serve-target-call','Call the target and land six of ten serves in it.'],
 ['Return','return-depth-lane','Send six of ten returns beyond the service line.'],
 ['Groundstrokes','crosscourt-consistency','Keep eight balls in a crosscourt rally twice.'],
 ['Net play','volley-ready-split','Split before contact on eight of ten volleys.'],
 ['Footwork','split-step-rhythm','Finish eight of ten first steps in balance.'],
 ['Doubles positioning','switch-call-drill','Call the switch before crossing on five lobs.'],
 ['Pressure points','30-30-pressure-game','Choose a target before each of six pressure points.']
]
const goals=new Map()
const coach=d=>d.me.role==='coach'&&d.supervised
const canView=(d,id)=>coach(d)||d.me.role==='athlete'&&id===d.me.id
export function goalFor(d,id){
 return canView(d,id)?goals.get(id):undefined
}
export function changeGoal(d,id,command){
 if(!canView(d,id))return false
 const goal=goals.get(id)
 if(command==='practice'&&d.me.role==='athlete'&&goal?.stage==='assigned')goal.stage='practiced'
 else if(command==='review'&&coach(d)&&goal?.stage==='practiced')goal.stage='reviewed'
 else if(coach(d)&&command==='remove'&&goal)goals.delete(id)
 else {
  const target=targets.find(([,station])=>station===command)
  if(!coach(d)||!target||!d.drills.some(x=>x.id===command))return false
  goals.set(id,{skill:target[0],station:target[1],cue:target[2],stage:'assigned'})
 }
 return true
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
 return {trends,current,drill:d.drills.find(r=>r.id===pick),cue,feedback}
}
