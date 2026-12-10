import type {ScheduleAcknowledgement} from '../../lib/native-schedule-acknowledgement'
import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'
import {formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {scheduleConfirmationUrl} from '../../lib/schedule-confirmation-link'
import {scheduleChangeSummary} from './schedule-changes'

export type ConfirmationFollowup={owner:string;source:string;resource:string;revision:string;name:string;linked:boolean;text:string}
export function confirmationFollowup(item:ScheduleAcknowledgement,name:string):ConfirmationFollowup|null{
 const s=item.snapshot,targets=item.groups.filter(group=>group.name===name)
 if(!name.trim()||!item.manager||!item.open||targets.length!==1||targets[0].acknowledged||!isValidCalendarDate(s.date)||
  !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)||!!s.endTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.endTime)||!s.facility.trim()||s.court===''||['completed','cancelled'].includes(s.status))return null
 const target=targets[0],when=[formatCalendarDay(s.date),formatTournamentEventTime(s.time),s.endTime?'ends '+formatTournamentEventTime(s.endTime):'',s.zone||''].filter(Boolean).join(' · ')
 let url=''
 try{if(target.linked)url=scheduleConfirmationUrl(item.source,item.resource)}catch{return null}
 const change=item.changes?.available&&item.changes.revision===item.revision?item.changes.comparison:undefined
 const text=[`Hi ${target.name},`,target.linked?"Please confirm you've seen these tennis schedule details.":'Please reply to confirm these tennis schedule details.',item.title,change?'Latest recorded change:\n'+scheduleChangeSummary(change):'',change?.reason?'Organizer note: '+change.reason:'',`When: ${when}`,`Where: ${s.facility}`,s.court?`Court: ${s.court}`:'',target.linked?'Open and confirm in TenAceIQ: '+url:'Reply to your captain or organizer. Your reply will not be recorded as an app confirmation.','Please update your RSVP separately if your availability has changed.'].filter(Boolean).join('\n')
 return {owner:item.owner,source:item.source,resource:item.resource,revision:item.revision,name:target.name,linked:target.linked,text}
}

export async function reviewedConfirmationFollowup(reviewed:ConfirmationFollowup,read:()=>Promise<ScheduleAcknowledgement>,current:()=>boolean,deliver:(draft:ConfirmationFollowup)=>Promise<void>){
 if(!current())throw Error('Your account changed. Reopen this schedule.')
 const item=await read()
 if(!current())throw Error('Your account changed. Reopen this schedule.')
 const fresh=confirmationFollowup(item,reviewed.name)
 if(!fresh||JSON.stringify(fresh)!==JSON.stringify(reviewed))return {done:false,item}
 await deliver(fresh)
 return {done:true,item}
}
