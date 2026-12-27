import {todayDateKey} from '../../lib/team-room-match-flow'
import {practiceDatePicker} from './practice-date-picker'
import {teamLeagueLabel} from '../../lib/private-team-contract'
import type {SupabaseClient} from '@supabase/supabase-js'
import {shareInvitation} from './team-contacts'
import {Clipboard} from '@capacitor/clipboard'
import type {TeamScope} from './team-room-data'
import type {NativePractice,PracticeSnapshot} from './captain-practices-data'
import {practiceEditFormHtml} from './practice-editor-view'
import {loadPracticeCreateRoster,submitPracticeCreate,PracticeCreateError,type PracticeCreated} from './practice-create-data'
import {freezePracticeCreate,type PracticeCreateDraft,type PracticeCreatePlayer} from '../../lib/native-practice-create-contract'
import type {PracticeEditFields} from '../../lib/native-practice-edit'
import {extractCaptainPracticeFocus} from '../../lib/captain-practice-invite'
import {html} from './html'
import {bindPracticeLocationPicker} from './practice-location-picker'
import {practiceOccurrenceSummary} from './practice-occurrence-summary'
import websiteUi from '../generated/website-ui.json'
const createHeading=(title:string)=>`<div class="practice-occurrence-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">${html(title)}</h1></div>`
type PracticeTemplate={date?:string}&Pick<NativePractice,'title'|'time'|'endTime'|'facility'|'focus'|'capacity'>
type PracticeCreateOptions={history?:PracticeSnapshot|null;template?:PracticeTemplate;resultFocus?:string;onOpenPractice?:(p:NativePractice)=>void}
export function openPracticeCreate(client:SupabaseClient,owner:string,scope:TeamScope,current:()=>boolean,onCreated:(p:NativePractice)=>void,onShareInChat?:(p:NativePractice)=>void,options:PracticeCreateOptions={}){
 const template=options.template,heading=template?'Copy practice':'Create practice'
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog training-dialog practice-form-dialog practice-occurrence-dialog practice-create-dialog';dialog.setAttribute('aria-label',heading);const previous=document.activeElement as HTMLElement|null,today=new Date(),date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-')
 let disposed=false,busy=true,error=false,roster:PracticeCreatePlayer[]|null=null,fields:PracticeEditFields={date:template?'':date,time:template?.time.slice(0,5)||'',endTime:template?.endTime.slice(0,5)||'',facility:template?.facility||'',focus:template?extractCaptainPracticeFocus(template.focus):options.resultFocus??'',recurrence:''},capacity=template?.capacity?.toString()||'',pending:PracticeCreateDraft|null=null,attempted=false,conflict=false,leaving=false,notice='',created:PracticeCreated|null=null,dirty=false
 const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus(),dispose=()=>{picker?.dispose();disposed=true;pending=null;created=null;roster=null;dialog.remove();if(current()){if(previous?.isConnected)previous.focus({preventScroll:true});else document.querySelector('dialog[aria-label="Captain practices"]')?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})}},close=()=>{if(picker?.back()||busy)return;if(!created&&(dirty||pending)){leaving=true;render();focus()}else{const practice=created?.practice;dispose();if(practice&&current())options.onOpenPractice?.(practice)}}
 const picker=practiceDatePicker(client,owner,scope,active,options.history)
 if(options.resultFocus)dialog.classList.add('from-team-results')
 const send=async(lookup:boolean)=>{if(!pending||busy||!active()||conflict&&!lookup)return;busy=true;attempted=true;notice=lookup?'Checking this practice...':'Creating practice and RSVP roster...';render();try{const saved=await submitPracticeCreate(client,owner,scope,active,pending,lookup);if(!active())return;busy=false;created=saved;pending=null;onCreated(saved.practice);notice='';render();focus()}catch(e){if(active()){busy=false;conflict=conflict||e instanceof PracticeCreateError&&e.conflict;notice=conflict?'The roster, practice or team access changed. Check this practice, or close and refresh before starting again.':'Creation not confirmed. Check this practice before retrying the same request. A lookup never creates a practice.';render()}}}
 const load=async()=>{if(!active())return;busy=true;error=false;render();try{const rows=await loadPracticeCreateRoster(client,owner,scope,active);if(active())roster=rows}catch{if(active())error=true}finally{if(active()){busy=false;render();focus()}}}
 const render=()=>{if(!active())return
 dialog.dataset.practiceCreateState=leaving?'leave':created?'saved':pending?'review':busy?'loading':error?'error':'form'
 const teamContext=`<div class="practice-create-context"><strong>${html(scope.teamName)}</strong><span>${html([teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</span></div>`
 if(leaving)dialog.innerHTML=`<h1 tabindex="-1">Leave this practice?</h1><p>${attempted?'The practice may already be saved. Check it before starting a new request.':'Your unsaved details will be discarded.'} Pending details stay only while this screen is open.</p><button type="button" data-keep>Keep practice</button><button type="button" class="secondary" data-discard>Discard and close</button>`
 else if(created)dialog.innerHTML=`${createHeading('Practice created')}<p role="status" class="${!notice||notice==='RSVP link copied.'?'practice-create-saved-status':''}">${html(notice||'Practice and RSVP roster saved.')}</p><p class="practice-occurrence-team">${html([teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</p>
  ${practiceOccurrenceSummary(created.practice,'Created occurrence',true)}
  <p class="practice-occurrence-explanation">${created.practice.roster.length} ${created.practice.roster.length===1?'player':'players'} on the RSVP roster. Let your team know so they can mark In, Out or Maybe.</p>
  <p class="practice-occurrence-notification">No push or email notification was sent. Share this practice with your team.</p>
  ${onShareInChat?'<button type="button" data-share-in-chat>Share in team chat</button>':''}
  <p class="practice-create-link-note">Anyone with the shareable RSVP link can open the roster and submit a reply. Share it only with the players you intend to invite.</p>
  <div class="practice-create-link-actions"><button type="button" ${onShareInChat?'class="secondary"':''} data-share>Share RSVP link</button><button type="button" class="secondary" data-copy>Copy RSVP link</button></div>
  <button type="button" class="secondary" data-close>${options.onOpenPractice?'View sign-ups':'Open practice'}</button>`
 else if(pending)dialog.innerHTML=`${createHeading('Review new practice')}<p role="status">${html(notice)}</p><p class="practice-occurrence-team">${html([teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</p>
  ${practiceOccurrenceSummary({...pending.fields,title:scope.teamName},'New occurrence',true)}
  <div class="practice-occurrence-facts"><p><span>Repeats</span><strong>${pending.fields.recurrence==='weekly'?'Weekly':pending.fields.recurrence==='biweekly'?'Every other week':'One time'}</strong></p><p><span>Capacity</span><strong>${pending.capacity===null?'Not set':pending.capacity+(pending.capacity===1?' spot':' spots')}</strong></p></div>
  ${pending.fields.focus?`<section class="practice-create-focus"><h2>Practice focus</h2><p class="training-note">${html(pending.fields.focus)}</p></section>`:''}
  <details class="practice-create-roster"><summary>RSVP roster · ${pending.roster.length} ${pending.roster.length===1?'player':'players'}</summary><ul role="list" aria-label="Invited players">${pending.roster.map(p=>`<li>${html(p.name)}</li>`).join('')}</ul></details>
  <p class="practice-occurrence-explanation">Creates one practice, its RSVP roster and a practice room for linked players.</p>
  <p class="practice-occurrence-notification">No push or email notification is sent. Share the RSVP link after saving.</p>
  <button type="button" data-save ${busy||conflict?'disabled':''}>${busy?'Working...':attempted?'Retry same request':'Create practice'}</button>${attempted?`<button type="button" class="secondary" data-check ${busy?'disabled':''}>Check this practice</button>`:'<button type="button" class="secondary" data-edit>Edit details</button>'}<button type="button" class="secondary" data-close ${busy?'disabled':''}>Close creation</button>
  <details class="practice-create-rules"><summary>Saving and repeats</summary><p>If you leave while saving, refresh practices before creating again. Open a saved practice to prepare its next occurrence.</p></details>`
 else dialog.innerHTML=`${createHeading(heading)}${teamContext}${busy?'<p role="status">Loading your team roster...</p>':error?'<p role="alert">The complete roster could not be loaded. Refresh before creating practice.</p><button type="button" data-refresh>Refresh roster</button>':`${options.resultFocus?'<p class="practice-occurrence-explanation">Practice focus added from Team results. Edit it below before sharing.</p>':''}${template?`<p class="practice-occurrence-explanation">Details from ${html(template.title)}. Choose a date and review the repeat option. Replies start fresh.</p>${template.date?'<div class="cal-plan-actions" role="group" aria-label="Reuse practice schedule"><button type="button" class="secondary" data-cadence="7">Next weekly date</button><button type="button" class="secondary" data-cadence="14">Every other week</button></div>':''}`:''}<p class="practice-occurrence-explanation">${roster?.length||0} ${roster?.length===1?'player':'players'} on the current roster. You will review the practice before saving.</p>${picker?'<details class="practice-date-planner" data-practice-dates><summary>Find a practice day</summary><section></section></details>':''}<form class="practice-details-form">${practiceEditFormHtml(fields,owner)}<label>Capacity<input name="capacity" type="number" min="1" max="100" step="1" value="${html(capacity)}" placeholder="Not set"></label><p role="alert">${html(notice)}</p><button type="submit">Review practice</button></form>`}<button type="button" class="secondary" data-close ${busy?'disabled':''}>Back to practices</button>`
 dialog.querySelectorAll<HTMLButtonElement>('[data-cadence]').forEach(button=>button.onclick=()=>{
  if(!template?.date||busy||!active())return
  const step=Number(button.dataset.cadence)
  const start=Date.parse(template.date+'T00:00:00Z')
  if(!Number.isFinite(start))return
  const today=Date.parse(todayDateKey(new Date(),'America/Chicago')+'T00:00:00Z')
  const interval=step*86400000
  const date=new Date(start+Math.max(1,Math.ceil((today-start)/interval))*interval).toISOString().slice(0,10)
  fields={...fields,date,recurrence:step===7?'weekly':'biweekly'}
  dirty=true
  render()
  dialog.querySelector<HTMLInputElement>('input[name=date]')?.focus()
 })
 picker?.bind(dialog)
 bindPracticeLocationPicker(dialog.querySelector('form'))
 const change=(e:Event)=>{dirty=true;const el=e.target as HTMLInputElement;if(el.name==='capacity')capacity=el.value;else if(el.name in fields)fields={...fields,[el.name]:el.value}}
 dialog.querySelector('form')?.addEventListener('input',change);dialog.querySelector('form')?.addEventListener('change',change);dialog.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();try{pending=freezePracticeCreate(owner,crypto.randomUUID(),fields,capacity===''?null:Number(capacity),roster||[]);notice='';render();focus()}catch{notice='Check the date, end time, repeat option and capacity (1–100). Refresh if the roster is unavailable.';render();focus()}})
 dialog.querySelector('[data-save]')?.addEventListener('click',()=>{void send(false)});dialog.querySelector('[data-check]')?.addEventListener('click',()=>{void send(true)});dialog.querySelector('[data-edit]')?.addEventListener('click',()=>{pending=null;notice='';render();focus()});dialog.querySelector('[data-refresh]')?.addEventListener('click',()=>{void load()});dialog.querySelector('[data-close]')?.addEventListener('click',close);dialog.querySelector('[data-keep]')?.addEventListener('click',()=>{leaving=false;render();focus()});dialog.querySelector('[data-discard]')?.addEventListener('click',dispose)
 dialog.querySelector('[data-share-in-chat]')?.addEventListener('click',()=>{
  if(!created||!active()||!onShareInChat)return
  const saved=created.practice
  dispose()
  onShareInChat(saved)
 })
 dialog.querySelector('[data-share]')?.addEventListener('click',()=>{const saved=created;if(!saved||!active())return;void shareInvitation('practice',{title:saved.practice.title,text:'Mark In, Out or Maybe for practice.',url:'https://www.tenaceiq.com'+saved.rsvpPath,dialogTitle:'Share practice RSVP'}).catch(()=>{if(active()){notice='Share was not completed. You can copy the RSVP link instead.';render();focus()}})})
 dialog.querySelector('[data-copy]')?.addEventListener('click',()=>{const saved=created;if(!saved||!active())return;void Clipboard.write({string:'https://www.tenaceiq.com'+saved.rsvpPath}).then(()=>{if(active()){notice='RSVP link copied.';render();focus()}}).catch(()=>{if(active()){notice='The RSVP link could not be copied.';render();focus()}})})
 }
 dialog.oncancel=e=>{e.preventDefault();close()};document.body.append(dialog);dialog.showModal();void load();return {dispose,back:close,isOpen:()=>!disposed}
}
