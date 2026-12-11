import {lineupRecord} from './native-captain-lineup-contract'
import {ackSelection,readScheduleAcknowledgement,type ScheduleAcknowledgement} from './native-schedule-acknowledgement'
import {tournamentDraftRevision} from './native-tournament-draft-contract'

export type ScheduleRequestSource='league'|'tournament'
export type ScheduleRequestState='pending'|'resolved'|'declined'|'withdrawn'
export type ScheduleRequest={id:string;version:string;resource:string;title:string;name:string;requestedAt:string;state:ScheduleRequestState;reason:string;availability:string;reply:string;changed:boolean;own:boolean}
export type ScheduleRequestView={owner:string;source:ScheduleRequestSource;resource:string;queue:boolean;requests:ScheduleRequest[];more:boolean;next:string|null;receipt:string|null;confirmation?:ScheduleAcknowledgement;canRequest:boolean}
export type ScheduleRequestWrite={action:'create';request:string;revision:string;reason:string;availability:string}|{action:'decline'|'resolve'|'withdraw';request:string;id:string;version:string;revision:string;reply:string}
const text=(value:unknown,max:number)=>{if(typeof value!=='string'||value.length>max||/\p{Cc}/u.test(value))throw Error('Check the request details.');return value.trim()}
export function requestCompetition(source:unknown,id:unknown){
 if(source!=='league'&&source!=='tournament'||typeof id!=='string'||!(source==='league'?/^tiq-native-league-[a-f0-9-]{36}$/.test(id):tournamentDraftRevision(id)))throw Error('Choose a competition.')
 return {source,id} as {source:ScheduleRequestSource;id:string}
}
export function readScheduleRequestWrite(value:unknown):ScheduleRequestWrite{
 const r=lineupRecord(value),keys=Object.keys(r).sort().join('|')
 if(!tournamentDraftRevision(r.request)||typeof r.revision!=='string'||!/^[a-f0-9]{32}$/.test(r.revision))throw Error('Review the current schedule.')
 if(r.action==='create'){
  if(keys!==['action','request','revision','reason','availability'].sort().join('|'))throw Error('Check the request details.')
  const reason=text(r.reason,300),availability=text(r.availability,200);if(!reason)throw Error('Add a short reason.')
  return {action:r.action,request:r.request,revision:r.revision,reason,availability}
 }
 if(!['decline','resolve','withdraw'].includes(String(r.action))||keys!==['action','request','id','version','revision','reply'].sort().join('|')||!tournamentDraftRevision(r.id)||typeof r.version!=='string'||!Number.isFinite(Date.parse(r.version)))throw Error('Review the current request.')
 const reply=text(r.reply,300);if(r.action!=='withdraw'&&!reply)throw Error('Add a reply for the requester.')
 return {action:r.action as 'decline'|'resolve'|'withdraw',request:r.request,id:r.id,version:r.version,revision:r.revision,reply}
}
export function readScheduleRequestView(value:unknown,owner:string,source:ScheduleRequestSource,resource:string,queue=false):ScheduleRequestView{
 const r=lineupRecord(value)
 if(r.owner!==owner||!owner||r.source!==source||r.resource!==resource||r.queue!==queue||typeof r.more!=='boolean'||typeof r.canRequest!=='boolean'||!Array.isArray(r.requests)||r.requests.length>50||r.receipt!==null&&!tournamentDraftRevision(r.receipt)||r.next!==null&&!tournamentDraftRevision(r.next)||queue&&r.more!==(r.next!==null)||!queue&&r.next!==null)throw Error('Schedule requests unavailable.')
 const confirmation=queue?undefined:readScheduleAcknowledgement(r.confirmation,owner,source,resource)
 if(confirmation&&'round' in confirmation||!queue&&!confirmation||queue&&r.canRequest||r.canRequest&&(!confirmation||!confirmation.open||!confirmation.canAcknowledge||confirmation.manager))throw Error('Schedule request access changed.')
 const seen=new Set<string>()
 const requests=r.requests.map(value=>{
  const item=lineupRecord(value);ackSelection(source,item.resource)
  if(!tournamentDraftRevision(item.id)||seen.has(item.id)||!['pending','resolved','declined','withdrawn'].includes(String(item.state))||typeof item.changed!=='boolean'||typeof item.own!=='boolean'||typeof item.version!=='string'||!Number.isFinite(Date.parse(item.version))||typeof item.requestedAt!=='string'||!Number.isFinite(Date.parse(item.requestedAt))||!queue&&item.resource!==resource||!queue&&!confirmation?.manager&&!item.own)throw Error('Schedule request changed.')
  seen.add(item.id)
  return {id:item.id,version:item.version,resource:item.resource as string,title:text(item.title,500),name:text(item.name,400),requestedAt:item.requestedAt,state:item.state as ScheduleRequestState,reason:text(item.reason,300),availability:text(item.availability,200),reply:text(item.reply,300),changed:item.changed,own:item.own}
 })
 return {owner,source,resource,queue,requests,more:r.more,next:r.next as string|null,receipt:r.receipt as string|null,canRequest:r.canRequest,...(confirmation?{confirmation:confirmation as ScheduleAcknowledgement}:{})}
}
