import type {SupabaseClient} from '@supabase/supabase-js'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {calendarDraft,firstPartyPersonalCalendarId,personalDraft,sameCalendarDraft,type CalendarDraft} from '../../lib/native-calendar-contract'
import {calendarPracticeFocusVersion} from '../../lib/level-up/scorecard-practice'
import {keys,menu,quickTarget} from '../../lib/level-up/weekly-drill-options'
import {calendarOccurrences,calendarRequest,localCalendarDate,readCalendarItem,shiftCalendarDay,type CalendarOccurrence} from './calendar-data'
import {loadCalendarSources} from './calendar-practices-data'
import {playing} from './calendar-planner'
import {pickPracticeTime,validPracticeTime} from './week-booking'
import {practiceDays,weekAssignments,type PracticeTimes} from './weekly-practice-plan'
import {recentRoutine} from './month-practice'
import {loadTrainingCoachWork,type TrainingCoachWork} from './training-inbox-data'
import type {TrainingSession} from './level-up-data'

export type MoveContext={
 owner:string;start:string;today:string;goal:number;history:TrainingSession[];times:PracticeTimes;matchDays:string[]
}
export type MoveSlot={date:string;time:string;reason:string}
export type PracticeMove={
 item:PlayerCalendarItem;reason:string;options:MoveSlot[]
 coach?:{id:string;updatedAt:string;due:string|null}
}

export const moveWindow=(today:string)=>({from:shiftCalendarDay(today,-7),to:shiftCalendarDay(today,8)})

function matchConflict(events:CalendarOccurrence[],date:string){
 const matches=events.filter(e=>e.date===date&&playing(e)&&(e.kind==='match'||e.competitionMatch||e.matchNeedsReply))
 if(matches.some(e=>!e.matchNeedsReply&&!/^(Maybe|No reply yet|Proposed)/.test(e.readiness)))return 'Match day'
 return matches.length?'Possible match':''
}

function isDrill(item:PlayerCalendarItem){
 return item.kind==='practice'&&item.practiceFocus&&!item.practiceCompletion&&!item.recurrenceRule&&!item.hittingPlan&&
  item.id.toLowerCase().startsWith('player-calendar-')&&firstPartyPersonalCalendarId(item.id)
}

export function practiceMoves(context:MoveContext,work:TrainingCoachWork,personal:PlayerCalendarItem[],events:CalendarOccurrence[],now:Date){
 const {owner,start,today,times,matchDays,history,goal}=context
 if(localCalendarDate(now)!==today||!personal.some(isDrill))return []
 const through=shiftCalendarDay(today,7),end=shiftCalendarDay(start,6),since=shiftCalendarDay(today,-7)
 const logged=history.filter(s=>s.playerUserId===owner&&Date.parse(s.completedAt)<=now.getTime())
  .map(s=>({date:localCalendarDate(new Date(s.completedAt)),cardId:s.cardId||s.focusId}))
 const practiced=logged.map(s=>s.date)
 const days=[...practiceDays(start,today,practiced,events,matchDays,times),
  ...practiceDays(shiftCalendarDay(start,7),today,practiced,events,matchDays,times)]
  .filter(d=>d.date<=through&&!d.locked&&d.time!=='rest')
 const assignments=weekAssignments(work,now,'9999-12-31',{owner,history})
 const future=personal.filter(p=>isDrill(p)&&(p.date>today||p.date===today&&(!p.time||validPracticeTime(p.date,p.time.slice(0,5),now))))
 const filled=practiced.filter(d=>d>=start&&d<=end).length+future.filter(p=>p.date>=start&&p.date<=end).length
 const routine=recentRoutine(owner,history,now)
 const moves:PracticeMove[]=[]
 for(const item of personal){
  const drill=item.practiceFocus
  if(!isDrill(item)||!drill||item.date<since||item.date>end)continue
  // A missing log isn't proof of a missed drill. Leave a practice in
  // progress alone and never suggest moving a completed or repeated one.
  const past=item.date<today||item.date===today&&!!item.time&&new Date(item.date+'T'+item.time).getTime()+3600000<=now.getTime()
  if(past){
   if(filled>=goal||logged.some(s=>s.date>=item.date&&s.cardId===drill.cardId))continue
   if(future.some(p=>p.practiceFocus?.cardId===drill.cardId&&p.practiceFocus.target===drill.target))continue
  }else if(item.date<start||!future.includes(item))continue
  const reason=past?'No session logged':matchDays.includes(item.date)?'Match day':matchConflict(events,item.date)
  if(!reason)continue
  const assigned=assignments.find(a=>a.drill?.id===drill.cardId&&a.drill.target===drill.target)
  if(assigned?.stats)continue
  const key=keys.find(id=>id===drill.cardId)
  const short=key&&!menu[key].fullOnly&&drill.target===quickTarget(menu[key])
  const slots:MoveSlot[]=[]
  for(const day of days){
   if(day.date===item.date||day.time==='quick'&&!short||assigned?.due&&day.date>assigned.due)continue
   const usual=routine.time(day.date)
   const time=pickPracticeTime(day.date,events,usual||item.time.slice(0,5),now)
   if(!time)continue
   const available=events.some(e=>e.date===day.date&&e.availabilityStatus==='available'&&e.time.slice(0,5)===time)
   slots.push({date:day.date,time,reason:available?'Your availability':usual===time?'Usual practice time':day.date>end?'Next week':'Open day'})
  }
  const rank=(s:MoveSlot)=>(s.date>end?3:0)+(s.reason==='Your availability'?0:s.reason==='Usual practice time'?1:2)
  slots.sort((a,b)=>rank(a)-rank(b)||a.date.localeCompare(b.date))
  moves.push({item,reason,options:slots,coach:assigned?{id:assigned.id,updatedAt:assigned.updatedAt,due:assigned.due}:undefined})
 }
 // Lead with an actionable move, then match conflicts and recent unlogged drills.
 return moves.sort((a,b)=>{
  const past=a.reason==='No session logged',other=b.reason==='No session logged'
  return Number(!a.options.length)-Number(!b.options.length)||Number(past)-Number(other)||(past?-1:1)*(a.item.date+a.item.time).localeCompare(b.item.date+b.item.time)
 })
}

