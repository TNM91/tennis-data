import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'
import {hittingPlanConfirmed,hittingPlanStart,hittingPlanTimeZone,type HittingPlan} from '../../lib/hitting-plan'
import type {ExploreCourt} from './explore-court-catalog'
import {listedHittingClub} from '../../lib/hitting-clubs'

const courtTimeFormat=new Intl.DateTimeFormat('en-US',{timeZone:hittingPlanTimeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'})

function courtSchedule(schedule:{date:string;time:string}){
 const date=isValidCalendarDate(schedule.date)?formatCalendarDay(schedule.date):''
 const start=date&&schedule.time?hittingPlanStart(schedule):null
 const when=date?` on ${date}${start?' at '+courtTimeFormat.format(start):''}`:''
 return {when,start}
}

export function courtInviteMessage(court:ExploreCourt,schedule:{date:string;time:string;hittingPlan?:HittingPlan}){
 const {when,start}=courtSchedule(schedule)
 const body=start&&hittingPlanConfirmed(schedule)
  ?`Tennis at ${court.name}${when}.`
  :`Want to hit at ${court.name}${when}?${start?'':' What time works for you?'}`
 // The link contains only a known club ID. The time stays in the reviewed message.
 const club=listedHittingClub(court.id)
 if(!club||club.destination!==court.destination)throw Error('Choose a listed tennis club.')
 return {body,directions:`https://www.tenaceiq.com/hit/${club.id}`,start}
}

export function courtCancellationMessage(court:ExploreCourt,schedule:{date:string;time:string}){
 const {when,start}=courtSchedule(schedule)
 if(start)return `Our tennis hit at ${court.name}${when} is canceled.`
}
