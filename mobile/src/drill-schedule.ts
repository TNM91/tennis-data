import type {SupabaseClient} from '@supabase/supabase-js'
import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import {calendarPracticeFocusVersion,readScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {assignmentPracticeReceipt,type AssignmentPracticeReceipt} from './assignment-practice-calendar'
import {calendarRequest,localCalendarDate,readCalendar,shiftCalendarDay} from './calendar-data'
import {openCalendar} from './calendar-view'
import {loadTrainingCoachWork} from './training-inbox-data'
import {weekAssignments} from './weekly-practice-plan'

type ScheduleHost = {
 active:()=>boolean
 blocked:()=>boolean
 busy:(value:boolean)=>void
 calendar:(value:ReturnType<typeof openCalendar>|null)=>void
}
export function bindDrillSchedule(client:SupabaseClient,owner:string,host:ScheduleHost,
 root:HTMLElement,id:string,title:string,target:string,refreshDates:()=>void,assignmentId?:string){
  const {active}=host
  const date=root.dataset.planDate
  const button=root.querySelector<HTMLButtonElement>('[data-recap-book]')!
  const label=button.textContent!
  const status=root.querySelector<HTMLElement>('[data-week-receipt]')!
  const present=()=>active()&&button.isConnected&&root.contains(button)
  let saved:AssignmentPracticeReceipt|null=null
  const show=(message='')=>{
   button.textContent=saved?'Review practice':label
   status.textContent=message||(saved?[formatWeekdayDate(saved.date),formatCaptainPracticeTimeRange(saved.time)||'All day',saved.location].filter(Boolean).join(' · '):'')
  }
  const remember=(item:import('../../lib/player-calendar-items').PlayerCalendarItem)=>{
   saved=assignmentPracticeReceipt(item,id)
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
    const practiceFocus=readScorecardPractice({cardId:id,target})
    if(!saved){
     status.textContent='Checking your calendar…'
     const from=localCalendarDate(),range={from,to:shiftCalendarDay(from,13)}
     if(date&&date<from){show('Reopen My Week to update this date.');return}
     if(assignmentId){
      status.textContent='Checking your assignment…'
      const fresh=await loadTrainingCoachWork(client,owner,present)
      if(!present())return
      const item=weekAssignments(fresh,new Date(),date?shiftCalendarDay(from,6):'9999-12-31').find(a=>a.id===assignmentId)
      if(!item||item.title!==title||item.drill?.id!==id||item.drill.target!==target||(date&&item.due&&item.due<date)){
       show('Assignment changed. Open it to review the latest details.');return
      }
      status.textContent='Checking your calendar…'
     }
     const data=await calendarRequest(client,owner,present,range)
     if(!present()||button.getClientRects().length===0)return
     if(data.practiceFocusVersion!==calendarPracticeFocusVersion)throw Error()
     const existing=readCalendar(data,owner,range).personal
      .filter(row=>(!date||row.date===date)&&row.date>=from&&row.date<=range.to&&(!row.time||new Date(row.date+'T'+row.time).getTime()>=Date.now())&&!row.recurrenceRule&&row.kind==='practice'&&row.practiceCompletion?.state!=='completed'&&row.practiceFocus?.cardId===id&&row.practiceFocus.target===target)
      .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0]
     if(existing)saved=assignmentPracticeReceipt(existing,id)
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
      ...(date?{practiceSeed:{date,time:'',location:''}}:{}),
      onClose:changed=>{finish(changed&&!saved?'Practice added to Calendar.':'');if(changed)refreshDates()}}))
    }
   }catch{if(present())show('Could not check Calendar. Try again.')}
   finally{host.busy(false);button.disabled=false;if(status.textContent==='Checking your calendar…')show()}
  }
 }