function confirmed(value:unknown,item:CalendarDraft){
 const saved=readCalendarItem(value)
 return !!saved&&!saved.practiceCompletion&&sameCalendarDraft(personalDraft(saved),item)
}

type Change={client:SupabaseClient;current:()=>boolean;context:MoveContext;move:PracticeMove;date:string;time:string}

export async function movePractice({client,current,context,move,date,time}:Change){
 const {owner,today}=context
 if(!current()||!move.options.some(s=>s.date===date)||!validPracticeTime(date,time,new Date()))return 'invalid'
 const original=move.item
 const range=moveWindow(today)
 try{
  const item=calendarDraft({...personalDraft(original),date,time})
  const data=await calendarRequest(client,owner,current,range)
  if(!current()||data.practiceFocusVersion!==calendarPracticeFocusVersion)return 'unavailable'
  const calendar=await loadCalendarSources(client,owner,current,range,async()=>data)
  if(!current()||calendar.practicesUnavailable||calendar.warnings.length)return 'unavailable'
  const fresh=calendar.personal.find(p=>p.id===original.id)
  if(!fresh||!isDrill(fresh))return 'changed'
  if(sameCalendarDraft(personalDraft(fresh),item))return 'saved'
  if(fresh.updatedAt!==original.updatedAt||!sameCalendarDraft(personalDraft(fresh),personalDraft(original)))return 'changed'
  const work=await loadTrainingCoachWork(client,owner,current)
  if(!current()||!work)return 'unavailable'
  const now=new Date()
  const latest=practiceMoves(context,work,calendar.personal,calendarOccurrences(calendar),now).find(m=>m.item.id===original.id)
  if(!latest||latest.reason!==move.reason||latest.coach?.id!==move.coach?.id||latest.coach?.updatedAt!==move.coach?.updatedAt)return 'changed'
  if(!latest.options.some(s=>s.date===date))return 'blocked'
  if(!validPracticeTime(date,time,now))return 'invalid'
  // Update the original ID and revision. A lost response must never
  // trigger a second write or manufacture a replacement practice.
  try{
   const result=await calendarRequest(client,owner,current,{}, {action:'update',item,expectedUpdatedAt:fresh.updatedAt})
   if(confirmed(result.item,item))return 'saved'
  }catch{/* Verify the stored entry before offering a retry. */}
  if(!current())return 'unknown'
  try{
   const result=await calendarRequest(client,owner,current,{item:item.id})
   if(confirmed(result.item,item))return 'saved'
   const saved=readCalendarItem(result.item)
   return saved?.updatedAt===original.updatedAt&&!saved.practiceCompletion?'retry':'changed'
  }catch{return 'unknown'}
 }catch{return 'unavailable'}
}
