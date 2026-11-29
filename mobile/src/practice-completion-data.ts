import {CapacitorHttp,type HttpOptions,type HttpResponse} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner} from './captain-scenarios-data'
import {readCalendarItem} from './calendar-data'
import {calendarObject} from '../../lib/native-calendar-contract'
import {readPracticeCompletionSummary,readPracticeSession,readPracticeCompletionWrite,type PracticeCompletionWrite} from '../../lib/practice-completion-contract'
export class PracticeCompletionError extends Error{constructor(public status:number){super(status===409?'This practice changed or already has a completion. Check the saved result.':'Practice completion couldn’t be checked. Your saved session is unchanged.')}}
export type PracticeCompletionSend=(method:'GET'|'POST',options:HttpOptions)=>Promise<HttpResponse>
const transport:PracticeCompletionSend=(method,options)=>method==='GET'?CapacitorHttp.get(options):CapacitorHttp.post(options)
export async function practiceCompletionRequest(client:SupabaseClient,owner:string,current:()=>boolean,eventId:string,preferred='',write?:PracticeCompletionWrite,send:PracticeCompletionSend=transport){
 const session=await scenarioOwner(client,owner,current),query=new URLSearchParams({event:eventId,...(preferred?{session:preferred}:{})})
 const response=await send(write?'POST':'GET',{url:'https://www.tenaceiq.com/api/mobile/first-party/practice-completion'+(write?'':'?'+query),headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:20000,...(write?{data:readPracticeCompletionWrite(write)}:{})})
 await scenarioOwner(client,owner,current)
 if(response.status!==200)throw new PracticeCompletionError(response.status)
 const r=calendarObject(response.data),item=readCalendarItem(r.item)
 if(r.ok!==true||r.owner!==owner||r.releaseScope!=='first-party'||!item||item.id!==eventId||!item.practiceFocus||item.kind!=='practice'||item.recurrenceRule||!Array.isArray(r.candidates)||r.candidates.length>10)throw new PracticeCompletionError(503)
 const completion=r.completion===null?null:readPracticeCompletionSummary(r.completion),saved=r.session===null?null:readPracticeSession(r.session),candidates=r.candidates.map(readPracticeSession)
 if(JSON.stringify(item.practiceCompletion??null)!==JSON.stringify(completion)||new Set(candidates.map(row=>row.id)).size!==candidates.length||candidates.some(row=>row.cardId!==item.practiceFocus!.cardId)||completion&&completion.state!=='unavailable'&&(!saved||saved.id!==completion.sessionId)||completion?.state==='completed'&&saved?.cardId!==item.practiceFocus.cardId||write&&(!completion||completion.state==='unavailable'||completion.sessionId!==write.sessionId))throw new PracticeCompletionError(503)
 return {item,completion,session:saved,candidates}
}
