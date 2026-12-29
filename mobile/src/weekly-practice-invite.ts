import type {SupabaseClient} from '@supabase/supabase-js'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {partnerSkill,quickPartnerCue,type PartnerSession,type PracticeShare} from '../../lib/partner-practice'
import {pressurePrefix} from './tiq-development'
import {calendarPracticeFocusVersion} from '../../lib/level-up/scorecard-practice'
import {calendarRequest,localCalendarDate,personalCalendarOccurrence,readCalendarItem} from './calendar-data'
import {scheduledPracticeContext} from './scheduled-practice-context'
import {practiceCourtFromLocation} from './practice-court'

// Only catalog names can enter a draft. Calendar titles, free-form locations,
// court labels, goals and match reviews stay in the player's private calendar.
export function partnerPractice(item:PlayerCalendarItem,now=new Date()){
 if(item.kind!=='practice'||item.recurrenceRule||item.practiceCompletion)return
 if(!item.practiceFocus||item.date<localCalendarDate(now))return
 const {cardId,target}=item.practiceFocus
 let skill
 try{skill=partnerSkill(cardId)}catch{return}
 const start=new Date(item.date+'T'+(item.time||'12:00'))
 if(!Number.isFinite(start.getTime())||item.time&&start<=now)return
 const day=start.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',
  ...(start.getFullYear()!==now.getFullYear()?{year:'numeric' as const}:{})})
 const when=item.time?day+' at '+start.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):day+' (time flexible)'
 return {title:skill.drill.title,when,club:practiceCourtFromLocation(item.location)?.club.name,
  ...(target===quickPartnerCue(cardId)?{oneRound:true as const}:{})}
}
export function weekPartnerDrill(id:string,target:string){
 return id==='return-depth-lane'||id==='volley-ready-split'||id==='30-30-pressure-game'||id==='crosscourt-consistency'||
  id==='split-step-rhythm'&&target.startsWith(pressurePrefix)
}
export type PartnerPractice=NonNullable<ReturnType<typeof partnerPractice>>

export function partnerMessage(practice:PartnerPractice,includeClub:boolean){
 const where=includeClub&&practice.club?' at '+practice.club:''
 const zone=practice.when.includes(' at ')?' CT':''
 return `Want to join me for ${practice.oneRound?'a 5-minute round of ':''}${practice.title}${where} on ${practice.when}${zone}?`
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
   date:saved.date,time:saved.time,...(details.oneRound?{oneRound:true}:{}),...(clubId?{clubId}:{})}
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
export type PartnerLaunch=(trigger:HTMLButtonElement,invite:PracticeInvitation)=>void

export function myPartnerDrill(session:PartnerSession,item:PlayerCalendarItem|null){
 if(!session.myEvent||item?.id!==session.myEvent||item.date!==session.date||item.time!==session.time||
  item.practiceFocus?.cardId!==session.cardId||item.recurrenceRule)return
 const scheduled=scheduledPracticeContext(personalCalendarOccurrence(item),item.practiceFocus)
 if(!scheduled)return
 if(item.practiceCompletion)return item.practiceCompletion.state==='completed'?'completed':undefined
 return {scheduled,focus:item.practiceFocus}
}

export async function loadPartnerDrill(client:SupabaseClient,owner:string,current:()=>boolean,session:PartnerSession){
 if(!current()||!session.myEvent)return
 const data=await calendarRequest(client,owner,current,{item:session.myEvent})
 if(current()&&data.practiceFocusVersion===calendarPracticeFocusVersion)return myPartnerDrill(session,readCalendarItem(data.item))
}
