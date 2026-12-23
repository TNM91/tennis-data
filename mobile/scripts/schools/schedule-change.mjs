export const venues=['School courts','Opponent courts','Indoor tennis center']
export const scheduleTypes={weather:'Weather cancellation',move:'Venue change',reschedule:'New match or practice time'}
const stamp=s=>Date.parse(s+'Z')
export const blockedFrom=e=>e.departure||e.starts
export const endsAt=e=>stamp(e.starts)+e.minutes*60000
export const blockedUntil=e=>e.returnAt?stamp(e.returnAt):endsAt(e)
const validTime=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
export function departureChange(d,event,time,returnTime=event?.returnAt?.slice(11)??''){
 if(!d.supervised||d.me.role!=='coach'||event?.travel!=='School bus'||!d.events.includes(event)||event.closed||event.cancelled||event.started||event.pastDay)return {error:'Select an upcoming bus trip.'}
 if(!validTime(time))return {error:'Choose a departure time.'}
 const departure=event.starts.slice(0,11)+time
 if(departure>=event.starts)return {error:'Choose a departure before the event starts.'}
 const returnAt=returnTime?event.starts.slice(0,11)+returnTime:undefined
 if(returnAt&&(!validTime(returnTime)||stamp(returnAt)<=endsAt(event)||stamp(returnAt)>d.expires))return {error:'Choose a same-day return after the event ends and within the season.'}
 if(departure===event.departure&&returnAt===event.returnAt)return {error:'Change the departure or return time.'}
 const until=blockedUntil({...event,returnAt})
 const overlap=d.events.find(e=>e.id!==event.id&&!e.cancelled&&stamp(blockedFrom(e))<until&&blockedUntil(e)>stamp(departure))
 if(overlap)return {error:'Overlaps '+overlap.title+'. Adjust the trip times.'}
 return {change:{id:event.id,rev:event.rev,departure,returnAt,tripRev:event.tripRev??0,previous:event.departure,previousReturn:event.returnAt}}
}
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
 const conflict=d.events.find(e=>e.id!==event.id&&!e.cancelled&&stamp(blockedFrom(e))<end&&blockedUntil(e)>start)
 if(conflict)return {error:'Overlaps '+conflict.title+'. Choose another time.'}
 return {change}
}

function resetTravel(e){
 e.tripRev=(e.tripRev??0)+1
 for(const r of e.travelReplies??[]){
  r.confirmed=0
  delete r.plan
 }
}
// Apply the same revision to each fictional role without copying staff-only fields.
export function reviseSchedule(views,change){
 const events=Object.values(views).map(d=>d.events.find(e=>e.id===change.id))
 if(events.some(e=>!e||e.rev!==change.rev||e.cancelled||e.closed||e.started))return false
 if(change.departure){
  const event=views.coach.events.find(e=>e.id===change.id)
  const checked=departureChange(views.coach,event,change.departure.slice(11),change.returnAt?.slice(11)??'').change
  if(checked?.departure!==change.departure||checked.returnAt!==change.returnAt||
   events.some(e=>(e.tripRev??0)!==change.tripRev||e.departure!==change.previous||e.returnAt!==change.previousReturn||
    e.starts!==event.starts||e.minutes!==event.minutes||e.venue!==event.venue||e.travel!==event.travel))return false
  // Reviewing a bus time is separate from committing to play.
  for(const e of events){
   e.departure=change.departure
   e.returnAt=change.returnAt
   e.answers=e.answers.filter(a=>a.role!=='guardian')
   resetTravel(e)
  }
  for(const d of Object.values(views))d.notices=d.notices.filter(n=>n.event!==change.id||!n.busUpdate)
  return true
 }
 for(const d of Object.values(views)){
  const e=d.events.find(e=>e.id===change.id)
  if(e.venue!==change.venue)e.firstCourt=e.lastCourt=null
  Object.assign(e,{starts:change.starts,venue:change.venue,cancelled:change.cancelled,rev:e.rev+1,answers:[],rescheduled:true})
  delete e.reminder
  delete e.departure
  delete e.returnAt
  resetTravel(e)
  d.events.sort((a,b)=>a.starts.localeCompare(b.starts))
  d.notices=d.notices.filter(n=>n.event!==change.id||!n.revision)
 }
 return true
}
