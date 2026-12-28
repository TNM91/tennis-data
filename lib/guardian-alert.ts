import {updateId} from './native-updates-contract'
import type {SchoolRequest} from './school-dashboard'

export function guardianEventKey(input:SchoolRequest){
 const {scope,intent}=input
 if(input.intent==='publish')return {intent,scope,request:input.request}
 if(input.intent==='withdraw')return {intent,scope,post:input.post}
 if(input.intent==='record'||input.intent==='drillReply')
  return {intent,scope,post:input.post,handle:input.handle,revision:input.revision}
 return null
}

const prefix='/alerts?family='
export const guardianAlertHref=(key:string)=>prefix+key
export function readGuardianAlert(data:unknown,owner:string){
 const row=data as {recipient?:unknown;href?:unknown}|null
 if(!updateId(owner)||row?.recipient!==owner||typeof row.href!=='string'||!row.href.startsWith(prefix))return null
 const key=row.href.slice(prefix.length)
 return updateId(key)?key:null
}
export type GuardianDeviceAction='enable'|'disable'|'read'|'open'|'settings'|'save'|'test'
export type PhoneChoices={schedule:boolean;news:boolean;coaching:boolean;quiet:boolean;start:number;end:number;zone:string}
export function validPhoneChoices(input:unknown):input is PhoneChoices{
 if(!input||typeof input!=='object'||Object.keys(input).length!==7)return false
 const p=input as PhoneChoices
 if(![p.schedule,p.news,p.coaching,p.quiet].every(v=>typeof v==='boolean')||
    ![p.start,p.end].every(v=>Number.isInteger(v)&&v>=0&&v<1440)||p.quiet&&p.start===p.end||
    typeof p.zone!=='string'||p.zone.length>80||!/^[a-zA-Z0-9_+\-/]+$/.test(p.zone))return false
 try{new Intl.DateTimeFormat('en',{timeZone:p.zone});return true}catch{return false}
}
