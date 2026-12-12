import {Capacitor} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {playerPracticeCalendarPreview,samePlayerPracticeTravel} from '../../lib/player-practice-calendar'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {requestPlayerPractices,type PlayerPractice} from './player-practices-data'
import {PlayerPracticeCalendarError,requestPlayerPracticeCalendar} from './player-practice-calendar-data'
import {practiceCourtFromLocation,practiceCourtDisplayLocation} from './practice-court'
import {courtDirections} from './explore-court-directions'
import {Browser} from './native-browser'
import {html} from './html'
import type {TeamScope} from './team-room-data'

export type PracticeTravelResult={kind:'checked';practice:PlayerPractice}|{kind:'unavailable'}|{kind:'unchanged'}

export function openPlayerPracticeTravel(client:SupabaseClient,owner:string,scope:TeamScope,initial:PlayerPractice,current:()=>boolean,trigger:()=>HTMLElement|null,onClose:(result:PracticeTravelResult)=>void){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog training-dialog player-practice-dialog scorecard-share-dialog court-directions-dialog practice-travel-dialog'
 dialog.setAttribute('aria-label','Practice directions and calendar')
 let disposed=false,busy=false,latest:PlayerPractice|null=null,notice='',failed=false,version=0
 const active=()=>!disposed&&current()
 const focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})
 const dispose=(restore=false)=>{
  if(disposed)return
  disposed=true;version++;document.removeEventListener('visibilitychange',resume);dialog.remove()
  const result:PracticeTravelResult=failed?{kind:'unavailable'}:latest?{kind:'checked',practice:latest}:{kind:'unchanged'};latest=null
  if(restore&&current()){onClose(result);const target=trigger();if(target?.isConnected)target.focus({preventScroll:true})}
 }
 const back=()=>dispose(true)
 const read=async()=>{
  try{
   const result=await requestPlayerPractices(client,owner,active,scope,initial.id)
   const practice=result.practices.find(p=>p.id===initial.id)
   if(!practice)throw Error('Practice unavailable.')
   return practice
  }catch(error){if(active()){latest=null;failed=true}throw error}
 }
 const load=async()=>{
  if(!active()||busy)return
  const attempt=++version;busy=true;failed=false;notice='';render()
  try{const p=await read();if(active()&&attempt===version)latest=p}
  catch{if(active()&&attempt===version){latest=null;failed=true;notice='Practice details could not be checked. Refresh to try again.'}}
  finally{if(!disposed&&attempt===version){busy=false;if(active()){render();focus()}else{failed=true;notice='Refresh the practice to check current details.'}}}
 }
 const open=async(kind:'apple'|'google'|'file'|'calendar')=>{
  if(!active()||busy||!latest)return
  const reviewed=latest;busy=true;notice='Checking the current practice…';render()
  try{
   let url=''
   if(kind==='file')url=await requestPlayerPracticeCalendar(client,owner,active,scope,reviewed)
   else{
    const p=await read();if(!active())return
    latest=p
    if(!samePlayerPracticeTravel(reviewed,p)){notice='The practice changed. Review the latest details before choosing again.';return}
    if(!['proposed','confirmed'].includes(p.status)){notice='This practice is closed. Directions and calendar additions are unavailable.';return}
    if(kind==='calendar')url=playerPracticeCalendarPreview(p,scope.teamName)?.googleUrl||''
    else{const choice=practiceCourtFromLocation(p.facility);if(choice)url=courtDirections(choice.club)[kind]}
   }
   if(!url||!active())throw Error('Practice action unavailable.')
   await Browser.open({url})
   if(!disposed)notice=kind==='file'||kind==='calendar'?'Calendar opened. Finish saving the event there.':'Directions opened.'
  }catch(error){
   if(active()){
    if(error instanceof PlayerPracticeCalendarError&&error.changed){
     try{latest=await read();notice='The practice or your access changed. Review the current details before trying again.'}
     catch{latest=null;failed=true;notice='Practice access could not be confirmed. Refresh to check again.'}
    }else notice=failed?'Practice details could not be checked. Refresh to try again.':'This could not be opened. Refresh the practice or try again.'
   }else if(!disposed)notice='Refresh the practice before trying again.'
  }finally{if(active()){busy=false;render();focus()}else busy=false}
 }
 const render=()=>{
  if(!active())return
  const p=latest,choice=p?practiceCourtFromLocation(p.facility):undefined,calendar=p?playerPracticeCalendarPreview(p,scope.teamName):null
  const closed=p&&!['proposed','confirmed'].includes(p.status)
  dialog.innerHTML=`<h1 tabindex="-1">Directions & calendar</h1>
   ${p?`<section class="player-practice-brief" data-practice-state="${p.status}"><p class="stat-eyebrow">${p.status==='confirmed'?'Scheduled':p.status==='proposed'?'Proposed':p.status==='cancelled'?'Cancelled':'Completed'}</p>
    <h2>${html(p.title)}</h2><dl><div><dt>When</dt><dd>${html(formatCaptainPracticeDate(p.date))}<br>${html(formatCaptainPracticeTimeRange(p.time,p.endTime)||'Time not set')}</dd></div>
    <div><dt>Where</dt><dd><strong>${html(practiceCourtDisplayLocation(p.facility)||'Location not set')}</strong>${choice?'<br>'+html(choice.club.destination):''}</dd></div></dl></section>
    ${closed?'<p>This practice is closed. Calendar additions and directions are unavailable.</p>':`
     <h2>Directions</h2>${choice?`<div class="scorecard-share-actions"><button type="button" class="secondary" data-practice-map="apple" ${busy?'disabled':''}>Apple Maps</button><button type="button" class="secondary" data-practice-map="google" ${busy?'disabled':''}>Google Maps</button></div>`:'<p>Directions are available when your captain selects a club from the list.</p>'}
     <h2>Add to calendar</h2>${calendar?`<p class="practice-travel-note">${calendar.estimatedEnd?'No end time is saved. The calendar uses an end time of '+html(formatCaptainPracticeTimeRange('',calendar.endTime))+'. ':''}One occurrence. Check your calendar’s time zone before saving. Later changes won’t sync automatically.</p>
      <div class="scorecard-share-actions"><button type="button" class="secondary" data-practice-calendar="file" ${busy?'disabled':''}>${Capacitor.getPlatform()==='android'?'Calendar file (.ics)':'Apple Calendar'}</button><button type="button" class="secondary" data-practice-calendar="calendar" ${busy?'disabled':''}>Google Calendar</button></div>`:'<p>Ask your captain to check the practice time before adding it to your calendar.</p>'}`}`
    :busy?'<p>Checking practice details…</p>':failed?'<p>Practice details are unavailable.</p>':''}
   <p role="status">${html(notice)}</p><button type="button" class="secondary" data-travel-refresh ${busy?'disabled':''}>Refresh practice</button>
   <button type="button" class="secondary" data-travel-close>Back to RSVP</button>`
  dialog.querySelector('[data-travel-close]')?.addEventListener('click',back)
  dialog.querySelector('[data-travel-refresh]')?.addEventListener('click',()=>{void load()})
  dialog.querySelectorAll<HTMLButtonElement>('[data-practice-map],[data-practice-calendar]').forEach(button=>button.onclick=()=>{
   const kind=button.dataset.practiceMap||button.dataset.practiceCalendar
   if(kind==='apple'||kind==='google'||kind==='file'||kind==='calendar')void open(kind)
  })
 }
 const resume=()=>{if(active())render()}
 dialog.oncancel=event=>{event.preventDefault();back()};document.addEventListener('visibilitychange',resume)
 document.body.append(dialog);dialog.showModal();void load();focus()
 return {dispose:()=>dispose(),back,isOpen:()=>!disposed}
}
