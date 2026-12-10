import {lineupRecord} from './native-captain-lineup-contract'
import {isValidCalendarDate} from './calendar-date'

export type ScheduleSnapshot={date:string;time:string;endTime:string;facility:string;status:string;court?:string;zone?:string}
export type ScheduleChange={id:string;changedAt:string;reason:string;before:ScheduleSnapshot;after:ScheduleSnapshot}
export type ScheduleChanges={available:false}|{available:true;revision:string;baseline:'confirmed'|'previous'|'none';comparison?:ScheduleChange;entries:ScheduleChange[];limited:boolean}
const text=(value:unknown,max:number)=>{if(typeof value!=='string'||value.length>max||/\p{Cc}/u.test(value))throw Error('Schedule changes unavailable.');return value}
export function scheduleChangeReason(value:unknown){return text(value,200).trim()}
export function readScheduleSnapshot(value:unknown):ScheduleSnapshot{
 const row=lineupRecord(value),date=text(row.date,10),time=text(row.time,5),endTime=text(row.endTime,5)
 if(date&&!isValidCalendarDate(date)||[time,endTime].some(value=>value&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)))throw Error('Schedule changes unavailable.')
 return {date,time,endTime,facility:text(row.facility,500),status:text(row.status,40),...(row.court!==undefined?{court:text(row.court,40)}:{}),...(row.zone!==undefined?{zone:text(row.zone,100)}:{})}
}
const fields=['date','time','endTime','facility','court','zone','status'] as const
export function sameScheduleDetails(a:ScheduleSnapshot,b:ScheduleSnapshot){return fields.every(key=>(a[key]||'')===(b[key]||''))}
/** Completion changes a confirmation digest, but does not move the match. */
export function sameScheduleSlot(a:ScheduleSnapshot,b:ScheduleSnapshot){return fields.filter(key=>key!=='status').every(key=>(a[key]||'')===(b[key]||''))}
export function readScheduleChanges(value:unknown,revision:string,current:ScheduleSnapshot):ScheduleChanges{
 const row=lineupRecord(value)
 if(row.available===false)return {available:false}
 if(row.available!==true||row.revision!==revision||!['confirmed','previous','none'].includes(String(row.baseline))||typeof row.limited!=='boolean'||!Array.isArray(row.entries)||row.entries.length>20)throw Error('Schedule changes unavailable.')
 function change(value:unknown):ScheduleChange{
  const item=lineupRecord(value),id=text(item.id,24),changedAt=text(item.changedAt,40)
  if(!/^\d{1,20}$/.test(id)||!Number.isFinite(Date.parse(changedAt)))throw Error('Schedule changes unavailable.')
  const before=readScheduleSnapshot(item.before),after=readScheduleSnapshot(item.after)
  if(sameScheduleDetails(before,after))throw Error('Schedule changes unavailable.')
  return {id,changedAt,reason:scheduleChangeReason(item.reason),before,after}
 }
 const entries=row.entries.map(change)
 if(new Set(entries.map(item=>item.id)).size!==entries.length||entries.some((item,index)=>index>0&&(BigInt(entries[index-1].id)<=BigInt(item.id)||Date.parse(entries[index-1].changedAt)<Date.parse(item.changedAt))))throw Error('Schedule changes unavailable.')
 const comparison=row.comparison===undefined?undefined:change(row.comparison)
 if(row.baseline==='none'&&comparison||row.baseline!=='none'&&!comparison||comparison&&!sameScheduleDetails(comparison.after,current))throw Error('Schedule changes unavailable.')
 return {available:true,revision,baseline:row.baseline as 'confirmed'|'previous'|'none',...(comparison?{comparison}:{}),entries,limited:row.limited}
}
