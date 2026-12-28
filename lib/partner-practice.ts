import {isValidCalendarDate} from './calendar-date'
import {hittingPlanStart} from './hitting-plan'
import {listedHittingClub} from './hitting-clubs'
import {firstPartyPersonalCalendarId} from './native-calendar-contract'
import {updateTimestamp} from './native-updates-contract'
import {teamChatMessageId} from './team-chat-cursor'
import {tiqSkills} from './tiq-assessment-skills'

export const partnerPracticeHeader='X-TiQ-Partner-Practice'
type Slot={date:string;time:string}
export type PracticeShare=Slot&{event:string;updatedAt:string;cardId:string;recipient:string;clubId?:string}
export type PartnerOffer=Slot&{id:string;by:string;cardId:string;clubId?:string;focus?:string}
export const practiceArrivals={way:'On my way',here:'I’m here',late:'Running late'} as const
export type PracticeArrival=keyof typeof practiceArrivals
export type PartnerLead=0|30|60|120
export type PartnerSession=Slot&{
 id:string;revision:string;cardId:string;clubId?:string;phase:'scheduled'|'arriving'|'playing'|'recap'
 phone:boolean;muted:boolean;minutes:PartnerLead;arrival?:PracticeArrival;partnerArrival?:PracticeArrival
 shared:boolean;partnerShared:boolean;nextFocus?:string;focus?:string
}
export type PartnerUpdate={room:string;id:string;practice:string;revision:string}&(
 |{action:'partner_reminder';minutes:PartnerLead}
 |{action:'partner_arrival';arrival:PracticeArrival}
 |{action:'partner_again';cardId:string;clubId?:string;focus:string}&Slot
 |{action:'partner_recap';win:string;next:string})
export type PracticeReply={action:'partner_reply';room:string;id:string;offer:string}&(
 |{response:'accept'|'decline'|'withdraw'}
 |{response:'suggest'}&Slot)

function record(raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Check the practice invitation.')
 return raw as Record<string,unknown>
}
function identifier(value:unknown){
 if(!teamChatMessageId(value))throw Error('Check the invitation.')
 return value.toLowerCase()
}
function slot({date,time}:Record<string,unknown>,requireTime=false){
 if(typeof date!=='string'||!isValidCalendarDate(date)||typeof time!=='string'||
  (requireTime||time!=='')&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!hittingPlanStart({date,time})))
  throw Error('Choose a valid date and time.')
 return {date,time}
}
export function partnerSkill(cardId:string){
 const skill=tiqSkills.find(s=>s.drill.id===cardId)
 if(!skill)throw Error('This drill is unavailable.')
 return skill
}
function details(row:Record<string,unknown>){
 const {cardId,clubId}=row
 if(typeof cardId!=='string'||clubId!==undefined&&(typeof clubId!=='string'||!listedHittingClub(clubId)))throw Error('Check the practice details.')
 return {...slot(row),cardId:partnerSkill(cardId).drill.id,...(typeof clubId==='string'?{clubId}:{})}
}
export function readPracticeShare(raw:unknown):PracticeShare{
 const row=record(raw),{event,updatedAt}=row
 if(typeof event!=='string'||!firstPartyPersonalCalendarId(event)||!updateTimestamp(updatedAt)||
   Object.keys(row).some(k=>!['event','updatedAt','recipient','cardId','clubId','date','time'].includes(k)))
  throw Error('Review your saved practice.')
 return {...details(row),event,updatedAt,recipient:identifier(row.recipient)}
}
export function readPartnerOffer(raw:unknown):PartnerOffer{
 const row=record(raw)
 return {...details(row),id:identifier(row.id),by:identifier(row.by),...(row.focus!==undefined?{focus:practiceFocus(row.focus)}:{})}
}
function practiceFocus(value:unknown){
 if(typeof value!=='string'||!value.trim()||value.length>160||/\p{Cc}/u.test(value))throw Error('Add a focus for next time in 160 characters or fewer.')
 return value.trim()
}
function arrival(value:unknown){
 if(value!=='way'&&value!=='here'&&value!=='late')throw Error('Choose your arrival status.')
 return value
}
function lead(value:unknown):PartnerLead{
 if(value!==0&&value!==30&&value!==60&&value!==120)throw Error('Choose your practice reminder.')
 return value
}
export function readPartnerSessions(raw:unknown):PartnerSession[]{
 if(!Array.isArray(raw)||raw.length>8)throw Error('Check your practices.')
 const seen=new Set<string>()
 return raw.map(item=>{
  const row=record(item),id=identifier(row.id)
  const {phase,shared,partnerShared,phone,muted}=row
  if(seen.has(id)||phase!=='scheduled'&&phase!=='arriving'&&phase!=='playing'&&phase!=='recap'||
   typeof shared!=='boolean'||typeof partnerShared!=='boolean'||typeof phone!=='boolean'||typeof muted!=='boolean')
   throw Error('Check your practices.')
  seen.add(id)
  return {...details(row),id,revision:identifier(row.revision),phase,shared,partnerShared,phone,muted,minutes:lead(row.minutes),
    ...(shared&&row.nextFocus!==undefined?{nextFocus:practiceFocus(row.nextFocus)}:{}),
    ...(row.focus!==undefined?{focus:practiceFocus(row.focus)}:{}),
    ...(row.arrival!==undefined?{arrival:arrival(row.arrival)}:{}),
    ...(row.partnerArrival!==undefined?{partnerArrival:arrival(row.partnerArrival)}:{})}
 })
}
export function readPartnerUpdate(value:unknown):PartnerUpdate{
 const row=record(value),{action}=row
 const common={room:identifier(row.room),practice:identifier(row.practice),id:identifier(row.id),revision:identifier(row.revision)}
 const size=Object.keys(row).length
 if(common.id===common.revision||common.id===common.practice)throw Error('Refresh this practice.')
 if(action==='partner_reminder'&&size===6)return {...common,action,minutes:lead(row.minutes)}
 if(action==='partner_arrival'&&size===6)return {...common,action,arrival:arrival(row.arrival)}
 if(action==='partner_again'&&size===(row.clubId===undefined?9:10)){
  return {...common,action,...details(row),focus:practiceFocus(row.focus)}
 }
 if(action==='partner_recap'&&size===7){
  const line=(text:unknown)=>{
   if(typeof text!=='string'||!text.trim()||text.length>160||/\p{Cc}/u.test(text))throw Error('Add a short highlight and a focus for next time.')
   return text.trim()
  }
  return {...common,action,win:line(row.win),next:line(row.next)}
 }
 throw Error('Check the practice update.')
}
export function readPracticeReply(raw:unknown):PracticeReply{
 const row=record(raw),{response}=row
 const base={action:'partner_reply' as const,room:identifier(row.room),id:identifier(row.id),offer:identifier(row.offer)}
 if(row.action!=='partner_reply'||base.offer===base.id)throw Error('Review the invitation.')
 if(response==='suggest'&&Object.keys(row).length===7)return {...base,response,...slot(row,true)}
 if((response==='accept'||response==='decline'||response==='withdraw')&&Object.keys(row).length===5)return {...base,response}
 throw Error('Choose a practice reply.')
}
