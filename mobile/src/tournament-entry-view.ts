import {openScheduleAcknowledgement} from './schedule-acknowledgement-view'
import {operationsSend} from './native-operations-transport'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Clipboard} from '@capacitor/clipboard'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {tournamentEntryCanSend,tournamentEntryAction,type TournamentEntrySnapshot,type TournamentEntryDraft,type TournamentEntryReceipt} from '../../lib/native-tournament-entry-contract'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {formatTournamentEventDate} from '../../lib/tournament-event-presentation'
import {tournamentEntryRequest} from './tournament-entry-data'
import {loadTournaments} from './tournaments-data'
import {tournamentMyEvent} from './tournament-my-event'
import {assignmentUpdate} from './tournament-live'
import {readTournamentPlayerConfirmation} from './tournament-player-confirmation'
import {matchesTournamentPlayerSchedule,tournamentPlayerScheduleState} from '../../lib/tournament-player-schedule'
import {openCalendar} from './calendar-view'
import {Browser} from './native-browser'
import {html} from './match-details'
import {firstPartyBuild} from './build-scope'
import {competitionReceiptIconHtml} from './competition-feedback'
const label=(e:TournamentEntryReceipt)=>e.deskStatus==='waitlisted'?'Waitlisted':e.deskStatus==='withdrawn'?'Withdrawn':e.status==='pending'?'Awaiting organizer approval':e.status==='declined'?'Not approved':e.inDraw?'Approved · in the draw':'Approved · awaiting draw placement'
const levels=(name:string,value:number|null,disabled:boolean)=>'<select name="'+name+'" aria-label="'+(name==='rating'?'Your self-rated level':'Partner self-rated level')+'" required '+(disabled?'disabled':'')+'><option value="">Choose a level</option>'+Array.from({length:13},(_,i)=>1+i*.5).map(n=>'<option value="'+n+'" '+(value===n?'selected':'')+'>'+n.toFixed(1)+'</option>').join('')+'</select>'
function receiptHtml(e:TournamentEntryReceipt){return '<section class="entry-receipts" aria-label="Your entry"><article data-entry-state="'+(e.deskStatus==='waitlisted'||e.deskStatus==='withdrawn'?e.deskStatus:e.status)+'">'+competitionReceiptIconHtml('tournament')+'<small>Saved entry</small><strong>'+html(e.name)+'</strong><span class="entry-state">'+html(label(e))+'</span>'+(e.note?'<p>Organizer: '+html(e.note)+'</p>':'')+(e.deskAdjusted?'<p>Entry updated by the organizer. Check the current partner and organizer note.</p>':'')+(e.legacy?'<p>Contact the organizer to change this existing entry.</p>':'')+'</article></section>'}
export function tournamentEntryHtml(s:TournamentEntrySnapshot,d:TournamentEntryDraft,busy:boolean,organizer=false,selected=''){
 const c=s.context
 const deadline=isValidCalendarDate(c.deadline)?`<p class="entry-note tournament-entry-deadline">Entry deadline <time datetime="${html(c.deadline)}">${html(formatTournamentEventDate(c.deadline))}</time>${c.zone?` · ${html(c.zone)}`:''}</p>`:''
 if(organizer){const e=s.queue.find(x=>x.id===selected)
  return deadline+'<h3 tabindex="-1">App entry requests</h3><p>Review self-reported player details before adding anyone to the draw.</p>'+(e?'<article class="entry-receipts"><strong>'+html(e.name)+'</strong><p>'+html(e.one)+' · self-rated '+e.rating?.toFixed(1)+(e.two?'<br>'+html(e.two)+' · self-rated '+e.partnerRating?.toFixed(1):'')+'</p><form data-tournament-decision><label for="tournament-decision-note">Note to player</label><textarea id="tournament-decision-note" name="note" maxlength="600" required '+(busy?'disabled':'')+'></textarea><label class="entry-check"><input type="checkbox" name="confirmed" '+(busy||!c.canApprove?'disabled':'')+'><span>I checked '+(c.paired?'both players’':'this player’s')+' eligibility and can add '+'them'+' to this draw.</span></label><p>No payment is collected here. Arrange any entry fee with the organizer.</p><div class="decision-actions"><button type="submit" name="decision" value="approve" '+(busy||!c.canApprove?'disabled':'')+'>Approve and add to draw</button><button type="submit" class="secondary" name="decision" value="decline" '+(busy?'disabled':'')+'>Decline request</button><button type="button" class="secondary" data-request-list '+(busy?'disabled':'')+'>← Requests</button></div></form></article>':
   '<ul class="decision-list">'+s.queue.map(e=>'<li><button type="button" class="secondary" data-request="'+html(e.id)+'">'+html(e.name)+'<span>Review request →</span></button></li>').join('')+'</ul>'+(s.queue.length?'':'<p>No pending app entry requests.</p>')+(s.more?'<p>Showing the first 50 requests. Review these, then refresh for more.</p>':''))+(c.locked?'<p class="entry-note">This division’s field is locked. You can still decline a pending request.</p>':'')
 }
 if(s.receipt)return (s.receipt.status==='approved'&&s.receipt.inDraw?'':deadline)+receiptHtml(s.receipt)
 if(c.mode==='director'){
  const email=c.director.trim()
  return deadline+`<section class="tournament-entry-checklist" aria-labelledby="tournament-director-title">
   <h3 id="tournament-director-title">Enter through the tournament director</h3>
   ${email?`<p class="tournament-director-address">${html(email)}</p><button type="button" class="secondary" data-copy-tournament-director${busy?' disabled':''}>Copy director email</button>`:'<p>Ask the event desk how to enter this division.</p>'}
  </section>`
 }
 if(c.mode!=='native')return deadline+'<p class="entry-note">'+(c.mode==='unsupported'?'Contact the organizer to enter this draw format.':'Entry requests are closed for this division.')+'</p>'
 return `<section class="tournament-entry-checklist" aria-labelledby="tournament-entry-checklist-title">
  <h3 id="tournament-entry-checklist-title">Before you enter</h3>
  ${deadline}
  <p>${c.paired?'Have both self-rated levels, your partner’s name and their permission to enter.':'Have your self-rated level ready.'}</p>
  <p>The organizer reviews your request and handles any fees. You’ll need approval to join the draw.</p>
 </section>`+'<form data-tournament-entry><fieldset class="entry-fields"><legend>Your player details</legend><label for="tournament-entry-one">Your player name</label><input id="tournament-entry-one" name="one" maxlength="90" required value="'+html(d.one)+'" '+(c.playerLocked?'readonly':'')+' '+(busy?'disabled':'')+'><p class="rating-context">'+(c.playerLocked?'Using your linked player name.':'Use the name you play under. This request does not link a player profile.')+'</p><label>Your self-rated level'+levels('rating',d.rating,busy)+'</label></fieldset>'+
 (c.paired?'<fieldset class="entry-fields"><legend>Your doubles partner</legend><label for="tournament-entry-two">Partner name</label><input id="tournament-entry-two" name="two" maxlength="90" required value="'+html(d.two)+'" '+(busy?'disabled':'')+'><label>Partner self-rated level'+levels('partnerRating',d.partnerRating,busy)+'</label></fieldset>':'')+
 '<fieldset class="entry-fields entry-confirmations"><legend>Before you send</legend><label class="entry-check"><input type="checkbox" name="attested" '+(d.attested?'checked':'')+' '+(busy?'disabled':'')+'><span>I meet this division’s requirements and my details are accurate.</span></label>'+
 (c.paired?'<label class="entry-check"><input type="checkbox" name="partnerAttested" '+(d.partnerAttested?'checked':'')+' '+(busy?'disabled':'')+'><span>My partner agrees to enter. Their details are accurate and they meet this division’s requirements.</span></label>':'')+
 '</fieldset><button type="submit" data-entry-send '+(busy||!tournamentEntryCanSend(c,d)?'disabled':'')+'>Request entry</button></form>'
}
type TournamentEntryOptions={allowCalendar?:boolean;backLabel?:string;existingEntry?:boolean;receiptId?:string;organizerOnly?:boolean;matchId?:string}
export function openTournamentEntry(client:SupabaseClient,owner:string,current:()=>boolean,parent:string,division:string,onClose:(changed:boolean)=>void,send?:ScenarioSend,trigger?:HTMLElement,{allowCalendar=true,backLabel='← Division',existingEntry=false,receiptId,organizerOnly=false,matchId}:TournamentEntryOptions={}){
 const previous=trigger||(document.activeElement instanceof HTMLElement?document.activeElement:null),dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog league-entry-dialog tournament-entry-dialog';dialog.setAttribute('aria-label','Tournament entry')
 let disposed=false,version=0,busy=false,uncertain=false,organizer=organizerOnly,selected='',snapshot:TournamentEntrySnapshot|null=null,notice='',revision='',draft:TournamentEntryDraft={one:'',two:'',rating:null,partnerRating:null,attested:false,partnerAttested:false}
 let acknowledgement:ReturnType<typeof openScheduleAcknowledgement>|null=null
 let calendar:ReturnType<typeof openCalendar>|null=null
 let needsScheduleRefresh=false
 let stopWatch=()=>{}
 const active=()=>!disposed&&current(),dispose=()=>{if(disposed)return;disposed=true;stopWatch();version++;acknowledgement?.dispose();acknowledgement=null;calendar?.dispose();calendar=null;snapshot=null;document.removeEventListener('visibilitychange',hidden);dialog.remove();onClose(needsScheduleRefresh);if(current()&&previous?.isConnected)previous.focus({preventScroll:true})},hidden=()=>{if(document.visibilityState==='hidden')dispose()},focus=()=>dialog.querySelector<HTMLElement>('[data-registration-notice]')?.focus({preventScroll:true})
 const approvedEntry=()=>!organizer&&snapshot?.receipt?.status==='approved'&&snapshot.receipt.inDraw?snapshot.receipt:null
 const render=()=>{
  if(!active())return
  const entry=approvedEntry()
  const title=matchId?'Tournament match':entry||existingEntry?'My event':receiptId?'Your entry':organizer?'Review entries':'Tournament entry'
  const context=snapshot?.context
  const eventName=context?.eventName!==context?.name?context?.eventName:''
  dialog.setAttribute('aria-label',title==='Review entries'?'Tournament entry':title)
  dialog.innerHTML=`<header class="competition-header">
   <button type="button" class="secondary" data-entry-back>${organizer&&!organizerOnly?'← Your entry':html(backLabel)}</button>
   <button type="button" class="secondary" data-entry-refresh ${busy?'disabled':''} aria-label="${entry?'Refresh entry and match details':'Refresh entry status'}">Refresh</button>
  </header>
  <div class="competition-hero entry-hero${entry?' tournament-pass-hero':''}">
   <small>${html(eventName||(entry?'Tournament entry':'Tournament registration'))}</small><h2 tabindex="-1">${title}</h2>
   ${snapshot?`<p>${html(snapshot.context.name)}${entry?` <span aria-hidden="true">·</span> ${html(entry.name)}`:''}</p>`:''}
  </div>
  ${entry?'<div data-tournament-pass aria-busy="true"><p role="status">Checking the published draw…</p></div>':''}
  ${snapshot?`${matchId?(entry?'':'<p class="entry-note">This match is unavailable for your entry.</p>'):existingEntry&&!snapshot.receipt?'<p class="entry-note">Your approved entry is unavailable. Refresh to check your registration.</p>':tournamentEntryHtml(snapshot,draft,busy,organizer,selected)}
   ${!existingEntry&&!receiptId&&!organizer&&snapshot.context.canManage?`<button type="button" class="secondary" data-organizer-entries ${busy?'disabled':''}>Review app entries</button>`:''}`:''}
  <p role="${notice&&!busy&&(!snapshot?.receipt||uncertain)?'alert':'status'}" tabindex="-1" data-registration-notice>${html(notice)}</p>
  ${uncertain?'<p class="entry-note">Refresh entry status before trying again. A lost connection does not mean the change was not saved.</p>':''}`
  dialog.querySelector('[data-entry-back]')?.addEventListener('click',()=>{back()})
  dialog.querySelector('[data-entry-refresh]')?.addEventListener('click',()=>{void load()})
  const copyDirector=dialog.querySelector<HTMLButtonElement>('[data-copy-tournament-director]')
  const director=context?.director.trim()
  if(copyDirector&&director)copyDirector.onclick=async()=>{
   if(!active()||busy)return
   let message='Director email copied.'
   try{await Clipboard.write({string:director})}
   catch{message='Couldn’t copy the email. Select and copy the address above.'}
   if(!active()||!copyDirector.isConnected)return
   notice=message
   const status=dialog.querySelector<HTMLElement>('[data-registration-notice]')!
   status.textContent=notice
  }
  dialog.querySelector('[data-organizer-entries]')?.addEventListener('click',()=>{organizer=true;selected='';void load()})
  dialog.querySelector('[data-request-list]')?.addEventListener('click',()=>{selected='';render()})
  dialog.querySelectorAll<HTMLButtonElement>('[data-request]').forEach(b=>{b.onclick=()=>{selected=b.dataset.request||'';render();dialog.querySelector<HTMLElement>('h3')?.focus({preventScroll:true})}})
  const form=dialog.querySelector<HTMLFormElement>('[data-tournament-entry]')
  const read=()=>{if(!form)return;const f=new FormData(form);draft={one:String(f.get('one')||''),two:String(f.get('two')||''),rating:f.get('rating')?Number(f.get('rating')):null,partnerRating:f.get('partnerRating')?Number(f.get('partnerRating')):null,attested:f.get('attested')==='on',partnerAttested:f.get('partnerAttested')==='on'}}
  form?.addEventListener('input',()=>{read();const b=form.querySelector<HTMLButtonElement>('[data-entry-send]');if(b&&snapshot)b.disabled=busy||uncertain||!tournamentEntryCanSend(snapshot.context,draft)})
  form?.addEventListener('submit',e=>{e.preventDefault();read();if(snapshot&&form.reportValidity()&&tournamentEntryCanSend(snapshot.context,draft))void write({parent,division,action:'submit',data:{...draft,revision:snapshot.context.revision}})})
  dialog.querySelector<HTMLFormElement>('[data-tournament-decision]')?.addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget as HTMLFormElement,b=(e as SubmitEvent).submitter as HTMLButtonElement|null,item=snapshot?.queue.find(x=>x.id===selected);if(!snapshot||!item||!f.reportValidity()||!b)return;const values=new FormData(f),confirmed=values.get('confirmed')==='on';if(b.value==='approve'&&!confirmed){notice='Confirm eligibility before adding players to the draw.';const n=dialog.querySelector<HTMLElement>('[data-registration-notice]')!;n.textContent=notice;n.setAttribute('role','alert');focus();return}void write({parent,division,action:'decide',data:{revision:snapshot.context.revision,entryId:item.id,updatedAt:item.updatedAt,decision:b.value as 'approve'|'decline',note:String(values.get('note')||''),confirmed}})})
  if(uncertain)dialog.querySelectorAll<HTMLButtonElement>('form button[type=submit]').forEach(b=>b.disabled=true)
 }
 const loadPass=async(attempt:number,entry:TournamentEntryReceipt,host:HTMLElement)=>{
  stopWatch()
  const currentPass=()=>active()&&attempt===version&&host.isConnected
  let pass:ReturnType<typeof tournamentMyEvent>|undefined
  let checking=false,operation=0
  let timer=0,remaining=0,liveNote='',watchedId=''
  stopWatch=()=>{window.clearTimeout(timer);remaining=0}
  const controlsLive=(button:HTMLButtonElement)=>currentPass()&&!busy&&!checking&&!acknowledgement?.isOpen()&&!calendar?.isOpen()&&button.isConnected&&host.contains(button)&&!button.disabled
  const readPass=async(requested=matchId):Promise<ReturnType<typeof tournamentMyEvent>|undefined>=>{
   // A schedule can move between the draw and receipt reads. Retry that race once.
   for(let read=0;read<2;read++){
    const result=await loadTournaments(client,owner,currentPass,'',parent||division,parent?division:'',send)
    if(!result.detail)return undefined
    // A delayed round-robin match can move behind another match. Keep watching its ID.
    const normal=tournamentMyEvent(result.detail,entry.name,allowCalendar,matchId,result.checkedAt)
    const target=watchedId&&normal.matchId!==watchedId?watchedId:matchId
    const loaded=target===matchId?normal:tournamentMyEvent(result.detail,entry.name,allowCalendar,target,result.checkedAt)
    if(requested&&requested!==matchId&&loaded.matchId!==requested)return {content:'<p role="status">Your next match changed. Refresh to review the current assignment.</p>'}
    if(!loaded.playerSchedule)return loaded
    try{
     const confirmation=await readTournamentPlayerConfirmation(client,owner,currentPass,loaded.playerSchedule.resource,send??operationsSend)
     if(!matchesTournamentPlayerSchedule(loaded.playerSchedule,confirmation)){
      if(read===0)continue
      return tournamentMyEvent(result.detail,entry.name,allowCalendar,target,result.checkedAt,'unavailable')
     }
     return tournamentMyEvent(result.detail,entry.name,allowCalendar,target,result.checkedAt,tournamentPlayerScheduleState(loaded.playerSchedule,confirmation),confirmation.changes)
    }catch{
     // A missing receipt can degrade gracefully; a changed account cannot.
     await scenarioOwner(client,owner,currentPass)
     return tournamentMyEvent(result.detail,entry.name,allowCalendar,target,result.checkedAt,'unavailable')
    }
   }
  }
  const status=(message:string)=>{const target=host.querySelector<HTMLElement>('[data-event-action-status]');if(target)target.textContent=message}
  const showWatch=()=>{
   const control=host.querySelector<HTMLButtonElement>('[data-watch-match]')
   const note=host.querySelector<HTMLElement>('[data-watch-note]')
   if(control){
    control.setAttribute('aria-pressed',String(remaining>0))
    control.textContent=remaining?'Stop live updates':'Watch match'
   }
   if(note)note.textContent=liveNote
   const cadence=host.querySelector('.event-watch span')
   if(cadence)cadence.textContent=remaining
    ?remaining+(remaining===1?' check left':' checks left')+' · Every minute'
    :'5 checks, one per minute while open'
  }
  // Bounded foreground watch. Skip any tick that would compete with a player action.
  const scheduleWatch=()=>{
   window.clearTimeout(timer)
   if(!currentPass()||!remaining)return
   timer=window.setTimeout(async()=>{
    if(!currentPass()||!remaining||document.hidden)return
    if(busy||checking||calendar?.isOpen()||acknowledgement?.isOpen()){scheduleWatch();return}
    const previous=pass?.live
    if(!previous){stopWatch();return}
    const fresh=await refreshSelected(previous.match,'',true)
    if(!currentPass()||!remaining)return
    remaining--
    if(!fresh?.live){
     stopWatch()
     if(fresh){needsScheduleRefresh=true;status('Match status changed. Review the current details.')}
     return
    }
    const change=assignmentUpdate(previous,fresh.live)
    if(change){needsScheduleRefresh=true;liveNote=change}
    else if(!liveNote||liveNote==='Watching your match')liveNote='No changes yet'
    if(!remaining)liveNote+=' · Watch ended'
    showWatch()
    scheduleWatch()
   },60000)
  }
  const paint=()=>{
   if(!currentPass())return
   host.innerHTML=(pass?.content??(matchId
   ? '<p role="status">Couldn’t load this tournament match. Refresh to try again.</p>'
   :firstPartyBuild
   ? '<p role="status">Your entry is confirmed. Check back for the published draw and court time.</p>'
   : '<p role="status">Your draw details are unavailable. Refresh or check with the event desk.</p>'))
   if(!host.querySelector('[data-event-action-status]'))host.insertAdjacentHTML('beforeend','<p role="status" class="tournament-pass-note" data-event-action-status></p>')
   host.setAttribute('aria-busy','false')
   if(pass?.live){
    host.querySelector('.tournament-pass-ticket')?.insertAdjacentHTML('beforeend',
     '<div class="event-watch"><button type="button" class="secondary" data-watch-match></button><span>5 checks, one per minute while open</span><strong role="status" data-watch-note></strong></div>')
    const watch=host.querySelector<HTMLButtonElement>('[data-watch-match]')
    if(watch)watch.onclick=()=>{
     if(!controlsLive(watch))return
     if(remaining){stopWatch();liveNote='Live updates stopped.'}
     else{watchedId=pass?.live?.match??'';remaining=5;liveNote='Watching your match';scheduleWatch()}
     showWatch()
    }
    showWatch()
   }
   const review=host.querySelector<HTMLButtonElement>('[data-event-ack]')
   if(review)review.onclick=()=>{
    if(!controlsLive(review)||!review.dataset.eventAck)return
    acknowledgement=openScheduleAcknowledgement(client,owner,'tournament',review.dataset.eventAck,currentPass,send??operationsSend,review,undefined,{returnLabel:'Back to My Event',onClose:()=>{
     acknowledgement=null
     if(currentPass())void refreshSelected(pass?.matchId,'[data-event-ack]')
    }})
   }
   const calendarButton=host.querySelector<HTMLButtonElement>('[data-event-calendar]')
   if(calendarButton)calendarButton.onclick=async()=>{
    if(!controlsLive(calendarButton)||!pass?.matchId)return
    const previousMatch=pass.calendarMatch,fresh=await refreshSelected(pass.matchId,'[data-event-calendar]')
    if(!currentPass()||!fresh?.calendarMatch)return
    const trigger=host.querySelector<HTMLButtonElement>('[data-event-calendar]')
    if(!trigger)return
    calendar=openCalendar(client,owner,currentPass,trigger,{tournamentMatch:fresh.calendarMatch,previousTournamentMatch:previousMatch,onClose:changed=>{
     calendar=null
     if(changed&&currentPass()){needsScheduleRefresh=true;void load()}
    }})
   }
   const venueButton=host.querySelector<HTMLButtonElement>('[data-event-venue]')
   if(venueButton)venueButton.onclick=async()=>{
    if(!controlsLive(venueButton)||!pass?.matchId)return
    const fresh=await refreshSelected(pass.matchId,'[data-event-venue]')
    if(!currentPass()||!fresh)return
    if(!fresh.venueHref){status('A current venue address is not available. Check with the event desk.');return}
    checking=true
    const button=host.querySelector<HTMLButtonElement>('[data-event-venue]')
    if(button)button.disabled=true
    try{await Browser.open({url:fresh.venueHref})}
    catch{if(currentPass())status('Couldn’t open Apple Maps. Try again.')}
    finally{checking=false;if(currentPass()&&button?.isConnected)button.disabled=false}
   }
  }
  const refreshSelected=async(requested:string|undefined,focusSelector:string,automatic=false)=>{
   if(!currentPass()||checking||acknowledgement?.isOpen()||calendar?.isOpen())return undefined
   const check=++operation,scroll=dialog.scrollTop
   const restore=automatic?['data-watch-match','data-event-ack','data-event-calendar','data-event-venue']
    .find(attr=>host.querySelector('['+attr+']')===document.activeElement):undefined
   checking=true;host.setAttribute('aria-busy','true');host.querySelectorAll<HTMLButtonElement>('button').forEach(button=>button.disabled=true)
   if(!automatic)status('Checking the latest match details…')
   try{
    const receipt=await tournamentEntryRequest(client,owner,currentPass,parent,division,false,undefined,send)
    if(!currentPass()||check!==operation)return undefined
    if(receipt.receipt?.id!==entry.id||receipt.receipt.name!==entry.name||receipt.receipt.status!=='approved'||!receipt.receipt.inDraw){
     snapshot=receipt;needsScheduleRefresh=true;showEntry(attempt);return undefined
    }
    const fresh=await readPass(requested)
    if(!currentPass()||check!==operation)return undefined
    if(!fresh)throw Error('Current match details unavailable')
    pass=fresh
    if(!automatic)liveNote=''
    paint();dialog.scrollTop=scroll
    if(focusSelector||restore)host.querySelector<HTMLElement>(focusSelector||'['+restore+']')?.focus({preventScroll:true})
    return fresh
   }catch{
    if(currentPass()&&automatic){
     host.innerHTML='<p role="alert">Live updates paused. Refresh your entry to verify the latest court and start time.</p>'
    }else if(currentPass()){
     host.querySelectorAll('[data-player-schedule-confirmed],[data-player-schedule-changed],.event-shift,[data-schedule-change-comparison]').forEach(notice=>notice.remove())
     const review=host.querySelector<HTMLButtonElement>('[data-event-ack]')
     if(review){review.textContent='Check confirmation';review.classList.remove('tournament-schedule-review')}
     status('Couldn’t verify the latest match details. Refresh before trying again.')
    }
    return undefined
   }finally{
    checking=false
    if(currentPass()){host.setAttribute('aria-busy','false');host.querySelectorAll<HTMLButtonElement>('button').forEach(button=>button.disabled=false)}
   }
  }
  try{pass=await readPass()}catch{ /* Keep the entry receipt available when the draw cannot be loaded. */ }
  paint()
 }
 const showEntry=(attempt:number)=>{
  render()
  const entry=approvedEntry(),host=dialog.querySelector<HTMLElement>('[data-tournament-pass]')
  if(existingEntry&&snapshot&&!entry){needsScheduleRefresh=true;dialog.querySelector<HTMLElement>('h2')?.focus();return}
  if(!entry||!host){
   if(notice)focus()
   else dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
   return
  }
  dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
  void loadPass(attempt,entry,host)
 }
 const load=async()=>{
  if(!active()||busy)return
  stopWatch()
  const attempt=++version
  const valid=()=>active()&&attempt===version
  busy=true;snapshot=null;selected='';notice='Checking entry status…';render()
  try {
   const result=await tournamentEntryRequest(client,owner,valid,parent,division,organizer,undefined,send)
   if(!valid())return
   if(receiptId&&result.receipt?.id!==receiptId)throw Error(matchId?'This match is unavailable for your entry.':'This saved entry is unavailable. Go back and refresh your entries.')
   snapshot=result
   uncertain=false
   if(revision!==result.context.revision){
    draft={one:result.context.playerName,two:'',rating:null,partnerRating:null,attested:false,partnerAttested:false}
    revision=result.context.revision
   }
   notice=''
  } catch(error) {
   if(valid())notice=error instanceof Error?error.message:'Registration unavailable.'
  } finally {
   if(valid()){busy=false;showEntry(attempt)}
  }
 }
 const write=async(action:ReturnType<typeof tournamentEntryAction>)=>{if(!active()||busy||uncertain||!snapshot)return;const attempt=++version;busy=true;notice='Saving entry…';render();let reload=false;try{const s=await tournamentEntryRequest(client,owner,()=>active()&&attempt===version,parent,division,organizer,action,send);if(active()&&attempt===version){if(organizer){snapshot=null;reload=true}else snapshot=s;notice=organizer?'Decision saved.':s.receipt?.status==='pending'?'Request saved. The organizer will review your entry.':'Your saved entry is shown above.'}}catch(e){if(active()&&attempt===version){snapshot=null;uncertain=true;notice=e instanceof Error?e.message:'The change could not be confirmed. Refresh entry status.'}}finally{if(active()&&attempt===version){busy=false;if(reload)void load();else showEntry(attempt)}}}
 const back=()=>{
  if(acknowledgement?.isOpen())return acknowledgement.back()
  if(calendar?.isOpen()){calendar.back();return true}
  if(organizer&&!organizerOnly){version++;busy=false;organizer=false;selected='';void load()}
  else dispose()
  return true
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.addEventListener('visibilitychange',hidden);document.body.append(dialog);dialog.showModal();void load()
 return {dispose,isOpen:()=>!disposed,back}
}
