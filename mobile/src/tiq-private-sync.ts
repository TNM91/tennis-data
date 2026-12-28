import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {milestoneIds,readPrivateCopy,readProgressItems,readPrivateWrite,
 type ProgressCopy,type ProgressItems,type ProgressWrite} from '../../lib/tiq-private-progress'
import {readSkillBook,type SkillBook} from '../../lib/tiq-skill-goals'
import {scenarioOwner} from './captain-scenarios-data'
import type {CoachSend} from './coach-workspace-data'
import {reviewFingerprint,type ReviewCard} from './tiq-match-review'
import {reviewKey,takeawayKey,milestoneKey,matchFocusKey,syncKey} from './tiq-progress-keys'

export class ProgressChanged extends Error {}
export class DeviceProgressError extends Error {}
const transport:CoachSend=(method,options)=>method==='GET'?CapacitorHttp.get(options):CapacitorHttp.post(options)
async function accountCopy<T>(client:SupabaseClient,owner:string,active:()=>boolean,
 change:ProgressWrite<T>|undefined,send:CoachSend,collection:''|'skill-goals',
 read:(value:unknown)=>T,equal:(a:T,b:T)=>boolean){
 const session=await scenarioOwner(client,owner,active)
 const r=await send(change?'POST':'GET',{
  url:'https://www.tenaceiq.com/api/mobile/first-party/tiq-progress'+(collection?'?collection='+collection:''),
  headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store','Content-Type':'application/json'},
  webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:20000,
  ...(change?{data:readPrivateWrite(change,read)}:{})
 })
 await scenarioOwner(client,owner,active)
 if(r.status===409)throw new ProgressChanged()
 const data=r.data
 if(r.status!==200||data?.ok!==true||data.owner!==owner||data.releaseScope!=='first-party')throw Error()
 if((data.collection??'')!==collection)throw Error()
 const copy=readPrivateCopy(data.copy,read)
 if(change?.kind==='remove'&&copy!==null)throw Error()
 if(change?.kind==='save'&&(!copy||copy.revision===change.expected||!equal(copy.items,change.items)))throw Error()
 return copy
}
export function accountProgress(client:SupabaseClient,owner:string,active:()=>boolean,
 change?:ProgressWrite,send=transport){
 return accountCopy(client,owner,active,change,send,'',readProgressItems,sameItems)
}
export function accountSkillGoals(client:SupabaseClient,owner:string,active:()=>boolean,
 change?:ProgressWrite<SkillBook>,send=transport){
 return accountCopy(client,owner,active,change,send,'skill-goals',readSkillBook,
  (a,b)=>JSON.stringify(a)===JSON.stringify(readSkillBook(b)))
}
const sameItems=(a:ProgressItems,b:ProgressItems)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k])
async function tag(value:string){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
type Snapshot=Map<string,string|null>
type CardBinding={card:ReviewCard;review:string;warmup:string}
type Device={owner:string;before:Snapshot;bindings:CardBinding[];items:ProgressItems;baseline:ProgressItems}
// Read the exact local values once. An unreadable store is never an empty
// store, especially when a missing choice could mean an intentional clear.
async function deviceProgress(owner:string,cards:readonly ReviewCard[]):Promise<Device>{
 const before:Snapshot=new Map(),items:ProgressItems={}
 function read(k:string){
  const value=localStorage.getItem(k)
  before.set(k,value)
  return value
 }
 const seen=new Set<string>()
 const bindings=await Promise.all(cards.filter(c=>{
  if(seen.has(c.id))return false
  seen.add(c.id)
  return true
 }).map(async card=>{
  const id=await tag(JSON.stringify([owner,card.id,reviewFingerprint(card)]))
  return {card,review:'review:'+id,warmup:'warmup:'+id}
 }))
 for(const {card,review,warmup} of bindings){
  const saved=JSON.parse(read(reviewKey(owner,card.id))??'null')
  if(saved?.match===reviewFingerprint(card)){
   items[review]=[saved.best,saved.work,saved.pressure].join('|')
  }
  const choice=read(takeawayKey(owner,card.id))
  if(choice)items[warmup]=choice
 }
 const selections=JSON.parse(read(matchFocusKey(owner))??'[]')
 if(!Array.isArray(selections))throw new DeviceProgressError()
 for(const s of selections)items['focus:'+s.day+':'+s.format]=s.skill
 const earned=(read(milestoneKey(owner))??'').split(',')
 for(const id of milestoneIds)if(earned.includes(id))items['medal:'+id]='earned'
 const baseline=JSON.parse(read(syncKey(owner))??'{}')
 if(!baseline||typeof baseline!=='object'||Array.isArray(baseline))throw new DeviceProgressError()
 return {owner,before,bindings,items:readProgressItems(items),baseline}
}
export type SyncChoice='device'|'account'
export type ProgressConflict={key:string;label:string;device?:string;account?:string}
const focusKeys=(items:ProgressItems)=>Object.keys(items).filter(k=>k.startsWith('focus:')).sort()
const stamp=(key:string,value:string)=>tag(key+'='+value)
export async function previewProgress(owner:string,cards:readonly ReviewCard[],copy:ProgressCopy|null){
 let device:Device
 try{device=await deviceProgress(owner,cards)}catch{throw new DeviceProgressError()}
 const {items,bindings,baseline}=device,remote=copy?.items??{}
 const labels=new Map<string,string>()
 const date=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
 for(const {card,review,warmup} of bindings){
  const label=date(card.match_date)+' · '+card.format
  labels.set(review,label+' · Review')
  labels.set(warmup,label+' · Warm-up')
  if(card.format==='singles'&&remote[warmup]==='doubles-return-first-move')throw Error()
 }
 const merged={...remote},conflicts:ProgressConflict[]=[]
 const visible=(k:string)=>labels.has(k)||k.startsWith('focus:')||k.startsWith('medal:')
 const keys=new Set([...Object.keys(items),...Object.keys(remote).filter(visible)])
 for(const key of keys){
  if(key.startsWith('focus:'))labels.set(key,date(key.slice(6,16))+' · '+key.slice(17)+' · Priority')
  const here=items[key],there=remote[key]
  if(here===there)continue
  // A previously synced value lets us distinguish a clear from a new phone.
  // Keep milestones and any account entries for unloaded scorecards.
  const last=copy&&baseline[key]
  if(key.startsWith('medal:'))merged[key]='earned'
  else if(!last&&(!here||!there))merged[key]=here||there
  else if(here&&last===await stamp(key,here))continue
  else if(there&&last===await stamp(key,there)){
   if(here)merged[key]=here
   else delete merged[key]
  }else conflicts.push({key,label:labels.get(key)!,device:here,account:there})
 }
 function resolve(choices:Map<string,SyncChoice>){
  const result={...merged}
  for(const conflict of conflicts){
   const choice=choices.get(conflict.key)
   if(!choice)return null
   const value=conflict[choice]
   if(value)result[conflict.key]=value
   else delete result[conflict.key]
  }
  const trimmed=focusKeys(result).slice(0,-14)
  for(const key of trimmed)delete result[key]
  const changes=(source:ProgressItems)=>({
   updates:[...keys].filter(k=>result[k]&&source[k]!==result[k]).length,
   clears:[...keys].filter(k=>source[k]&&!result[k]).length
  })
  const edits=[...keys].filter(k=>items[k]!==result[k]||remote[k]!==result[k]).map(key=>({
   key,label:labels.get(key)??'Milestone',value:result[key],
   destination:items[key]===result[key]?'Account':remote[key]===result[key]?'This device':'Both'
  }))
  return {items:readProgressItems(result),device:changes(items),account:changes(remote),trimmed:trimmed.length,edits}
 }
 return {device,copy,conflicts,resolve,unloaded:Object.keys(remote).filter(k=>!visible(k)).length}
}
export type ProgressPreview=Awaited<ReturnType<typeof previewProgress>>
export type ProgressPlan=NonNullable<ReturnType<ProgressPreview['resolve']>>

function unchanged(before:Snapshot){
 for(const [key,original] of before)if(localStorage.getItem(key)!==original)throw new ProgressChanged()
}
function apply(before:Snapshot,after:Snapshot){
 const touched:string[]=[]
 const write=(key:string,value:string|null)=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value)
 try{
  for(const [key,value] of after)if(before.get(key)!==value){
   write(key,value)
   touched.push(key)
  }
 }catch{
  for(const key of touched.reverse())write(key,before.get(key)??null)
  throw new DeviceProgressError()
 }
}
async function restored(device:Device,items:ProgressItems){
 const {owner,bindings,baseline}=device,after:Snapshot=new Map()
 // Keep only comparison tags locally so a cleared answer isn't copied
 // into another store. Never adopt an unseen card as local history.
 const next:ProgressItems={}
 for(const k of Object.keys(items))if(baseline[k])next[k]=baseline[k]
 async function track(k:string){if(items[k])next[k]=await stamp(k,items[k])}
 for(const {card,review,warmup} of bindings){
  const value=items[review]
  if(device.items[review]!==value){
   const [best,work,pressure]=value?.split('|')??[]
   after.set(reviewKey(owner,card.id),value?JSON.stringify({match:reviewFingerprint(card),best,work,pressure}):null)
  }
  if(device.items[warmup]!==items[warmup])after.set(takeawayKey(owner,card.id),items[warmup]??null)
  await track(review)
  await track(warmup)
 }
 const focus=focusKeys(items)
 for(const key of focus)await track(key)
 const selections=focus.map(key=>({day:key.slice(6,16),format:key.slice(17),skill:items[key]}))
 after.set(matchFocusKey(owner),focus.length?JSON.stringify(selections):null)
 after.set(milestoneKey(owner),milestoneIds.filter(id=>items['medal:'+id]).join(',')||null)
 after.set(syncKey(owner),JSON.stringify(next))
 return after
}
export async function confirmProgress(client:SupabaseClient,active:()=>boolean,preview:ProgressPreview,
 plan:ProgressPlan|'remove',send=transport){
 const {device,copy}=preview,{owner,before}=device
 if(plan==='remove'){
  if(!copy)throw new ProgressChanged()
  await accountProgress(client,owner,active,{kind:'remove',expected:copy.revision},send)
  if(active())localStorage.removeItem(syncKey(owner))
  return
 }
 const after=await restored(device,plan.items)
 unchanged(before)
 const save=!sameItems(plan.items,copy?.items??{})
 const result=await accountProgress(client,owner,active,save?
  {kind:'save',items:plan.items,expected:copy?.revision??null}:undefined,send)
 if(!active()||(!save&&result?.revision!==copy?.revision)||!sameItems(result?.items??{},plan.items))throw new ProgressChanged()
 unchanged(before)
 apply(before,after)
}
