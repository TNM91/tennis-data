import {Capacitor} from '@capacitor/core'
import {firstPartyBuild} from './build-scope'
import {privateTeamRoomId,teamLeagueLabel} from '../../lib/private-team-contract'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Browser} from './native-browser'
import {practiceCalendarPreview} from '../../lib/native-practice-calendar'
import {Share} from '@capacitor/share'
import {shareInvitation} from './team-contacts'
import {Clipboard} from '@capacitor/clipboard'
import type {TeamScope} from './team-room-data'
import type {NativePractice} from './captain-practices-data'
import {readPracticeShare,reviewedPracticeShare,sendPracticeAnnouncement,practiceShareOwner,PracticeShareError,type PracticeShare,type PracticeAnnouncement} from './practice-sharing-data'
import {freezePracticeAnnouncement,type PracticeAnnouncementKind} from '../../lib/native-practice-share-contract'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {html} from './html'
import websiteUi from '../generated/website-ui.json'
import {matchingPracticeUpdateNote,type PracticeUpdateSeed} from './practice-change-review'
import {practiceCourtDisplayLocation} from './practice-court'

const shareHeading=(title:string,calendar=false)=>`<div class="practice-share-heading"><span aria-hidden="true">${calendar?websiteUi.icons.calendar:websiteUi.icons.inbox}</span><h1 tabindex="-1">${html(title)}</h1></div>`

