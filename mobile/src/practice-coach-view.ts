import type {SupabaseClient} from '@supabase/supabase-js'
import {html} from './html'
import {practiceCompletionRequest} from './practice-completion-data'
import {loadTrainingCoachWork,type TrainingCoachWork} from './training-inbox-data'
import {openCoachCheckIn} from './coach-check-in-view'
import {currentCompletedPractice,practiceCoachChoices,practiceCoachPrefill,samePracticeForCoach,samePracticeCoachAssignment,type CompletedPracticeSnapshot} from './practice-coach-handoff'
import {formatCalendarDay} from '../../lib/calendar-date'

export function openPracticeCoachCheckIn(client:SupabaseClient,owner:string,current:()=>boolean,eventId:string,sessionId:string,trigger:()=>HTMLElement|null,onClose:(refresh:boolean)=>void){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog practice-completion-dialog practice-coach-dialog';dialog.setAttribute('aria-label','Practice coach check-in')
 let disposed=false,busy=false,refreshParent=false,notice='',choice='',includeNote=false,includeStats=false,phase:'loading'|'choose'|'changed'|'unavailable'|'sent'='loading',sentTitle=''
 let snapshot:CompletedPracticeSnapshot|null=null,work:TrainingCoachWork|null=null,editor:ReturnType<typeof openCoachCheckIn>|null=null
 const active=()=>!disposed&&current(),choices=()=>snapshot?.session&&work?practiceCoachChoices(work,snapshot.session):[]
 const dispose=()=>{if(disposed)return;disposed=true;editor?.dispose();editor=null;snapshot=null;work=null;choice='';includeNote=false;includeStats=false;dialog.close();dialog.remove();if(current()){const target=trigger();if(target?.isConnected)target.focus({preventScroll:true});onClose(refreshParent)}}
 const back=()=>{if(editor?.isOpen()){editor.back();return}dispose()}
 const focus=(selector='h2')=>{const target=dialog.querySelector<HTMLElement>(selector);if(target){if(selector!=='h2')target.scrollIntoView({block:'nearest'});target.focus({preventScroll:true})}}
 const render=(focusControl?:string)=>{
  if(!active())return
  const scrollTop=dialog.querySelector('.practice-completion-body')?.scrollTop??0
  const session=snapshot?.session,options=choices(),paused=work?.links.length&&work.links.every(link=>link.status==='paused')
  dialog.innerHTML=`<header class="practice-completion-heading"><h2 tabindex="-1">${phase==='sent'?'Check-in saved':'Coach check-in'}</h2><button type="button" class="secondary" data-pch-back>Back</button></header>
   <div class="practice-completion-body"><p role="status" data-pch-notice>${html(notice)}</p>
    ${phase==='sent'?`<section><h3>${html(sentTitle)}</h3><p>Your check-in is saved to this assignment. Your original session stays in your private practice log.</p></section>`:''}
    ${phase==='choose'&&session?`<section aria-label="Practice to review"><small class="stat-eyebrow">Saved practice</small><h3>${html(session.drillTitle)}</h3><p>${html(new Date(session.completedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</p><p><strong>Practice target</strong><br>${html(snapshot!.item.practiceFocus!.target)}</p><p>Only choose an assignment this practice fulfills. Sending a check-in marks that assignment complete.</p></section>
     ${options.length?`<fieldset class="practice-coach-choices" ${busy?'disabled':''}><legend>Choose an assignment</legend>${options.map(({assignment},index)=>`<label><input type="radio" name="practice-coach-assignment" value="${html(assignment.id)}" data-pch-choice="${index}" ${choice===assignment.id?'checked':''}><span><strong>${html(assignment.title)}</strong>${assignment.focus?`<small>${html(assignment.focus)}</small>`:''}<small>${assignment.dueDate?'Due '+html(formatCalendarDay(assignment.dueDate)):'No due date'}</small></span></label>`).join('')}</fieldset>
      <fieldset class="practice-coach-options" ${busy?'disabled':''}><legend>What to include</legend>${session.note?`<label><input type="checkbox" data-pch-note ${includeNote?'checked':''}><span>Saved practice note</span></label><details><summary>Read saved note</summary><p class="practice-session-notes">${html(session.note)}</p></details>`:'<p>No practice note was saved.</p>'}<label><input type="checkbox" data-pch-stats ${includeStats?'checked':''}><span>Session stats · self-rated proof ${session.rating}/5</span></label></fieldset>
      <p>You can edit the recap and proof on the next screen. Nothing is sent until you review and send the check-in. TiQ is unchanged.</p>`
      :`<p>${!work?.links.length?'No coach connection yet. You can keep practicing privately and connect with a coach from Coach & training.':paused?'Your coaching connection is paused. Your practice stays private.':'No current assignment for this drill. A practice saved before your coach’s latest instructions cannot complete a revised assignment. Refresh here after your next assigned practice.'}</p>`}`:''}
    ${phase==='changed'?'<p>The practice or saved session changed. Return to the completed practice and review its current result before preparing a check-in.</p>':''}
    ${phase==='unavailable'?'<p>Your practice or coach assignments could not be checked. Your saved session is unchanged.</p>':''}
   </div><footer class="practice-completion-actions">${phase==='choose'&&options.length?`<button type="button" data-pch-continue ${!choice||busy?'disabled':''}>Continue to check-in</button>`:''}${phase!=='loading'&&phase!=='sent'?`<button type="button" class="secondary" data-pch-refresh ${busy?'disabled':''}>Refresh assignments</button>`:''}</footer>`
  const valid=(element:Element)=>active()&&!busy&&element.isConnected&&dialog.contains(element)&&!editor?.isOpen()
  const on=(selector:string,run:()=>void)=>{const button=dialog.querySelector<HTMLButtonElement>(selector);button?.addEventListener('click',()=>{if(valid(button))run()})}
  const backButton=dialog.querySelector<HTMLButtonElement>('[data-pch-back]');backButton?.addEventListener('click',()=>{if(active()&&backButton.isConnected&&dialog.contains(backButton))back()})
  on('[data-pch-refresh]',()=>{void load()});on('[data-pch-continue]',()=>{void prepare()})
  dialog.querySelectorAll<HTMLInputElement>('[data-pch-choice]').forEach(input=>input.onchange=()=>{if(!valid(input))return;choice=input.value;render('[data-pch-choice="'+input.dataset.pchChoice+'"]')})
  for(const [selector,set]of [['[data-pch-note]',(value:boolean)=>{includeNote=value}],['[data-pch-stats]',(value:boolean)=>{includeStats=value}]] as const){const input=dialog.querySelector<HTMLInputElement>(selector);if(input)input.onchange=()=>{if(!valid(input))return;set(input.checked);render(selector)}}
  const body=dialog.querySelector('.practice-completion-body');if(body)body.scrollTop=focusControl==='h2'?0:scrollTop
  if(focusControl)focus(focusControl)
 }
 const read=async()=>{const [practice,coach]=await Promise.all([practiceCompletionRequest(client,owner,active,eventId),loadTrainingCoachWork(client,owner,active)]);return {practice,coach}}
 const load=async()=>{
  if(!active()||busy||editor?.isOpen())return
  busy=true;phase='loading';notice='Checking your saved practice and coach assignments…';snapshot=null;work=null;choice='';includeNote=false;includeStats=false;render()
  try{const result=await read();if(active()){snapshot=result.practice;work=result.coach;phase=currentCompletedPractice(snapshot,sessionId)?'choose':'changed';notice=''}}
  catch{if(active()){phase='unavailable';notice=''}}
  finally{if(active()){busy=false;render('h2')}}
 }
 const prepare=async()=>{
  const chosen=choices().find(row=>row.assignment.id===choice),before=snapshot
  if(!active()||busy||phase!=='choose'||!before||!chosen||editor?.isOpen())return
  busy=true;notice='Checking the current practice and assignment…';render()
  try{
   const result=await read();if(!active())return
   const latest=result.practice.session&&practiceCoachChoices(result.coach,result.practice.session).find(row=>row.assignment.id===choice)
   if(!samePracticeForCoach(before,result.practice,sessionId)||!latest||!samePracticeCoachAssignment(chosen,latest)){
    snapshot=result.practice;work=result.coach;choice='';includeNote=false;includeStats=false;phase=currentCompletedPractice(snapshot,sessionId)?'choose':'changed';notice='The practice or assignment changed. Review the latest details and choose again.';busy=false;render('h2');return
   }
   snapshot=result.practice;work=result.coach;const prefill=practiceCoachPrefill(snapshot.session!,includeNote,includeStats)
   busy=false;notice='';render();dialog.querySelector<HTMLElement>('[data-pch-continue]')?.focus({preventScroll:true})
   editor=openCoachCheckIn(client,owner,active,latest.assignment,latest.link,saved=>{editor=null;if(!active())return;refreshParent=true;if(saved){sentTitle=latest.assignment.title;phase='sent';notice='Check-in confirmed.'}else notice='Review the current assignment before preparing another check-in. Your practice log is unchanged.';render(saved?'h2':'[data-pch-continue]')},undefined,prefill,'Discard check-in draft')
  }catch{if(active()){phase='unavailable';notice='';snapshot=null;work=null}}
  finally{if(active()&&busy){busy=false;render('h2')}}
 }
 dialog.oncancel=event=>{event.preventDefault();back()};document.body.append(dialog);dialog.showModal();render();focus();void load()
 return {dispose,back,isOpen:()=>!disposed&&dialog.open}
}
