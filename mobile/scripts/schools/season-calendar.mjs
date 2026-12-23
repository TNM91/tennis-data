import {blockedFrom,blockedUntil,endsAt} from './schedule-change.mjs'
import {courtsFor} from './program-coverage.mjs'
import {pickupCount,staffTrip} from './team-travel.mjs'

export const dayOf=value=>value.slice(0,10)
export const shiftDay=(day,n)=>new Date(Date.parse(day+'T00:00Z')+n*86400000).toISOString().slice(0,10)
const overlaps=(a,b)=>Date.parse(blockedFrom(a)+'Z')<blockedUntil(b)&&Date.parse(blockedFrom(b)+'Z')<blockedUntil(a)
const count=(n,label)=>n+' '+label+(n===1?'':'s')
const future=e=>!e.started&&!e.cancelled&&!e.pastDay&&!e.closed

// Calendar rows are a projection. A private drill plan never edits a fixture or RSVP.
export function calendarRows(d,drafts,tools){
 if(!d.supervised||d.me.role!=='coach')return []
 const rows=d.events.map(event=>{
  const day=dayOf(event.starts),issues=[],conflicts=[]
  const row={event,day,issues,conflicts,active:future(event),past:day<d.schoolDay||!!event.closed}
  if(event.started&&staffTrip(d,event)&&event.travelReplies?.length)row.returnTrip=true
  if(!row.active)return row
  if(event.kind==='Practice'){
   row.staff=tools.staff(event)
   row.courts=courtsFor(event)
   if(!row.staff)issues.push('Review staff & courts')
   else if(row.staff.help)issues.push('Cover needed')
   else if(row.staff.pending)issues.push(row.staff.pending+(row.staff.pending===1?' staff reply due':' staff replies due'))
  }
  if(event.kind==='Dual'){
   row.open=tools.openLines(event)
   const missing=row.open[0]+row.open[1]
   if(missing)issues.push(count(missing,'lineup spot')+' open')
   row.prep=tools.readiness?.(event)
   if(row.prep){
    if(row.prep.tripChanges)issues.push('Lineup changed · Review travel')
    const waiting=row.prep.pending.length
    if(waiting)issues.push(count(waiting,'player RSVP')+' due')
    const manual=row.prep.checks.filter(c=>['courts','gear'].includes(c.id)&&!c.ready)
    if(manual.length)issues.push(manual.length===2?'Check courts & equipment':manual[0].id==='gear'?'Pack equipment':'Confirm courts')
   }
  }
  if(event.travel&&event.travel!=='No group travel'){
   const total=event.travelReplies?.reduce((s,r)=>s+r.total,0)??0
   const reviewed=event.travelReplies?.reduce((s,r)=>s+r.confirmed,0)??0
   row.travel={total,reviewed}
   if(event.travel==='School bus'&&!event.departure)issues.push('Set bus departure')
   else if(event.travel==='School bus'&&!event.returnAt)issues.push('Set bus return')
   else if(reviewed<total)issues.push('Travel reviews due')
   const pickups=pickupCount(event)
   if(pickups)issues.push(count(pickups,'pickup request')+' to review')
  }
  return row
 })
 const team=rows.filter(r=>!r.past&&!r.event.cancelled)
 for(const r of team){
  for(const other of team){
   if(r===other||!overlaps(r.event,other.event))continue
   r.conflicts.push('Overlaps '+other.event.title)
  }
 }
 for(const event of drafts){
  const day=dayOf(event.starts),conflicts=[]
  for(const other of team){
   if(!overlaps(event,other.event))continue
   const fixture=other.event
   if(fixture.kind==='Practice'&&other.day===day&&!fixture.started){
    if(event.starts!==fixture.starts||endsAt(event)>endsAt(fixture))conflicts.push('Check time against '+fixture.title)
    const open=other.staff?.open.length??other.courts?.length
    if(event.courts>open)conflicts.push('Needs '+event.courts+' courts · '+open+' available')
    continue
   }
   const travel=fixture.departure&&endsAt(event)<=Date.parse(fixture.starts+'Z')
   const returning=fixture.returnAt&&Date.parse(event.starts+'Z')>=endsAt(fixture)
   conflicts.push((travel?'Overlaps bus trip to ':returning?'Overlaps return trip from ':'Overlaps ')+fixture.title)
  }
  rows.push({day,event,draft:true,issues:[],conflicts,past:day<d.schoolDay})
 }
 return rows.sort((a,b)=>blockedFrom(a.event).localeCompare(blockedFrom(b.event)))
}
export function calendarWindow(d,rows){
 const first=rows.reduce((day,r)=>r.day<day?r.day:day,d.schoolDay)
 const last=rows.reduce((day,r)=>r.day>day?r.day:day,new Date(d.expires).toISOString().slice(0,10))
 return {first,last}
}
export const needsReview=r=>!r.past&&!r.event.cancelled&&!!(r.conflicts.length||r.issues.length)
export function weekStart(day){
 return shiftDay(day,-((new Date(day+'T00:00Z').getUTCDay()+6)%7))
}
