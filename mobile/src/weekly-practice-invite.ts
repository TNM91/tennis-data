import type {SupabaseClient} from '@supabase/supabase-js'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import type {PracticeShare} from '../../lib/partner-practice'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {calendarPracticeFocusVersion} from '../../lib/level-up/scorecard-practice'
import {calendarRequest,localCalendarDate,readCalendarItem} from './calendar-data'
import {practiceCourtFromLocation} from './practice-court'

// Only catalog names can enter a draft. Calendar titles, free-form locations,
// court labels, goals and match reviews stay in the player's private calendar.
export function partnerPractice(item:PlayerCalendarItem,now=new Date()){
 if(item.kind!=='practice'||item.recurrenceRule||item.practiceCompletion)return
 const skill=tiqSkills.find(s=>s.drill.id===item.practiceFocus?.cardId)
 if(!skill||item.date<localCalendarDate(now))return
 const start=new Date(item.date+'T'+(item.time||'12:00'))
 if(!Number.isFinite(start.getTime())||item.time&&start<=now)return
 const day=start.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',
  ...(start.getFullYear()!==now.getFullYear()?{year:'numeric' as const}:{})})
 const when=item.time?day+' at '+start.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):day+' (time flexible)'
 return {title:skill.drill.title,when,club:practiceCourtFromLocation(item.location)?.club.name}
}
export type PartnerPractice=NonNullable<ReturnType<typeof partnerPractice>>

export function partnerMessage(practice:PartnerPractice,includeClub:boolean){
 const where=includeClub&&practice.club?' at '+practice.club:''
 return `Want to join me for ${practice.title}${where} on ${practice.when}?`
}

export function samePartnerPractice(saved:PlayerCalendarItem,item:PlayerCalendarItem|null,now=new Date()){
 return !!item&&!!partnerPractice(item,now)&&item.id===saved.id&&item.updatedAt===saved.updatedAt&&
  item.date===saved.date&&item.time===saved.time&&item.location===saved.location&&
  item.practiceFocus?.cardId===saved.practiceFocus?.cardId&&item.practiceFocus?.target===saved.practiceFocus?.target
}

export function practiceInvitation(client:SupabaseClient,owner:string,current:()=>boolean,saved:PlayerCalendarItem){
 const details=partnerPractice(saved)
 if(!details)return
 return {details,share:(recipient:string,includeClub:boolean):PracticeShare=>{
  const clubId=includeClub&&practiceCourtFromLocation(saved.location)?.club.id
  return {recipient,event:saved.id,updatedAt:saved.updatedAt,cardId:saved.practiceFocus!.cardId,
   date:saved.date,time:saved.time,...(clubId?{clubId}:{})}
 },verify:async()=>{
  let latest
  try{
   const data=await calendarRequest(client,owner,current,{item:saved.id})
   if(data.practiceFocusVersion!==calendarPracticeFocusVersion)throw Error()
   latest=readCalendarItem(data.item)
   if(latest?.practiceCompletion?.state==='unavailable')throw Error()
  }catch{throw Error('Couldn’t check your practice. Try again before sending.')}
  if(!current()||!samePartnerPractice(saved,latest))throw Error('Practice changed or ended. Close chat and review your practice in Calendar.')
 }}
}
export type PracticeInvitation=NonNullable<ReturnType<typeof practiceInvitation>>
