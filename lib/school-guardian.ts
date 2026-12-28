import {drillUpdate,rep,uuid,type Coaching,type DrillUpdate,type Rep} from './school-practice'

export const concerns={
 contact:'Unwanted contact',conduct:'Coach or staff conduct',privacy:'Privacy or shared records',link:'Wrong family link',
} as const
export type Concern=keyof typeof concerns
export const isConcern=(v:unknown):v is Concern=>typeof v==='string'&&Object.hasOwn(concerns,v)
export type GuardianAction=
 | {intent:'guardianActivity'}
 | {intent:'guardianDecision';post:string;enabled:boolean;revision:number}
 | {intent:'guardianReport';topic:Concern}
export const guardianIntent=(op:string)=>['guardianActivity','guardianDecision','guardianReport'].includes(op)
export type GuardianRecord=Rep&{post:string;declined:boolean;followUp:DrillUpdate|null}
export type GuardianActivity={items:GuardianRecord[];pending:Concern[]}

export function guardianAction(input:Record<string,unknown>):GuardianAction|null{
 const {intent,post,revision,enabled,topic}=input,n=Object.keys(input).length
 if(intent==='guardianActivity'&&n===3)return {intent}
 if(intent==='guardianReport'&&n===4&&isConcern(topic))return {intent,topic}
 if(intent==='guardianDecision'&&n===6&&uuid(post)&&typeof enabled==='boolean'&&
    typeof revision==='number'&&Number.isInteger(revision)&&revision>0&&revision<2147483647)return {intent,post,revision,enabled}
 return null
}

export function guardianActivity(data:GuardianActivity|undefined,role:string,c:Coaching):GuardianActivity{
 if(role!=='guardian'||!data||!Array.isArray(data.items)||data.items.length>20||
    (!c.shared&&data.items.length)||!Array.isArray(data.pending)||data.pending.length>4||
    data.pending.some(v=>!isConcern(v))||new Set(data.pending).size!==data.pending.length)throw Error('Guardian access unavailable')
 const posts=new Set(c.recent.map(item=>item.post))
 const items=data.items.map(item=>{
  const row=rep(item)
  if(!row?.revision||!posts.delete(item.post)||typeof item.declined!=='boolean'||
    (row.drill==='none'?(item.followUp!==null||item.declined):!item.followUp))throw Error('Invalid activity')
  const followUp=item.followUp?drillUpdate(item.followUp,true):null
  if(item.declined&&followUp?.consent)throw Error('Invalid permission')
  return {...row,post:item.post,declined:item.declined,followUp}
 })
 return {items,pending:data.pending.slice()}
}
