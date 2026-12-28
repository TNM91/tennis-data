import {uuid} from './school-practice'

export const prompts={focus:'What should we practice next?',demo:'Which shot needs a team demo?'} as const
export const shots={serve:'Serve',return:'Return',net:'Net play'} as const
type Shot=keyof typeof shots
type Topic=keyof typeof prompts
export type CenterAction=
 | {intent:'center'}
 | {intent:'cancelSeen';post:string}
 | {intent:'feedbackSeen';post:string;revision:number}
 | {intent:'openQuestion';topic:Topic}
 | {intent:'closeQuestion';ticket:string}
 | {intent:'teamPermission';enabled:boolean}
 | {intent:'teamAnswer';ticket:string;choice:Shot}
export type FamilyCenter={
 lesson:boolean;permission:boolean|null;canAnswer:boolean
 feedback:{post:string;revision:number;starts:string;reply:boolean}[]
 question:{ticket:string;topic:Topic;closes:string;choice:Shot|null;counts:Record<Shot,number>|null}|null
}
export const centerIntent=(intent:string)=>['center','cancelSeen','feedbackSeen','teamPermission','openQuestion','closeQuestion','teamAnswer'].includes(intent)
const key=<T extends object>(obj:T,v:unknown):v is keyof T=>typeof v==='string'&&Object.hasOwn(obj,v)
const revisionNumber=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>0&&n<2147483647
export function centerAction(input:Record<string,unknown>):CenterAction|null{
 const {intent,topic,ticket,choice,enabled,post,revision}=input,n=Object.keys(input).length
 if(intent==='center'&&n===3)return {intent}
 if(intent==='cancelSeen'&&n===4&&uuid(post))return {intent,post}
 if(intent==='teamPermission'&&n===4&&typeof enabled==='boolean')return {intent,enabled}
 if(intent==='openQuestion'&&n===4&&key(prompts,topic))return {intent,topic}
 if(intent==='closeQuestion'&&n===4&&uuid(ticket))return {intent,ticket}
 if(intent==='teamAnswer'&&n===5&&uuid(ticket)&&key(shots,choice))return {intent,ticket,choice}
 if(intent==='feedbackSeen'&&n===5&&uuid(post)&&revisionNumber(revision))return {intent,post,revision}
 return null
}
const stamp=(s:unknown)=>typeof s==='string'&&s.length<48&&Number.isFinite(Date.parse(s))
export function centerView(data:FamilyCenter|undefined,role:string,shared:boolean):FamilyCenter{
 const fail=()=>{throw Error('Family access unavailable')}
 if(!data)return fail()
 const {lesson,permission,canAnswer,feedback,question:q}=data
 const guardian=role==='guardian',staff=role==='staff'
 if(typeof lesson!=='boolean'||typeof canAnswer!=='boolean'||(staff&&canAnswer)||
   (guardian?typeof permission!=='boolean':permission!==null)||
   !Array.isArray(feedback)||feedback.length>20||feedback.length&&(!guardian||!shared))return fail()
 const posts=new Set<string>()
 const items=feedback.map(f=>{
  if(!f||!uuid(f.post)||posts.has(f.post)||!stamp(f.starts)||!revisionNumber(f.revision)||typeof f.reply!=='boolean')return fail()
  posts.add(f.post)
  return {post:f.post,revision:f.revision,starts:f.starts,reply:f.reply}
 })
 const base={lesson,permission,canAnswer,feedback:items}
 if(q===null)return {...base,question:null}
 if(!q||lesson||!uuid(q.ticket)||!key(prompts,q.topic)||!stamp(q.closes))return fail()
 const {ticket,topic,closes,choice,counts:c}=q
 if(staff){
  if(!c||choice!==null||![c.serve,c.return,c.net].every(n=>Number.isSafeInteger(n)&&n>=0))return fail()
  return {...base,question:{ticket,topic,closes,choice:null,counts:{serve:c.serve,return:c.return,net:c.net}}}
 }
 if(c!==null||choice!==null&&!key(shots,choice))return fail()
 return {...base,question:{ticket,topic,closes,choice,counts:null}}
}
