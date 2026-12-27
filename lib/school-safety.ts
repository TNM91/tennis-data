import {isConcern,type Concern} from './school-guardian'
import {uuid} from './school-practice'

export type SafetyView='open'|'links'|'history'
export type ReviewAction='contact'|'review'
export const reviewPageSize=20
type Report={id:string;topic:Concern;school:string}
type OpenReport=Report & {created_at:string}
type ReviewEvent=Report & {happened:string;event:'received'|'contact'|'reviewed';mine:boolean}
type LinkCounts={school:string;guardian:number;athlete:number;paused:number;expired:number}
export type SafetyPage={total:number;offset:number} & (
 | {view:'open';rows:OpenReport[]}
 | {view:'history';rows:ReviewEvent[]}
 | {view:'links';rows:LinkCounts[]}
)

const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0
const date=(d:unknown):d is string=>typeof d==='string'&&Number.isFinite(Date.parse(d))
function schoolLabel(value:unknown){
 if(typeof value!=='string'||!value.trim()||value.length>96)throw Error('Invalid school')
 return value
}
function report({id,school,topic}:Record<string,unknown>):Report{
 if(!uuid(id)||!isConcern(topic))throw Error('Invalid report')
 return {id,school:schoolLabel(school),topic}
}

// Rebuild each response from an allowlist. The contact address belongs only
// to the separate, audited disclosure response, never to a list or timeline.
export function safetyPage(view:SafetyView,offset:number,data:{total:unknown;rows:unknown}):SafetyPage{
 const {total,rows}=data
 if(!count(total)||!Array.isArray(rows)||rows.length!==Math.min(reviewPageSize,Math.max(0,total-offset)))
  throw Error('Invalid page')
 if(view==='open')return {view,total,offset,rows:rows.map(entry=>{
  if(!date(entry.created_at))throw Error('Invalid received date')
  return {...report(entry),created_at:entry.created_at}
 })}
 if(view==='history')return {view,total,offset,rows:rows.map(entry=>{
  const {happened,event,mine}=entry
  if(!date(happened)||typeof mine!=='boolean'||!['received','contact','reviewed'].includes(event))
   throw Error('Invalid event')
  return {...report(entry),happened,event,mine}
 })}
 return {view,total,offset,rows:rows.map(({school,guardian,athlete,paused,expired})=>{
  if(!count(guardian)||!count(athlete)||!count(paused)||!count(expired))throw Error('Invalid count')
  return {school:schoolLabel(school),guardian,athlete,paused,expired}
 })}
}
