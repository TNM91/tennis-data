import {delayPractice,practiceDayTaken,rainoutTools} from './practice-rainout'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {TeamScope} from './team-room-data'
import {loadPractices,type NativePractice} from './captain-practices-data'
import {freezePracticeEdit,practiceEditMatches,savePracticeEdit,PracticeEditError,type PracticeEdit} from './practice-editor-data'
import type {PracticeEditFields} from '../../lib/native-practice-edit'
import {html} from './html'
import {practiceLocationPickerHtml,bindPracticeLocationPicker} from './practice-location-picker'
import {practiceEditFieldsFrom,practiceDetailChanges,practiceChangeReviewHtml,practiceChangeTeamNote} from './practice-change-review'
import {practiceOccurrenceSummary} from './practice-occurrence-summary'
import websiteUi from '../generated/website-ui.json'
const editorHeading=(title:string)=>`<div class="practice-occurrence-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">${html(title)}</h1></div>`
export function practiceEditFormHtml(f:PracticeEditFields,owner?:string){return `<label>Date<input name="date" required type="date" value="${html(f.date)}"></label><div class="practice-time-fields"><label>Start time<input name="time" type="time" value="${html(f.time)}"></label><label>End time<input name="endTime" type="time" value="${html(f.endTime)}"></label></div>${practiceLocationPickerHtml(f.facility,owner)}<label>Practice focus<textarea name="focus" maxlength="3000">${html(f.focus)}</textarea></label><label>Repeats<select name="recurrence">${[['','One time'],['weekly','Weekly'],['biweekly','Every other week']].map(([value,label])=>`<option value="${value}" ${f.recurrence===value?'selected':''}>${label}</option>`).join('')}</select></label>`}
export function openPracticeEditor(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,current:()=>boolean,onSaved:(p:NativePractice,note:string)=>void,onShareInChat?:(p:NativePractice,note:string)=>void,history:NativePractice[]=[]){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog training-dialog practice-form-dialog practice-occurrence-dialog practice-editor-dialog';dialog.setAttribute('aria-label','Edit practice');const previous=document.activeElement as HTMLElement|null
 const original=Object.freeze(practiceEditFieldsFrom(p))
 let disposed=false,busy=false,pending:PracticeEdit|null=null,attempted=false,conflict=false,leaving=false,notice='',fields:PracticeEditFields={...original}
 let weather=false,expanded=false
 const today=new Date()
 const allowMove=p.date>=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-')
 let savedPractice:NativePractice|null=null
 const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus(),dispose=()=>{disposed=true;pending=null;savedPractice=null;dialog.remove();if(current()){if(previous?.isConnected)previous.focus({preventScroll:true});else document.querySelector('dialog[aria-label="Captain practices"]')?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})}},close=()=>{if(busy)return;if(savedPractice){dispose();return}if(pending||JSON.stringify(fields)!==JSON.stringify(original)){leaving=true;render();focus()}else dispose()}
 const send=async(lookup:boolean)=>{if(!pending||busy||!active()||conflict&&!lookup)return;const edit=pending;busy=true;attempted=true;notice=lookup?'Checking saved practice...':'Saving practice details...';render();try{const saved=lookup?(await loadPractices(client,owner,active,scope)).practices.find(row=>practiceEditMatches(edit,row)):await savePracticeEdit(client,active,scope,edit);if(!active())return;busy=false;if(saved){pending=null;onSaved(saved,practiceChangeTeamNote(original,saved,weather));if(onShareInChat){savedPractice=saved;render();focus()}else dispose()}else{conflict=true;notice='These exact details could not be confirmed. Close and refresh the practice before editing again.';render()}}catch(e){if(active()){busy=false;conflict=conflict||e instanceof PracticeEditError&&e.conflict;notice=conflict?'This practice changed. Check the saved practice, or close and refresh before editing again.':'Save not confirmed. Check the saved practice before retrying the same edit.';render()}}}
 const collision=(date:string)=>practiceDayTaken(date,p.id,history)
 const warning='Another team practice is on this date. Check the times before saving.'
 const render=()=>{if(!active())return
 dialog.dataset.practiceEditorState=leaving?'leave':pending?'review':savedPractice?'saved':'form'
 const context=`<div class="practice-editor-context"><strong>${html(p.title)}</strong><span>${html(scope.teamName)}</span></div>`
 if(leaving)dialog.innerHTML=`<h1 tabindex="-1">Leave this edit?</h1><p>${attempted?'The change may already be saved. Refresh the practice before editing again.':'Your unsaved details will be discarded.'} Edits stay only while this screen is open.</p><button type="button" data-keep>Keep editing</button><button type="button" class="secondary" data-discard>Discard and close</button>`
 else if(pending)dialog.innerHTML=`${editorHeading('Review practice details')}<p role="status">${html(notice)}</p>${context}${practiceChangeReviewHtml(original,pending.fields)}${collision(pending.fields.date)?'<p role="alert" class="rainout-warning">'+warning+'</p>':''}
  <p class="practice-occurrence-explanation">Existing RSVPs and captain confirmations stay with this practice. Other saved occurrences are unchanged; future repeats follow the saved recurrence rules.</p>
  ${weather&&practiceChangeTeamNote(original,pending.fields,weather).startsWith('Weather update.')?'<p class="practice-occurrence-explanation">The chat draft will mention the weather.</p>':''}
  <p class="practice-occurrence-notification">Save details only. No message or reminder is sent.</p><button type="button" data-save ${busy||conflict?'disabled':''}>${busy?'Working...':attempted?'Retry same edit':'Save details only'}</button>${attempted?`<button type="button" class="secondary" data-check ${busy?'disabled':''}>Check saved practice</button>`:'<button type="button" class="secondary" data-edit>Edit details</button>'}<button type="button" class="secondary" data-close ${busy?'disabled':''}>Close edit</button>`
 else if(savedPractice)dialog.innerHTML=`${editorHeading('Practice updated')}<p role="status">Practice details saved.</p>${practiceOccurrenceSummary(savedPractice,'Updated occurrence')}
  <p class="practice-occurrence-notification">Your team has not been notified.</p><p class="practice-occurrence-explanation">Existing RSVPs and captain confirmations are retained; ask players to review their reply and any saved calendar event.</p>
  <button type="button" data-share-change>Share update in team chat</button><button type="button" class="secondary" data-close>Back to practice</button>
  <details class="practice-editor-saved-changes"><summary>Review saved changes</summary>${practiceChangeReviewHtml(original,savedPractice,true)}</details>`
 else dialog.innerHTML=`${editorHeading('Edit practice details')}${context}<p class="practice-occurrence-explanation">Change the details, review what’s different, then choose whether to notify your team.</p><form class="practice-details-form">${allowMove?rainoutTools(original,history,weather,expanded):''}${practiceEditFormHtml(fields,owner)}<p class="rainout-warning" role="status" data-rainout-warning></p><p role="alert" data-edit-notice>${html(notice)}</p><button type="submit" ${practiceDetailChanges(original,fields).length?'':'disabled'}>Review changes</button></form><button type="button" class="secondary" data-close>Back to practice</button>`
 dialog.querySelector('[data-share-change]')?.addEventListener('click',()=>{
  if(!savedPractice||!active()||!onShareInChat)return
  const saved=savedPractice
  dispose()
  onShareInChat(saved,practiceChangeTeamNote(original,saved,weather))
 })
 bindPracticeLocationPicker(dialog.querySelector('form'))
 const tools=dialog.querySelector<HTMLDetailsElement>('.rainout-tools')
 if(tools){
  tools.ontoggle=()=>{if(tools.isConnected)expanded=tools.open}
  const set=(name:string,value:string)=>{
   const input=dialog.querySelector<HTMLInputElement>('input[name="'+name+'"]')!
   input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  tools.querySelectorAll<HTMLButtonElement>('[data-delay]').forEach(button=>button.onclick=()=>{
   const slot=delayPractice(original,Number(button.dataset.delay))
   if(!slot)return
   set('time',slot.time);set('endTime',slot.endTime)
  })
  tools.querySelectorAll<HTMLButtonElement>('[data-makeup]').forEach(button=>button.onclick=()=>{
   set('date',button.dataset.makeup!)
  })
  tools.querySelector('[data-move-venue]')?.addEventListener('click',()=>{
   const club=dialog.querySelector<HTMLSelectElement>('[data-practice-club]')
   club?.focus();club?.scrollIntoView({block:'center'})
  })
  const note=tools.querySelector<HTMLButtonElement>('[data-weather-note]')!
  note.onclick=()=>{
   weather=!weather
   note.setAttribute('aria-pressed',String(weather))
   note.textContent='Weather note · '+(weather?'On':'Off')
  }
 }
 const reflectChoices=()=>{
  tools?.querySelectorAll<HTMLButtonElement>('[data-delay]').forEach(button=>{
   button.setAttribute('aria-pressed',String(button.dataset.start===fields.time&&button.dataset.end===fields.endTime))
  })
  tools?.querySelectorAll<HTMLButtonElement>('[data-makeup]').forEach(button=>{
   button.setAttribute('aria-pressed',String(button.dataset.makeup===fields.date))
  })
  const alert=dialog.querySelector<HTMLElement>('[data-rainout-warning]')
  if(alert)alert.textContent=collision(fields.date)?warning:''
 }
 reflectChoices()
 const fieldChanged=(e:Event)=>{
  const el=e.target as HTMLInputElement;if(el.name in fields)fields={...fields,[el.name]:el.value}
  reflectChoices()
  const review=dialog.querySelector<HTMLButtonElement>('form button[type=submit]');if(review)review.disabled=!practiceDetailChanges(original,fields).length
  notice='';const message=dialog.querySelector('[data-edit-notice]');if(message)message.textContent=''
 }
 dialog.querySelector('form')?.addEventListener('input',fieldChanged)
 dialog.querySelector('form')?.addEventListener('change',fieldChanged)
 dialog.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();if(!practiceDetailChanges(original,fields).length)return;try{pending=freezePracticeEdit(p,fields,crypto.randomUUID());notice='';render();focus()}catch{notice='Use a valid date and an end time after the start time. Check the repeat option and field lengths.';render();focus()}})
 dialog.querySelector('[data-close]')?.addEventListener('click',close);dialog.querySelector('[data-keep]')?.addEventListener('click',()=>{leaving=false;render();focus()});dialog.querySelector('[data-discard]')?.addEventListener('click',dispose);dialog.querySelector('[data-edit]')?.addEventListener('click',()=>{pending=null;notice='';render();focus()});dialog.querySelector('[data-save]')?.addEventListener('click',()=>{void send(false)});dialog.querySelector('[data-check]')?.addEventListener('click',()=>{void send(true)})
 }
 dialog.oncancel=e=>{e.preventDefault();close()};document.body.append(dialog);dialog.showModal();render();focus();return {dispose,back:close,isOpen:()=>!disposed}
}
