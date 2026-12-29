import {exportPracticeAlarm} from './week-dates'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import type {SupabaseClient} from '@supabase/supabase-js'
import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import {calendarPracticeFocusVersion,readScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {assignmentPracticeReceipt,type AssignmentPracticeReceipt} from './assignment-practice-calendar'
import {calendarRequest,localCalendarDate,readCalendar,shiftCalendarDay} from './calendar-data'
import {loadCalendarSources} from './calendar-practices-data'
import type {PracticeChoices,PracticeDatePicker} from './month-practice'
import {openCalendar} from './calendar-view'
import {loadTrainingCoachWork} from './training-inbox-data'
import {weekAssignments} from './weekly-practice-plan'
import {partnerPractice,practiceInvitation,type PracticeInvitation} from './weekly-practice-invite'

type ScheduleHost = {
 active:()=>boolean
 blocked:()=>boolean
 canPresent?:()=>boolean
 busy:(value:boolean)=>void
 calendar:(value:ReturnType<typeof openCalendar>|null)=>void
 invitePartner?:(button:HTMLButtonElement,invite:PracticeInvitation)=>void
}
export function bindDrillSchedule(client:SupabaseClient,owner:string,host:ScheduleHost,
 root:HTMLElement,id:string,title:string,practiceTarget:string|(()=>string),refreshDates:()=>void,assignmentId?:string,pickDates?:PracticeDatePicker){
  const {active}=host
  const date=root.dataset.planDate
  const button=root.querySelector<HTMLButtonElement>('[data-recap-book]')!
  const caption=button.querySelector<HTMLElement>('[data-book-label]')??button
  const label=caption.textContent!
  const swapLabel=root.querySelector('.swap-trigger')&&button.getAttribute('aria-label')
  const status=root.querySelector<HTMLElement>('[data-week-receipt]')!
  const present=()=>active()&&button.isConnected&&root.contains(button)
  let saved:AssignmentPracticeReceipt|null=null
  const reminder=root.querySelector<HTMLButtonElement>('[data-recap-reminder]')
  const note=root.querySelector<HTMLElement>('[data-reminder-message]')
  let event:PlayerCalendarItem|undefined
  const invite=root.querySelector<HTMLButtonElement>('[data-invite-partner]')
  if(invite)invite.onclick=()=>{
   if(!present()||host.blocked()||invite.hidden||!saved||!event||!host.invitePartner)return
   const invitation=practiceInvitation(client,owner,present,event)
   if(invitation)host.invitePartner(invite,invitation)
   else{
    invite.hidden=true
    status.textContent='Review your practice to choose a future time.'
    button.focus()
   }
  }
  if(reminder&&note)reminder.onclick=async()=>{
   const item=event
   if(!present()||host.blocked()||!saved||!item||reminder.hidden)return
   host.busy(true)
   reminder.disabled=true
   note.textContent='Preparing reminder…'
   try{
    await exportPracticeAlarm(client,owner,present,item)
    if(present())note.textContent='Finish adding the event in your calendar. Update that copy if practice moves.'
   }catch{
    if(present())note.textContent='Reminder not exported. Review the practice date and try again.'
   }finally{host.busy(false);reminder.disabled=false}
  }
  const show=(message='')=>{
   if(note)note.textContent=''
   if(invite)invite.hidden=!(host.invitePartner&&saved&&event&&partnerPractice(event))
   if(reminder)reminder.hidden=!(saved&&event?.time&&event.practiceCompletion?.state!=='completed'&&new Date(event.date+'T'+event.time).getTime()>Date.now()+1800000)
   caption.textContent=saved?'Review practice':label
   root.toggleAttribute('data-practice-saved',!!saved)
   if(swapLabel)button.setAttribute('aria-label',saved?'Review practice for '+title:swapLabel)
   status.textContent=message||(saved?[formatWeekdayDate(saved.date),formatCaptainPracticeTimeRange(saved.time)||'All day',saved.location].filter(Boolean).join(' · '):'')
  }
  const remember=(item:PlayerCalendarItem)=>{
   saved=assignmentPracticeReceipt(item,id)
   event=item
  }
  const finish=(message='')=>{
   host.calendar(null)
   if(!present())return
   show(message)
   button.focus({preventScroll:true})
   button.scrollIntoView({block:'nearest'})
  }
  button.onclick=async()=>{
   if(!present()||host.blocked())return
   host.busy(true)
   button.disabled=true
   try{
    const target=typeof practiceTarget==='function'?practiceTarget():practiceTarget
    const practiceFocus=readScorecardPractice({cardId:id,target})
    let choices:PracticeChoices|undefined
    if(!saved){
     status.textContent='Checking your calendar…'
     const from=localCalendarDate(),range={from,to:shiftCalendarDay(from,13)}
     if(date&&date<from){show('Reopen My Week to update this date.');return}
     if(assignmentId){
      status.textContent='Checking your assignment…'
      const fresh=await loadTrainingCoachWork(client,owner,present)
      if(!present())return
      const item=weekAssignments(fresh,new Date(),date?range.to:'9999-12-31').find(a=>a.id===assignmentId)
      if(!item||item.title!==title||item.drill?.id!==id||item.drill.target!==target||(date&&item.due&&item.due<date)){
       show('Assignment changed. Open it to review the latest details.');return
      }
      status.textContent='Checking your calendar…'
     }
     const data=await calendarRequest(client,owner,present,range)
     if(!present()||button.getClientRects().length===0||host.canPresent?.()===false)return
     if(data.practiceFocusVersion!==calendarPracticeFocusVersion)throw Error()
     const calendar=pickDates?await loadCalendarSources(client,owner,present,range,async()=>data):readCalendar(data,owner,range)
     if(!present()||!button.getClientRects().length||host.canPresent?.()===false)return
     const existing=calendar.personal
      .filter(row=>(!date||row.date===date)&&row.date>=from&&row.date<=range.to&&(!row.time||new Date(row.date+'T'+row.time).getTime()>=Date.now())&&!row.recurrenceRule&&row.kind==='practice'&&row.practiceCompletion?.state!=='completed'&&row.practiceFocus?.cardId===id&&
       (row.practiceFocus.target===target||pickDates&&row.title===title))
      .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0]
     if(existing)remember(existing)
     else if(pickDates)choices=pickDates(calendar,new Date())
    }
    show()
    if(saved){
     host.calendar(openCalendar(client,owner,active,button,{practiceEventId:saved.id,focusPractice:true,expectedPracticeCardId:id,onPracticeItem:remember,
      onPracticeClose:(changed,message,removed)=>{
       if(removed||message&&!changed)saved=null
       finish(removed?'Practice removed.':message)
       if(changed||removed)refreshDates()
      }}))
    }else{
     host.calendar(openCalendar(client,owner,active,button,{practiceTitle:title,practiceFocus,onPracticeSaved:remember,
      ...(choices?{practiceChoices:choices,editPracticeTarget:true}:date?{practiceSeed:{date,time:'',location:''}}:{}),
      onClose:changed=>{finish(changed&&!saved?'Practice added to Calendar.':'');if(changed)refreshDates()}}))
    }
   }catch{if(present())show('Could not check Calendar. Try again.')}
   finally{host.busy(false);button.disabled=false;if(status.textContent==='Checking your calendar…')show()}
  }
 }
