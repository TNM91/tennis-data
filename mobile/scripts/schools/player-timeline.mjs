import {seasonActivity} from './season-stats.mjs'
import {goalFor,targets} from './player-insights.mjs'
import {tryoutRows} from './season-center.mjs'

const schoolDay=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'})
const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
function dayKey(at){
 if(!Number.isFinite(at))return ''
 const [month,day,year]=schoolDay.format(at).split('/')
 return year+'-'+month+'-'+day
}
const stages={assigned:'Assigned',practiced:'Practiced',reviewed:'Reviewed'}

// Rebuild from the current player projection. Never append a second result after
// a score correction, or manufacture calendar dates for undated practice notes.
export function playerTimeline(d,id,{sessions=[],awards=[],squads=[]}={}){
 const activity=seasonActivity(d,id)
 if(!activity)return []
 const coach=d.me.role==='coach'
 const days=new Map(),practices=new Map(),season=[],result=[]
 const add=(group,key,row)=>{
  if(!group.has(key))group.set(key,[])
  group.get(key).push(row)
 }
 const dated=(day,row)=>day?add(days,day,row):season.push(row)
 const goal=goalFor(d,id)
 if(goal){
  const match=goal.match
  result.push({label:'Current goal',rows:[{kind:'Goals',title:goal.skill,detail:goal.cue,status:stages[goal.stage],
   context:match?[match.title,match.line,match.strength].join(' · '):'',station:goal.station,active:true}]})
 }
 for(const [i,rows] of sessions.entries()){
  for(const note of rows){
   if(note.player.id!==id)continue
   const target=targets.find(t=>t[1]===note.station)
   const measured=target&&Number.isInteger(note.hits)&&note.hits>=0&&note.hits<=target[4]
   add(practices,i+1,{kind:'Feedback',title:d.drills.find(r=>r.id===note.station)?.title??'Practice',
    detail:note.cue,rating:note.rating,station:note.follow,
    measure:measured?{hits:note.hits,needed:target[3],total:target[4]}:null,
    context:measured?target[5]+' · '+note.hits+'/'+target[4]+' (target '+target[3]+')':''})
  }
 }
 for(const award of awards){
  if(award.student&&award.student!==id)continue
  const row={kind:'Awards',title:award.honor,detail:award.body}
  if(Number.isInteger(award.practice))add(practices,award.practice,row)
  else dated(dayKey(award.at),row)
 }
 for(const r of d.records){
  if(r.student!==id)continue
  if(r.kind==='Assignment'&&r.drill){
   dated(dayKey(r.at),{kind:'Drills',title:r.practice||'Assigned drill',detail:r.body,
    status:r.completed?'Completed':'Assigned',station:r.drill})
  }else if(r.skill||r.kind==='Feedback'){
   dated(dayKey(r.at),{kind:'Feedback',title:r.skill||r.practice||'Coach feedback',status:r.level,detail:r.body})
  }
 }
 for(const line of activity.rows){
  dated(line.at.slice(0,10),{kind:'Matches',title:line.dual,status:line.win?'Won':'Lost',
   detail:line.format+(line.number?' '+line.number:'')+(line.games?' · '+line.games:'')})
 }
 if(coach)for(const mark of activity.marks){
  dated(mark.at.slice(0,10),{kind:'Attendance',title:mark.title,status:mark.status})
 }
 for(const [n,rows] of [...practices].sort(([a],[b])=>b-a))result.push({label:'Practice '+n,rows})
 for(const [date,rows] of [...days].sort(([a],[b])=>b.localeCompare(a))){
  result.push({label:dateLabel.format(new Date(date+'T12:00:00Z')),rows})
 }
 if(season.length)result.push({label:'Season highlights',rows:season})
 const trial=coach&&tryoutRows(squads).find(r=>r.id===id)
 if(trial){
  result.push({label:'Tryout Day · Coach only',rows:[{kind:'Tryouts',side:trial.side,
   status:trial.reviewed?'Confirmed':trial.changed?'Recheck':'To review',
   detail:trial.serve+'/10 serves in · '+trial.returns+'/10 deep returns',context:trial.observation}]})
 }
 return result
}
