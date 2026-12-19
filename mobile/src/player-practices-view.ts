import {bindWeeklyReport,weeklyReportShell} from './practice-weekly-report'
import {openLevelUp} from './level-up-view'
import {bindRecapFocus,personalRecap,practiceHistory,scoredRounds} from './practice-insights'
import {teamPracticeMedal} from './practice-awards'
import {bindPracticeClock,personalLive} from './practice-live'
import {openPlayerSeries} from './player-series-view'
import {openScheduleAcknowledgement} from './schedule-acknowledgement-view'
import {operationsSend} from './native-operations-transport'
import {teamLeagueLabel,privateTeamRoomId} from '../../lib/private-team-contract'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {TeamScope} from './team-room-data'
import {requestPlayerPractices,PlayerPracticeError,type PlayerPractice,type PlayerPracticeReply} from './player-practices-data'
import {freezePlayerPracticeReply,playerPracticeReplyMatches,practiceId} from '../../lib/native-player-practice-contract'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange,extractCaptainPracticeFocus} from '../../lib/captain-practice-invite'
import {html} from './match-details'
import {openPlayerPracticeTravel} from './player-practice-travel-view'
import {playerPracticeBrief as practiceBrief,playerPracticeStateLabel} from './player-practice-brief'
import {practiceCourtDisplayLocation} from './practice-court'
import websiteUi from '../generated/website-ui.json'
import {nextPracticeComparison,sameSavedPracticeReply,playerPracticeChangeReviewHtml,type PracticeComparisonSnapshot} from './player-practice-change-review'
const label={in:'In',out:'Out',maybe:'Maybe',unanswered:'No reply',waitlist:'Waitlist'}
type PracticeSection='upcoming'|'earlier'|'cancelled'
type LeaveDestination='close'|'refresh'|'list'
export function playerPracticeStatus(p:PlayerPractice){return `${label[p.mine.displayStatus]}${p.mine.response==='in'&&p.mine.confirmedAt?' · Captain-confirmed':''}`}

function practiceList(items:PlayerPractice[],section:PracticeSection,more:boolean){
 const name={upcoming:'Upcoming',earlier:'Earlier',cancelled:'Cancelled'}[section]
 const note=more?'Showing the latest 40 saved for this team. Older practices may not appear.':'Practices linked to your account.'
 if(!items.length)return `<section class="player-practice-empty">
  <span aria-hidden="true">${websiteUi.icons.calendar}</span><h2>No ${name.toLowerCase()} practices shown</h2>
  <p>${section==='earlier'?'Past and completed practices appear here.':section==='cancelled'?'Check cancelled sessions here before making plans.':'Your captain’s upcoming practices appear here when you’re linked to the roster.'}</p>
  <p>Missing a practice? Ask your captain to check your linked player on the roster.</p>
  ${more?`<p>${note}</p>`:''}
 </section>`
 return `<div class="player-practice-list-context"><p>${items.length} ${items.length===1?'practice':'practices'} shown</p><p>${note}</p></div>
  <ul class="player-practice-list" role="list" aria-label="${name} practices">${items.map((p,index)=>`<li data-practice-state="${p.status}" ${section==='upcoming'&&index===0?'data-practice-featured':''}>
   <p class="stat-eyebrow">${playerPracticeStateLabel[p.status]}</p><h2>${html(p.title)}</h2>
   <dl><div><dt>When</dt><dd><time datetime="${p.date}">${html(formatCaptainPracticeDate(p.date))} · ${html(p.date.slice(0,4))}</time><span>${html(formatCaptainPracticeTimeRange(p.time,p.endTime)||'Time not set')}</span></dd></div>
    <div><dt>Where</dt><dd>${html(practiceCourtDisplayLocation(p.facility)||'Location not set')}</dd></div></dl>
   <p class="player-practice-list-reply"><span>Your status</span> <strong>${html(playerPracticeStatus(p))}</strong></p>
   <button type="button" class="secondary" data-practice="${html(p.id)}"><span>${p.mine.live?.finished||p.status==='completed'&&typeof p.mine.attended==='boolean'?'Open recap':'Open practice'}<span class="sr-only"> ${html(p.title)}</span></span><span class="player-practice-link-arrow" aria-hidden="true">›</span></button>
  </li>`).join('')}</ul>`
}

