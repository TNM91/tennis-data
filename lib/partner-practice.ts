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
export type PartnerOffer=Slot&{id:string;by:string;cardId:string;clubId?:string}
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
 return {...details(row),id:identifier(row.id),by:identifier(row.by)}
}
export function readPracticeReply(raw:unknown):PracticeReply{
 const row=record(raw),{response}=row
 const base={action:'partner_reply' as const,room:identifier(row.room),id:identifier(row.id),offer:identifier(row.offer)}
 if(row.action!=='partner_reply'||base.offer===base.id)throw Error('Review the invitation.')
 if(response==='suggest'&&Object.keys(row).length===7)return {...base,response,...slot(row,true)}
 if((response==='accept'||response==='decline'||response==='withdraw')&&Object.keys(row).length===5)return {...base,response}
 throw Error('Choose a practice reply.')
}
