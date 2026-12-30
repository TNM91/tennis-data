import {hitOption} from './chat-hit-contract'
import {isValidCalendarDate} from './calendar-date'
import {teamChatMessageId} from './team-chat-cursor'
import {updateTimestamp} from './native-updates-contract'
import {lineupRecord} from './native-captain-lineup-contract'

export const partnerTimesHeader='X-TiQ-Partner-Times'
export type PartnerStatus='ready'|'waiting'|'invited'|'different'|'matched'|'paused'
export type PartnerPick={start:string;local:string}
export type PartnerRequest=
 | {action:'time_check';id:string}
 | {action:'time_pick';id:string;revision:string|null;picks:PartnerPick[]}
 | {action:'time_stop';id:string;revision:string}
export type PartnerTimes={id:string;mine:string[];shared:string[];revision:string|null;retryAt:string|null;partnerIn:boolean}
export function partnerStatus(v:unknown):PartnerStatus|undefined{
 if(v==='ready'||v==='waiting'||v==='invited'||v==='different'||v==='matched'||v==='paused')return v
}
export function partnerState(data:PartnerTimes):PartnerStatus{
 if(!data.mine.length&&data.retryAt&&Date.parse(data.retryAt)>Date.now())return 'paused'
 return !data.mine.length?(data.partnerIn?'invited':'ready'):!data.partnerIn?'waiting':data.shared.length?'matched':'different'
}

function invalid():never{throw Error('Check your selected times.')}
function readStart(raw:unknown){
 const start=hitOption(raw).startsAt
 if(raw!==start)invalid()
 return start
}
export function readPartnerRequest(row:Record<string,unknown>):PartnerRequest{
 const {action,id,revision}=row
 if(!teamChatMessageId(id))invalid()
 const length=Object.keys(row).length
 if(action==='time_check'&&length===2)return {action,id}
 if(action==='time_stop'&&length===3&&teamChatMessageId(revision))return {action,id,revision}
 if(action!=='time_pick'||length!==4||revision!==null&&!teamChatMessageId(revision)||
    !Array.isArray(row.picks)||!row.picks.length||row.picks.length>3)invalid()
 const picks=row.picks.map(raw=>{
  const pick=lineupRecord(raw)
  const start=readStart(pick.start)
  const local=pick.local
  if(Object.keys(pick).length!==2||typeof local!=='string'||!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(local)||
   !isValidCalendarDate(local.slice(0,10))||Math.abs(Date.parse(local+'Z')-Date.parse(start))>14*3600000)invalid()
  return {start,local}
 })
 if(new Set(picks.map(p=>p.start)).size!==picks.length)invalid()
 return {action,id,revision,picks}
}
function times(value:unknown){
 if(!Array.isArray(value)||value.length>3)invalid()
 const result=value.map(readStart)
 if(new Set(result).size!==result.length)invalid()
 return result.sort()
}
// Explicit allowlist on both sides of the wire. Never forward raw RPC output.
export function readPartnerTimes(value:unknown,id:string):PartnerTimes{
 const r=lineupRecord(value)
 const mine=times(r.mine),shared=times(r.shared)
 if(r.id!==id||!teamChatMessageId(id)||typeof r.partnerIn!=='boolean'||
   (r.revision!==null||mine.length>0)&&!teamChatMessageId(r.revision)||
   r.retryAt!==null&&!updateTimestamp(r.retryAt)||shared.some(s=>!r.partnerIn||!mine.includes(s)))invalid()
 return {id,mine,shared,revision:r.revision as string|null,retryAt:r.retryAt,partnerIn:r.partnerIn}
}
