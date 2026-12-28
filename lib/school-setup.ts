import {uuid} from './school-practice'

export type SetupView='catalog'|'program'|'legacy'|'duties'
export type Coverage={primary:number;backup:number}
export type School={school:string;name:string;active:number;restricted:boolean;coverage:Coverage|null;instructor?:boolean}
export const permissions={coach:'Practices & feedback',schedule:'Schedule events',announce:'Post announcements',matches:'Lineups & Match Day'} as const
export type Rights=Record<keyof typeof permissions,boolean>
type Appointment={hint:string;revision:string;until:string;eligible:boolean;restricted:boolean}
export type Coach=Appointment & {office:string;label:string;suspended:boolean;rights:Rights}
export type Duty=Appointment & {reviewer:string;duty:'primary'|'backup'}
export type SetupPage={ready:boolean;unassigned:number;total:number;offset:number}&(
 | {view:'catalog';items:School[]}
 | {view:'program'|'legacy';items:Coach[];coverage:Coverage|null}
 | {view:'duties';items:Duty[]}
)
export const setupPageSize=12
export const schoolIdPattern='[A-Z0-9][A-Z0-9\\-]{2,15}'
const schoolId=(id:unknown)=>typeof id==='string'&&/^[A-Z0-9][A-Z0-9-]{2,15}$/.test(id)
const revision=(v:unknown)=>typeof v==='string'&&/^\d{1,10}$/.test(v)
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const text=(v:unknown,max=96):v is string=>typeof v==='string'&&v.trim()===v&&v.length>=2&&v.length<=max&&!/[\r\n\t]/.test(v)
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
const validRights=(v:unknown):v is Rights=>object(v)&&Object.keys(v).length===4&&
 Object.keys(permissions).every(key=>typeof v[key]==='boolean')
const email=(v:unknown)=>text(v,254)&&/^[^@\s;,<>]+@[^@\s;,<>]+\.[^@\s;,<>]+$/.test(v)
const deadline=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&
 Date.parse(v)>Date.now()&&new Date(v).toISOString()===v

export function validSetupInput(input:unknown):input is Record<string,unknown>&{action:string}{
 if(!object(input))return false
 const exact=(keys:string[])=>Object.keys(input).length===keys.length+1&&keys.every(k=>Object.hasOwn(input,k))
 const verified=input.confirmed===true&&(input.method==='district'||input.method==='callback')
 const reviewer=input.confirmed===true&&input.method==='duty'&&(input.duty==='primary'||input.duty==='backup')
 const assigned=uuid(input.office)&&revision(input.revision)&&schoolId(input.school)
 const paged=count(input.offset)&&input.offset<1000000000&&input.offset%setupPageSize===0
 switch(input.action){
  case 'lesson':return exact(['school','label','email','athlete','guardian','until','ages','relationship','method','confirmed'])
   &&input.ages===true&&input.relationship===true&&input.confirmed===true
   &&(input.method==='inPerson'||input.method==='verifiedRecords')&&typeof input.school==='string'&&/^IC-[A-Z0-9]{3,12}$/.test(input.school)
   &&text(input.label,72)&&!/[<>@]/.test(input.label)&&deadline(input.until)&&Date.parse(String(input.until))<=Date.now()+180*86400000
   &&[input.email,input.athlete,input.guardian].every(email)&&new Set([input.email,input.athlete,input.guardian].map(v=>String(v).toLowerCase())).size===3
  case 'catalog':return exact(['offset','search'])&&paged&&typeof input.search==='string'&&input.search.length<=96
  case 'program':return exact(['offset','school'])&&paged&&schoolId(input.school)
  case 'duties':case 'legacy':return exact(['offset'])&&paged
  case 'register':return exact(['school','label','method','confirmed','distinctSchool'])&&verified&&
   schoolId(input.school)&&text(input.label)&&typeof input.distinctSchool==='boolean'
  case 'map':return exact(['school','office','revision','method','confirmed'])&&verified&&assigned
  case 'appoint':return exact(['school','label','email','rights','until','method','confirmed'])&&verified&&
   schoolId(input.school)&&text(input.label)&&email(input.email)&&deadline(input.until)&&validRights(input.rights)
  case 'change':return exact(['school','office','revision','rights','until','method','confirmed'])&&verified&&
   assigned&&deadline(input.until)&&validRights(input.rights)
  case 'suspend':return exact(['school','office','revision','confirmed'])&&assigned&&input.confirmed===true
  case 'assign':return exact(['email','duty','until','method','confirmed'])&&reviewer&&email(input.email)&&deadline(input.until)
  case 'renew':return exact(['reviewer','revision','duty','until','method','confirmed'])&&reviewer&&
    uuid(input.reviewer)&&revision(input.revision)&&deadline(input.until)
  case 'endDuty':return exact(['reviewer','revision','confirmed'])&&input.confirmed===true&&uuid(input.reviewer)&&revision(input.revision)
  default:return false
 }
}

function coverage(value:unknown,ready:boolean):Coverage|null{
 if(value===null&&!ready)return null
 if(!ready||!object(value)||!count(value.primary)||!count(value.backup))throw Error('Invalid coverage')
 return {primary:value.primary,backup:value.backup}
}
function appointment(item:Appointment):Appointment{
 const {hint,revision:stamp,eligible,restricted,until}=item
 if(!text(hint,320)||!hint.includes('•••@')||!revision(stamp)||typeof eligible!=='boolean'||
    typeof restricted!=='boolean'||typeof until!=='string'||!Number.isFinite(Date.parse(until)))throw Error('Invalid appointment')
 return {hint,revision:stamp,eligible,restricted,until}
}
export function setupPage(data:Record<string,unknown>,view:SetupView,offset:unknown):SetupPage{
 const {ready,unassigned,total,items}=data
 if(typeof ready!=='boolean'||!count(unassigned)||!count(total)||!count(offset)||!Array.isArray(items)||
   items.length!==Math.min(setupPageSize,Math.max(0,total-offset)))throw Error('Invalid results')
 const base={ready,unassigned,total,offset}
 if(view==='catalog')return {...base,view,items:items.map(({school,name,active,restricted,coverage:summary,instructor})=>{
  if(!schoolId(school)||!text(name)||!count(active)||typeof restricted!=='boolean')throw Error('Invalid school')
  if(instructor!==undefined&&typeof instructor!=='boolean')throw Error('Invalid instructor')
  return {school,name,active,restricted,coverage:coverage(summary,ready),...(instructor?{instructor:true}:{})}
 })}
 if(view==='duties')return {...base,view,items:items.map(item=>{
  if(!ready||!uuid(item.reviewer)||!['primary','backup'].includes(item.duty))throw Error('Invalid duty')
  return {...appointment(item),reviewer:item.reviewer,duty:item.duty}
 })}
 return {...base,view,coverage:coverage(data.coverage,view==='program'&&ready),items:items.map(item=>{
  const {office,label,rights,suspended}=item
  if(!uuid(office)||!text(label)||typeof suspended!=='boolean'||!validRights(rights))throw Error('Invalid office')
  return {...appointment(item),office,label,rights,suspended}
 })}
}
