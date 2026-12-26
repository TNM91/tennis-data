import {eventCalendarStart} from '../../lib/calendar-date'
import type {CalendarOccurrence} from './calendar-data'

export const scheduleTypes={
 personal:'Personal',competition:'League',tournament:'Tournament',coach:'Coaching',team:'Team',hit:'Hitting',group:'Group practice'
}
export function scheduleType(e:CalendarOccurrence):keyof typeof scheduleTypes {
 if(e.groupPractice)return 'group'
 if(e.chatHit||e.hittingPlan||e.source==='chat')return 'hit'
 if(e.source==='competition'&&e.kind==='tournament')return 'tournament'
 return e.source
}

export function playing(e:CalendarOccurrence){
 return e.kind!=='availability'&&e.kind!=='reminder'&&e.teamStatus!=='cancelled'&&
  !/^(Out|Can’t play|Waitlist|Cancelled)\b/.test(e.readiness)
}

export type ScheduleWarning={kind:'overlap'|'travel';other:CalendarOccurrence;label:string}

function venue(value:string){
 const name=value.trim().toLowerCase().replace(/\s+/g,' ')
 if(/^(?:tba|tbd|unknown|court[s]?|location pending|to be confirmed)$/.test(name))return ''
 return name.replace(/(?:^|[\s,·–-]+)(?:ct|court)\s*#?\d+[a-z]?$/,'').trim()
}

// Treat an unknown duration as a start only. Never invent a match length.
export function scheduleSlots(play:CalendarOccurrence[]){
 return play.flatMap(e=>{
  if(!e.time||e.readiness==='Proposed'||e.readiness==='Completed'||e.teamStatus==='completed'||e.matchNeedsReply||e.readiness.startsWith('No reply yet'))return []
  const stamp=(time:string)=>e.timeZone?eventCalendarStart(e.date,time.slice(0,5),e.timeZone)?.getTime():Date.parse(e.date+'T'+time.slice(0,5))
  const start=e.groupPractice?Date.parse(e.groupPractice.startsAt):stamp(e.time)
  if(start==null||!Number.isFinite(start))return []
  const end=e.endTime?stamp(e.endTime):undefined
  return [{key:e.key,event:e,start,finish:end&&end>start?end:null,end:end&&end>start?end:start+1}]
 }).sort((a,b)=>a.start-b.start)
}

export function scheduleSummary(events:CalendarOccurrence[]){
 const play=events.filter(playing)
 const slots=scheduleSlots(play)
 const conflicts=new Set<string>()
 const warnings=new Map<string,ScheduleWarning>()
 let latest:typeof slots[number]|undefined
 for(const slot of slots){
  if(latest&&slot.start<latest.end){
   conflicts.add(latest.key);conflicts.add(slot.key)
   const label=latest.start===slot.start?'Same start time':'Schedule overlap'
   if(!warnings.has(latest.key))warnings.set(latest.key,{kind:'overlap',other:slot.event,label})
   warnings.set(slot.key,{kind:'overlap',other:latest.event,label})
  }
  if(!latest||slot.end>latest.end)latest=slot
 }
 for(let i=1;i<slots.length;i++){
  const a=slots[i-1],b=slots[i]
  const gap=(b.start-(a.finish??a.start))/60000
  if(gap<0||gap>=30||a.start===b.start)continue
  const from=venue(a.event.location),to=venue(b.event.location)
  if(!from||!to||from===to)continue
  const label=a.finish===null?'Starts '+gap+' min apart':gap===0?'No travel gap':gap+' min between events'
  if(!warnings.has(a.key))warnings.set(a.key,{kind:'travel',other:b.event,label})
  if(!warnings.has(b.key))warnings.set(b.key,{kind:'travel',other:a.event,label})
 }
 return {conflicts,warnings,days:new Set(play.map(e=>e.date)).size,play:play.length}
}

// Add opt-in reminders to timed events only. Preserve all-day dates and escaped text.
export function withCalendarAlerts(file:string,minutes:string){
 if(!['15','30','60'].includes(minutes))return file
 return file.replace(/^BEGIN:VEVENT\r\n[\s\S]*?^END:VEVENT(?=\r?$)/gm,entry=>{
  if(!/^DTSTART(?:;[^:\r\n]*)?:\d{8}T/m.test(entry))return entry
  return entry.slice(0,-10)+[
   'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Tennis starts soon',
   'TRIGGER:-PT'+minutes+'M','END:VALARM','END:VEVENT',
  ].join('\r\n')
 })
}

export function calendarCountdown(event:CalendarOccurrence,now:Date){
 if(!event.time||!playing(event)||event.readiness==='Proposed')return ''
 const time=event.time.slice(0,5)
 const instant=event.groupPractice??event.chatHit
 const start=instant?Date.parse(instant.startsAt):event.timeZone
  ?eventCalendarStart(event.date,time,event.timeZone)?.getTime():Date.parse(event.date+'T'+time)
 if(start==null||!Number.isFinite(start))return ''
 const minutes=Math.ceil((start-now.getTime())/60000)
 if(minutes<0||minutes>=1440)return ''
 if(!minutes)return 'Starting now'
 const hours=Math.floor(minutes/60),rest=minutes%60
 return 'In '+[hours?hours+'h':'',rest?rest+'m':''].filter(Boolean).join(' ')
}
