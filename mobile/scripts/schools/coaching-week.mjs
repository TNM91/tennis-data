const dayOffset=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)
const schoolDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'})

// Shared seven-day attendance window for the weekly report and coach follow-ups.
export function practiceAttendance(d,players){
 if(d.me.role!=='coach'||!d.supervised)return null
 const start=dayOffset(d.schoolDay,-6)
 const practices=d.events.filter(e=>e.kind==='Practice'&&e.started&&!e.cancelled&&
  e.starts.slice(0,10)>=start&&e.starts.slice(0,10)<=d.schoolDay)
 const attendance={present:0,absent:0,excused:0,missing:0,concerns:[],count:practices.length}
 for(const player of players){
  let absent=0,late=0
  for(const e of practices){
   const mark=e.attendance?.find(m=>m.student===player.id)?.status
   if(mark==='Late'||mark==='Present'){attendance.present++;if(mark==='Late')late++}
   else if(mark==='Absent'){attendance.absent++;absent++}
   else if(mark==='Excused')attendance.excused++
   else attendance.missing++
  }
  if(absent||late>=2)attendance.concerns.push({player,absent,late})
 }
 attendance.concerns.sort((a,b)=>b.absent-a.absent||b.late-a.late)
 return attendance
}
export function coachingWeek(d,junior,sessions=[]){
 if(d.me.role!=='coach'||!d.supervised)return null
 const today=d.schoolDay,start=dayOffset(today,-6),end=dayOffset(today,7)
 const recent=e=>!e.cancelled&&e.started&&e.starts.slice(0,10)>=start&&e.starts.slice(0,10)<=today
 const results=view=>{
  const duals=view.events.filter(e=>e.kind==='Dual'&&e.dual?.final&&recent(e)).sort((a,b)=>b.starts.localeCompare(a.starts))
  const totals={won:0,lost:0,tied:0,for:0,against:0,duals}
  for(const {dual:{won,lost}} of duals){
   totals[won===lost?'tied':won>lost?'won':'lost']++
   totals.for+=won
   totals.against+=lost
  }
  return totals
 }
 const players=[...d.roster,...junior.roster]
 const gains=[]
 for(const player of players){
  const changes=[]
  for(const skill of d.development.skills){
   const history=d.records.filter(r=>r.student===player.id&&r.kind==='Assessment'&&r.skill===skill&&d.development.levels.includes(r.level))
    .map(r=>({...r,date:schoolDate.format(new Date(r.at))})).filter(r=>r.date<=today).sort((a,b)=>b.at-a.at)
   // For multiple assessments this week, show net change from the prior baseline.
   const latest=history[0],base=history.find(r=>r.date<start)??history.at(-1)
   if(latest?.date>=start&&d.development.levels.indexOf(latest.level)>d.development.levels.indexOf(base.level)){
    changes.push({skill,from:base.level,to:latest.level})
   }
  }
  // Combined practice sessions exist only on the open demo day.
  const stations=new Map()
  for(const session of sessions)for(const note of session){
   if(note.player.id!==player.id)continue
   const history=stations.get(note.station)??[]
   history.push(note.rating)
   stations.set(note.station,history)
  }
  for(const [id,history] of stations){
   if(history.at(-1)>history[0])changes.push({skill:d.drills.find(x=>x.id===id)?.title??'Drill',ratings:[history[0],history.at(-1)]})
  }
  if(changes.length)gains.push({player,changes})
 }
 const attendance=practiceAttendance(d,d.roster)
 const upcoming=d.events.filter(e=>!e.started&&!e.cancelled&&!e.closed&&e.starts.slice(0,10)>=today&&e.starts.slice(0,10)<=end)
  .sort((a,b)=>a.starts.localeCompare(b.starts))
  .map(event=>({event,waiting:d.roster.filter(m=>!event.answers.some(a=>a.actor===m.id)).length}))
 return {start,today,end,teams:[results(d),results(junior)],gains,attendance,upcoming}
}
