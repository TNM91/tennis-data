import type {SupabaseClient} from '@supabase/supabase-js'
import type {TeamScope} from './team-room-data'
import type {NativePractice} from './captain-practices-data'
import {freezePracticeCancellation,sendPracticeCancellation,PracticeCancellationError} from './practice-cancel-data'
import {html} from './html'
import {practiceOccurrenceSummary} from './practice-occurrence-summary'
import websiteUi from '../generated/website-ui.json'
export function openPracticeCancellation(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,current:()=>boolean,onSaved:(p:NativePractice)=>void,onShareInChat?:(p:NativePractice)=>void){
 if(p.owner!==owner)throw Error('Refresh this practice.')
 const change=freezePracticeCancellation(p,crypto.randomUUID()),dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-occurrence-dialog practice-cancel-dialog';dialog.setAttribute('aria-label','Cancel practice')
 let disposed=false,busy=false,attempted=false,conflict=false,leaving=false,notice=''
 let savedPractice:NativePractice|null=null
 const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus(),dispose=()=>{disposed=true;savedPractice=null;dialog.remove();if(current()){if(previous?.isConnected)previous.focus({preventScroll:true});else document.querySelector('dialog[aria-label="Captain practices"]')?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})}},close=()=>{if(busy)return;if(savedPractice){dispose();return}if(attempted){leaving=true;render();focus()}else dispose()}
 const send=async(lookup:boolean)=>{if(busy||!active()||conflict&&!lookup)return;busy=true;attempted=true;notice=lookup?'Checking this practice...':'Cancelling this occurrence...';render();try{const saved=await sendPracticeCancellation(client,active,scope,change,lookup);if(!active())return;busy=false;onSaved(saved);if(onShareInChat){savedPractice=saved;render();focus()}else dispose()}catch(e){if(active()){busy=false;conflict=conflict||e instanceof PracticeCancellationError&&e.conflict;notice=conflict?'The saved practice does not confirm this cancellation. Check again, or close and refresh before taking another action.':'Cancellation not confirmed. Check this practice before retrying the same cancellation.';render();focus()}}}
 const render=()=>{if(!active())return
 if(savedPractice)dialog.innerHTML=`<div class="practice-occurrence-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">Practice cancelled</h1></div>
  ${practiceOccurrenceSummary(savedPractice,'Cancelled occurrence')}<p class="practice-occurrence-explanation">This practice is closed to new RSVPs. Share the cancellation with your team.</p>
  <p class="practice-occurrence-notification">Your team has not been notified.</p><button type="button" data-share-change>Share cancellation in team chat</button><button type="button" class="secondary" data-close>Back to practice</button>`
 else dialog.innerHTML=leaving?`<h1 tabindex="-1">Leave this cancellation?</h1><p>The practice may already be cancelled. Refresh it before taking another action.</p><button type="button" data-keep>Keep checking</button><button type="button" class="secondary" data-discard>Close and refresh later</button>`
  :`<div class="practice-occurrence-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">Cancel this practice?</h1></div><p role="status">${html(notice)}</p>
   <p class="practice-occurrence-team">${html(scope.teamName)}</p>${practiceOccurrenceSummary(p,'This occurrence only')}
   <p class="practice-occurrence-explanation">Cancel only this occurrence and close its RSVP link. Existing replies and captain-confirmed spots stay in history.</p>
   ${p.recurrence?'<p class="practice-occurrence-explanation">Other saved practices stay scheduled. This occurrence will not prepare another repeat.</p>':''}
   <p class="practice-occurrence-notification">No message, push alert or email is sent. Share the cancellation after saving.</p>
   <button type="button" data-save ${busy||conflict?'disabled':''}>${busy?'Working...':attempted?'Retry same cancellation':'Cancel this occurrence'}</button>
   ${attempted?`<button type="button" class="secondary" data-check ${busy?'disabled':''}>Check this practice</button>`:''}<button type="button" class="secondary" data-close ${busy?'disabled':''}>${attempted?'Close cancellation':'Keep practice'}</button>`
 dialog.querySelector('[data-share-change]')?.addEventListener('click',()=>{
  if(!savedPractice||!active()||!onShareInChat)return
  const saved=savedPractice
  dispose()
  onShareInChat(saved)
 })
 dialog.querySelector('[data-save]')?.addEventListener('click',()=>{void send(false)});dialog.querySelector('[data-check]')?.addEventListener('click',()=>{void send(true)});dialog.querySelector('[data-close]')?.addEventListener('click',close);dialog.querySelector('[data-keep]')?.addEventListener('click',()=>{leaving=false;render();focus()});dialog.querySelector('[data-discard]')?.addEventListener('click',dispose)
 }
 dialog.oncancel=e=>{e.preventDefault();close()};document.body.append(dialog);dialog.showModal();render();focus();return {dispose,back:close,isOpen:()=>!disposed}
}
