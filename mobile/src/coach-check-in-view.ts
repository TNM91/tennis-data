import type {SupabaseClient} from '@supabase/supabase-js'
import {getCoachAssignmentPack,getCoachAssignmentSummary,type CoachAssignment} from '../../lib/coach-storage'
import type {TrainingCoachLink} from './training-inbox-data'
import {coachCheckInDraft,submitCoachCheckIn,CoachCheckInError,coachPracticeStatsText,coachPracticeEvidencePreview,coachCheckInEvidenceLimit,coachCheckInRecapLimit,type CoachCheckIn,type CoachPracticeStats} from './coach-check-in'
import {html} from './match-details'
import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'
const evidenceLimit=coachCheckInEvidenceLimit
const characterHelp=(value:string,limit:number)=>{
 const remaining=limit-value.length,count=Math.abs(remaining)
 return `${count} ${count===1?'character':'characters'} ${remaining<0?'over the limit':'left'}.`
}
const practiceSpaceHelp=(overBy:number)=>`Shorten your proof by ${overBy} ${overBy===1?'character':'characters'} to add these stats.`
export function coachCheckInReferenceHtml(assignment:CoachAssignment,open=false){
 const summary=getCoachAssignmentSummary(assignment.assignment)
 const date=assignment.dueDate?isValidCalendarDate(assignment.dueDate)?`Due <time datetime="${html(assignment.dueDate)}">${html(formatCalendarDay(assignment.dueDate))}</time>`:'Due date unavailable.':'No due date.'
 return `<details class="coach-check-in-reference" data-check-in-reference${open?' open':''}><summary>Assignment details</summary><div>
  <p>${date}</p>${assignment.focus?`<p><strong>Tennis focus</strong>${html(assignment.focus)}</p>`:''}
  <p><strong>Coach’s instructions</strong>${html(summary.detail||'No extra practice instructions.')}</p>
  ${summary.volume?`<p>${html(summary.volume)}</p>`:''}${summary.tracker.length?`<ul>${summary.tracker.map(cue=>`<li>${html(cue)}</li>`).join('')}</ul>`:''}
  <p><strong>Proof to bring</strong>${html(summary.expectedEvidence||'No extra proof requested.')}</p>
  ${summary.prompt?`<p><strong>After practice</strong>${html(summary.prompt)}</p>`:''}
 </div></details>`
}
export function openCoachCheckIn(client:SupabaseClient,owner:string,current:()=>boolean,assignment:CoachAssignment,link:TrainingCoachLink,refresh:(saved:boolean)=>void,practice?:CoachPracticeStats,prefill?:{recap:string;evidence:string},discardLabel='Discard and refresh'){
 const dialog=document.createElement('dialog')
 dialog.className='captain-lineup-dialog training-dialog coach-check-in-screen'
 dialog.setAttribute('aria-label','Coach assignment check-in')
 const previous=document.activeElement as HTMLElement|null
 const proofTarget=getCoachAssignmentSummary(assignment.assignment).expectedEvidence
 const packDrills=getCoachAssignmentPack(assignment.assignment)?.items.filter(item=>item.status!=='skipped').length??0
 const practiceDate=practice?new Date(practice.completedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):''
 const practiceStats=practice?coachPracticeStatsText(practice):''
 let disposed=false,busy=false,attempted=false,conflict=false,leaving=false
 let recap=prefill?.recap.slice(0,coachCheckInRecapLimit)??'',evidence=prefill?.evidence.slice(0,evidenceLimit)??'',notice='',draft:CoachCheckIn|null=null
 let practiceUndo:{before:string;after:string}|null=practice&&evidence&&evidence===coachPracticeEvidencePreview('',practice).text?{before:'',after:evidence}:null
 let referenceOpen=false
 let writingPlace:{name:'recap'|'evidence';start:number;end:number;direction:'forward'|'backward'|'none';scrollTop:number}|null=null
 const active=()=>!disposed&&current()
 const editable=(element:Element)=>active()&&!busy&&!draft&&!attempted&&element.isConnected&&dialog.contains(element)
 const rememberWriting=()=>{
  const input=dialog.querySelector<HTMLTextAreaElement>(`[name=${writingPlace?.name??'recap'}]`)
  if(input&&editable(input))writingPlace={name:input.name as 'recap'|'evidence',start:input.selectionStart,end:input.selectionEnd,direction:input.selectionDirection,scrollTop:input.scrollTop}
 }
 const dispose=()=>{
  if(disposed)return
  disposed=true;draft=null;recap='';evidence='';practiceUndo=null;writingPlace=null;referenceOpen=false
  dialog.remove()
  if(current()&&previous?.isConnected)previous.focus()
 }
 const close=()=>{
  if(!active()||busy||leaving)return
  rememberWriting()
  if(recap||evidence||attempted){leaving=true;render()}
  else dispose()
 }
 const finish=(saved:boolean)=>{dispose();if(current())refresh(saved)}
 const request=async(lookup:boolean)=>{
  if(!draft||busy||!active()||(!lookup&&conflict))return
  busy=true;attempted=true
  notice=lookup?'Checking your saved check-in…':'Sending your check-in…'
  render('[data-check-in-status]')
  try{
   const found=await submitCoachCheckIn(client,owner,active,draft,lookup)
   if(!active())return
   busy=false
   if(found){finish(true);return}
   notice='Discard and refresh to review the latest assignment before sending again.'
  }catch(error){
   if(!active())return
   busy=false
   conflict=conflict||error instanceof CoachCheckInError&&error.conflict
   notice=conflict?'This assignment changed. Check the saved check-in or discard and refresh.':'Check whether your check-in saved before trying again.'
  }
  render('[data-check-in-status]')
 }
 const statusHtml=()=>`<p class="coach-check-in-status" data-check-in-status tabindex="-1" role="status">${html(notice)}</p>`
 const writeHtml=()=>`<form data-form>
  <label>Your recap<textarea name="recap" rows="3" maxlength="${coachCheckInRecapLimit}" required aria-describedby="coach-check-in-recap-count" placeholder="What did you work on?"></textarea></label>
  <p id="coach-check-in-recap-count" data-recap-count>${characterHelp(recap,coachCheckInRecapLimit)}</p>
  <label>Proof or next-match cue<textarea name="evidence" rows="2" maxlength="${evidenceLimit}" aria-describedby="coach-check-in-proof" placeholder="Add a result or cue"></textarea></label>
  <p id="coach-check-in-proof">Optional. <span data-evidence-count>${characterHelp(evidence,evidenceLimit)}</span>${proofTarget?` <strong>Coach’s proof target</strong> ${html(proofTarget)}`:''}</p>
  ${practice?`<div class="coach-check-in-practice">
   <small class="stat-eyebrow">Saved practice · ${html(practiceDate)}</small>
   <p>Your coach sees only what you include in the check-in. Adding stats leaves your private training note out.</p>
   <div id="coach-practice-stats"><strong>${html(practice.drillTitle)}</strong><p>${html(practiceStats)}</p></div>
   ${practice.roundResult?`<p id="coach-practice-rounds" data-coach-practice-rounds><strong>Logged rounds</strong>${html(practice.roundResult)}</p>`:''}
   <p id="coach-practice-space" data-practice-space hidden></p>
   <div class="coach-check-in-actions">
    <button type="button" class="secondary" data-add-practice aria-describedby="coach-practice-stats${practice.roundResult?' coach-practice-rounds':''} coach-practice-space">Add practice stats</button>
    <button type="button" class="secondary" data-undo-practice ${practiceUndo&&evidence===practiceUndo.after?'':'hidden'}>Undo added stats</button>
   </div>
  </div>`:''}
  ${statusHtml()}
  <button type="submit">Review check-in</button>
 </form>`
 const reviewHtml=(review:CoachCheckIn)=>`
  <dl class="coach-check-in-preview">
   <div><dt>Your recap</dt><dd>${html(review.recap)}</dd></div>
   <div><dt>Your proof</dt><dd>${html(review.evidence||'Optional proof left blank.')}</dd></div>
  </dl>
  <p class="coach-check-in-share">Sending shares this with your coach and marks the assignment complete.${packDrills?` It also records completion for ${packDrills} pack ${packDrills===1?'drill':'drills'}.`:''}</p>
  ${statusHtml()}
  <div class="coach-check-in-actions">
   ${attempted?`<button type="button" data-check ${busy?'disabled':''}>Check saved check-in</button>`:''}
   <button type="button" data-send ${attempted?'class="secondary"':''} ${busy||conflict?'disabled':''}>${busy?'Working…':attempted?'Retry same check-in':'Send check-in'}</button>
   ${attempted?'':'<button type="button" class="secondary" data-edit>Edit recap</button>'}
  </div>`
 const render=(focusTarget='h1',resumeWriting=false)=>{
  if(!active())return
  const reference=dialog.querySelector<HTMLDetailsElement>('[data-check-in-reference]')
  if(reference)referenceOpen=reference.open
  dialog.innerHTML=`<header class="training-inbox-header coach-check-in-header">
   <div>
    ${leaving?'':`<small class="stat-eyebrow">Step ${draft?'2':'1'} of 2</small>`}
    <h1 tabindex="-1">${leaving?'Leave check-in?':draft?'Review check-in':'Write check-in'}</h1>
   </div>
   ${leaving?'':`<button type="button" class="secondary" data-close aria-label="Close check-in" ${busy?'disabled':''}>Close</button>`}
  </header>
  ${leaving?`
   <p>${attempted?'Your check-in may already be saved. Refresh your coach assignments to check.':'Leaving will discard your unsent recap and proof.'}</p>
   <div class="coach-check-in-actions"><button type="button" data-keep>Keep check-in</button><button type="button" class="secondary" data-discard>${html(discardLabel)}</button></div>`:`
   <div class="coach-check-in-assignment">
    <small class="stat-eyebrow">Coach assignment</small>
    <h2>${html(assignment.title)}</h2>
    ${assignment.focus&&!draft?`<p>${html(assignment.focus)}</p>`:''}
   </div>
   ${coachCheckInReferenceHtml(assignment,referenceOpen)}
   ${draft?reviewHtml(draft):writeHtml()}`}`
  const recapInput=dialog.querySelector<HTMLTextAreaElement>('[name=recap]')
  const evidenceInput=dialog.querySelector<HTMLTextAreaElement>('[name=evidence]')
  for(const input of [recapInput,evidenceInput])if(input){
   const remember=()=>{if(editable(input))writingPlace={name:input.name as 'recap'|'evidence',start:input.selectionStart,end:input.selectionEnd,direction:input.selectionDirection,scrollTop:input.scrollTop}}
   input.addEventListener('focus',remember);input.addEventListener('select',remember);input.addEventListener('blur',remember)
  }
  const paintBudget=()=>{
   const recapCount=dialog.querySelector('[data-recap-count]'),evidenceCount=dialog.querySelector('[data-evidence-count]'),space=dialog.querySelector<HTMLElement>('[data-practice-space]')
   if(recapCount)recapCount.textContent=characterHelp(recap,coachCheckInRecapLimit)
   if(evidenceCount)evidenceCount.textContent=characterHelp(evidence,evidenceLimit)
   if(space&&practice){const overBy=coachPracticeEvidencePreview(evidence,practice).overBy;space.hidden=overBy===0||notice===practiceSpaceHelp(overBy);space.textContent=overBy?practiceSpaceHelp(overBy):''}
  }
  if(recapInput){
   recapInput.value=recap
   recapInput.oninput=()=>{if(!editable(recapInput))return;recap=recapInput.value;paintBudget()}
  }
  if(evidenceInput){
   const status=dialog.querySelector<HTMLElement>('[data-check-in-status]')!
   const undo=dialog.querySelector<HTMLButtonElement>('[data-undo-practice]')
   const paintUndo=()=>{if(undo)undo.hidden=!practiceUndo||evidence!==practiceUndo.after}
   evidenceInput.value=evidence
   evidenceInput.oninput=()=>{if(!editable(evidenceInput))return;evidence=evidenceInput.value;practiceUndo=null;notice='';status.textContent='';paintUndo();paintBudget()}
   dialog.querySelector<HTMLButtonElement>('[data-add-practice]')?.addEventListener('click',()=>{
    if(!practice||!editable(evidenceInput))return
    const preview=coachPracticeEvidencePreview(evidence,practice)
    if(!preview.overBy){
     const changed=preview.text!==evidence
     if(changed)practiceUndo={before:evidence,after:preview.text}
     evidence=preview.text;evidenceInput.value=evidence
     notice=changed?'Practice stats added to your proof.':'These practice stats are already in your proof.'
    }
    else notice=practiceSpaceHelp(preview.overBy)
    paintUndo();paintBudget()
    status.textContent=notice
    evidenceInput.focus()
    evidenceInput.setSelectionRange(evidence.length,evidence.length)
   })
   undo?.addEventListener('click',()=>{
    if(!undo||!editable(undo)||!editable(evidenceInput)||!practiceUndo||evidence!==practiceUndo.after)return
    evidence=practiceUndo.before;practiceUndo=null;evidenceInput.value=evidence;paintUndo();paintBudget()
    notice='Stats addition undone. Your earlier proof is restored.';status.textContent=notice
    evidenceInput.focus();evidenceInput.setSelectionRange(evidence.length,evidence.length)
   })
  }
  const form=dialog.querySelector<HTMLFormElement>('[data-form]')
  if(form)form.onsubmit=event=>{
   event.preventDefault()
   if(!editable(form))return
   rememberWriting()
   try{draft=coachCheckInDraft(assignment,link,recap,evidence)}
   catch{
    const recapTooLong=recap.length>coachCheckInRecapLimit,proofTooLong=evidence.length>evidenceLimit
    notice=!recap.trim()?'Add your recap, then review your check-in.':recapTooLong?`Keep your recap to ${coachCheckInRecapLimit} characters.`:proofTooLong?`Keep your proof to ${evidenceLimit} characters.`:'Refresh this assignment before sending a check-in.'
    dialog.querySelector<HTMLElement>('[data-check-in-status]')!.textContent=notice
    const target=recap.trim()&&!recapTooLong&&proofTooLong?evidenceInput:recapInput
    target?.focus()
    return
   }
   notice='';render()
  }
  const bind=(selector:string,action:()=>void)=>{
   const button=dialog.querySelector<HTMLButtonElement>(selector)
   button?.addEventListener('click',()=>{if(active()&&!busy&&button.isConnected&&dialog.contains(button))action()})
  }
  bind('[data-send]',()=>{void request(false)})
  bind('[data-check]',()=>{void request(true)})
  bind('[data-close]',close)
  bind('[data-edit]',()=>{if(!draft||attempted||leaving)return;draft=null;render('h1',true)})
  bind('[data-keep]',()=>{if(!leaving)return;leaving=false;render('h1',!draft)})
  bind('[data-discard]',()=>{if(leaving)finish(false)})
  paintBudget()
  if(dialog.open){
   if(resumeWriting){
    const place=writingPlace,input=place?.name==='evidence'?evidenceInput:recapInput
    if(input){
     if(place)input.setSelectionRange(place.start,place.end,place.direction)
     input.focus({preventScroll:true});input.scrollIntoView({block:'nearest'})
     if(place)input.scrollTop=place.scrollTop
     return
    }
   }
   if(focusTarget==='h1')dialog.scrollTop=0
   dialog.querySelector<HTMLElement>(focusTarget)?.focus()
  }
 }
 dialog.oncancel=event=>{event.preventDefault();close()}
 document.body.append(dialog)
 render()
 dialog.showModal()
 dialog.querySelector<HTMLElement>('h1')?.focus()
 return {dispose,back:close,isOpen:()=>!disposed}
}
