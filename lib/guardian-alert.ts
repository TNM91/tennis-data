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
export type GuardianDeviceAction='enable'|'disable'|'read'|'open'
