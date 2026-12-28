import {isValidCalendarDate} from './calendar-date'
import {scorecardFocusOptions} from './level-up/scorecard-practice'
import {tiqSkills} from './tiq-assessment-skills'

// Match tags refer to one version of one scorecard. Only closed choices
// may leave the device. Never accept identity, scores or free text.
export type ProgressItems=Record<string,string>
export type ProgressCopy<T=ProgressItems>={revision:string;savedAt:string;items:T}
export type ProgressWrite<T=ProgressItems>={kind:'save';expected:string|null;items:T}|{kind:'remove';expected:string}
export const milestoneIds=['consistency','improvement','performance','record'] as const
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const skill=(id:string)=>tiqSkills.some(s=>s.id===id)
function invalid():never{throw Error('Invalid private progress.')}
function object(raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))invalid()
 return raw as Record<string,unknown>
}
function revision(raw:unknown){
 if(typeof raw!=='string'||!uuid.test(raw))invalid()
 return raw
}
export function readProgressItems(raw:unknown):ProgressItems{
 const items:ProgressItems={}
 let priorities=0,matches=0
 for(const [key,value] of Object.entries(object(raw))){
  if(typeof value!=='string'||value.length>48)invalid()
  if(/^review:[a-f0-9]{64}$/.test(key)){
   const [best,work,mood,...rest]=value.split('|')
   if(rest.length||!(best||work||mood)||(best&&!skill(best))||(work&&!skill(work))||
    !['','Composed','Mixed','Rushed'].includes(mood))invalid()
   matches++
  }else if(/^warmup:[a-f0-9]{64}$/.test(key)){
   if(!scorecardFocusOptions.some(s=>s.cardId===value))invalid()
   matches++
  }else if(/^focus:\d{4}-\d\d-\d\d:(singles|doubles)$/.test(key)){
   if(!isValidCalendarDate(key.slice(6,16))||!skill(value)||++priorities>14)invalid()
  }else if(!milestoneIds.some(id=>key==='medal:'+id&&value==='earned'))invalid()
  if(matches>1024)invalid()
  items[key]=value
 }
 return items
}
export function readPrivateCopy<T>(raw:unknown,read:(value:unknown)=>T):ProgressCopy<T>|null{
 if(raw===null)return null
 const {revision:id,savedAt,items,...extra}=object(raw)
 if(Object.keys(extra).length||typeof savedAt!=='string'||savedAt.length>40||!Number.isFinite(Date.parse(savedAt)))invalid()
 return {revision:revision(id),savedAt,items:read(items)}
}
export function readPrivateWrite<T>(raw:unknown,read:(value:unknown)=>T):ProgressWrite<T>{
 const {kind,expected,...rest}=object(raw)
 if(kind==='remove'&&!Object.keys(rest).length)return {kind,expected:revision(expected)}
 if(kind!=='save'||Object.keys(rest).length!==1)invalid()
 return {kind,expected:expected===null?null:revision(expected),items:read(rest.items)}
}
export const readProgressCopy=(raw:unknown)=>readPrivateCopy(raw,readProgressItems)
export const readProgressWrite=(raw:unknown)=>readPrivateWrite(raw,readProgressItems)
