import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {readScheduleAcknowledgement,type AckSource,type ScheduleAcknowledgement,type RoundAcknowledgements} from '../../lib/native-schedule-acknowledgement'
import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'
import {formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {html} from './html'
import {Clipboard} from '@capacitor/clipboard'
import {Share} from '@capacitor/share'
import {confirmationFollowup,reviewedConfirmationFollowup,type ConfirmationFollowup} from './schedule-confirmation-followup'
import {scheduleChangesHtml} from './schedule-changes'
import {openScheduleRequests} from './schedule-requests-view'

export type ScheduleRoundReturn={resource:string;filter:'all'|'attention';match:string}
export type ScheduleAcknowledgementOptions={className?:string;returnLabel?:string;roundReturn?:ScheduleRoundReturn;onClose?:()=>void}
class ScheduleChangedError extends Error {}
type UpdatedDetail='when'|'where'|'court'
function scheduleDetailUpdates(previous:ScheduleAcknowledgement|RoundAcknowledgements|null,next:ScheduleAcknowledgement|RoundAcknowledgements):UpdatedDetail[]{
 if(!previous||'round' in previous||'round' in next||previous.owner!==next.owner||previous.source!==next.source||previous.resource!==next.resource)return []
 const before=previous.snapshot,after=next.snapshot,updated:UpdatedDetail[]=[]
 if((['date','time','endTime','zone'] as const).some(field=>(before[field]||'')!==(after[field]||'')))updated.push('when')
 if(before.facility!==after.facility)updated.push('where')
 if((before.court||'')!==(after.court||''))updated.push('court')
 return updated
}

export function openScheduleAcknowledgement(client:SupabaseClient,owner:string,source:AckSource,initialResource:string,current:()=>boolean,send:ScenarioSend,trigger:HTMLElement,onReviewMatch?:(match:string,returning?:ScheduleRoundReturn)=>void,options:ScheduleAcknowledgementOptions={}){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog schedule-ack-dialog';dialog.setAttribute('aria-label','Schedule confirmations')
 if(options.className)dialog.className+=' '+options.className
 let disposed=false,busy=false,blocking=false,operation=0,resource=initialResource,data:ScheduleAcknowledgement|RoundAcknowledgements|null=null,uncertain=false,failed=false,notice=''
 let updatedDetails:UpdatedDetail[]=[]
 const returning=initialResource.startsWith('round:')&&options.roundReturn?.resource===initialResource?options.roundReturn:undefined
 let roundFilter:'all'|'attention'=returning?.filter==='attention'?'attention':'all',roundReturn:string|null=returning?.match||null
 let filter:'all'|'needed'|'unlinked'|'confirmed'='all',draft:ConfirmationFollowup|null=null
 let followupReturn:{resource:string;name:string;scroll:number}|null=null
 let historyOpen=false,historyResource=''
 let requests:ReturnType<typeof openScheduleRequests>|null=null
 const active=()=>!disposed&&current(),focus=()=>{dialog.scrollTop=0;dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})}
 const liveControl=(control:EventTarget|null)=>active()&&!requests?.isOpen()&&control instanceof HTMLButtonElement&&control.isConnected&&dialog.contains(control)&&!control.disabled
 const dispose=()=>{if(disposed)return;disposed=true;operation++;requests?.dispose();requests=null;busy=false;blocking=false;data=null;updatedDetails=[];draft=null;followupReturn=null;roundReturn=null;dialog.remove();if(current()&&trigger.isConnected)trigger.focus({preventScroll:true});options.onClose?.()}
 const back=()=>{
  if(!active()){dispose();return true}
  if(requests?.isOpen())return requests.back()
  if(blocking)return true
  if(busy){operation++;busy=false;data=null;updatedDetails=[];draft=null;followupReturn=null}
  if(draft){
   const returning=followupReturn;draft=null;followupReturn=null;notice='';render()
   const contact=returning?.resource===resource?Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-ack-followup]')).find(button=>button.dataset.ackFollowup===returning.name):undefined
   const target=contact||dialog.querySelector<HTMLButtonElement>('[data-ack-filter="'+filter+'"]')
   if(target){if(returning?.resource===resource)dialog.scrollTop=returning.scroll;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})}else focus()
  }else if(initialResource.startsWith('round:')&&resource!==initialResource){roundReturn=resource;resource=initialResource;uncertain=false;void load()}else dispose()
  return true
 }
 function reviewSchedule(match:string){
  if(!active()||busy||requests?.isOpen()||!onReviewMatch)return
  const returning=initialResource.startsWith('round:')?{resource:initialResource,filter:roundFilter,match}:undefined
  dispose();onReviewMatch(match,returning)
 }
 function focusLoaded(){
  if(roundReturn&&data&&'round' in data){
   const match=Array.from(dialog.querySelectorAll<HTMLElement>('[data-round-match]')).find(row=>row.dataset.roundMatch===roundReturn)
   const target=match?.querySelector<HTMLButtonElement>('[data-ack-match]')||dialog.querySelector<HTMLButtonElement>('[data-ack-round-filter="'+roundFilter+'"]')
   roundReturn=null
   if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});return}
  }
  focus()
 }
 async function scheduleSession(valid=active){try{if(!valid())throw Error();return await scenarioOwner(client,owner,valid)}catch{throw Error('Sign in again to open this schedule.')}}
 async function readCurrent(expected?:string,readResource=resource,valid=active){
  const session=await scheduleSession(valid)
  const response=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/competitions/acknowledgement?'+new URLSearchParams({source,resource:readResource}),method:expected?'POST':'GET',
   headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',...(source!=='practice'&&!readResource.startsWith('round:')?{'X-TenAceIQ-Schedule-Changes':'1'}:{}),...(expected?{'Content-Type':'application/json'}:{})},...(expected?{data:{revision:expected}}:{}),
   responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:30000})
  await scheduleSession(valid)
  if(!valid())throw Error('Your account changed. Reopen this schedule.')
  if(expected&&response.status===409&&response.data?.ok===false&&response.data.scope==='first-party'&&['stale','closed'].includes(response.data.code))throw new ScheduleChangedError()
  if(response.status!==200||response.data?.ok!==true||response.data.scope!=='first-party')throw Error(response.status===403||response.status===404?'This schedule is not available to this account. Ask your captain or organizer to check your connection.':response.status===401?'Sign in again to open this schedule.':response.data?.code==='stale'?'The schedule changed. Check the current details before confirming.':'The confirmation could not be checked. Refresh to verify current access and details.')
  return readScheduleAcknowledgement(response.data.confirmation,owner,source,readResource)
 }
 async function load(expected?:string){
  if(!active()||busy||requests?.isOpen())return
  const previous=data,readResource=resource,attempt=++operation,valid=()=>active()&&operation===attempt&&resource===readResource
  busy=true;blocking=!!expected;failed=false;draft=null;followupReturn=null;notice=expected?'Saving your confirmation…':'Checking the current schedule…';render()
  try{
   let fresh:ScheduleAcknowledgement|RoundAcknowledgements,changed=false
   try{fresh=await readCurrent(expected,readResource,valid)}catch(error){
    if(!(error instanceof ScheduleChangedError))throw error
    if(!valid())return
    changed=true;blocking=false;data=null;notice='The schedule changed. Checking the latest details…';render()
    fresh=await readCurrent(undefined,readResource,valid)
   }
   if(!valid())return
   updatedDetails=scheduleDetailUpdates(previous,fresh);data=fresh;uncertain=false
   notice=changed?'The schedule changed. Review the latest details below.':expected?'round' in fresh||!fresh.acknowledged?'Your confirmation was not verified. Check the current details.':'Your confirmation is saved for these details.'+(source==='practice'?' Your RSVP is unchanged.':''):''
  }catch(error){if(valid()){failed=true;uncertain=!!expected||uncertain;data=null;updatedDetails=[];notice=error instanceof Error?error.message:'Schedule unavailable.'}}
  finally{if(valid()){busy=false;blocking=false;render();focusLoaded()}}
 }
 async function shareFollowup(copy:boolean){
  if(!draft||busy||!active())return
  const reviewed=draft,readResource=resource,attempt=++operation,valid=()=>active()&&operation===attempt&&resource===readResource
  busy=true;blocking=true;failed=false;notice='Checking the current details and confirmation…';render()
  try{
   const result=await reviewedConfirmationFollowup(reviewed,async()=>{const fresh=await readCurrent(undefined,readResource,valid);if('round' in fresh)throw Error('Reopen the match.');return fresh},valid,async message=>{
    await scheduleSession(valid)
    if(copy)await Clipboard.write({string:message.text})
    else await Share.share({title:'Tennis schedule details',text:message.text,dialogTitle:'Choose who to follow up with'})
   })
   if(!valid())return
   updatedDetails=scheduleDetailUpdates(data,result.item);data=result.item
   if(!result.done){draft=null;followupReturn=null;notice='The schedule or confirmation status changed. Review the current details before preparing another message.'}
   else notice=copy?'Message copied. Choose the recipient before sending.':'Share sheet closed. Check your chosen conversation for delivery.'
  }catch{if(valid()){draft=null;followupReturn=null;data=null;updatedDetails=[];failed=true;notice='The current details could not be verified or sharing did not finish. Refresh before trying again.'}}
  finally{if(valid()){busy=false;blocking=false;render();focus()}}
 }
 function groups(item:ScheduleAcknowledgement){
  const needed=item.groups.filter(g=>g.linked&&!g.acknowledged),unlinked=item.groups.filter(g=>!g.linked),confirmed=item.groups.filter(g=>g.linked&&g.acknowledged)
  const shown=filter==='needed'?needed:filter==='unlinked'?unlinked:filter==='confirmed'?confirmed:[...needed,...unlinked,...confirmed]
  const options=[['all','All',item.groups.length],['needed','Needs confirmation',needed.length],['unlinked','Unlinked',unlinked.length],['confirmed','Confirmed',confirmed.length]] as const
  return `<h3>${source==='practice'?'Player confirmations':'Entry confirmations'}</h3><p>${confirmed.length} of ${item.groups.filter(g=>g.linked).length} linked ${source==='practice'?'players':'entries'} confirmed the current details.</p><div class="schedule-ack-filters" role="group" aria-label="Filter confirmations">${options.map(([value,label,count])=>`<button type="button" class="secondary" data-ack-filter="${value}" aria-pressed="${value===filter}" ${busy?'disabled':''}>${label} (${count})</button>`).join('')}</div><ul class="event-day-list">${shown.map(group=>{const prepared=confirmationFollowup(item,group.name);return `<li><strong>${html(group.name)}</strong><span>${!group.linked?'No linked app account — follow up separately':group.acknowledged?'Current details confirmed':'Confirmation needed'}</span>${prepared?`<button type="button" class="secondary" data-ack-followup="${html(group.name)}" ${busy?'disabled':''}>${group.linked?'Review reminder':'Review details to share'}<span class="sr-only"> for ${html(group.name)}</span></button>`:''}</li>`}).join('')}</ul>${!shown.length?`<p>${filter==='needed'?'No linked contacts are waiting to confirm.':filter==='unlinked'?'Everyone in this list has a linked app account.':filter==='confirmed'?'No current confirmations yet.':'No contacts are linked to this schedule yet.'}</p>`:''}`
 }
 function single(item:ScheduleAcknowledgement){
  const s=item.snapshot,when=[isValidCalendarDate(s.date)?formatCalendarDay(s.date):'Date not set',s.time?formatTournamentEventTime(s.time):'Time not set',s.endTime?'ends '+formatTournamentEventTime(s.endTime):''].filter(Boolean).join(' · ')
  const terminal=!item.open&&['completed','cancelled'].includes(s.status)
  const stateTitle=(source==='practice'?'Practice':'Match')+(s.status==='cancelled'?' cancelled':' complete')
  const updated=(field:UpdatedDetail)=>updatedDetails.includes(field)?'<small class="schedule-ack-updated">Updated</small>':''
  return `${terminal?`<p class="schedule-ack-state"><strong>${stateTitle}</strong><span>No schedule confirmation is needed.</span></p>`:''}<p>${html(item.title)}</p>
   <dl class="schedule-ack-details"><div><dt>When ${updated('when')}</dt><dd>${html(when)}${s.zone?`<small> · ${html(s.zone)}</small>`:''}</dd></div><div><dt>Where ${updated('where')}</dt><dd>${html(s.facility||'Location not set')}</dd></div>${s.court!==undefined?`<div><dt>Court ${updated('court')}</dt><dd>${html(s.court||'Not assigned')}</dd></div>`:''}</dl>
   ${s.court===''&&!terminal?'<p>Court assignment needed. Review the schedule before asking for confirmations.</p>':''}
   ${scheduleChangesHtml(item.changes)}${!terminal?`<p>${!item.open?'Confirmation is unavailable while the schedule is incomplete or closed.':!item.canAcknowledge?'Review the confirmations from your linked players or entry contacts.':item.acknowledged?'You have confirmed these schedule details.':item.previouslyAcknowledged?'These details changed since your last confirmation. Review the current time and location.':'Review the time and location, then confirm that you have seen these details.'}</p>`:''}
   <p>${terminal?'Update any saved external calendar event separately.':'This confirms the schedule only. Your RSVP, availability, lineup and score stay unchanged. Update any saved external calendar event separately.'}</p>
   ${item.canAcknowledge&&item.open&&!item.acknowledged?`<button type="button" data-ack-confirm ${busy||uncertain?'disabled':''}>Confirm these details</button>`:''}${source!=='practice'&&(item.manager||item.canAcknowledge)?`<button type="button" class="secondary" data-ack-requests ${busy||uncertain?'disabled':''}>${item.manager?'Review schedule requests':item.open?'Request a schedule change':'View schedule requests'}</button>`:''}${item.manager&&source==='league'&&!item.open&&!terminal&&onReviewMatch?'<button type="button" class="secondary" data-ack-schedule>Review match schedule</button>':''}${item.manager&&source==='tournament'&&!terminal&&onReviewMatch?'<button type="button" class="secondary" data-ack-schedule>Open match</button>':''}${item.manager&&!terminal?groups(item):''}`
 }
 function round(item:RoundAcknowledgements){
  if(!item.round.length)return `<p>${html(item.title)}</p><p>No upcoming published matches were found.</p>`
  const rows=item.round.map((match,index)=>{
   const s=match.snapshot,terminal=!match.open&&['completed','cancelled'].includes(s.status)
   const incomplete=!match.open||!isValidCalendarDate(s.date)||!s.time||!s.facility.trim()||!s.court?.trim()
   const linked=match.groups.filter(group=>group.linked),confirmed=linked.filter(group=>group.acknowledged).length,unlinked=match.groups.length-linked.length
   const attention=!terminal&&(incomplete||!linked.length||confirmed<linked.length||unlinked>0)
   const status=terminal?s.status==='cancelled'?'Match cancelled':'Match complete':incomplete?'Schedule details needed':!match.groups.length?'Connect entry contacts':confirmed<linked.length?'Waiting for confirmations':unlinked?'Separate follow-up needed':'Linked contacts confirmed'
   return {match,index,s,terminal,incomplete,linked,confirmed,unlinked,attention,status}
  })
  const attention=rows.filter(row=>row.attention),shown=roundFilter==='attention'?attention:rows
  return `<div class="schedule-round-summary"><strong>${html(item.title)}</strong><p>Needs attention: ${attention.length} of ${rows.length} ${rows.length===1?'match':'matches'}.</p><small>Schedule details only; check availability and lineups separately.</small></div><div class="schedule-ack-filters" role="group" aria-label="Filter round matches"><button type="button" class="secondary" data-ack-round-filter="all" aria-pressed="${roundFilter==='all'}" ${busy?'disabled':''}>All matches (${rows.length})</button><button type="button" class="secondary" data-ack-round-filter="attention" aria-pressed="${roundFilter==='attention'}" ${busy?'disabled':''}>Needs attention (${attention.length})</button></div>${!shown.length?'<p>No matches in this list need schedule attention.</p>':''}<ul class="event-day-list">${shown.map(({match,index,s,terminal,incomplete,linked,confirmed,unlinked,status})=>{
   const when=[isValidCalendarDate(s.date)?formatCalendarDay(s.date):terminal?'Date not set':'Date needed',s.time?formatTournamentEventTime(s.time):terminal?'Time not set':'Time needed',s.zone||''].filter(Boolean).join(' · ')
   const coverage=terminal?'No schedule confirmation is needed.':incomplete?'':!match.groups.length?'Connect the captains or entry contacts in your league.':`${linked.length?confirmed+' of '+linked.length+' linked '+(linked.length===1?'contact':'contacts')+' confirmed.':''}${unlinked?' '+unlinked+' '+(unlinked===1?'contact needs':'contacts need')+' separate follow-up.':''}`.trim()
   return `<li data-round-match="${html(match.resource)}"><strong>${html(match.title)}</strong><span>${status}</span><small>${html(when)}</small><small>${html(s.facility.trim()||(terminal?'Venue not set':'Venue needed'))} · ${html(s.court?.trim()||(terminal?'Court not assigned':'Court needed'))}</small>${coverage?`<p>${coverage}</p>`:''}${!terminal&&incomplete&&match.manager&&onReviewMatch?`<button type="button" data-ack-round-schedule="${index}">Complete schedule<span class="sr-only"> ${html(match.title)}</span></button>`:''}<button type="button" class="secondary" data-ack-match="${index}">${terminal||incomplete?'Review details':'Review confirmations'}<span class="sr-only"> ${html(match.title)}</span></button></li>`
  }).join('')}</ul>${item.more?'<p>'+(roundFilter==='all'?'Showing':'Filtering')+' the next 25 matches. Open Schedule for later rounds.</p>':''}`
 }
 function followupPreview(){
  if(!draft)return ''
  return `<p>For <strong>${html(draft.name)}</strong></p><pre class="schedule-followup-preview">${html(draft.text)}</pre><p>${draft.linked?'Choose this player or entry contact when you share. Only this message is included.':'This contact has no linked app account. Ask for a reply separately; app confirmation counts will not change.'}</p><div class="schedule-followup-actions"><button type="button" data-ack-copy ${busy?'disabled':''}>Copy message</button><button type="button" class="secondary" data-ack-share ${busy?'disabled':''}>Share message</button></div>`
 }
 function render(){
  if(!active())return
  historyOpen=historyResource===resource?(dialog.querySelector<HTMLDetailsElement>('[data-schedule-change-history]')?.open??historyOpen):false;historyResource=resource
  const body=draft?followupPreview():data?'round' in data?round(data):single(data):''
  dialog.innerHTML=`<header class="competition-header"><button type="button" class="secondary" data-ack-back ${blocking?'disabled':''}>${html(draft?'Back to confirmations':initialResource.startsWith('round:')&&resource!==initialResource?'Back to round':options.returnLabel||'Back')}</button><button type="button" class="secondary" data-ack-refresh ${busy?'disabled':''}>${uncertain?'Check saved confirmation':'Refresh'}</button></header><div class="competition-hero"><small>Schedule readiness</small><h2 tabindex="-1">${draft?(draft.linked?'Review reminder':'Review schedule details'):data&&'round' in data?'Upcoming round readiness':'Schedule confirmations'}</h2></div><p role="${failed?'alert':'status'}">${html(notice)}</p>${body}`
  const history=dialog.querySelector<HTMLDetailsElement>('[data-schedule-change-history]');if(history)history.open=historyOpen
  dialog.querySelector<HTMLButtonElement>('[data-ack-back]')?.addEventListener('click',event=>{const button=event.currentTarget as HTMLButtonElement;if(button.isConnected&&dialog.contains(button))back()})
  dialog.querySelector<HTMLButtonElement>('[data-ack-refresh]')?.addEventListener('click',event=>{const button=event.currentTarget as HTMLButtonElement;if(button.isConnected&&dialog.contains(button))void load()})
  dialog.querySelector<HTMLButtonElement>('[data-ack-schedule]')?.addEventListener('click',event=>{const button=event.currentTarget as HTMLButtonElement;if(button.isConnected&&dialog.contains(button)&&data&&!('round' in data)&&data.manager)reviewSchedule(data.resource)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-ack-round-schedule]').forEach(button=>{button.disabled=busy;button.onclick=()=>{
   if(!active()||busy||!button.isConnected||!dialog.contains(button)||!data||!('round' in data)||!onReviewMatch)return
   const match=data.round[Number(button.dataset.ackRoundSchedule)]
   if(!match?.manager||['completed','cancelled'].includes(match.snapshot.status))return
   reviewSchedule(match.resource)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-ack-round-filter]').forEach(button=>{button.onclick=()=>{
   if(!active()||busy||!button.isConnected||!dialog.contains(button)||!data||!('round' in data))return
   const selected=button.dataset.ackRoundFilter
   if(selected!=='all'&&selected!=='attention')return
   roundFilter=selected;render()
   const target=dialog.querySelector<HTMLButtonElement>('[data-ack-round-filter="'+roundFilter+'"]')
   target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'})
  }})
  dialog.querySelector('[data-ack-copy]')?.addEventListener('click',event=>{if(liveControl(event.currentTarget))void shareFollowup(true)})
  dialog.querySelector('[data-ack-share]')?.addEventListener('click',event=>{if(liveControl(event.currentTarget))void shareFollowup(false)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-ack-filter]').forEach(button=>{button.onclick=()=>{if(!liveControl(button)||busy)return;const selected=button.dataset.ackFilter;if(selected==='all'||selected==='needed'||selected==='unlinked'||selected==='confirmed'){filter=selected;render();dialog.querySelector<HTMLElement>('[data-ack-filter="'+filter+'"]')?.focus({preventScroll:true})}}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-ack-followup]').forEach(button=>{button.onclick=()=>{
   if(!liveControl(button)||busy||!data||'round' in data)return
   const prepared=confirmationFollowup(data,button.dataset.ackFollowup||'');if(!prepared)return
   followupReturn={resource,name:prepared.name,scroll:dialog.scrollTop};draft=prepared;notice='';render();focus()
  }})
  dialog.querySelector('[data-ack-confirm]')?.addEventListener('click',event=>{if(liveControl(event.currentTarget)&&data&&!('round' in data)&&!busy&&!uncertain)void load(data.revision)})
  dialog.querySelector('[data-ack-requests]')?.addEventListener('click',event=>{
   if(!liveControl(event.currentTarget)||busy||uncertain||!data||'round' in data||source==='practice')return
   requests=openScheduleRequests(client,owner,source,resource,active,send,event.currentTarget as HTMLElement,{returnLabel:'Back to confirmations',onClose:()=>{requests=null},...(data.manager&&onReviewMatch?{onSchedule:(match:string)=>reviewSchedule(match)}:{})})
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-ack-match]').forEach(button=>{button.disabled=busy;button.onclick=()=>{
   if(!active()||busy||!button.isConnected||!dialog.contains(button)||!data||!('round' in data))return
   const match=data.round[Number(button.dataset.ackMatch)];if(!match)return
   resource=match.resource;void load()
  }})
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);dialog.showModal();void load();return {dispose,back,isOpen:()=>!disposed}
}
