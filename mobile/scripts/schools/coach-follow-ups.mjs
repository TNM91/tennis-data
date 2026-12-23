import {combinedRoster} from './school-roster.mjs'
import {practiceAttendance} from './coaching-week.mjs'
import {conferenceFor,conferenceState,checkInChanged} from './player-conference.mjs'
import {playerInsights} from './player-insights.mjs'

// Personal reminders stay in this coach's open demo. They never schedule a team event.
const books=new Map()
const allowed=d=>d.me.role==='coach'&&d.supervised
const enrolled=(d,id)=>allowed(d)&&combinedRoster(d).some(p=>p.id===id)
function book(d){
 const key=JSON.stringify([d.school,d.season,d.me.id])
 if(!books.has(key))books.set(key,{dates:new Map(),done:new WeakSet()})
 return books.get(key)
}
export const reasons=['Midseason conference','Practice check-in','Attendance check-in']
function validDate(value){
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)
}
export function seedCoachCalendar(d,entries){
 if(!allowed(d))return
 const {dates}=book(d)
 for(const [id,date,reason] of entries){
  if(enrolled(d,id)&&validDate(date)&&reasons.includes(reason)&&!dates.has(id))
   dates.set(id,Object.freeze({date,reason}))
 }
}
export function reminderFor(d,id){
 if(!enrolled(d,id))return
 const {dates,done}=book(d),item=dates.get(id)
 return done.has(item)?undefined:item
}
export function scheduleReminder(d,id,expected,date,reason){
 if(!enrolled(d,id)||!validDate(date)||date<d.schoolDay||!reasons.includes(reason))return false
 const {dates}=book(d)
 if(reminderFor(d,id)!==expected)return false
 dates.set(id,Object.freeze({date,reason}))
 return true
}
// Checking in and reviewing a drill are separate actions. An edited plan gets a
// new identity, so a previous completion cannot hide the replacement date.
export function checkOff(d,id,source,undo=false){
 if(!enrolled(d,id)||!source)return false
 const {dates,done}=book(d)
 if(source!==dates.get(id)&&(
  source!==conferenceFor(d,id)||!source.practice||checkInChanged(d,source)||conferenceState(d,id)==='reviewed'
 ))return false
 if(undo)return done.delete(source)
 if(done.has(source))return false
 done.add(source)
 return true
}
const urgency={due:0,support:1,upcoming:2}
function byPriority(a,b){
 return urgency[a.bucket]-urgency[b.bucket]||(a.date??'9999').localeCompare(b.date??'9999')
}
function dated(d,date,title,view,source){
 // Practice times are school-local wall times. Don't turn an afternoon check-in
 // into an overdue one at midnight in the device's time zone.
 const days=(Date.parse(d.schoolDay)-Date.parse(date))/86400000
 const bucket=days<0?'upcoming':'due'
 return {date,bucket,title,view,source,late:days>0?days:0}
}
function support(d,id,sessions,attendance){
 const {current,progress,trends}=playerInsights(d,id,sessions)
 const items=[]
 if(attendance){
  const {absent,late}=attendance
  const marks=[absent&&absent+' missed',late&&late+' late'].filter(Boolean).join(' · ')
  items.push({bucket:'support',title:'Practice · '+marks+' in 7 days',view:'timeline',filter:'Attendance'})
 }
 if(current?.stage==='practiced')items.push({bucket:'due',title:current.skill+' · Ready for review',view:'overview'})
 if(progress&&!progress.met&&current.stage!=='reviewed'){
  items.push({bucket:'support',title:progress.label+' · '+progress.summary,view:'overview'})
 }else{
  const focus=trends.find(t=>t.direction==='Needs attention'||t.levels[t.now]==='Needs reps')
  if(focus)items.push({bucket:'support',title:focus.title+' · '+(focus.prev==null?'':focus.levels[focus.prev]+' → ')+focus.levels[focus.now],view:'timeline',filter:'Feedback'})
 }
 return items
}
export function followUps(d,squads,sessionsFor=()=>[]){
 if(!allowed(d)||!validDate(d.schoolDay))return []
 const {dates,done}=book(d)
 const roster=new Map(combinedRoster(d).map(p=>[p.id,p]))
 const attendance=new Map(practiceAttendance(d,[...roster.values()]).concerns.map(row=>[row.player.id,row]))
 const rows=[]
 for(const [side,group] of squads.entries())for(const member of group){
  const player=roster.get(member.id)
  if(!player)continue
  const id=player.id
  roster.delete(id)
  const items=support(d,id,sessionsFor(id),attendance.get(id))
  const mine=dates.get(id)
  if(mine&&!done.has(mine)){
   const view=mine.reason==='Attendance check-in'?'timeline':mine.reason==='Practice check-in'?'overview':'conference'
   const item=dated(d,mine.date,mine.reason,view,mine)
   if(view==='timeline')item.filter='Attendance'
   items.push(item)
  }
  const plan=conferenceFor(d,id),state=conferenceState(d,id)
  if(plan&&state!=='reviewed'){
   const changed=checkInChanged(d,plan)
   if(changed)items.push({bucket:'due',title:'Practice changed · Set a new date',view:'conference'})
   else if(plan.practice&&!done.has(plan)){
    const event=d.events.find(e=>e.id===plan.practice)
    items.push(dated(d,plan.starts.slice(0,10),event.title+' · '+(plan.stage==='agreed'?'Goal check-in':'Proposed check-in'),'conference',plan))
   }
   if(state==='requested')items.push({bucket:'due',title:'Player suggested a different focus',view:'conference'})
   if(state==='agreed')items.push({bucket:'due',title:'Agreed goal · Review assignment',view:'conference'})
  }
  if(items.length)rows.push({player,side,items:items.sort(byPriority)})
 }
 return rows.sort((a,b)=>byPriority(a.items[0],b.items[0])||a.player.display.localeCompare(b.player.display))
}
export function filterFollowUps(rows,side,bucket){
 const selected=rows.filter(row=>side==='all'||row.side===Number(side))
 const counts={}
 for(const key of Object.keys(urgency))counts[key]=selected.filter(r=>r.items.some(item=>item.bucket===key)).length
 const visible=selected.map(row=>({...row,items:row.items.filter(i=>bucket==='all'||i.bucket===bucket)}))
  .filter(row=>row.items.length).sort((a,b)=>byPriority(a.items[0],b.items[0]))
 return {counts,visible}
}
