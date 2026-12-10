import {lineupRecord} from './native-captain-lineup-contract'
import {tournamentDraftRevision} from './native-tournament-draft-contract'
import {tournamentMatchId} from './native-tournament-plan-contract'
import {readScheduleChanges,type ScheduleChanges,type ScheduleSnapshot} from './native-schedule-change-contract'
export type AckSource='practice'|'league'|'tournament'
export type AckGroup={name:string;linked:boolean;acknowledged:boolean}
export type ScheduleAcknowledgement={owner:string;source:AckSource;resource:string;title:string;revision:string;snapshot:ScheduleSnapshot;open:boolean;canAcknowledge:boolean;manager:boolean;acknowledged:boolean;previouslyAcknowledged:boolean;acknowledgedAt:string|null;groups:AckGroup[];changes?:ScheduleChanges}
export type RoundAcknowledgements={owner:string;source:'league';resource:string;title:string;round:ScheduleAcknowledgement[];more:boolean}
export function ackSelection(source:unknown,resource:unknown){
 if(!['practice','league','tournament'].includes(String(source))||typeof resource!=='string'||resource.length>160)throw Error('Choose a schedule.')
 if(source==='league'&&/^round:tiq-native-league-[a-f0-9-]{36}$/.test(resource))return {source:source as AckSource,resource}
 if(source==='practice'||source==='league'){if(!tournamentDraftRevision(resource))throw Error('Choose a scheduled event.')}
 else{const [division,match,...extra]=resource.split(':');if(!/^tiq-native-division-[a-f0-9-]{36}$/.test(division)||!tournamentMatchId(match)||extra.length)throw Error('Choose a match.')}
 return {source:source as AckSource,resource}
}
const text=(v:unknown,max=300)=>{if(typeof v!=='string'||v.length>max||/\p{Cc}/u.test(v))throw Error('Schedule details unavailable.');return v}
const boolean=(v:unknown)=>{if(typeof v!=='boolean')throw Error('Schedule confirmation unavailable.');return v}
export function readScheduleAcknowledgement(value:unknown,owner:string,source:AckSource,resource:string):ScheduleAcknowledgement|RoundAcknowledgements{
 const r=lineupRecord(value)
 if(r.owner!==owner||r.source!==source||r.resource!==resource||!owner)throw Error('Schedule account changed.')
 if(resource.startsWith('round:')){
  if(source!=='league'||!Array.isArray(r.round)||r.round.length>25)throw Error('Round readiness unavailable.')
  const round=r.round.map(value=>{const row=lineupRecord(value);ackSelection('league',row.resource);const parsed=readScheduleAcknowledgement(value,owner,'league',String(row.resource));if('round' in parsed)throw Error('Invalid round.');return parsed})
  if(new Set(round.map(r=>r.resource)).size!==round.length)throw Error('Ambiguous round.')
  return {owner,source,resource,title:text(r.title,240),round,more:boolean(r.more)}
 }
 if(typeof r.revision!=='string'||!/^[a-f0-9]{32}$/.test(r.revision)||r.acknowledgedAt!==null&&(typeof r.acknowledgedAt!=='string'||!Number.isFinite(Date.parse(r.acknowledgedAt)))||!Array.isArray(r.groups)||r.groups.length>250)throw Error('Schedule confirmation unavailable.')
 const snapshot=lineupRecord(r.snapshot),groups=r.groups.map(value=>{const g=lineupRecord(value);return {name:text(g.name,200),linked:boolean(g.linked),acknowledged:boolean(g.acknowledged)}})
 if(r.manager!==true&&groups.length)throw Error('Schedule group access changed.')
 const details={date:text(snapshot.date,10),time:text(snapshot.time,5),endTime:text(snapshot.endTime,5),facility:text(snapshot.facility,500),status:text(snapshot.status,40),...(snapshot.court!==undefined?{court:text(snapshot.court,40)}:{}),...(snapshot.zone!==undefined?{zone:text(snapshot.zone,100)}:{})}
 let changes:ScheduleChanges|undefined
 if(r.changes!==undefined){try{changes=readScheduleChanges(r.changes,r.revision,details)}catch{changes={available:false}}}
 return {owner,source,resource,title:text(r.title,500),revision:r.revision,snapshot:details,open:boolean(r.open),canAcknowledge:boolean(r.canAcknowledge),manager:boolean(r.manager),acknowledged:boolean(r.acknowledged),previouslyAcknowledged:boolean(r.previouslyAcknowledged),acknowledgedAt:r.acknowledgedAt as string|null,groups,...(changes?{changes}:{})}
}
