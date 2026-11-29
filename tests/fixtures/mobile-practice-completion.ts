import {calendarFixture} from './mobile-calendar'
import {privateTrainingSessions} from './mobile-training-inbox'
import {readPracticeCompletionWrite,type PracticeSession} from '../../lib/practice-completion-contract'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
const owner='11111111-1111-4111-8111-111111111111'
const enabled=()=>new URL(location.href).searchParams.has('practice-completion-review')
const signature=(item:PlayerCalendarItem)=>JSON.stringify([item.date,item.time,item.location,item.practiceFocus])
export const completionFixture={reads:0,writes:0,loseWrite:false,failRead:false,defer:false,release:()=>{},receipts:new Map<string,{sessionId:string;signature:string}>()}
export const completionSnapshot=()=>({personal:calendarFixture.personal,sessions:privateTrainingSessions(),receipts:[...completionFixture.receipts]})
export function restoreCompletionSnapshot(value:ReturnType<typeof completionSnapshot>){calendarFixture.personal=value.personal;privateTrainingSessions().splice(0,privateTrainingSessions().length,...value.sessions);completionFixture.receipts=new Map(value.receipts)}
function saved(id:string):PracticeSession|null{const row=privateTrainingSessions().find(row=>row.id===id);return row?{id:row.id,cardId:row.cardId,drillTitle:row.drillTitle,rating:row.rating,note:row.note,elapsedSeconds:row.elapsedSeconds,completedAt:row.completedAt}:null}
export function completionCalendarItem(item:PlayerCalendarItem):PlayerCalendarItem{
 if(!enabled())return item
 const receipt=completionFixture.receipts.get(item.id),session=receipt&&saved(receipt.sessionId)
 return receipt?{...item,practiceCompletion:session?{state:receipt.signature===signature(item)?'completed':'changed',sessionId:session.id,completedAt:session.completedAt}:{state:'unavailable'}}:item
}
export async function completionPreview(account:string,url:URL,method:string,body?:BodyInit|null){
 if(!enabled()||url.pathname!=='/api/mobile/first-party/practice-completion')return null
 if(account!==owner)return Response.json({ok:false},{status:403})
 const write=method==='POST'?readPracticeCompletionWrite(JSON.parse(String(body))):undefined,eventId=write?.eventId??url.searchParams.get('event')
 const item=calendarFixture.personal.find(row=>row.id===eventId&&row.practiceFocus)
 completionFixture.reads++
 if(completionFixture.defer){completionFixture.defer=false;await new Promise<void>(resolve=>{completionFixture.release=resolve})}
 if(completionFixture.failRead){completionFixture.failRead=false;return Response.json({ok:false},{status:503})}
 if(!item)return Response.json({ok:false},{status:404})
 if(write){
  completionFixture.writes++
  const existing=completionFixture.receipts.get(item.id),row=saved(write.sessionId)
  if(!row||row.cardId!==item.practiceFocus!.cardId||!existing&&write.expectedUpdatedAt!==item.updatedAt||existing&&(existing.sessionId!==write.sessionId||existing.signature!==signature(item)))return Response.json({ok:false},{status:409})
  if(!existing)completionFixture.receipts.set(item.id,{sessionId:row.id,signature:signature(item)})
  if(completionFixture.loseWrite){completionFixture.loseWrite=false;return Response.json({ok:false},{status:503})}
 }
 const marked=completionCalendarItem(item),receipt=completionFixture.receipts.get(item.id),session=receipt?saved(receipt.sessionId):null
 const preferred=write?.sessionId??url.searchParams.get('session')
 const candidates=privateTrainingSessions().filter(row=>row.cardId===item.practiceFocus!.cardId&&(!preferred||row.id===preferred)).slice(-10).map(row=>saved(row.id)!)
 return Response.json({ok:true,owner,releaseScope:'first-party',item:marked,completion:marked.practiceCompletion??null,session,candidates:receipt?[]:candidates,candidateLimit:10})
}