function practiceReplyPanel(p:PlayerPractice,note:string,busy:boolean){
 const capacity=p.capacity===null?'Capacity not set':p.capacity+(p.capacity===1?' spot':' spots')
 const finished=p.mine.live?.finished||p.status==='completed'
 const open=!finished&&(p.status==='proposed'||p.status==='confirmed')
 const spot=p.mine.displayStatus==='waitlist'?'waitlist':p.mine.response==='in'?p.mine.confirmedAt?'confirmed':'pending':p.mine.response
 const spotLabel={waitlist:'Waitlisted',confirmed:'Spot confirmed',pending:'Not captain-confirmed yet',out:'Not attending',maybe:'Undecided',unanswered:'RSVP needed'}[spot]
 const replyContext=p.mine.displayStatus==='waitlist'?"You're on the waitlist. Your captain can confirm a spot."
  :p.mine.response==='in'?p.mine.confirmedAt?'Your captain has confirmed your spot.':'Your RSVP is In. Your captain confirms your spot separately.'
  :p.mine.response==='out'?"You've marked Out. Change your reply if your plans change."
  :p.mine.response==='maybe'?"You've marked Maybe. Update your reply when you know."
  :'Choose In, Out or Maybe, then review and save your reply.'
 return `<section class="player-practice-reply">
  ${p.status!=='cancelled'&&finished&&(p.mine.results?.length||typeof p.mine.attended==='boolean'||p.mine.live?.finished)?personalRecap(scoredRounds(p),p.mine.attended):open?personalLive(p):''}
  ${open&&p.mine.rounds?`<div class="practice-seat"><small>Your rotation</small>
   ${p.mine.rounds.map((row,i)=>`<div class="rotation-seat"><span>Round ${i+1}</span><strong>Court ${row.court} · ${html(row.side)}</strong></div>`).join('')}</div>`:open&&p.mine.court?`<div class="practice-seat"><small>Your court</small><strong>Court ${p.mine.court} · ${html(p.mine.side||'')}</strong></div>`:''}
  ${finished?'<details><summary>Saved RSVP · '+html(playerPracticeStatus(p))+'</summary>':''}
  <h3>Your RSVP · ${html(p.mine.name)}</h3>
  <div class="player-practice-saved"><span>Saved reply</span><p class="player-practice-reply-status">${html(playerPracticeStatus(p))}</p></div>
  ${open?`<div class="player-practice-responses match-filters" role="group" aria-label="Your practice response">
    ${(['in','out','maybe'] as const).map(r=>`<button type="button" class="secondary" data-response="${r}" aria-pressed="${p.mine.response===r}" ${busy?'disabled':''}>${label[r]}</button>`).join('')}
   </div>
   <div class="player-practice-spot" role="group" aria-label="Your practice spot" data-spot-state="${spot}"><strong>${spotLabel}</strong><p data-practice-reply-context>${html(replyContext)}</p></div>
   <p class="player-practice-capacity">${capacity} · ${p.inCount} In · ${p.waitlistCount} waitlisted</p>
   <details class="player-practice-note" ${note||note!==p.mine.note?'open':''}>
    <summary>Note for your captain (optional)</summary>
    <textarea aria-label="Note for your captain" data-note maxlength="300" ${busy?'disabled':''}>${html(note)}</textarea>
    <p class="player-practice-note-draft" data-note-draft aria-live="polite" ${note===p.mine.note?'hidden':''}>Unsaved note. Tap In, Out or Maybe to review and save it.</p>
   </details>`:`<p>This practice is ${finished?'finished':p.status}. Replies are closed.</p>${note!==p.mine.note?'<label>Your unsaved note (not sent)<textarea aria-label="Your unsaved note" data-note readonly>'+html(note)+'</textarea></label>':p.mine.note?'<p class="training-note">'+html(p.mine.note)+'</p>':''}`}
  ${!open?`<p class="player-practice-capacity">${capacity} · ${p.inCount} In · ${p.waitlistCount} waitlisted</p>`:''}
  ${finished?'</details>':''}
 </section>`
}

function practiceReplyPreview(p:PlayerPractice,reply:PlayerPracticeReply){
 return `<section class="player-practice-review-choice" aria-label="RSVP to save">
  <p>Replying as <strong>${html(p.mine.name)}</strong></p>
  <dl><div><dt>Saved status</dt><dd>${html(playerPracticeStatus(p))}</dd></div><div><dt>Reply to save</dt><dd data-review-response>${label[reply.response]}</dd></div></dl>
  <div class="player-practice-review-note"><span>Note for your captain</span><p class="training-note">${html(reply.note||'No note')}</p></div>
 </section>`
}

