import type {PlayerPractice} from './native-player-practice-contract'
import {buildPracticeCalendarRange,buildPracticeGoogleCalendarHref} from './captain-practice-rsvp'
import {extractCaptainPracticeFocus} from './captain-practice-invite'

export const playerPracticeCalendarPath='/api/mobile/practices/calendar.ics'
const minute=(value:string)=>/^(\d{1,2}:\d{2})(?::00(?:\.0+)?)?$/.exec(value)?.[1].padStart(5,'0')||''

export function playerPracticeCalendarPreview(p:PlayerPractice,teamName:string){
 if(!['proposed','confirmed'].includes(p.status))return null
 const time=minute(p.time),end=minute(p.endTime)
 if(!time||p.endTime&&!end)return null
 const range=buildPracticeCalendarRange(p.date,time,end)
 if(!range)return null
 const endTime=range.end.slice(9,11)+':'+range.end.slice(11,13)
 if(end&&end!==endTime)return null
 const input={title:p.title,teamName,scheduledDate:p.date,scheduledTime:time,scheduledEndTime:end,facility:p.facility,notes:extractCaptainPracticeFocus(p.focus)}
 return {input,endTime,estimatedEnd:!end,googleUrl:buildPracticeGoogleCalendarHref(input)}
}

export function samePlayerPracticeTravel(a:PlayerPractice,b:PlayerPractice){
 return a.id===b.id&&a.updatedAt===b.updatedAt&&a.status===b.status&&
  (['title','date','time','endTime','facility','focus'] as const).every(key=>a[key]===b[key])
}
