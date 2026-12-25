import type {SupabaseClient} from '@supabase/supabase-js'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {calendarPracticeFocusVersion} from '../../lib/level-up/scorecard-practice'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {calendarRequest,localCalendarDate,readCalendar} from './calendar-data'
import {openCalendar} from './calendar-view'
import {loadTrainingHistory} from './level-up-data'
import {html} from './match-details'
import {practiceAgenda,weekComparison,type PlanWeek} from './tiq-agenda'
import {fourWeekTip} from './tiq-four-week'
import {exportPracticeAlarm} from './week-dates'

type Agenda=ReturnType<typeof practiceAgenda>
const dateLabel=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
const clock=(day:string,time:string)=>time?new Date(day+'T'+time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'All day'
const canRemind=(item:PlayerCalendarItem)=>item.practiceCompletion?.state!=='completed'&&item.time&&Date.parse(item.date+'T'+item.time)>Date.now()+1800000

function recap(week:PlanWeek,comparison?:ReturnType<typeof weekComparison>){
 const {logs}=week
 const days=new Set(logs.map(log=>log.date)).size
 const last=logs.at(-1)
 const {latest,prior}=comparison??{}
 const change=latest&&prior?latest.result.clean-prior.result.clean:0
 const scoreTip=week.stage===4?'A retest needs an earlier full drill in the same mode and setting.':'Log another full drill in the same setting to compare.'
 const compared=week.stage===4?'since your first full drill on '+dateLabel(prior?.day??week.start)+'.':
  prior&&prior.day<week.start?'since '+dateLabel(prior.day)+'.':'across your last two comparable drills.'
 return `<section class="tiq-agenda-recap" aria-label="Weekly recap">
  <small class="stat-eyebrow">Weekly recap</small>
  <div><strong>${logs.length} / ${week.goal}</strong> practices logged · ${days} ${days===1?'day':'days'}</div>
  ${latest?`<p>${html(latest.result.label)} · ${html(trainingContextLabel(latest.context))}</p>
    <b>${prior?prior.result.clean+' → ':''}${latest.result.clean} / ${latest.result.attempts}</b>
    <p>${prior?`${change===0?'Same score':Math.abs(change)+(change>0?' more':' fewer')+' on target'} ${compared}`:scoreTip}</p>`:
    last&&!comparison?'<p>Drill scores couldn’t load. Your log is still here.</p>':''}
  ${last?`<p><strong>${dateLabel(last.date)}</strong> · ${html(last.note)}</p>`:''}
  <p>${!week.active||localCalendarDate()>week.end?'Only practices logged during these seven days count here.':logs.length>=week.goal?
    week.stage?'Weekly goal met. Review what worked before your next practice.':'Your three practices are in. Return to your plan to reassess.':
    'After practice, log it in your plan. Booking alone won’t count.'}</p>
 </section>`
}

function bookings(agenda:Agenda){
 if(!agenda.items.length)return ''
 return `<section aria-label="Matching practices"><h3>On your calendar</h3>
  <p>Practices with this drill and target.</p>
  ${agenda.items.map((item,i)=>`<div class="tiq-agenda-booking">
    <strong>${dateLabel(item.date)} · ${clock(item.date,item.time)}</strong>
    ${item.location?`<span>${html(item.location)}</span>`:''}
    <div>${item.practiceCompletion?.state==='completed'?'<span>Completed in Calendar</span>':`<button class="secondary" data-edit-time="${i}">Edit practice</button>`}
    ${canRemind(item)?`<button class="secondary" data-alarm="${i}">Export 30-min reminder</button>`:''}</div>
   </div>`).join('')}
 </section>`
}

function openings(agenda:Agenda,week:PlanWeek){
 if(agenda.incomplete)return '<p>Some calendar entries couldn’t load. Refresh before picking a time.</p>'
 if(!agenda.remaining)return ''
 return `<section aria-label="Practice suggestions"><h3>${agenda.suggestions.length?'Suggested times':'Pick your own time'}</h3>
  <p>${agenda.suggestions.length?'Days without play in TenAceIQ. Check your other calendars and adjust before saving.':'No open days found in TenAceIQ. Check for conflicts before saving.'}</p>
  ${week.shortened?'<p>Calendar uses a shorter target. Your full goal stays in the plan.</p>':''}
  ${agenda.suggestions.map((slot,i)=>`<button class="secondary tiq-agenda-slot" data-slot="${i}" aria-label="Schedule practice · ${dateLabel(slot.date)} · ${clock(slot.date,slot.time)}${slot.preferred?' · Marked available':''}">
    <span>${dateLabel(slot.date)}${slot.preferred?'<small>Marked available</small>':''}</span>
    <strong>${clock(slot.date,slot.time)}</strong><b aria-hidden="true">＋</b></button>`).join('')}
  ${!agenda.suggestions.length?'<button class="secondary" data-manual>Choose a date and time</button>':''}
 </section>`
}

export function openPlanAgenda(client:SupabaseClient,owner:string,current:()=>boolean,trigger:HTMLElement,
 week:PlanWeek,unchanged:()=>Promise<boolean>){
 const dialog=document.createElement('dialog')
 dialog.className='captain-lineup-dialog coach-workspace-dialog tiq-growth-dialog tiq-agenda'
 dialog.setAttribute('aria-label','Practice week')
 dialog.innerHTML=`<header class="coach-workspace-header"><small>Your TiQ</small><h2>Practice week</h2><button class="secondary" data-close>Back</button></header>
   <div class="tiq-agenda-focus"><small>${week.stage?'Week '+week.stage+' · ':''}${dateLabel(week.start)} – ${dateLabel(week.end)}</small><h3>${html(week.skill.drill.title)}</h3></div>
   ${week.stage?`<p>${html(fourWeekTip(week))}</p>`:''}
   <p role="status" tabindex="-1"></p><div data-week-content></div>`
 const content=dialog.querySelector<HTMLElement>('[data-week-content]')!
 const status=dialog.querySelector<HTMLElement>('[role=status]')!
 let editor:ReturnType<typeof openCalendar>|undefined
 const active=()=>dialog.open&&current()
 function dispose(){
  dialog.close();editor?.dispose();dialog.remove()
  if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})
 }
 function back(){if(editor?.isOpen())editor.back();else dispose()}
 function lock(message:string){
  status.textContent=message
  content.querySelectorAll('button').forEach(b=>b.disabled=true)
 }
 async function read(){
  const data=await calendarRequest(client,owner,active,week.range)
  if(data.practiceFocusVersion!==calendarPracticeFocusVersion)throw Error()
  return practiceAgenda(week,readCalendar(data,owner,week.range),new Date())
 }
 async function book(button:HTMLButtonElement,slot?:Agenda['suggestions'][number]){
  lock('Checking your schedule…')
  try{
   const [same,latest]=await Promise.all([unchanged(),read()])
   if(!active())return
   if(!same){status.textContent='Your plan changed. Go back and refresh your plan.';status.focus();return}
   if(!latest.remaining||latest.incomplete||week.end<localCalendarDate()||
    (slot&&!latest.suggestions.some(s=>s.date===slot.date&&s.time===slot.time))){
    show(latest,'Your schedule changed. Check the latest dates.');return
   }
   let saved:PlayerCalendarItem|undefined
   editor=openCalendar(client,owner,active,button,{practiceTitle:week.skill.drill.title,practiceFocus:week.focus,
    practiceSeed:{date:slot?.date??(week.start>localCalendarDate()?week.start:localCalendarDate()),time:slot?.time??'',location:''},
    onPracticeSaved:item=>{saved=item},
    onClose:changed=>{
     if(!active())return
     editor=undefined
     const outside=saved&&(saved.date<week.start||saved.date>week.end)
     if(changed)void load(outside?'Practice saved outside this week. Find it in Calendar.':'Practice saved to Calendar.')
     else show(latest,'',slot?button.dataset.slot:'manual')
    }})
  }catch{if(active())show(undefined,'Couldn’t check your plan and calendar. Refresh before scheduling.')}
 }
 async function remind(item:PlayerCalendarItem){
  lock('Checking the saved time…')
  try{
   await exportPracticeAlarm(client,owner,active,item)
   if(active())show(agenda,'Finish adding the event in your calendar. Check its alert and update that copy if practice moves.')
  }catch{if(active())show(agenda,'Reminder couldn’t export. Refresh and check the practice time.')}
 }
 let agenda:Agenda|undefined,comparison:ReturnType<typeof weekComparison>|undefined
 const scheduling=()=>week.active&&localCalendarDate()<=week.end&&(!!week.stage||localCalendarDate()>=week.start)
 function show(data?:Agenda,message='',returnSlot?:string){
  agenda=data
  status.textContent=message
  content.innerHTML=`${scheduling()?(data?bookings(data)+openings(data,week):'<p>Practice calendar unavailable. Refresh to try again.</p>'):''}
   ${recap(week,comparison)}<button class="secondary" data-reload>Refresh week</button>`
  content.querySelector<HTMLButtonElement>('[data-reload]')!.onclick=async()=>{
   lock('Checking your plan…')
   const same=await unchanged().catch(()=>undefined)
   if(!active())return
   if(same===undefined){show(undefined,'Couldn’t check your plan. Refresh to try again.');return}
   if(!same){status.textContent='Your plan changed. Go back and refresh your plan.';status.focus();return}
   void load()
  }
  if(data){
   content.querySelectorAll<HTMLButtonElement>('[data-slot],[data-manual]').forEach(b=>b.onclick=()=>void book(b,b.dataset.slot===undefined?undefined:data.suggestions[Number(b.dataset.slot)]))
   content.querySelectorAll<HTMLButtonElement>('[data-alarm]').forEach(b=>b.onclick=()=>void remind(data.items[Number(b.dataset.alarm)]))
   content.querySelectorAll<HTMLButtonElement>('[data-edit-time]').forEach(b=>b.onclick=()=>{
    const item=data.items[Number(b.dataset.editTime)]
    editor=openCalendar(client,owner,active,b,{practiceEventId:item.id,focusPractice:true,expectedPracticeCardId:week.focus.cardId,
     onPracticeClose:(changed,message)=>{editor=undefined;if(active()&&(changed||message))void load(message||'Practice updated.')}})
   })
  }
  if(message){dialog.scrollTop=0;status.focus({preventScroll:true})}
  else if(returnSlot!==undefined)content.querySelector<HTMLButtonElement>(returnSlot==='manual'?'[data-manual]':`[data-slot="${returnSlot}"]`)?.focus()
 }
 async function load(message=''){
  lock('Checking your week…')
  const [calendar,scores]=await Promise.all([
   scheduling()?read().catch(()=>undefined):undefined,
   week.logs.length?loadTrainingHistory(client,owner,active).then(rows=>weekComparison(week,owner,rows,new Date())).catch(()=>undefined):undefined
  ])
  if(!active())return
  comparison=scores
  show(calendar,message)
 }
 dialog.oncancel=e=>{e.preventDefault();back()}
 dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=back
 document.body.append(dialog);dialog.showModal();void load()
 return {dispose,isOpen:()=>dialog.open,back}
}
