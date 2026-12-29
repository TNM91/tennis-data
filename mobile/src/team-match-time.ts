import {eventCalendarStart} from '../../lib/calendar-date'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'

const venueZones=new Map([
 ['America/New_York','Eastern · New York'],['America/Chicago','Central · Chicago'],
 ['America/Denver','Mountain · Denver'],['America/Phoenix','Arizona · Phoenix'],
 ['America/Los_Angeles','Pacific · Los Angeles'],['America/Anchorage','Alaska · Anchorage'],
 ['Pacific/Honolulu','Hawaii · Honolulu'],
])
export function venueZoneName(zone:string){return venueZones.get(zone)??zone.replaceAll('_',' ')}

export function nextMatchTime(match:ReviewedNextMatch){
 const start=eventCalendarStart(match.date,match.time,match.timeZone)
 return start?new Intl.DateTimeFormat(undefined,{
  timeZone:match.timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short',
 }).format(start):''
}
