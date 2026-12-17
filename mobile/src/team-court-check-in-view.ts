import type {SupabaseClient} from '@supabase/supabase-js'
import {formatCalendarDay} from '../../lib/calendar-date'
import {formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {courtArrivalLabels,isCourtArrival,type CourtCheckInChange,type CourtCheckInSnapshot,type CourtCheckInTarget} from '../../lib/native-team-court-check-in'
import {mountMatchDay} from './team-live-day'
import {html} from './html'
import {courtCheckInBoardHtml,courtCheckInChange,courtCheckInControlsHtml,focusCourtCheckIn} from './team-court-check-in'
import {courtCheckInRequest} from './team-match-replies-data'
import {ownSharedCourtHtml} from './team-match-readiness'
import {TeamNextMatchError,type TeamMatchRoom} from './team-room-data'

export function openTeamCourtCheckIn(client:SupabaseClient,owner:string,room:TeamMatchRoom,current:()=>boolean,
 onClose:()=>void,target?:CourtCheckInTarget,results?:(fixture:string)=>void){
 let live:ReturnType<typeof mountMatchDay>|undefined
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog team-next-match-dialog team-match-planning-sheet'
 dialog.setAttribute('aria-label','Court check-in')
 document.body.append(dialog)
 let snapshot:CourtCheckInSnapshot|null=null,pending:CourtCheckInChange|null=null
 let closed=false,busy=false,hidden=false,notice=''
 const active=()=>!closed&&current()
 const dispose=()=>{live?.dispose();closed=true;document.removeEventListener('visibilitychange',visibility);dialog.remove()}
 const close=()=>{if(busy||live?.busy())return;dispose();onClose()}
 const focus=(selector:string)=>dialog.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
 const focusResult=()=>{
  if(target&&snapshot?.arrivals.team&&focusCourtCheckIn(dialog,target.player))return
  focus(snapshot?'.team-own-court h3, .team-court-check-ins h3':'[role="status"]')
 }
 async function load(){
  if(!active()||busy)return
  snapshot=null;pending=null;busy=true;notice='Loading court check-in…';render()
  try{
   const result=await courtCheckInRequest(client,owner,active,room,target)
   if(!active())return
   if(target&&(!result||!target.cover&&!result.arrivals.team||!Object.hasOwn(result.lineup.names,target.player))){
    notice='This court alert is no longer available.';return
   }
   snapshot=result
   notice=result?'':'Court check-in opens when your captain publishes a lineup.'
  }catch(cause){if(active())notice=cause instanceof Error?cause.message:'Couldn’t load court check-in.'}
  finally{if(active()){busy=false;render();if(target?.cover&&snapshot)openDay();else focusResult()}}
 }
 async function save(change:CourtCheckInChange){
  if(!active()||busy||!snapshot)return
  pending=change;busy=true;notice='Saving check-in…';render()
  try{
   const result=await courtCheckInRequest(client,owner,active,room,undefined,change)
   if(!active())return
   snapshot=result;pending=null;notice=`Check-in saved · ${courtArrivalLabels[change.status]}`
  }catch(cause){
   if(!active())return
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){pending=null;snapshot=null}
   notice=cause instanceof Error?cause.message:'Couldn’t confirm your check-in.'
  }finally{if(active()){busy=false;render();focus(pending?'[data-retry-court-arrival]':'[role="status"]')}}
 }
 function openDay(){
  if(!snapshot||busy||pending||!active())return
  const saved=snapshot
  dialog.querySelector('h2')!.textContent='Match Day'
  const host=dialog.querySelector<HTMLElement>('[data-day-host]')!
  host.replaceChildren()
  host.className='team-day'
  dialog.scrollTop=0
  live=mountMatchDay(host,client,owner,room,saved,active,()=>{
   live?.dispose();live=undefined;target=undefined;void load()
  },results?()=>{dispose();onClose();results(saved.revision)}:undefined,target?.player)
 }
 function visibility(){
  if(!active())return
  if(document.visibilityState!=='visible'){hidden=true;return}
  if(live)return
  if(hidden){hidden=false;if(!busy)void load()}
 }
 function render(){
  const match=snapshot?.match
  dialog.innerHTML=`<div class="team-invite-heading"><h2 tabindex="-1">Court check-in</h2>
   <button type="button" class="secondary" data-close ${busy?'disabled':''}>${target?'Back to updates':'Close'}</button></div>
   ${match?`<div class="team-invite-preview team-match-overview"><strong>vs ${html(match.opponent)}</strong>
     <p>${html(formatCalendarDay(match.date,false))} · ${html(formatCaptainPracticeTime(match.time)||'Time to be confirmed')}</p>
     <p>${html(match.facility||'Court to be confirmed')}</p></div>`:''}
   <div data-day-host>
   ${snapshot&&!pending?'<button type="button" class="secondary md-open" data-open-day>Match Day · Live score & substitutes <span aria-hidden="true">›</span></button>':''}
   ${snapshot?courtCheckInBoardHtml(snapshot.lineup,snapshot.arrivals,owner):''}
   ${snapshot?ownSharedCourtHtml(snapshot.lineup,owner,courtCheckInControlsHtml(snapshot.arrivals.own,busy,Boolean(pending))):''}
   <p role="status" tabindex="-1">${html(notice)}</p>
   <button type="button" class="secondary" data-reload ${busy?'disabled':''}>Reload check-ins</button></div>`
  dialog.querySelector('[data-open-day]')?.addEventListener('click',openDay)
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=close
  dialog.querySelector<HTMLButtonElement>('[data-reload]')!.onclick=()=>{void load()}
  dialog.querySelectorAll<HTMLButtonElement>('[data-court-arrival],[data-retry-court-arrival]').forEach(button=>button.onclick=()=>{
   if(!active()||busy||!snapshot||!button.isConnected||button.disabled)return
   if(pending){if(button.hasAttribute('data-retry-court-arrival'))void save(pending);return}
   const status=button.dataset.courtArrival
   if(isCourtArrival(status)&&snapshot.arrivals.own?.status!==status){
    void save(courtCheckInChange(snapshot.revision,snapshot.lineup.version,snapshot.arrivals.own,status))
   }
  })
 }
 dialog.oncancel=event=>{event.preventDefault();close()}
 document.addEventListener('visibilitychange',visibility)
 dialog.showModal();void load()
 return {dispose,close,back:close,isOpen:()=>dialog.open&&dialog.isConnected}
}