export function openPlayerPractices(client:SupabaseClient,owner:string,scope:TeamScope,current:()=>boolean,onClose:(restore:boolean,replyAttempted:boolean)=>void,invite='',backLabel='Back to team',initialEventId='',reviewOut=false){
 if(initialEventId&&(!practiceId(initialEventId)||invite))throw Error('Choose a valid practice.')
 const dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null;dialog.className='captain-lineup-dialog training-dialog player-practice-dialog';dialog.setAttribute('aria-label','Team practices')
 let acknowledgement:ReturnType<typeof openScheduleAcknowledgement>|null=null
 let series:ReturnType<typeof openPlayerSeries>|null=null
 let travel:ReturnType<typeof openPlayerPracticeTravel>|null=null
 let comparison:PracticeComparisonSnapshot|null=null
 let stopClock=()=>{}
 let replyAttempted=false
 let listNeedsRefresh=false
 let disposed=false,busy=false,version=0,data:{practices:PlayerPractice[];more:boolean}|null=null,selected=initialEventId,section:PracticeSection='upcoming',note='',pending:PlayerPracticeReply|null=null,attempted=false,conflict=false,leaving:LeaveDestination|null=null,notice=''
 let recapDrill:ReturnType<typeof openLevelUp>|null=null
 const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus(),dispose=(restore=false)=>{if(disposed)return;disposed=true;recapDrill?.dispose();stopClock();document.removeEventListener('visibilitychange',resumeLive);series?.dispose();acknowledgement?.dispose();acknowledgement=null;travel?.dispose();travel=null;version++;pending=null;data=null;comparison=null;note='';dialog.remove();onClose(restore,replyAttempted);if(restore&&current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const send=async(lookup:boolean)=>{if(!pending||busy||!active()||conflict&&!lookup)return;const reply=pending;busy=true;attempted=true;replyAttempted=true;notice=lookup?'Checking your saved reply...':'Saving your RSVP...';render();try{const result=await requestPlayerPractices(client,owner,active,scope,reply.eventId,lookup?null:reply),saved=result.practices.find(p=>playerPracticeReplyMatches(reply,p));if(!active())return;busy=false;if(!saved)throw new PlayerPracticeError(true);data={practices:(data?.practices||[]).map(p=>p.id===saved.id?saved:p),more:data?.more||false};pending=null;attempted=false;conflict=false;note=saved.mine.note;comparison=null;notice='Your RSVP is saved. '+playerPracticeStatus(saved)+'.';render();focus()}catch(e){if(active()){busy=false;conflict=conflict||e instanceof PlayerPracticeError&&e.conflict;notice=conflict?'The practice or your RSVP changed. Check your saved reply, or discard and refresh before replying again.':'RSVP not confirmed. Check your saved reply before retrying the same response.';render();focus()}}}
 const load=async(id=initialEventId,keepNote=false)=>{
  if(busy||!active())return
  const startOutReview=reviewOut&&id===initialEventId
  reviewOut=false
  const epoch=++version,previous=data?.practices.find(p=>p.id===(id||selected)),draft=note
  if(id&&!data)listNeedsRefresh=true
  busy=true;notice='Loading your team practices...';render()
  try{
   const result=await requestPlayerPractices(client,owner,()=>active()&&epoch===version,scope,id,null,undefined,id?'':invite)
   if(!active()||epoch!==version)return
   if(!id){
    listNeedsRefresh=false
    const marked=result.practices.filter(p=>p.status!=='cancelled'&&p.mine.attended===true&&(p.status==='completed'||p.mine.live?.finished))
    if(marked.length)teamPracticeMedal(owner,marked.length)
   }
   const fresh=id?result.practices.find(p=>p.id===id):undefined
   if(id&&!fresh){
    comparison=null
    if(keepNote){data=null;selected=id;note=draft;notice='This practice is no longer available. Your note draft is kept here; copy it before leaving.'}
    else{data=data?{practices:data.practices.filter(p=>p.id!==id),more:data.more}:result;selected='';note='';notice='This practice is no longer available to your linked player.'}
   }else{
    data=id&&data?{practices:data.practices.map(p=>p.id===id?fresh!:p),more:data.more}:result
    if(invite&&!id&&data.practices.length===1)selected=data.practices[0].id
    const shown=data.practices.find(p=>p.id===selected)
    comparison=shown?nextPracticeComparison(comparison,previous,shown):null
    note=keepNote?draft:shown?.mine.note||''
    if(startOutReview&&shown&&shown.mine.displayStatus==='in'&&['confirmed','proposed'].includes(shown.status)){
     pending=freezePlayerPracticeReply(shown,'out',note)
    }
    notice=keepNote?previous&&shown&&!sameSavedPracticeReply(previous,shown)?'Your saved reply or spot changed. Your draft note is kept; review both before saving.':'Current details loaded. Your draft note is kept.':''
   }
  }catch{
   if(active()&&epoch===version){data=null;comparison=null;note=keepNote?draft:'';notice=keepNote?'Practice details could not be checked. Your note draft is kept here; refresh before replying.':'Practices could not be loaded. Check your team access and connection; this does not mean your list is empty.'}
  }finally{if(active()&&epoch===version){busy=false;render();focus()}}
 }
 const noteChanged=()=>note!==(data?.practices.find(p=>p.id===selected)?.mine.note||'')
 const showList=()=>{
  const id=selected;selected='';note='';comparison=null;notice=''
  const restore=()=>{if(!active()||busy||selected)return;const opener=dialog.querySelector<HTMLElement>('[data-practice="'+id+'"]');if(opener)opener.focus();else focus()}
  // A recovered event is not a refreshed list of all the team's practices.
  if(listNeedsRefresh){data=null;void load('',false).then(restore)}else{render();restore()}
 }
 const leave=(destination:LeaveDestination)=>{if(busy||!active())return;if(pending||noteChanged()){leaving=destination;render();focus()}else if(destination==='close')dispose(true);else if(destination==='list')showList();else void load(selected)}
 const keepReply=()=>{if(busy||!active())return;leaving=null;render();const field=!pending&&noteChanged()?dialog.querySelector<HTMLTextAreaElement>('[data-note]'):null;if(field)field.focus();else focus()}
 const close=()=>{if(recapDrill?.isOpen()){recapDrill.back();return}if(series?.isOpen()){series.back();return}if(acknowledgement?.isOpen()){acknowledgement.back();return}if(travel?.isOpen()){travel.back();return}if(leaving)keepReply();else leave('close')}
 const discardReply=()=>{if(busy||!active()||!leaving)return;const destination=leaving;pending=null;attempted=false;conflict=false;leaving=null;note='';if(destination==='list')showList();else void load(selected)}
 const render=()=>{if(!active())return;const p=data?.practices.find(p=>p.id===selected),today=new Date(),day=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-'),items=data?.practices.filter(p=>section==='cancelled'?p.status==='cancelled':p.status!=='cancelled'&&(section==='upcoming'?p.date>=day&&p.status!=='completed'&&!p.mine.live?.finished:p.date<day||p.status==='completed'||p.mine.live?.finished)).sort((a,b)=>section==='upcoming'?a.date.localeCompare(b.date)||a.time.localeCompare(b.time):b.date.localeCompare(a.date))||[]
 const history=!p&&section==='earlier'&&!listNeedsRefresh?practiceHistory(items):null
 if(leaving)dialog.innerHTML=`<h1 tabindex="-1">${leaving==='refresh'?'Refresh this practice?':leaving==='list'?'Back to practices?':'Leave this RSVP?'}</h1><p>${attempted?'Your reply may already be saved. Refresh the practice before replying again.':leaving==='close'?'Your unsaved reply will be discarded.':'Your unsaved note will be discarded.'}${leaving==='close'?' Pending replies stay only while this screen is open.':''}</p><button type="button" data-keep>Keep reply</button>${leaving==='refresh'&&!pending?'<button type="button" class="secondary" data-refresh-keep-note>Refresh details, keep note</button>':''}<button type="button" class="secondary" data-discard>${leaving==='list'?'Discard note and go back':'Discard and refresh'}</button>`
 else if(pending&&p)dialog.innerHTML=`<h1 tabindex="-1">Review your RSVP</h1>${practiceBrief(p)}${playerPracticeChangeReviewHtml(comparison,p)}${practiceReplyPreview(p,pending)}${p.mine.response==='in'&&p.mine.confirmedAt&&pending.response!=='in'?`<p class="player-practice-spot-change">Saving ${label[pending.response]} removes your captain-confirmed spot.</p>`:''}<details class="player-practice-reply-rules"><summary>How replies work</summary><p>In joins the RSVP queue. Your captain confirms spots separately. Out and Maybe remove any captain confirmation. Your captain can see your note.</p></details><p role="status">${html(notice)}</p><div class="player-practice-review-actions"><button type="button" data-save ${busy||conflict?'disabled':''}>${busy?'Working...':attempted?'Retry same RSVP':'Save RSVP'}</button><div>${attempted?`<button type="button" class="secondary" data-check ${busy?'disabled':''}>Check saved reply</button>`:'<button type="button" class="secondary" data-edit>Edit reply</button>'}<button type="button" class="secondary" data-close ${busy?'disabled':''}>Close RSVP</button></div></div>`
 else {
  const focusNote=p?extractCaptainPracticeFocus(p.focus):''
  dialog.innerHTML=`<header class="player-practice-header">
   <h1 tabindex="-1">Team practices</h1>
   <button type="button" class="secondary" data-close aria-label="${html(backLabel)}" ${busy?'disabled':''}>Back</button>
   <p>${html([scope.teamName,teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</p>
  </header>
  <p role="status" class="${notice.startsWith('Your RSVP is saved. ')?'player-practice-saved-feedback':''}">${html(notice)}</p>
  ${p?`${!invite&&!initialEventId?'<button type="button" class="secondary" data-list>Back to practices</button>':''}
   ${!p.mine.live?.finished&&p.seriesDate&&privateTeamRoomId(scope.leagueName)?'<button type="button" data-series>RSVP to series</button>':''}
   ${practiceBrief(p,false,playerPracticeChangeReviewHtml(comparison,p)+practiceReplyPanel(p,note,busy))}
   ${!p.mine.live?.finished&&['proposed','confirmed'].includes(p.status)?`<button type="button" class="secondary player-practice-travel-link" data-practice-travel ${busy?'disabled':''}><span aria-hidden="true">${websiteUi.icons.calendar}</span><span>Directions & calendar</span><span class="player-practice-link-arrow" aria-hidden="true">›</span></button>`:''}
   ${!p.mine.live?.finished&&privateTeamRoomId(scope.leagueName)?`<button type="button" class="secondary player-practice-quiet-action" data-practice-ack ${busy?'disabled':''}>Schedule confirmations</button>`:''}
   ${focusNote?`<section class="player-practice-focus"><h3>Practice focus</h3><p class="training-note">${html(focusNote)}</p></section>`:''}`
   :data&&!listNeedsRefresh?`<div class="match-filters" role="group" aria-label="Practice dates">${(['upcoming','earlier','cancelled'] as const).map(v=>`<button type="button" class="secondary" data-section="${v}" aria-pressed="${section===v}">${v==='upcoming'?'Upcoming':v==='earlier'?'Earlier':'Cancelled'}</button>`).join('')}</div>${history?weeklyReportShell:''}${history?.markup||''}${history?.count?teamPracticeMedal(owner,history.count):''}${practiceList(items,section,data.more)}`:''}
  ${!p&&selected&&note?'<label>Your note draft<textarea aria-label="Your note draft" data-note readonly>'+html(note)+'</textarea></label>':''}
  <button type="button" class="secondary" data-refresh ${busy?'disabled':''}>Refresh practices</button>`
 }
 if(pending){const feedback=dialog.querySelector<HTMLElement>('[role="status"]');if(feedback)dialog.querySelector('h1')?.after(feedback)}
 dialog.querySelector<HTMLButtonElement>('[data-practice-ack]')?.addEventListener('click',click=>{if(!p||busy||!active()||acknowledgement?.isOpen())return;acknowledgement=openScheduleAcknowledgement(client,owner,'practice',p.id,active,operationsSend,click.currentTarget as HTMLButtonElement,undefined,{returnLabel:p.status==='proposed'||p.status==='confirmed'?'Back to RSVP':'Back to practice'})})
 dialog.querySelector('[data-series]')?.addEventListener('click',()=>{
  if(!p||busy||!active()||series?.isOpen())return
  if(noteChanged()){notice='Save your note with a reply or clear the change before opening the series.';render();focus();return}
  series=openPlayerSeries(client,owner,scope,p,active,()=>{replyAttempted=true;listNeedsRefresh=true;void load(p.id)})
 })
 dialog.querySelector('[data-practice-travel]')?.addEventListener('click',()=>{
  if(!p||busy||pending||!active())return
  const dirty=noteChanged(),original=p
  travel=openPlayerPracticeTravel(client,owner,scope,p,active,()=>dialog.querySelector<HTMLElement>('[data-practice-travel]')||dialog.querySelector('h1'),result=>{
   travel=null;if(!active())return
   if(result.kind==='checked'){
    const latest=result.practice
    comparison=nextPracticeComparison(comparison,original,latest)
    data={practices:(data?.practices||[]).map(row=>row.id===latest.id?latest:row),more:data?.more||false}
    if(!dirty){
     note=latest.mine.note
     if(!sameSavedPracticeReply(original,latest))notice='Your saved reply or spot changed. Review its current status.'
    }
    else notice=!sameSavedPracticeReply(original,latest)?'Your saved reply or spot changed. Your draft note is kept; review both before saving.':comparison?'Practice details refreshed. Your unsaved note is kept.':'Your draft note is kept.'
   }
   else if(result.kind==='unavailable'){
    listNeedsRefresh=true;data=null;comparison=null;note=dirty?note:''
    notice='Practice details could not be confirmed. Refresh before replying.'+(dirty?' Your note draft is kept.':'')
   }
   render()
  })
 })
 stopClock();stopClock=bindPracticeClock(dialog)
 const launch=(cardId:string,onClose:()=>void)=>{recapDrill=openLevelUp(client,owner,active,'catalog',{cardId,identitySlug:'',onClose})}
 if(history)bindWeeklyReport(dialog,items,!!data?.more,client,owner,active,launch)
 else bindRecapFocus(dialog,client,owner,active,launch)
 dialog.querySelector('[data-live-refresh]')?.addEventListener('click',()=>{if(!busy&&p)void load(p.id,noteChanged()).then(()=>dialog.querySelector('.round-live')?.scrollIntoView({block:'center'}))})
 dialog.querySelector('[data-refresh-keep-note]')?.addEventListener('click',()=>{if(busy||pending||!active()||leaving!=='refresh')return;leaving=null;void load(selected,true)})
 dialog.querySelector('[data-close]')?.addEventListener('click',close);dialog.querySelector('[data-keep]')?.addEventListener('click',keepReply);dialog.querySelector('[data-discard]')?.addEventListener('click',discardReply);dialog.querySelector('[data-edit]')?.addEventListener('click',()=>{pending=null;notice='';render();focus()});dialog.querySelector('[data-save]')?.addEventListener('click',()=>{void send(false)});dialog.querySelector('[data-check]')?.addEventListener('click',()=>{void send(true)});dialog.querySelector('[data-refresh]')?.addEventListener('click',()=>leave('refresh'));dialog.querySelector('[data-list]')?.addEventListener('click',()=>leave('list'));dialog.querySelector<HTMLTextAreaElement>('[data-note]')?.addEventListener('input',e=>{note=(e.target as HTMLTextAreaElement).value;const draft=dialog.querySelector<HTMLElement>('[data-note-draft]');if(draft)draft.hidden=!noteChanged()});dialog.querySelectorAll<HTMLButtonElement>('[data-section]').forEach(b=>{b.onclick=()=>{section=b.dataset.section as typeof section;render();focus()}});dialog.querySelectorAll<HTMLButtonElement>('[data-practice]').forEach(b=>{b.onclick=()=>{selected=b.dataset.practice||'';comparison=null;note=data?.practices.find(p=>p.id===selected)?.mine.note||'';notice='';render();focus()}});dialog.querySelectorAll<HTMLButtonElement>('[data-response]').forEach(b=>{b.onclick=()=>{if(!p)return;try{pending=freezePlayerPracticeReply(p,b.dataset.response as PlayerPracticeReply['response'],note);attempted=false;conflict=false;notice='';render();focus()}catch{notice='Check your reply, then refresh this practice.';render();focus()}}})
 }
 const resumeLive=()=>{
  if(!document.hidden&&active()&&!busy&&!pending&&!leaving&&!noteChanged()&&!series?.isOpen()&&!travel?.isOpen()&&data?.practices.some(x=>x.id===selected&&x.mine.court))void load(selected)
 }
 document.addEventListener('visibilitychange',resumeLive)
 dialog.oncancel=e=>{e.preventDefault();close()};document.body.append(dialog);dialog.showModal();void load();return {dispose,back:close,isOpen:()=>!disposed}
}
