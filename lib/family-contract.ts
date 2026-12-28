export const ageChoices=['under13','teen','adult'] as const
export type AgeChoice=typeof ageChoices[number]
export type AgeBand=AgeChoice|'unknown'|'review'
export type FamilyLink={
 lesson?:boolean;feedback?:number;calendarCount?:number;officeId?:string
 id:string;school:string;role:'office'|'athlete'|'guardian';status:'athlete'|'guardian'|'linked'
 athlete:string;guardian:string;expires:string
}
export type FamilyState={band:AgeBand;offices:{id:string;school:string;lesson?:boolean}[];links:FamilyLink[]}
export type SafetyItem={id:string;name:string;when:string;canLeave:boolean;blocked:boolean;reported:boolean}
export type SafetyRequest={action:'safety';intent:'read'|'report'|'report_block'|'block'|'leave';id?:string}
export function safetyRequest(body:Record<string,unknown>|null):SafetyRequest|null{
 if(body?.action!=='safety')return null
 const {intent,id}=body
 if(intent==='read'&&Object.keys(body).length===2)return {action:'safety',intent}
 if(Object.keys(body).length===3&&uuid(id)&&(intent==='report'||intent==='report_block'||intent==='block'||intent==='leave'))return {action:'safety',intent,id}
 return null
}
export function safetyItems(data:unknown):SafetyItem[]{
 if(!Array.isArray(data)||data.length>60)throw Error()
 return data.map(row=>{
  if(!row||!uuid(row.id)||!text(row.name,100)||!text(row.when,48)||!Number.isFinite(Date.parse(row.when))||
     [row.canLeave,row.blocked,row.reported].some(v=>typeof v!=='boolean'))throw Error()
  const {id,name,when,canLeave,blocked,reported}=row
  return {id,name,when,canLeave,blocked,reported}
 })
}
export type FamilyChange={action:'screen'}|{action:'declare';band:AgeChoice}
 | {action:'request';office:string;athlete:string;guardian:string;checked:true}
 | {action:'approve'|'end';id:string}
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
const text=(v:unknown,max=320):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v)
export const ageChoice=(v:unknown):v is AgeChoice=>ageChoices.some(age=>age===v)
export function familyChange(row:Record<string,unknown>|null):FamilyChange|null{
 if(!row)return null
 const count=Object.keys(row).length
 if(count===1&&row.action==='screen')return {action:'screen'}
 if(count===2&&row.action==='declare'&&ageChoice(row.band))return {action:row.action,band:row.band}
 if(count===2&&(row.action==='approve'||row.action==='end')&&uuid(row.id))return {action:row.action,id:row.id}
 if(count===5&&row.action==='request'&&uuid(row.office)&&row.checked===true&&text(row.athlete)&&text(row.guardian)){
  const athlete=row.athlete.trim().toLowerCase(),guardian=row.guardian.trim().toLowerCase()
  if(athlete!==guardian&&[athlete,guardian].every(v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)))
   return {action:'request',office:row.office,athlete,guardian,checked:true}
 }
 return null
}
export function familyState(data:unknown):FamilyState {
 const state=data as FamilyState
 if(!state||(!ageChoice(state.band)&&state.band!=='unknown'&&state.band!=='review')||
  !Array.isArray(state.offices)||!Array.isArray(state.links)||
  (state.band!=='adult'&&state.offices.length)||
  state.offices.some(o=>!o||!uuid(o.id)||!text(o.school,96)||(o.lesson!==undefined&&typeof o.lesson!=='boolean'))||
  state.links.some(l=>!l||!uuid(l.id)||!text(l.school,96)||!text(l.athlete)||!text(l.guardian)||
   (l.lesson!==undefined&&typeof l.lesson!=='boolean')||
   (l.officeId!==undefined&&(l.role!=='office'||!uuid(l.officeId)))||
   (l.calendarCount!==undefined&&(l.role!=='guardian'||l.status!=='linked'||!Number.isInteger(l.calendarCount)||l.calendarCount<0||l.calendarCount>60))||
   (l.feedback!==undefined&&(!Number.isInteger(l.feedback)||l.feedback<0||l.feedback>20||l.feedback>0&&(l.status!=='linked'||l.role!=='guardian')))||
   !['athlete','guardian','linked'].includes(l.status)||!text(l.expires,48)||!Number.isFinite(Date.parse(l.expires))||
   !(state.band==='teen'?l.role==='athlete':state.band==='adult'&&(l.role==='office'||(l.role==='guardian'&&l.status!=='athlete')))))
   throw Error('Family settings unavailable')
 return {band:state.band,offices:state.offices,links:state.links}
}
