import {eventCalendarStart} from '../../lib/calendar-date'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'

export function nextMatchTime(match:ReviewedNextMatch){
 const start=eventCalendarStart(match.date,match.time,match.timeZone)
 return start?new Intl.DateTimeFormat(undefined,{
  timeZone:match.timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short',
 }).format(start):''
}
