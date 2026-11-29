import {createHash} from 'node:crypto'
import type {SupabaseClient} from '@supabase/supabase-js'
import {calendarPersonal,CalendarFault} from './native-calendar'
import type {PlayerCalendarItem} from './player-calendar-items'
import {firstPartyPersonalCalendarId} from './native-calendar-contract'
import {readPracticeSession,practiceSessionId,type PracticeSession,type PracticeCompletionSummary,type PracticeCompletionWrite} from './practice-completion-contract'

export const practiceCompletionNamespace='practice-completion:v1'
const sessionColumns='id,player_user_id,focus_id,session_json,drill_title,rating,note,elapsed_seconds,completed_at,shared_with_coach,access_mode'
type Receipt={version:1;eventId:string;sessionId:string;signature:string;confirmedAt:string}
const eligible=(item:PlayerCalendarItem)=>firstPartyPersonalCalendarId(item.id)&&item.kind==='practice'&&!item.recurrenceRule&&!!item.practiceFocus
// A display-title edit is harmless; a changed date, court or target is a different practice.
export const practiceScheduleSignature=(item:PlayerCalendarItem)=>createHash('sha256').update(JSON.stringify([item.id,item.date,item.time,item.location,item.practiceFocus?.cardId,item.practiceFocus?.target])).digest('hex')
function session(raw:Record<string,unknown>,owner:string){
 const json=raw.session_json as {cardId?:string}|null
 const cardId=json?.cardId
 if(raw.player_user_id!==owner||raw.shared_with_coach!==false||raw.access_mode!=='player_plus'||typeof cardId!=='string'||cardId!==raw.focus_id)throw Error('Private session unavailable')
 return readPracticeSession({id:raw.id,cardId,drillTitle:raw.drill_title,rating:raw.rating,note:raw.note,elapsedSeconds:raw.elapsed_seconds,completedAt:raw.completed_at})
}
async function receipts(client:SupabaseClient,owner:string,ids:string[]){
 if(!ids.length)return new Map<string,Receipt>()
 const {data,error}=await client.from('my_lab_goals').select('user_id,player_id,goal_id,payload').eq('user_id',owner).eq('player_id',practiceCompletionNamespace).in('goal_id',ids).limit(501)
 if(error||!Array.isArray(data)||data.length>500)throw Error('Completions unavailable')
 return new Map(data.map(row=>{
  const r=row.payload as Receipt|null
  if(row.user_id!==owner||row.player_id!==practiceCompletionNamespace||!ids.includes(row.goal_id)||!r||r.version!==1||r.eventId!==row.goal_id||typeof r.signature!=='string'||!/^[a-f0-9]{64}$/.test(r.signature)||typeof r.sessionId!=='string')throw Error('Completion record unavailable')
  practiceSessionId(r.sessionId)
  return [row.goal_id,r] as const
 }))
}
async function savedSessions(client:SupabaseClient,owner:string,ids:string[]){
 if(!ids.length)return new Map<string,PracticeSession>()
 const {data,error}=await client.from('level_up_sessions').select(sessionColumns).eq('player_user_id',owner).in('id',ids).limit(501)
 if(error||!Array.isArray(data)||data.length>500||data.some(row=>row.player_user_id!==owner||!ids.includes(row.id)))throw Error('Sessions unavailable')
 const result=new Map<string,PracticeSession>()
 for(const row of data){try{const value=session(row,owner);result.set(value.id,value)}catch{/* Never label an invalid or now-shared record completed. */}}
 return result
}
function summary(item:PlayerCalendarItem,receipt:Receipt,saved:PracticeSession|undefined):PracticeCompletionSummary{
 if(!saved)return {state:'unavailable'}
 return {state:receipt.signature===practiceScheduleSignature(item)&&saved.cardId===item.practiceFocus?.cardId?'completed':'changed',sessionId:saved.id,completedAt:saved.completedAt}
}
export async function enrichPracticeCompletions(client:SupabaseClient,owner:string,items:PlayerCalendarItem[]):Promise<PlayerCalendarItem[]>{
 const practices=items.filter(eligible)
 if(!practices.length)return items
 try{
  const links=await receipts(client,owner,practices.map(item=>item.id)),saved=await savedSessions(client,owner,[...new Set([...links.values()].map(row=>row.sessionId))])
  return items.map(item=>{const link=links.get(item.id);return link?{...item,practiceCompletion:summary(item,link,saved.get(link.sessionId))}:item})
 }catch{console.warn('practice-completion-summary-unavailable');return items.map(item=>eligible(item)?{...item,practiceCompletion:{state:'unavailable'}}:item)}
}
export async function practiceCompletionView(client:SupabaseClient,owner:string,eventId:string,preferred=''){
 const item=await calendarPersonal(client,owner,eventId)
 if(!item||!eligible(item))throw new CalendarFault(404,'This private practice is no longer available.')
 const links=await receipts(client,owner,[item.id]),receipt=links.get(item.id)
 const saved=await savedSessions(client,owner,receipt?[receipt.sessionId]:preferred?[preferred]:[])
 let candidates:PracticeSession[]=[]
 if(!receipt){
  if(preferred){const chosen=saved.get(preferred);if(!chosen||chosen.cardId!==item.practiceFocus!.cardId)throw new CalendarFault(404,'This saved session cannot complete this practice.');candidates=[chosen]}
  else{
   const {data,error}=await client.from('level_up_sessions').select(sessionColumns).eq('player_user_id',owner).eq('focus_id',item.practiceFocus!.cardId).eq('shared_with_coach',false).eq('access_mode','player_plus').order('completed_at',{ascending:false}).limit(10)
   if(error||!Array.isArray(data)||data.length>10)throw Error('Saved sessions unavailable')
   if(data.some(row=>row.player_user_id!==owner))throw Error('Session owner changed')
   candidates=data.map(row=>session(row,owner))
   if(candidates.some(row=>row.cardId!==item.practiceFocus!.cardId))throw Error('Practice sessions changed')
  }
 }
 const completion=receipt?summary(item,receipt,saved.get(receipt.sessionId)):null
 return {item:{...item,...(completion?{practiceCompletion:completion}:{})},completion,session:receipt?saved.get(receipt.sessionId)??null:null,candidates,candidateLimit:10}
}
export async function confirmPracticeCompletion(client:SupabaseClient,owner:string,write:PracticeCompletionWrite){
 const before=await practiceCompletionView(client,owner,write.eventId,write.sessionId)
 if(before.completion){
  if(before.completion.state==='completed'&&before.completion.sessionId===write.sessionId)return before
  throw new CalendarFault(409,'This practice already has a completion. Refresh to view it.')
 }
 if(before.item.updatedAt!==write.expectedUpdatedAt)throw new CalendarFault(409,'This practice changed. Review its latest details before confirming completion.')
 const receipt:Receipt={version:1,eventId:write.eventId,sessionId:write.sessionId,signature:practiceScheduleSignature(before.item),confirmedAt:new Date().toISOString()}
 const {error}=await client.from('my_lab_goals').upsert({user_id:owner,player_id:practiceCompletionNamespace,goal_id:write.eventId,payload:receipt,edited_at:receipt.confirmedAt},{onConflict:'user_id,player_id,goal_id',ignoreDuplicates:true})
 if(error)throw Error('Completion could not be confirmed')
 const after=await practiceCompletionView(client,owner,write.eventId)
 if(after.completion?.state==='unavailable'||after.session?.id!==write.sessionId)throw new CalendarFault(409,'Another completion is already recorded. Refresh to view it.')
 return after
}
