import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {readScheduleRequestView,readScheduleRequestWrite,type ScheduleRequestView,type ScheduleRequestWrite,type ScheduleRequestSource,type ScheduleRequest} from '../../lib/native-schedule-requests'
import {formatCalendarDay} from '../../lib/calendar-date'
import {formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {html} from './html'
import './schedule-requests.css'

const labels={pending:'Awaiting organizer review',resolved:'Schedule updated',declined:'Request declined',withdrawn:'Request withdrawn'}
const requestedAt=(value:string)=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value))
const failures:Record<string,string>={stale:'The schedule or request changed. Refresh and review the current details.',closed:'This match is no longer available for a schedule change.',pending:'You already have a pending request. Refresh to review it.',unchanged:'Save a schedule change before marking this request resolved.',rate_limited:'You have sent eight requests in the last 24 hours. Try again later.',forbidden:'This request is not available to your account.',missing:'This match or request is no longer available.'}
export function openScheduleRequests(client:SupabaseClient,owner:string,source:ScheduleRequestSource,initialResource:string,current:()=>boolean,send:ScenarioSend,trigger:HTMLElement,options:{queue?:boolean;returnLabel?:string;onClose?:()=>void;onSchedule?:(resource:string)=>void}={}){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog schedule-ack-dialog schedule-request-dialog';dialog.setAttribute('aria-label','Schedule change requests')
 let resource=initialResource,queue=!!options.queue,disposed=false,busy=false,writing=false,generation=0,data:ScheduleRequestView|null=null,notice='',failed=false
 let reason='',availability='',reply='',responding:string|null=null,review:ScheduleRequestWrite|null=null,uncertain=false,retry=false,discard=false,returnRequest=''
 let cursor:string|null=null;const previousCursors:(string|null)[]=[]
 const active=()=>!disposed&&current(),live=(control:EventTarget|null)=>active()&&!busy&&control instanceof HTMLElement&&control.isConnected&&dialog.contains(control)&&!control.closest('[hidden]')&&!(control as HTMLButtonElement).disabled
 const focus=()=>dialog.querySelector<HTMLElement>('[data-request-status],h2')?.focus({preventScroll:true})
 const dirty=()=>!!(reason.trim()||availability.trim()||reply.trim())
 const reset=()=>{reason='';availability='';reply='';responding=null;review=null;uncertain=false;retry=false;discard=false}
 const dispose=()=>{if(disposed)return;disposed=true;generation++;data=null;dialog.remove();if(current()&&trigger.isConnected)trigger.focus({preventScroll:true});options.onClose?.()}
 function leave(){if(options.queue&&!queue){resource=initialResource;queue=true;reset();void load()}else dispose()}
 function back(){
  if(!active()){dispose();return true}if(writing)return true
  if(busy){generation++;busy=false;data=null;leave();return true}
  if(uncertain){notice='Check whether the request was saved before leaving.';render();return true}
  if(review){review=null;retry=false;render();return true}
  if(responding){if(dirty()){discard=true;render()}else{responding=null;render()}return true}
  if(dirty()){discard=true;render()}else leave();return true
 }
 async function load(write?:ScheduleRequestWrite){
  if(!active()||busy)return
  const attempt=++generation,selected=resource,isQueue=queue,valid=()=>active()&&generation===attempt&&resource===selected&&queue===isQueue
  const checking=!write&&uncertain&&review?review:null
  busy=true;writing=!!write;failed=false;notice=write?'Saving your reviewed request…':checking?'Checking whether your request was saved…':'Checking schedule requests…';render()
  try{
   const session=await scenarioOwner(client,owner,valid),params=new URLSearchParams({source,resource:selected,...(isQueue?{queue:'1',...(cursor?{after:cursor}:{})}:{}),...(checking?{receipt:checking.request}:{})})
   const result=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/competitions/schedule-requests?'+params,method:write?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',...(write?{'Content-Type':'application/json'}:{})},...(write?{data:write}:{}),responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:30000})
   await scenarioOwner(client,owner,valid);if(!valid())return
   if(result.status!==200||result.data?.ok!==true||result.data.scope!=='first-party'){
    if(write&&result.status>=500)throw Error('uncertain')
    if(write){review=null;uncertain=false;retry=false}
    throw Error(failures[result.data?.code]||'Requests could not be checked. Refresh to verify current access.')
   }
   const fresh=readScheduleRequestView(result.data.view,owner,source,selected,isQueue)
   if(write&&fresh.receipt!==write.request)throw Error('uncertain')
   data=fresh;notice=''
   if(write||checking&&fresh.receipt===checking.request){notice=write?.action==='create'||checking?.action==='create'?'Your request is saved. The match stays at its current time until the organizer changes it.':'Your response is saved.';reset()}
   else if(checking){uncertain=false;retry=true;notice='No saved receipt was found. You can retry the same reviewed request or review it again.'}
  }catch(error){if(valid()){failed=true;data=null;if(write&&review){uncertain=true;retry=false;notice='The save could not be confirmed. Check the saved request before trying again.'}else notice=error instanceof Error&&error.message!=='uncertain'?error.message:'Requests could not be checked. Refresh to try again.'}}
  finally{if(valid()){busy=false;writing=false;render();focus();if(queue&&returnRequest){const target=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-request-open]')).find(b=>b.dataset.requestOpen===returnRequest);target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});returnRequest=''}}}
 }
 function card(item:ScheduleRequest){return `<li class="schedule-request-row"><div class="schedule-request-row-heading"><strong>${html(queue?item.title:item.name)}</strong><span>${labels[item.state]}</span></div><small>${html(requestedAt(item.requestedAt))}</small><p>${html(item.reason)}</p>${item.availability?`<p><strong>Suggested availability</strong><br>${html(item.availability)}</p>`:''}${item.changed&&item.state==='pending'?'<p class="rating-context">The schedule has changed since this request. Review the current match before responding.</p>':''}${item.reply?`<p class="schedule-request-reply"><strong>Organizer reply</strong><br>${html(item.reply)}</p>`:''}${queue?`<button type="button" class="secondary" data-request-open="${html(item.id)}">Review request</button>`:item.state==='pending'&&data?.confirmation?.manager?`<button type="button" class="secondary" data-request-respond="${html(item.id)}">Respond to request</button>`:item.state==='pending'&&item.own?`<button type="button" class="secondary" data-request-withdraw="${html(item.id)}">Withdraw request</button>`:''}</li>`}
 function render(){
  if(!active())return
  const item=data?.requests.find(r=>r.id===responding),c=data?.confirmation,s=c?.snapshot,disabled=busy?'disabled':''
  const details=s?`<div class="schedule-request-current"><strong>${html(c!.title)}</strong><span>${html([s.date?formatCalendarDay(s.date):'Date needed',s.time?formatTournamentEventTime(s.time):'Time needed',s.zone||''].filter(Boolean).join(' · '))}</span><span>${html(s.facility)}${s.court?' · Court '+html(s.court):''}</span></div>`:''
  const preview=review?`<section class="schedule-request-review"><h3>${review.action==='create'?'Review your request':review.action==='withdraw'?'Withdraw this request?':'Review your response'}</h3><p>${html(review.action==='create'?review.reason:review.action==='withdraw'?'The organizer will see that this request was withdrawn.':review.reply)}</p>${review.action==='create'&&review.availability?`<p>Suggested availability: ${html(review.availability)}</p>`:''}<p>${review.action==='resolve'?'The saved match schedule is separate from the player’s confirmation.':review.action==='create'?'Your existing RSVP and schedule confirmation stay unchanged. The organizer decides whether the match can move.':''}</p>${!uncertain?`<button type="button" data-request-save ${disabled}>${retry?'Retry reviewed request':review.action==='create'?'Send request':review.action==='withdraw'?'Withdraw request':'Save response'}</button><button type="button" class="secondary" data-request-edit ${disabled}>Review again</button>`:''}</section>`:''
  const respondingForm=item&&!review?`<form data-request-response><h3>Reply to ${html(item.name)}</h3><p>${html(item.reason)}</p>${item.availability?`<p>Suggested availability: ${html(item.availability)}</p>`:''}<label>Reply<textarea name="reply" maxlength="300" required rows="3" ${disabled}>${html(reply)}</textarea></label><p class="rating-context">Explain the decision. Saving a reply does not move the match.</p><div class="schedule-request-actions">${options.onSchedule?`<button type="button" class="secondary" data-request-schedule ${disabled}>Reschedule match</button>`:''}<button type="submit" name="decision" value="decline" class="secondary" ${disabled}>Review decline</button>${item.changed&&c?.open?`<button type="submit" name="decision" value="resolve" ${disabled}>Review schedule updated</button>`:'<p class="rating-context">Reschedule the match first to mark this request resolved.</p>'}</div></form>`:''
  const form=!queue&&!responding&&!review&&data?.canRequest&&!data.requests.some(r=>r.own&&r.state==='pending')?`<form data-request-create><h3>Request a schedule change</h3><label>Reason<textarea name="reason" maxlength="300" required rows="3" ${disabled}>${html(reason)}</textarea></label><label>Suggested availability <small>(optional)</small><input name="availability" maxlength="200" value="${html(availability)}" placeholder="For example, Friday after 6 pm" ${disabled}></label><p class="rating-context">Ask for a change; the organizer must approve and update the schedule.</p><button type="submit" ${disabled}>Review request</button></form>`:''
  dialog.innerHTML=`<header class="competition-header competition-header-compact"><button type="button" class="secondary" data-request-back ${writing?'disabled':''}>${responding||review?'Back':options.queue&&!queue?'Back to requests':html(options.returnLabel||'Back')}</button><button type="button" class="secondary" data-request-refresh ${disabled}>${uncertain?'Check saved request':'Refresh'}</button></header><div class="competition-hero competition-hero-compact"><small>Match schedule</small><h2 tabindex="-1">${queue?'Schedule change requests':c?.manager?'Review schedule requests':'Your schedule request'}</h2></div>${notice?`<p role="status" tabindex="-1" data-request-status class="${failed?'form-error':''}">${html(notice)}</p>`:''}${details}${discard?'<div class="schedule-request-review"><p>Keep your unfinished request?</p><button type="button" data-request-keep>Keep editing</button><button type="button" class="secondary" data-request-discard>Discard draft</button></div>':preview||respondingForm||`${queue?'<p class="rating-context">Pending requests, oldest first. Open a request to review the current match.</p>':''}${data?.requests.length?`<ul class="event-day-list schedule-request-list">${data.requests.map(card).join('')}</ul>`:data?`<p>${queue?'No pending requests in the records checked.':'No schedule requests for this match yet.'}</p>`:''}${data?.more?'<p class="rating-context">'+(queue?'Up to 50 records per page. Choose Next requests to check later requests.':'Showing the latest 50 requests for this match assignment.')+'</p>':''}${form}`}`
  if(queue){
   const pages=document.createElement('div');pages.className='schedule-request-actions'
   pages.innerHTML=`${cursor?'<button type="button" class="secondary" data-request-first>Start of queue</button><button type="button" class="secondary" data-request-previous>Previous requests</button>':''}${data?.next?'<button type="button" class="secondary" data-request-next>Next requests</button>':''}`;dialog.append(pages)
   pages.querySelector('[data-request-first]')?.addEventListener('click',e=>{if(live(e.currentTarget)){cursor=null;previousCursors.length=0;void load()}})
   pages.querySelector('[data-request-previous]')?.addEventListener('click',e=>{if(live(e.currentTarget)){cursor=previousCursors.pop()??null;void load()}})
   pages.querySelector('[data-request-next]')?.addEventListener('click',e=>{if(live(e.currentTarget)&&data?.next){previousCursors.push(cursor);cursor=data.next;void load()}})
  }
  if(busy)dialog.querySelectorAll<HTMLButtonElement>('button:not([data-request-back])').forEach(button=>{button.disabled=true})
  dialog.querySelector('[data-request-back]')?.addEventListener('click',event=>{if((event.currentTarget as HTMLElement).isConnected&&dialog.contains(event.currentTarget as Node))back()})
  dialog.querySelector('[data-request-refresh]')?.addEventListener('click',e=>{if(live(e.currentTarget))void load()})
  dialog.querySelector('[data-request-save]')?.addEventListener('click',e=>{if(live(e.currentTarget)&&review&&!uncertain)void load(review)})
  dialog.querySelector('[data-request-edit]')?.addEventListener('click',e=>{if(live(e.currentTarget)){review=null;retry=false;render()}})
  dialog.querySelector('[data-request-keep]')?.addEventListener('click',e=>{if(live(e.currentTarget)){discard=false;render()}})
  dialog.querySelector('[data-request-discard]')?.addEventListener('click',e=>{if(live(e.currentTarget)){const wasResponding=!!responding;reset();if(wasResponding)render();else leave()}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-request-open]').forEach(button=>{button.onclick=()=>{if(!live(button)||!data)return;const selected=data.requests.find(r=>r.id===button.dataset.requestOpen);if(!selected)return;returnRequest=selected.id;resource=selected.resource;queue=false;data=null;void load()}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-request-respond]').forEach(button=>{button.onclick=()=>{if(!live(button)||!data?.confirmation?.manager)return;responding=button.dataset.requestRespond!;reply='';render()}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-request-withdraw]').forEach(button=>{button.onclick=()=>{if(!live(button)||!data?.confirmation)return;const selected=data.requests.find(r=>r.id===button.dataset.requestWithdraw&&r.own&&r.state==='pending');if(!selected)return;review={action:'withdraw',id:selected.id,version:selected.version,revision:data.confirmation.revision,request:crypto.randomUUID(),reply:''};render()}})
  dialog.querySelector('[data-request-schedule]')?.addEventListener('click',e=>{if(!live(e.currentTarget)||!data?.confirmation?.manager||!options.onSchedule)return;if(reply.trim()){notice='Save or clear your reply before opening the scheduler.';render();return}const selected=resource;dispose();options.onSchedule(selected)})
  dialog.querySelectorAll<HTMLFormElement>('form').forEach(form=>{
   form.querySelector<HTMLTextAreaElement>('[name="reason"]')?.setAttribute('aria-label','Reason')
   form.querySelector<HTMLTextAreaElement>('[name="reply"]')?.setAttribute('aria-label','Reply')
   form.addEventListener('input',event=>{if(!active()||busy||!form.isConnected||!dialog.contains(form))return;const input=event.target as HTMLInputElement;if(input.name==='reason')reason=input.value;else if(input.name==='availability')availability=input.value;else if(input.name==='reply')reply=input.value})
   form.addEventListener('submit',event=>{event.preventDefault();if(!live(form)||!data?.confirmation)return;try{
    const selected=data.requests.find(r=>r.id===responding),action=(event as SubmitEvent).submitter?.getAttribute('value')
    review=readScheduleRequestWrite(selected?{action,request:crypto.randomUUID(),id:selected.id,version:selected.version,revision:data.confirmation.revision,reply}:{action:'create',request:crypto.randomUUID(),revision:data.confirmation.revision,reason,availability});notice='';render();focus()
   }catch(error){notice=error instanceof Error?error.message:'Check your request.';render();focus()}})
  })
 }
 dialog.oncancel=event=>{event.preventDefault();back()};document.body.append(dialog);dialog.showModal();void load();return {dispose,back,isOpen:()=>!disposed}
}
