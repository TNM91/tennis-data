import {eventCalendarStart} from '../../lib/calendar-date'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {localCalendarDate,type CalendarOccurrence} from './calendar-data'
import {needsCalendarReply} from './calendar-planner'

// The calendar keeps declined dates for reference. They are not the player's next stop.
export function declinedDate(item:CalendarOccurrence){
 return /^(?:Out|Can’t play)(?: · |$)/.test(item.readiness)
}

export function agendaStart(item:CalendarOccurrence){
 const booking=item.chatHit??item.groupPractice
 if(booking)return Date.parse(booking.startsAt)
 if(!item.time)return Infinity
 const time=item.time.slice(0,5)
 return (item.timeZone?eventCalendarStart(item.date,time,item.timeZone):new Date(item.date+'T'+time))?.getTime()??Infinity
}

// Use venue dates for "today" but compare timed starts as instants, including
// cross-zone matches. Dates without times follow known starts on the same day.
export function labPriorities(remaining:CalendarOccurrence[],now:Date,confirmedMatches:ReadonlySet<string>){
 const local=localCalendarDate(now)
 const venueDays=new Map<string,string>()
 const current=remaining.filter(item=>!declinedDate(item)).map(item=>{
  const start=agendaStart(item)
  const zone=item.timeZone
  if(zone&&!venueDays.has(zone))venueDays.set(zone,todayDateKey(now,zone))
  const today=item.date===(zone?venueDays.get(zone):local)
  const order=Number.isFinite(start)||today?start:Date.parse(item.date+'T23:59:59')
  return {item,order,today}
 }).sort((a,b)=>Number(b.today)-Number(a.today)||a.order-b.order)
 const day=current.filter(row=>row.today).map(row=>row.item)
 const items=current.map(row=>row.item)
 const pending=items.filter(needsCalendarReply)
 // A waitlist place is worth checking but shouldn't cover up a court commitment.
 const lead=day.find(item=>!item.readiness.startsWith('Waitlist'))??day[0]??pending[0]??items[0]
 // An unanswered invite can lead on an open day. Keep the earlier booking
 // visible, and put any further requests in the expandable agenda.
 const earlier=!day.length&&lead!==items[0]?items[0]:undefined
 // Team Match Day already has its own lineup and check-in strip.
 const preview=earlier??pending.find(item=>item!==lead)??(lead?.kind==='match'||lead?.source==='competition'?undefined:
  items.find(item=>item.source==='personal'&&item.kind==='match'||
   item.source==='competition'&&confirmedMatches.has(item.id)||
   item.source==='team'&&item.kind==='match'&&item.readiness==='In'))
 const extras=[...new Set([...day,...pending])].filter(item=>item!==lead&&item!==preview)
 return {day,pending,lead,preview,extras,openDay:!day.length&&!pending.length}
}
