import {eventCalendarStart} from './calendar-date'
import {buildTennisCalendarFeed} from './tiq-league-schedule-calendar'
import {fixtureId,readReviewedNextMatch} from './team-fixtures-contract'

export function teamSeasonCalendar(team:string,fixtures:{id:string;match:unknown}[]){
 const ids=new Set<string>()
 let timeZone=''
 const events=fixtures.map(({id,match})=>{
  const m=readReviewedNextMatch(match)
  if(!fixtureId(id)||ids.has(id)||!m)throw Error('Check season fixtures.')
  ids.add(id)
  timeZone ||= m.timeZone
  const startsAt=m.time?eventCalendarStart(m.date,m.time,m.timeZone):null
  if(m.time&&!startsAt)throw Error('Check match time.')
  const side=m.side==='home'?'Home · ':m.side==='away'?'Away · ':''
  return {id:'season-'+id,title:side+team+' vs '+m.opponent,date:m.date,location:m.facility,...(startsAt?{startsAt}:{})}
 })
 return buildTennisCalendarFeed(events,{calendarName:team+' · Team season',timeZone})
}
