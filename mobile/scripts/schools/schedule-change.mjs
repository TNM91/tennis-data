export const venues=['School courts','Opponent courts','Indoor tennis center']
export const scheduleTypes={weather:'Weather cancellation',move:'Venue change',reschedule:'New match or practice time'}
const stamp=s=>Date.parse(s+'Z')
export function scheduleChange(d,event,type,starts,venue){
 if(!d.supervised||d.me.role!=='coach'||!event||event.closed||event.cancelled||event.started||!Object.hasOwn(scheduleTypes,type))return {error:'Select an upcoming event.'}
 const change={id:event.id,rev:event.rev,cancelled:type==='weather',venue:type==='move'?venue:event.venue,starts:type==='reschedule'?starts:event.starts}
 if(change.cancelled)return {change}
 if(type==='move'&&!venues.includes(venue))return {error:'Choose a team venue.'}
 if(change.venue===event.venue&&change.starts===event.starts)return {error:'Choose a different time or venue.'}
 const start=stamp(change.starts)
 const end=start+event.minutes*60000
 const now=Math.max(stamp(d.schoolDay+'T00:00'),...d.events.filter(e=>e.started).map(e=>stamp(e.starts)))
 if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,16)!==change.starts||start<=now||end>d.expires)return {error:'Choose a future time within the season.'}
 const conflict=d.events.find(e=>e.id!==event.id&&!e.cancelled&&stamp(e.starts)<end&&stamp(e.starts)+e.minutes*60000>start)
 if(conflict)return {error:'Overlaps '+conflict.title+'. Choose another time.'}
 return {change}
}

// Apply the same revision to each fictional role without copying staff-only fields.
export function reviseSchedule(views,change){
 const events=Object.values(views).map(d=>d.events.find(e=>e.id===change.id))
 if(events.some(e=>!e||e.rev!==change.rev||e.cancelled||e.closed||e.started))return false
 for(const d of Object.values(views)){
  const e=d.events.find(e=>e.id===change.id)
  if(e.venue!==change.venue)e.firstCourt=e.lastCourt=null
  Object.assign(e,{starts:change.starts,venue:change.venue,cancelled:change.cancelled,rev:e.rev+1,answers:[],rescheduled:true})
  delete e.reminder
  for(const r of e.travelReplies??[])r.confirmed=0
  d.events.sort((a,b)=>a.starts.localeCompare(b.starts))
  d.notices=d.notices.filter(n=>n.event!==change.id||!n.revision)
 }
 return true
}
