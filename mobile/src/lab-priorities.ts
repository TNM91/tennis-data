import {eventCalendarStart} from '../../lib/calendar-date'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {localCalendarDate,teamMatchOccurrence,type CalendarOccurrence} from './calendar-data'
import type {NativeCalendar} from '../../lib/native-calendar-contract'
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

// Today's untimed matches follow all confirmed starts. On later dates
// use the end of the venue's day, even when the player is travelling.
function calendarOrder(item:CalendarOccurrence,start:number,today:boolean){
 if(Number.isFinite(start)||today)return start
 const lastMinute=item.timeZone?eventCalendarStart(item.date,'23:59',item.timeZone):new Date(item.date+'T23:59')
 return lastMinute?lastMinute.getTime()+59_999:Infinity
}

// Match Day stays separate from the upcoming agenda. A warm calendar may
// cross first serve while a player is looking at the lineup.
export function labTeamFixtures(calendar:Pick<NativeCalendar,'teamMatches'|'startedTeamMatches'>,now:Date){
 const rooms=new Map(calendar.teamMatches?.map(team=>[team.roomId,team]))
 const days=new Map<string,string>()
 for(const team of calendar.startedTeamMatches??[]){
  if(!rooms.has(team.roomId))rooms.set(team.roomId,team)
 }
 return Array.from(rooms.values()).flatMap(team=>{
  const item=teamMatchOccurrence(team)
  const zone=team.match.timeZone
  if(!days.has(zone))days.set(zone,todayDateKey(now,zone))
  const today=days.get(zone)!
  const start=agendaStart(item)
  if(item.date<today||item.time&&!Number.isFinite(start))return []
  const day=item.date===today
  const started=day&&start<now.getTime()
  const arrival=day&&!started&&start-now.getTime()<=3_600_000
  return [{item,team,day,started,arrival,start:calendarOrder(item,start,day)}]
 }).sort((a,b)=>Number(b.day)-Number(a.day)||a.start-b.start)
}

// A scheduled start is still upcoming at the exact instant of first serve.
// Untimed matches only change on a venue date boundary. Resolve the last
// minute in each venue's zone rather than adding 24 hours across a DST change.
export function nextLabTeamChange(fixtures:ReturnType<typeof labTeamFixtures>,now:Date){
 let next=Infinity
 const zones=new Set<string>()
 for(const {team,day,started,arrival,start} of fixtures){
  if(day&&!started&&team.match.time)next=Math.min(next,arrival?start+1:start-3_600_000)
  const zone=team.match.timeZone
  if(zones.has(zone))continue
  zones.add(zone)
  const last=eventCalendarStart(day?team.match.date:todayDateKey(now,zone),'23:59',zone)
  if(last&&last.getTime()+60_000>now.getTime())next=Math.min(next,last.getTime()+60_000)
 }
 return Number.isFinite(next)?next:undefined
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
  const order=calendarOrder(item,start,today)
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
