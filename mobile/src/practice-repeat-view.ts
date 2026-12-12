import {teamLeagueLabel} from '../../lib/private-team-contract'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {TeamScope} from './team-room-data'
import type {NativePractice} from './captain-practices-data'
import {loadPracticeRepeat,submitPracticeRepeat,PracticeRepeatError,type RepeatReview} from './practice-repeat-data'
import {freezePracticeRepeat,type PracticeRepeatDraft} from '../../lib/native-practice-repeat-contract'
import {formatCaptainPracticeDate,extractCaptainPracticeFocus} from '../../lib/captain-practice-invite'
import {html} from './html'
import {practiceOccurrenceSummary} from './practice-occurrence-summary'
import websiteUi from '../generated/website-ui.json'
export function openPracticeRepeat(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,current:()=>boolean,onSaved:(p:NativePractice)=>void){
 if(p.owner!==owner)throw Error('Refresh this practice.')
 const dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null;dialog.className='captain-lineup-dialog training-dialog practice-occurrence-dialog practice-repeat-dialog';dialog.setAttribute('aria-label','Prepare next practice')
 let disposed=false,busy=false,review:RepeatReview|null=null,draft:PracticeRepeatDraft|null=null,saved:NativePractice|null=null,attempted=false,conflict=false,leaving=false,notice=''
 const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus(),dispose=()=>{disposed=true;review=null;draft=null;saved=null;dialog.remove();if(current()){if(previous?.isConnected)previous.focus({preventScroll:true});else document.querySelector('dialog[aria-label="Captain practices"]')?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})}},close=()=>{if(busy)return;if(attempted&&draft){leaving=true;render();focus()}else dispose()}
 const load=async()=>{if(busy||!active())return;busy=true;review=null;draft=null;notice='Checking the next occurrence...';render();try{const r=await loadPracticeRepeat(client,owner,scope,active,p.id);if(active()){review=r;if('preview'in r)draft=freezePracticeRepeat(r.preview,crypto.randomUUID());notice=''}}catch{if(active())notice='The next practice could not be reviewed. Check your connection, repeat schedule and team access, then refresh.'}finally{if(active()){busy=false;render();focus()}}}
 const send=async(lookup:boolean)=>{if(!draft||busy||!active()||conflict&&!lookup)return;const intent=draft;busy=true;attempted=true;notice=lookup?'Checking this exact next practice...':'Preparing the next practice...';render();try{const result=await submitPracticeRepeat(client,owner,scope,active,intent,lookup);if(active()){saved=result;draft=null;attempted=false;notice='The next practice is saved. Current details are shown below.';onSaved(result)}}catch(e){if(active()){conflict=conflict||e instanceof PracticeRepeatError&&e.conflict;notice=conflict?'The practice, roster, date or team access changed. Check this saved request, or close and refresh before preparing another.':'Save not confirmed. Check the saved practice before retrying this same request.'}}finally{if(active()){busy=false;render();focus()}}}
 const render=()=>{if(!active())return;const preview=review&&'preview'in review?review.preview:null,existing=review&&'existing'in review?review.existing:null
 if(leaving)dialog.innerHTML='<h1 tabindex="-1">Leave this request?</h1><p>The next practice may already be saved. Refresh this occurrence before trying again. Pending requests stay only while this screen is open.</p><button type="button" data-keep>Keep checking</button><button type="button" class="secondary" data-discard>Close and refresh later</button>'
 else if(saved||existing){
  const value=(saved||existing)!,state={proposed:'Proposed',confirmed:'Scheduled',cancelled:'Cancelled',completed:'Completed'}[value.status]
  dialog.innerHTML=`<div class="practice-occurrence-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">${saved?'Next practice saved':'Next practice already exists'}</h1></div>
   <p role="status">${html(notice)}</p>${practiceOccurrenceSummary(value,state)}
   <p class="practice-occurrence-explanation">Open the saved occurrence to review its current details and RSVPs.${existing?' No duplicate was created.':''}</p>
   <button type="button" data-open>Open saved practice</button><button type="button" class="secondary" data-close>Back to practices</button>`
 }
 else dialog.innerHTML=`<div class="practice-occurrence-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">Prepare next practice</h1></div>
  <p role="status">${html(notice)}</p><p class="practice-occurrence-team">${html([scope.teamName,teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</p>
  ${preview?`${practiceOccurrenceSummary({...preview,date:preview.nextDate},'Next occurrence · '+(preview.recurrence==='weekly'?'Weekly':'Every other week'))}
   <div class="practice-occurrence-facts"><p><span>Capacity</span><strong>${preview.capacity===null?'Not set':preview.capacity+(preview.capacity===1?' spot':' spots')}</strong></p><p><span>Invited</span><strong>${preview.roster.length} ${preview.roster.length===1?'player':'players'}</strong></p></div>
   <p class="practice-occurrence-explanation">Everyone starts with no reply. Earlier RSVPs, notes and confirmed spots stay in history.</p>
   <p class="practice-occurrence-notification">Share or announce after saving; no alert is sent now.</p>
   ${attempted?'<p>Retry keeps the same request. Check saved practice never creates one.</p>':''}
   <button type="button" data-save ${busy||conflict?'disabled':''}>${busy?'Working...':attempted?'Retry same request':'Prepare this practice'}</button>
   ${attempted?`<button type="button" class="secondary" data-check ${busy?'disabled':''}>Check saved practice</button>`:''}
   ${preview.focus?`<section class="practice-occurrence-focus"><h3>Practice focus</h3><p class="training-note">${html(extractCaptainPracticeFocus(preview.focus))}</p></section>`:''}
   <details class="practice-occurrence-players"><summary>Review invited players</summary><ul role="list" aria-label="Invited players">${preview.roster.map(r=>`<li>${html(r.name)}</li>`).join('')}</ul></details>
   <details class="practice-occurrence-rules"><summary>How repeats work</summary><p>Prepare one occurrence using the saved repeat schedule and Chicago's date. Missed dates are skipped. The practice chat stays the same.</p></details>`
   :review&&'notDue'in review?`<section class="practice-occurrence-outcome"><h2>Not due yet</h2><p>The current occurrence is ${html(formatCaptainPracticeDate(review.notDue))}. Prepare the next repeat after that date has passed in Chicago.</p></section>`:''}
  ${!attempted?`<button type="button" class="secondary practice-occurrence-refresh" data-refresh ${busy?'disabled':''}>Refresh repeat review</button>`:''}<button type="button" class="secondary" data-close ${busy?'disabled':''}>Back to practice</button>`
 dialog.querySelector('[data-close]')?.addEventListener('click',close);dialog.querySelector('[data-refresh]')?.addEventListener('click',()=>{void load()});dialog.querySelector('[data-save]')?.addEventListener('click',()=>{void send(false)});dialog.querySelector('[data-check]')?.addEventListener('click',()=>{void send(true)});dialog.querySelector('[data-keep]')?.addEventListener('click',()=>{leaving=false;render();focus()});dialog.querySelector('[data-discard]')?.addEventListener('click',dispose);dialog.querySelector('[data-open]')?.addEventListener('click',()=>{const result=saved||existing;if(result)onSaved(result);dispose()})
 }
 dialog.oncancel=e=>{e.preventDefault();close()};document.body.append(dialog);dialog.showModal();void load();return {dispose,back:close,isOpen:()=>!disposed}
}
