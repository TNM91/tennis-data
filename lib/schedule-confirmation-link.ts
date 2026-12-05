import {ackSelection,type AckSource} from './native-schedule-acknowledgement'
import {NATIVE_WEB_PARAMETER} from './native-web-privacy'

export const scheduleConfirmationPath='/schedule/confirm'
export type ScheduleConfirmationSelection={source:AckSource;resource:string}
export function scheduleConfirmationSelection(source:unknown,resource:unknown):ScheduleConfirmationSelection{
 if(typeof source!=='string')throw Error('Choose a schedule.')
 const selection=ackSelection(source,resource)
 if(selection.resource.startsWith('round:'))throw Error('Choose one practice or match.')
 return selection
}
export function scheduleConfirmationHref(source:unknown,resource:unknown){
 const selected=scheduleConfirmationSelection(source,resource)
 return scheduleConfirmationPath+'?'+new URLSearchParams(selected).toString()
}
export function scheduleConfirmationUrl(source:unknown,resource:unknown){return 'https://www.tenaceiq.com'+scheduleConfirmationHref(source,resource)}
export function scheduleConfirmationQuery(params:Record<string,string|string[]|undefined>):ScheduleConfirmationSelection|null{
 if(!['source','resource'].every(key=>Object.prototype.hasOwnProperty.call(params,key)))return null
 if(Object.keys(params).some(key=>!['source','resource',NATIVE_WEB_PARAMETER].includes(key))||params[NATIVE_WEB_PARAMETER]!==undefined&&params[NATIVE_WEB_PARAMETER]!=='ios')return null
 try{return scheduleConfirmationSelection(params.source,params.resource)}catch{return null}
}