function practiceShareSummary(practice:NativePractice,endTime=practice.endTime){
 const status={cancelled:'Cancelled',completed:'Completed',confirmed:'Scheduled',proposed:'Proposed'}[practice.status]
 return `<section class="practice-share-summary" data-practice-state="${practice.status}"><p class="stat-eyebrow">${status}</p><h2>${html(practice.title)}</h2><dl>
  <div><dt>When</dt><dd><time datetime="${html(practice.date)}">${html(formatCaptainPracticeDate(practice.date))} · ${html(practice.date.slice(0,4))}</time><br>${html(formatCaptainPracticeTimeRange(practice.time,endTime)||'Time not set')}</dd></div>
  <div><dt>Where</dt><dd>${html(practiceCourtDisplayLocation(practice.facility)||'Location not set')}</dd></div>
 </dl></section>`
}
type PracticeShareActions={onOpenPractice?:(p:NativePractice)=>void;onPosted?:(id:string,announcement:PracticeAnnouncement)=>void;initialUpdate?:PracticeUpdateSeed}
export function openPracticeSharing(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,current:()=>boolean,onChanged:(p:NativePractice)=>void,onChatPosted?:(id:string)=>void,initialAnnouncement?:PracticeAnnouncementKind,actions:PracticeShareActions={}){
 const privateChat=Boolean(privateTeamRoomId(scope.leagueName))
 const chatDestination=scope.chatRoomId?'this chat':'team chat'
 const dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null;dialog.className='captain-lineup-dialog training-dialog practice-share-dialog';dialog.style.overflowWrap='anywhere';dialog.setAttribute('aria-label','Share practice')
 let disposed=false,busy=false,share:PracticeShare|null=null,kind:PracticeAnnouncementKind=p.status==='cancelled'?'cancelled':'invitation',note='',pending:PracticeAnnouncement|null=null,posted:PracticeAnnouncement|null=null,attempted=false,conflict=false,leaving=false,notice='',calendar=false
 const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus(),dispose=()=>{disposed=true;share=null;pending=null;posted=null;note='';dialog.remove();if(current()){if(previous?.isConnected)previous.focus({preventScroll:true});else document.querySelector('dialog[aria-label="Captain practices"]')?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})}},close=()=>{if(busy)return;if(pending||note.trim()){leaving=true;render();focus()}else dispose()}
 const update=(fresh:PracticeShare)=>{share=fresh;kind=fresh.practice.status==='cancelled'?'cancelled':initialAnnouncement==='update'?'update':'invitation';note='';onChanged(fresh.practice)}
 const preparePost=()=>{if(!share)return;pending=freezePracticeAnnouncement(share,scope,kind,note,crypto.randomUUID(),privateChat);attempted=false;conflict=false;notice=''}
 const load=async(reviewKind?:PracticeAnnouncementKind)=>{
  if(busy||!active())return
  busy=true;share=null;notice='Checking this practice and RSVP link...';render()
  try{
   const fresh=await readPracticeShare(client,owner,active,scope,p.id)
   if(!active())return
   update(fresh);notice=''
   if(reviewKind){
    if((fresh.practice.status==='cancelled')!==(reviewKind==='cancelled')){
     notice='The practice status changed. Check its details before sharing.'
     return
    }
    kind=reviewKind
    if(reviewKind==='update'&&actions.initialUpdate){
     const suggested=matchingPracticeUpdateNote(actions.initialUpdate,fresh.practice)
     if(suggested===null){notice='The practice changed again. Review the current details before preparing an update.';return}
     note=suggested
    }
    preparePost()
   }
  }catch{if(active())notice='Practice sharing is unavailable. Check your team access and connection, then refresh.'}
  finally{if(active()){busy=false;render();focus()}}
 }
 const linkAction=async(copy:boolean)=>{if(!share||busy||!active())return;const reviewed=share;busy=true;notice='Checking the latest practice before sharing...';render();try{const result=await reviewedPracticeShare(reviewed,()=>readPracticeShare(client,owner,active,scope,p.id),active,async value=>{await practiceShareOwner(client,owner,active);if(copy)await Clipboard.write({string:'https://www.tenaceiq.com'+value.rsvpPath});else {
   const link={title:value.practice.title,url:'https://www.tenaceiq.com'+value.rsvpPath,dialogTitle:'Share practice RSVP'}
   if(value.practice.status==='cancelled'||value.practice.status==='completed'){
    await Share.share({...link,text:value.practice.status==='cancelled'?'This practice is cancelled.':'Review this completed practice.'})
   }else await shareInvitation('practice',{...link,text:'Mark In, Out or Maybe for practice.'})
  }});if(active()){if(!result.done)update(result.share);notice=result.done?(copy?'RSVP link copied.':'Share sheet closed.'):'The practice changed. Review its current details before sharing again.'}}catch{if(active())notice='The link was not confirmed or sharing did not finish. Refresh before trying again.'}finally{if(active()){busy=false;render();focus()}}}
 const calendarAction=async(google:boolean)=>{if(!share||busy||!active())return;const reviewed=share;busy=true;notice='Checking the latest practice before opening your calendar...';render();try{const result=await reviewedPracticeShare(reviewed,()=>readPracticeShare(client,owner,active,scope,p.id),active,async value=>{const preview=practiceCalendarPreview(value,scope.teamName);if(!preview)throw Error('Calendar unavailable');await practiceShareOwner(client,owner,active);await Browser.open({url:google?preview.googleUrl:preview.icsUrl})});if(active()){if(!result.done)update(result.share);notice=result.done?'Calendar opened. Finish adding the event there; no calendar save has been confirmed.':'The practice changed. Review its current details before opening your calendar again.'}}catch{if(active())notice='Calendar access did not finish. Refresh the practice before trying again.'}finally{if(active()){busy=false;render();focus()}}}
 const send=async(lookup:boolean)=>{if(!pending||busy||!active()||conflict&&!lookup)return;const a=pending;busy=true;attempted=true;notice=lookup?'Checking this announcement…':`Posting to ${chatDestination}…`;render();try{await sendPracticeAnnouncement(client,owner,active,scope,a,lookup);if(active()){posted=a;pending=null;note='';notice='';actions.onPosted?.(a.clientMessageId,a)}}catch(e){if(active()){conflict=conflict||e instanceof PracticeShareError&&e.conflict;notice=conflict?'The practice, announcement or team access changed. Check the saved announcement or close and refresh.':'Announcement not confirmed. Check the saved announcement before retrying the same post.'}}finally{if(active()){busy=false;render();focus()}}}
 const announcementPreview=(announcement:PracticeAnnouncement)=>{
  const body=privateChat?announcement.body.slice(0,announcement.body.lastIndexOf('\n')):announcement.body
  const [title,...lines]=body.split('\n')
  return `<strong class="practice-share-message-title">${html(title)}</strong>${lines.length?'\n'+html(lines.join('\n')):''}`
 }
 const destination=(saved=false)=>`<div class="practice-share-destination"><p class="stat-eyebrow">${saved?'Posted to':'Destination'}</p><p><strong>${scope.chatRoomId?'This chat':'Team chat'}</strong> · ${html(scope.teamName)}</p><p class="practice-share-context">${html([teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</p></div>`
 const preview=(announcement:PracticeAnnouncement,saved=false)=>`<section class="practice-share-preview" aria-label="Announcement preview"><p class="stat-eyebrow">${saved?'Posted message':'Message preview'}</p><p class="training-note">${announcementPreview(announcement)}</p></section>`
 const render=()=>{if(!active())return;const practice=share?.practice,closed=practice?.status==='cancelled',calendarPreview=share?practiceCalendarPreview(share,scope.teamName):null
 if(leaving)dialog.innerHTML=`${shareHeading('Leave this announcement?')}<p>${attempted?'The announcement may already be posted. Check the team conversation before posting again.':'Your unsaved announcement will be discarded.'} Pending announcements stay only while this screen is open.</p><button type="button" data-keep>Keep announcement</button><button type="button" class="secondary" data-discard>Discard and close</button>`
 else if(calendar)dialog.innerHTML=`${shareHeading('Review practice calendar',true)}<div class="practice-calendar-review">
  ${practice?`<p class="practice-share-context">${html([scope.teamName,teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</p>${practiceShareSummary(practice,calendarPreview?.endTime||practice.endTime)}`:''}
  ${calendarPreview?`${calendarPreview.estimatedEnd?`<p class="practice-calendar-estimate"><strong>Estimated end · ${html(formatCaptainPracticeTimeRange('',calendarPreview.endTime))}</strong><span>No end time was saved. The calendar uses up to 90 minutes, ending by 11:59 PM.</span></p>`:''}
   <p class="practice-calendar-note">One occurrence only. Check your calendar’s time zone before saving. Later changes won’t sync automatically. Your RSVP stays unchanged.</p>
   <h2>Choose your calendar</h2><div class="practice-share-links" role="group" aria-label="Choose your calendar">
    <button type="button" class="secondary" data-calendar-file ${busy?'disabled':''}>${Capacitor.getPlatform()==='android'?'Calendar file (.ics)':'Apple Calendar'}</button>
    <button type="button" class="secondary" data-calendar-google ${busy?'disabled':''}>Google Calendar</button>
   </div><p class="practice-calendar-note">Finish adding the event in your calendar.</p>
   <details class="practice-calendar-help"><summary>What gets added?</summary><p>Your team, date, time, court and practice focus. Google Calendar receives those details; the calendar file opens from your private practice link. Roster and RSVP replies aren’t included.</p></details>`
   :`<p class="practice-calendar-note">${practice&&['cancelled','completed'].includes(practice.status)?'This practice is '+practice.status+'. Calendar additions are unavailable.':'A valid practice date and time are required. Return to sharing and refresh the practice to check its current details.'}</p>`}
  </div><p role="status">${html(notice)}</p><button type="button" class="secondary" data-calendar-back ${busy?'disabled':''}>Back to sharing</button>`
 else if(posted)dialog.innerHTML=`${shareHeading('Announcement posted')}${destination(true)}<p role="status">${html(notice)}</p><div class="practice-share-posted-actions">${onChatPosted?'<button type="button" data-open-chat>Open team chat</button>':'<button type="button" data-close>Back to practice</button>'}<div>${actions.onOpenPractice?'<button type="button" class="secondary" data-open-practice>View sign-ups</button>':''}<button type="button" class="secondary" data-sharing>Back to sharing</button></div></div>${privateChat?'':'<p>Teammates may receive enabled team alerts. Muted teammates stay muted.</p>'}${preview(posted,true)}`
 else if(pending)dialog.innerHTML=`${shareHeading('Review practice announcement')}${destination()}${preview(pending)}${privateChat?(closed?'<p>Teammates can open the cancellation in the app.</p>':'<p>Teammates on the sign-up list can open this card and RSVP in the app.</p>'):`<p>This posts a captain announcement to your team conversation. Teammates may receive their enabled alerts; muted teammates stay muted. The RSVP link lets anyone holding it view the practice roster${closed?'; replies are closed': ' and submit a reply'}. We'll check the current practice before posting. Announce later changes separately.</p>`}<p role="status">${html(notice)}</p><button type="button" data-post ${busy||conflict?'disabled':''}>${busy?'Working...':attempted?'Retry same announcement':'Post to '+chatDestination}</button>${attempted?`<button type="button" class="secondary" data-check ${busy?'disabled':''}>Check saved announcement</button>`:'<button type="button" class="secondary" data-edit>Keep editing</button>'}<button type="button" class="secondary" data-close ${busy?'disabled':''}>Close announcement</button>`
 else dialog.innerHTML=`${shareHeading('Share practice')}<p class="practice-share-context">${html(scope.teamName)} · ${html(teamLeagueLabel(scope))} · ${html(scope.flight)}</p>${practice?`${practiceShareSummary(practice)}<p class="practice-share-link-note">Anyone with this RSVP link can view the practice roster${closed?'. Replies are closed.':' and submit a reply. Share it with your team.'}</p><div class="practice-share-links"><button type="button" data-share ${busy?'disabled':''}>Share RSVP link</button><button type="button" class="secondary" data-copy ${busy?'disabled':''}>Copy RSVP link</button></div>${practice.status!=='completed'?`<button type="button" class="secondary" data-calendar ${busy?'disabled':''}>Review calendar options</button>${firstPartyBuild&&!privateChat?'':`<section class="practice-share-compose"><h2>Tell your team</h2><label>Announcement type<select data-kind aria-label="Announcement type">${practice.status==='cancelled'?'<option value="cancelled">Cancellation</option>':`<option value="invitation" ${kind==='invitation'?'selected':''}>Practice invitation</option><option value="update" ${kind==='update'?'selected':''}>Practice update</option>`}</select></label><label>Team note<textarea data-note maxlength="300" placeholder="What does your team need to know?">${html(note)}</textarea></label><button type="button" data-review ${busy?'disabled':''}>Review team announcement</button></section>`}`:'<p>This completed practice can be shared for reference.</p>'}`:''}<p role="status">${html(notice)}</p><button type="button" class="secondary" data-refresh ${busy?'disabled':''}>Refresh sharing details</button><button type="button" class="secondary" data-close ${busy?'disabled':''}>Back to practice</button>`
 // Keep feedback visible when focus returns to the title after an action.
 const status=dialog.querySelector<HTMLElement>('[role="status"]');if(status)(dialog.querySelector('.practice-share-heading')||dialog.querySelector('h1'))?.after(status)
 dialog.querySelector('[data-calendar]')?.addEventListener('click',()=>{calendar=true;notice='';render();focus()});dialog.querySelector('[data-calendar-back]')?.addEventListener('click',()=>{calendar=false;notice='';render();focus()});dialog.querySelector('[data-calendar-file]')?.addEventListener('click',()=>{void calendarAction(false)});dialog.querySelector('[data-calendar-google]')?.addEventListener('click',()=>{void calendarAction(true)});dialog.querySelector('[data-close]')?.addEventListener('click',close);dialog.querySelector('[data-keep]')?.addEventListener('click',()=>{leaving=false;render();focus()});dialog.querySelector('[data-discard]')?.addEventListener('click',dispose);dialog.querySelector('[data-sharing]')?.addEventListener('click',()=>{posted=null;attempted=false;conflict=false;void load()});dialog.querySelector('[data-refresh]')?.addEventListener('click',()=>{void load()});dialog.querySelector('[data-share]')?.addEventListener('click',()=>{void linkAction(false)});dialog.querySelector('[data-copy]')?.addEventListener('click',()=>{void linkAction(true)});dialog.querySelector<HTMLSelectElement>('[data-kind]')?.addEventListener('change',e=>{kind=(e.target as HTMLSelectElement).value as PracticeAnnouncementKind});dialog.querySelector<HTMLTextAreaElement>('[data-note]')?.addEventListener('input',e=>{note=(e.target as HTMLTextAreaElement).value});dialog.querySelector('[data-review]')?.addEventListener('click',()=>{if(!share||busy)return;try{preparePost();render();focus()}catch{notice='Check the practice and team note, then refresh before announcing.';render();focus()}});dialog.querySelector('[data-edit]')?.addEventListener('click',()=>{pending=null;notice='';render();focus()});dialog.querySelector('[data-post]')?.addEventListener('click',()=>{void send(false)});dialog.querySelector('[data-check]')?.addEventListener('click',()=>{void send(true)})
 dialog.querySelector('[data-open-practice]')?.addEventListener('click',()=>{
  const practice=share?.practice
  if(!practice||!active()||!actions.onOpenPractice)return
  dispose()
  actions.onOpenPractice(practice)
 })
 dialog.querySelector('[data-open-chat]')?.addEventListener('click',()=>{
  if(!posted||!active()||!onChatPosted)return
  const id=posted.clientMessageId
  dispose()
  onChatPosted(id)
 })
 }
 dialog.oncancel=e=>{e.preventDefault();close()};document.body.append(dialog);dialog.showModal();void load(initialAnnouncement);return {dispose,back:close,isOpen:()=>!disposed}
}
