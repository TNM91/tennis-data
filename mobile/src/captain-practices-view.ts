import {openPracticeSeason} from './practice-season-view'
import {openPracticeCourts} from './practice-courts-view'
import {openPracticeSeries} from './practice-series-view'
import {openAttendance} from './practice-attendance-view'
import {openScheduleAcknowledgement} from './schedule-acknowledgement-view'
import {operationsSend} from './native-operations-transport'
import {privateTeamRoomId,teamLeagueLabel} from '../../lib/private-team-contract'
import {firstPartyBuild} from './build-scope'
import {openPracticeReminder} from './practice-reminder-view'
import type {PracticeAnnouncementKind} from '../../lib/native-practice-share-contract'
import {openPracticeRepeat} from './practice-repeat-view'
import {openPracticeSharing} from './practice-sharing-view'
import {openPracticeCancellation} from './practice-cancel-view'
import {openPracticeCreate} from './practice-create-view'
import {openPracticeEditor} from './practice-editor-view'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Browser} from './native-browser'
import type {TeamScope} from './team-room-data'
import {loadPractices,practiceChange,practiceChangeMatches,savePracticeChange,PracticeChangeError,type PracticeSnapshot,type PracticeChange,type NativePractice} from './captain-practices-data'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange,extractCaptainPracticeFocus} from '../../lib/captain-practice-invite'
import {html} from './match-details'
import {practiceCourtDisplayLocation} from './practice-court'
import websiteUi from '../generated/website-ui.json'
import {matchingPracticeUpdateNote,practiceUpdateFollowupHtml,type PracticeUpdateSeed} from './practice-change-review'
const labels={in:'In',out:'Out',maybe:'Maybe',unanswered:'No reply',waitlist:'Waitlist'}
type PracticeDateView='upcoming'|'earlier'|'cancelled'
const emptyPractices:Record<PracticeDateView,{title:string;detail:string}>={
 upcoming:{title:'No upcoming practices',detail:'Choose a time and court, then share your sign-up list in chat.'},
 earlier:{title:'No earlier practices',detail:'Past and completed sessions will appear here.'},
 cancelled:{title:'No cancelled practices',detail:'Cancelled sessions stay here for your team to check.'},
}
const practiceStatus={proposed:'Proposed',confirmed:'Scheduled',cancelled:'Cancelled',completed:'Completed'}

function practiceDetails(p:NativePractice){return `<dl class="captain-practice-card-details"><div><dt>When</dt><dd><time datetime="${p.date}">${html(formatCaptainPracticeDate(p.date))}<span class="captain-practice-date-year"> · ${html(p.date.slice(0,4))}</span></time><span>${html(formatCaptainPracticeTimeRange(p.time,p.endTime)||'Time not set')}</span></dd></div><div><dt>Where</dt><dd>${html(practiceCourtDisplayLocation(p.facility)||'Location not set')}</dd></div></dl>`}

function practiceCard(p:NativePractice,isNext:boolean){
 const counts=[
  {label:'In',value:p.roster.filter(player=>player.displayStatus==='in').length},
  {label:'Waitlisted',value:p.roster.filter(player=>player.displayStatus==='waitlist').length},
 ]
 const unanswered=p.roster.filter(player=>player.displayStatus==='unanswered').length
 const maybe=p.roster.filter(player=>player.displayStatus==='maybe').length
 const out=p.roster.filter(player=>player.displayStatus==='out').length
 const confirmed=p.roster.filter(player=>player.response==='in'&&player.confirmedAt).length
 const capacity=p.capacity===null?'Capacity not set':p.capacity+(p.capacity===1?' spot':' spots')
 return `<li class="captain-practice-card${isNext?' captain-practice-next':''}">
  <div class="captain-practice-card-status">${isNext?'<strong>Next practice</strong>':''}<span>${practiceStatus[p.status]}</span></div>
  <h2>${html(p.title)}</h2>
  ${practiceDetails(p)}
  ${p.inviteId===null?'<p class="captain-practice-capacity">No sign-up list</p>':`<p class="captain-practice-capacity"><strong>${confirmed}</strong> captain-confirmed · ${capacity}</p><div class="captain-practice-rsvps" role="group" aria-label="RSVP summary">
   ${counts.map(({label,value})=>`<div><strong>${value}</strong><span>${label}</span></div>`).join('')}
   <button type="button" class="secondary" data-practice-unanswered="${html(p.id)}" aria-label="No reply, ${unanswered} ${unanswered===1?'player':'players'}, ${html(p.title)}">
    <strong>${unanswered}</strong><span>No reply <span aria-hidden="true">›</span></span>
   </button>
  </div><p class="captain-practice-reply-details"><span>${maybe} Maybe · ${out} Out</span><span>${p.roster.length} ${p.roster.length===1?'player':'players'} on roster</span></p>`}
  <button type="button" class="secondary" data-practice="${html(p.id)}"><span>Open practice<span class="sr-only"> ${html(p.title)} ${html(p.date)}</span></span><span class="captain-practice-link-arrow" aria-hidden="true">›</span></button>
 </li>`
}

function practiceAvailability(practices:NativePractice[]){
 const dates=practices.filter(p=>p.roster.length&&p.status!=='cancelled')
  .sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time)).slice(0,6)
 if(dates.length<2)return ''
 const lines=dates.map(p=>({p,available:p.roster.filter(x=>x.displayStatus==='in'||x.displayStatus==='waitlist').length}))
 return `<details class="tiq-form tiq-availability"><summary>Recent availability · ${dates.length} practices</summary>
  <small>In replies include the waitlist. See Practice season for marked attendance.</small>
  ${lines.map(({p,available})=>`<div class="tiq-games"><span>${html(formatCaptainPracticeDate(p.date))}</span><b>${available}/${p.roster.length} In</b></div><progress aria-label="Available players on ${p.date}" value="${available}" max="${p.roster.length}"></progress>`).join('')}
 </details>`
}
function practiceList(practices:NativePractice[],view:PracticeDateView,more:boolean){
 return `<div class="match-filters" role="group" aria-label="Practice dates">
  <button type="button" class="secondary" data-view="upcoming" aria-pressed="${view==='upcoming'}">Upcoming</button>
  <button type="button" class="secondary" data-view="earlier" aria-pressed="${view==='earlier'}">Earlier</button>
  <button type="button" class="secondary" data-view="cancelled" aria-pressed="${view==='cancelled'}">Cancelled</button>
 </div>
 ${view==='earlier'?practiceAvailability(practices):''}
 ${practices.length?`<ul class="captain-practice-list" role="list" aria-label="${view==='upcoming'?'Upcoming':view==='earlier'?'Earlier':'Cancelled'} practices">${practices.map((p,index)=>practiceCard(p,view==='upcoming'&&index===0)).join('')}</ul>`:`<section class="captain-practice-empty"><h2>${emptyPractices[view].title}</h2><p>${emptyPractices[view].detail}</p></section>`}
 ${more?'<p>Showing the latest 40 saved practices.</p>':''}`
}

function practiceTools(p:NativePractice,scope:TeamScope,free:boolean){return `<section class="captain-practice-tools" aria-labelledby="captain-practice-tools-title"><h3 id="captain-practice-tools-title">Practice tools</h3><div class="captain-practice-tool-actions">
 ${p.status!=='completed'&&p.status!=='cancelled'?'<button type="button" class="secondary" data-edit-practice>Edit practice details</button><button type="button" class="secondary" data-cancel-practice>Cancel practice</button>':''}
 ${p.status!=='completed'?'<button type="button" class="secondary" data-share-practice>Share or announce practice</button>':''}
 <button type="button" class="secondary" data-copy-practice>Copy practice</button>
 ${!free&&p.status!=='cancelled'&&['weekly','biweekly'].includes(p.recurrence)?'<button type="button" class="secondary" data-repeat-practice>Prepare next repeat</button>':''}
 ${!free&&privateTeamRoomId(scope.leagueName)?'<button type="button" class="secondary" data-captain-schedule-ack>Schedule confirmations</button>':''}
 </div></section>`}

export function practiceRosterHtml(p:NativePractice){
 const confirmed=p.roster.filter(x=>x.response==='in'&&x.confirmedAt).length
 return `<div class="captain-practice-roster-summary"><p class="stat-eyebrow">Full roster</p><p>${p.capacity===null?'Capacity not set':p.capacity+(p.capacity===1?' spot':' spots')} · ${p.roster.filter(x=>x.displayStatus==='in').length} In · ${p.roster.filter(x=>x.displayStatus==='waitlist').length} waitlisted · ${confirmed} captain-confirmed</p>
  ${p.capacity!==null&&confirmed>p.capacity?'<p role="alert">Captain confirmations exceed the listed capacity.</p>':''}</div>
  <p class="captain-practice-confirmation-note">An In RSVP and a place within capacity are separate from a captain-confirmed spot.</p>
  ${p.inviteId===null?'<p>No RSVP roster is linked to this practice.</p>':p.roster.length?`<ul class="team-members captain-practice-people" role="list" aria-label="Practice players">${p.roster.map(x=>{
   const initials=x.name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]||'').join('').toLocaleUpperCase()||'?'
   return `<li data-roster-person="${html(x.id)}" data-spot-confirmed="${x.response==='in'&&Boolean(x.confirmedAt)}"><span class="captain-practice-person-avatar" aria-hidden="true">${html(initials)}</span><div class="captain-practice-person-identity"><strong>${html(x.name)}</strong><span class="captain-practice-person-status">${labels[x.displayStatus]}${x.response==='in'&&x.confirmedAt?' · Captain-confirmed':''}</span></div>
    ${p.status!=='completed'&&p.status!=='cancelled'&&x.response==='in'?`<button type="button" class="secondary" data-person="${html(x.id)}" data-confirmed="${!x.confirmedAt}">${x.confirmedAt?'Remove confirmation':'Confirm spot'}<span class="sr-only"> ${html(x.name)}</span></button>`:''}</li>`
  }).join('')}</ul>`:'<p>No players are recorded on this RSVP roster.</p>'}`
}
export function openCaptainPractices(client:SupabaseClient,owner:string,scope:TeamScope,current:()=>boolean,backLabel='Back to Captain',onChatPosted?:(id:string)=>void,initialEventId='',onReturn?:()=>void,initialFocus?:string,free=false){const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog training-dialog captain-practice-dialog';dialog.style.overflowWrap='anywhere';dialog.setAttribute('aria-label','Captain practices');const previous=document.activeElement as HTMLElement|null;let editor:ReturnType<typeof openPracticeSeason>|ReturnType<typeof openPracticeSeries>|ReturnType<typeof openAttendance>|ReturnType<typeof openPracticeEditor>|ReturnType<typeof openPracticeCreate>|null=null;let disposed=false,version=0,busy=false,error=false,view:PracticeDateView='upcoming',data:PracticeSnapshot|null=null,selected=initialEventId,rosterFilter='',rosterStatus='all',pending:PracticeChange|null=null,attempted=false,conflict=false,leaving=false,notice='',postedMessageId='';const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus(),dispose=()=>{if(disposed)return;disposed=true;acknowledgement?.dispose();acknowledgement=null;editor?.dispose();editor=null;version++;data=null;pending=null;postedMessageId='';updateFollowups.clear();dialog.remove();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})},close=()=>{if(acknowledgement?.isOpen()){acknowledgement.back();return}if(editor?.isOpen()){editor.back();return}if(busy)return;if(pending&&attempted){leaving=true;render();focus()}else{const messageId=postedMessageId;dispose();if(current())onReturn?.();if(messageId&&current())onChatPosted?.(messageId)}};
 let acknowledgement:ReturnType<typeof openScheduleAcknowledgement>|null=null
 const updateFollowups=new Map<string,PracticeUpdateSeed>()
 const pruneUpdateFollowups=(snapshot:PracticeSnapshot)=>{
  for(const [id,seed] of updateFollowups){
   const practice=snapshot.practices.find(row=>row.id===id)
   if(!practice||matchingPracticeUpdateNote(seed,practice)===null)updateFollowups.delete(id)
  }
 }
 const showSignups=(practice:NativePractice,keepFilters=false)=>{
  if(!active()||busy||pending)return
  selected=practice.id
  if(!keepFilters){rosterFilter='';rosterStatus='all'}
  void load().then(()=>{
   if(!active()||selected!==practice.id)return
   const heading=dialog.querySelector<HTMLElement>('[data-roster-heading]')
   heading?.scrollIntoView({block:'start'})
   heading?.focus({preventScroll:true})
  })
 }
 const openSharing=(practice:NativePractice,initialAnnouncement?:PracticeAnnouncementKind,updateNote?:string)=>{
  editor=openPracticeSharing(client,owner,scope,practice,active,saved=>{
   if(!active())return
   data={practices:(data?.practices||[]).map(row=>row.id===saved.id?saved:row),more:data?.more||false}
   pruneUpdateFollowups(data)
   render()
  },onChatPosted?id=>{dispose();onChatPosted(id)}:undefined,initialAnnouncement,{onOpenPractice:showSignups,onPosted:(id,announcement)=>{
   if(!active())return
   postedMessageId=id
   const followup=updateFollowups.get(announcement.eventId)
   if(followup&&announcement.kind==='update'&&followup.expectedUpdatedAt===announcement.expectedUpdatedAt)updateFollowups.delete(announcement.eventId)
   render()
  },initialUpdate:initialAnnouncement==='update'&&updateNote?{owner:practice.owner,eventId:practice.id,expectedUpdatedAt:practice.updatedAt,note:updateNote}:undefined})
 }
 const createPractice=(template?:NativePractice,trigger?:HTMLButtonElement,resultFocus?:string)=>{
  if(busy||pending||!active()||editor?.isOpen())return
  trigger?.focus({preventScroll:true})
  editor=openPracticeCreate(client,owner,scope,active,saved=>{
   if(!active())return
   data={practices:[saved,...(data?.practices||[]).filter(row=>row.id!==saved.id)].slice(0,40),more:(data?.practices.length||0)>=40||data?.more||false}
   selected=saved.id;rosterFilter='';rosterStatus='all';notice='Practice created.';render()
  },onChatPosted?saved=>openSharing(saved,'invitation'):undefined,{template,onOpenPractice:showSignups,history:data,resultFocus})
 }
 const finish=async(message:string)=>{pending=null;attempted=false;conflict=false;leaving=false;notice=message;await load()};
 const send=async(lookup:boolean)=>{if(!pending||busy||!active()||(!lookup&&conflict))return;const change=pending;busy=true;attempted=true;notice=lookup?'Checking the current practice...':'Saving the confirmation...';render();try{const latest=lookup?await loadPractices(client,owner,active,scope):null,p=latest?latest.practices.find(p=>practiceChangeMatches(change,p)):await savePracticeChange(client,owner,active,scope,change);if(!active())return;busy=false;if(p){data=latest||{practices:(data?.practices||[]).map(row=>row.id===p.id?p:row),more:data?.more||false};pending=null;attempted=false;conflict=false;leaving=false;notice=change.confirmed?'This spot is captain-confirmed.':'This captain confirmation is removed.';render();focus()}else{notice='The latest practice does not confirm this exact state. Discard and refresh to review it.';render()}}catch(e){if(active()){busy=false;conflict=conflict||e instanceof PracticeChangeError&&e.conflict;notice=conflict?'The practice or RSVP changed. Check current practice or discard and refresh.':'Change not confirmed. Check current practice before retrying the same change.';render()}}};
 const render=()=>{if(!active())return;const p=data?.practices.find(p=>p.id===selected),today=new Date(),day=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-'),practices=(data?.practices||[]).filter(p=>view==='cancelled'?p.status==='cancelled':p.status!=='cancelled'&&(view==='upcoming'?p.date>=day&&p.status!=='completed':p.date<day||p.status==='completed')).sort((a,b)=>view==='upcoming'?a.date.localeCompare(b.date)||a.time.localeCompare(b.time):b.date.localeCompare(a.date)||b.time.localeCompare(a.time));
 if(leaving)dialog.innerHTML='<h1 tabindex="-1">Leave this confirmation?</h1><p>The change may already be saved. Refresh this practice before applying it again. Pending changes stay only while this screen remains open.</p><button type="button" data-keep>Keep change</button><button type="button" class="secondary" data-discard>Discard and refresh</button>';
 else if(pending)dialog.innerHTML=`<h1 tabindex="-1">${pending.confirmed?'Confirm this spot?':'Remove this confirmation?'}</h1><h2>${html(pending.person.name)}</h2><p>${html(formatCaptainPracticeDate(pending.practice.date))} · ${html(pending.practice.title)}</p><p>${pending.confirmed?'This makes the spot captain-confirmed. It can change who appears within capacity and on the waitlist.':'This removes the captain confirmation. The player keeps their In RSVP; capacity and waitlist placement will be recalculated.'} No message or reminder is sent. If you leave the app during a save, review the current practice before applying the change again.</p>${pending.confirmed&&pending.practice.capacity!==null&&pending.practice.roster.filter(x=>x.response==='in'&&x.confirmedAt).length>=pending.practice.capacity?'<p role="alert">This confirmation will exceed the listed capacity.</p>':''}<p role="status">${html(notice)}</p><button type="button" data-save ${busy||conflict?'disabled':''}>${busy?'Working...':attempted?'Retry same change':'Save confirmation'}</button>${attempted?`<button type="button" class="secondary" data-check ${busy?'disabled':''}>Check current practice</button>`:''}<button type="button" class="secondary" data-cancel ${busy?'disabled':''}>${attempted?'Discard and refresh':'Cancel change'}</button><button type="button" class="secondary" data-close ${busy?'disabled':''}>Close practices</button>`;
 else dialog.innerHTML=`<div class="captain-practice-header">
 <div class="captain-practice-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">Practices</h1></div>
 <button type="button" class="secondary captain-practice-refresh" data-refresh aria-label="Refresh practices" ${busy?'disabled':''}>Refresh</button>
 <p>${html([scope.teamName,teamLeagueLabel(scope),scope.flight].filter(Boolean).join(' · '))}</p>
 ${!p&&!free&&firstPartyBuild&&privateTeamRoomId(scope.leagueName)?'<button type="button" class="secondary" data-practice-season>Practice season</button>':''}
 ${!p?`<button type="button" data-create ${busy?'disabled':''}>Create practice</button>`:''}
 </div>${busy?'<p role="status">Loading practices...</p>':error?'<p role="alert">Practices could not be loaded. Try refreshing the list.</p>':p?`<button type="button" class="secondary" data-back>Back to practices</button>
 <section class="captain-practice-session" data-practice-state="${p.status}"><p class="stat-eyebrow">${practiceStatus[p.status]}</p><h2>${html(p.title)}</h2>${practiceDetails(p)}</section>
 ${p.recurrence?`<p>${p.recurrence==='weekly'?'Repeats weekly':p.recurrence==='biweekly'?'Repeats every other week':'Repeating practice'}. This is the currently saved occurrence.</p>`:''}
 ${p.focus?`<h3>Practice focus</h3><p class="training-note">${html(extractCaptainPracticeFocus(p.focus))}</p>`:''}
 ${p.status==='cancelled'?'<p>This occurrence is cancelled. RSVPs are kept below for reference; no new replies or confirmations are accepted.</p>':''}${practiceUpdateFollowupHtml(updateFollowups.get(p.id),p)}<div class="captain-practice-roster">
  <h3 tabindex="-1" data-roster-heading aria-describedby="captain-practice-roster-context">Practice sign-ups</h3>
  <p id="captain-practice-roster-context" class="rating-context">${html(formatCaptainPracticeDate(p.date))} · ${html(practiceCourtDisplayLocation(p.facility)||'Location not set')}<br>${html(formatCaptainPracticeTimeRange(p.time,p.endTime)||'Time not set')}</p>
  ${!free&&firstPartyBuild&&privateTeamRoomId(scope.leagueName)&&p.inviteId&&p.status!=='completed'&&p.status!=='cancelled'&&p.date>=day?'<button class="secondary" data-practice-courts>'+(p.id===initialEventId?'Review courts':'Assign courts')+'</button><button class="secondary" data-practice-series>Practice series</button>':''}
  ${!free&&firstPartyBuild&&privateTeamRoomId(scope.leagueName)&&p.inviteId&&p.status!=='cancelled'&&(p.date<day||p.status==='completed')?'<button class="secondary" data-practice-courts>Practice recap</button>':''}
  ${!free&&firstPartyBuild&&privateTeamRoomId(scope.leagueName)&&p.date<=day&&p.status!=='cancelled'&&p.roster.length?'<button type="button" data-attendance>Take attendance</button>':''}
  ${p.inviteId? `<div class="match-filters captain-practice-roster-filters" role="group" aria-label="Filter practice sign-ups">
   <button type="button" class="secondary" data-roster-status="all" aria-pressed="${rosterStatus==='all'}">All replies</button>
   <button type="button" class="secondary" data-roster-status="unanswered" aria-pressed="${rosterStatus==='unanswered'}">No reply</button>
   ${rosterStatus==='waitlist'||p.roster.some(r=>r.displayStatus==='waitlist')?`<button type="button" class="secondary" data-roster-status="waitlist" aria-pressed="${rosterStatus==='waitlist'}">Waitlist</button>`:''}
  </div><label>Find a practice player<input type="search" maxlength="120" data-roster-search value="${html(rosterFilter)}" placeholder="Player name"></label>
  <p data-roster-empty role="status" hidden></p>`:''}
  ${!free&&firstPartyBuild&&privateTeamRoomId(scope.leagueName)&&p.inviteId&&p.date>=day&&
     (p.status==='proposed'||p.status==='confirmed')&&p.roster.length
     ?`<button type="button" data-remind-players class="${p.roster.some(person=>person.response==='unanswered')?'':'secondary'}">${p.roster.some(person=>person.response==='unanswered')?'Remind players':'Reminder settings'}</button>`:''}
  ${practiceRosterHtml(p)}
 </div>${practiceTools(p,scope,free)}`:data?practiceList(practices,view,data.more):''}<p role="status">${html(notice)}</p>${p?`<button type="button" data-create ${busy?'disabled':''}>Create practice</button>`:''}${free?'':`<details class="captain-practice-more"><summary>More options</summary><button type="button" class="secondary" data-web ${busy?'disabled':''}>Open practice tools on website</button></details>`}<button type="button" class="secondary" data-close ${busy?'disabled':''}>${html(backLabel)}</button>`;
 dialog.querySelector<HTMLButtonElement>('[data-captain-schedule-ack]')?.addEventListener('click',click=>{if(!p||busy||!active()||acknowledgement?.isOpen())return;acknowledgement=openScheduleAcknowledgement(client,owner,'practice',p.id,active,operationsSend,click.currentTarget as HTMLButtonElement,undefined,{returnLabel:'Back to practice'})})
 dialog.querySelector('[data-review-practice-update]')?.addEventListener('click',()=>{
  if(!p||busy||!active()||editor?.isOpen())return
  const seed=updateFollowups.get(p.id),note=seed?matchingPracticeUpdateNote(seed,p):null
  if(note!==null)openSharing(p,'update',note)
 })
 dialog.querySelector('[data-practice-series]')?.addEventListener('click',()=>{if(p&&!busy&&active()&&!editor?.isOpen())editor=openPracticeSeries(client,owner,scope,p,active,()=>void load(),(id,filter)=>{
  selected=id;rosterFilter='';rosterStatus=filter;notice=''
  void load(id).then(()=>{
   if(!active()||selected!==id)return
   const heading=dialog.querySelector<HTMLElement>('[data-roster-heading]')
   heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'})
  })
 })})
 dialog.querySelector('[data-practice-season]')?.addEventListener('click',()=>{if(!busy&&active()&&!editor?.isOpen())editor=openPracticeSeason(client,owner,scope,active,data?.practices||[])})
 dialog.querySelector('[data-practice-courts]')?.addEventListener('click',()=>{if(p&&!busy&&active()&&!editor?.isOpen())editor=openPracticeCourts(client,owner,scope,p,active,onChatPosted&&!scope.chatRoomId?id=>{dispose();onChatPosted(id)}:undefined)})
 dialog.querySelector('[data-attendance]')?.addEventListener('click',()=>{if(p&&!busy&&active()&&!editor?.isOpen())editor=openAttendance(client,owner,scope,p,active)})
 dialog.querySelector('[data-repeat-practice]')?.addEventListener('click',()=>{if(!p||busy)return;editor=openPracticeRepeat(client,owner,scope,p,active,saved=>{if(!active())return;data={practices:[saved,...(data?.practices||[]).filter(row=>row.id!==saved.id)].slice(0,40),more:(data?.practices.length||0)>=40||data?.more||false};selected=saved.id;rosterFilter='';rosterStatus='all';notice='Review the saved repeat below.';render()})});dialog.querySelector('[data-create]')?.addEventListener('click',event=>createPractice(undefined,event.currentTarget as HTMLButtonElement));dialog.querySelector('[data-copy-practice]')?.addEventListener('click',event=>{if(p)createPractice(p,event.currentTarget as HTMLButtonElement)});dialog.querySelector('[data-edit-practice]')?.addEventListener('click',()=>{if(!p||busy)return;editor=openPracticeEditor(client,owner,scope,p,active,(saved,note)=>{if(!active())return;data={practices:(data?.practices||[]).map(row=>row.id===saved.id?saved:row),more:data?.more||false};if(onChatPosted){if(note)updateFollowups.set(saved.id,Object.freeze({owner:saved.owner,eventId:saved.id,expectedUpdatedAt:saved.updatedAt,note}))}notice='Practice details saved.';render()},onChatPosted?(saved,note)=>openSharing(saved,'update',note):undefined,data?.practices||[])});dialog.querySelector('[data-cancel-practice]')?.addEventListener('click',()=>{if(!p||busy)return;editor=openPracticeCancellation(client,owner,scope,p,active,saved=>{if(!active())return;data={practices:(data?.practices||[]).map(row=>row.id===saved.id?saved:row),more:data?.more||false};notice='Practice cancelled.';render()},onChatPosted?saved=>openSharing(saved,'cancelled'):undefined)});dialog.querySelector('[data-share-practice]')?.addEventListener('click',()=>{if(!p||busy)return;openSharing(p)});
 const filterRoster=()=>{
  const query=rosterFilter.trim().toLocaleLowerCase()
  let visible=0
  dialog.querySelectorAll<HTMLElement>('[data-roster-person]').forEach(row=>{
   const person=p?.roster.find(player=>player.id===row.dataset.rosterPerson)
   row.hidden=!person||rosterStatus!=='all'&&person.displayStatus!==rosterStatus||!person.name.toLocaleLowerCase().includes(query)
   if(!row.hidden)visible++
  })
  const empty=dialog.querySelector<HTMLElement>('[data-roster-empty]')
  if(empty){
   const hasRoster=Boolean(p?.roster.length)
   empty.hidden=visible>0||!hasRoster
   empty.textContent=empty.hidden?'':query?'No players match your search.':rosterStatus==='waitlist'?'Nobody is on the waitlist.':'Everyone on this list has replied.'
  }
 }
 dialog.querySelector<HTMLInputElement>('[data-roster-search]')?.addEventListener('input',e=>{
  rosterFilter=(e.target as HTMLInputElement).value
  filterRoster()
 })
 dialog.querySelectorAll<HTMLButtonElement>('[data-roster-status]').forEach(button=>{
  button.onclick=()=>{
   rosterStatus=button.dataset.rosterStatus||'all'
   dialog.querySelectorAll('[data-roster-status]').forEach(filter=>filter.setAttribute('aria-pressed',String(filter===button)))
   filterRoster()
  }
 })
 dialog.querySelector('[data-remind-players]')?.addEventListener('click',()=>{
  if(p&&!busy&&active())editor=openPracticeReminder(client,owner,scope,p,active,()=>showSignups(p,true))
 })
 filterRoster()
 dialog.querySelector('[data-close]')?.addEventListener('click',close);dialog.querySelector('[data-keep]')?.addEventListener('click',()=>{leaving=false;render();focus()});dialog.querySelector('[data-discard]')?.addEventListener('click',()=>{void finish('Review your latest practice below.')});dialog.querySelector('[data-save]')?.addEventListener('click',()=>{void send(false)});dialog.querySelector('[data-check]')?.addEventListener('click',()=>{void send(true)});dialog.querySelector('[data-cancel]')?.addEventListener('click',()=>{if(attempted)void finish('Review your latest practice below.');else{pending=null;notice='';render();focus()}});dialog.querySelector('[data-refresh]')?.addEventListener('click',()=>{void load()});dialog.querySelector('[data-back]')?.addEventListener('click',()=>{selected='';rosterStatus='all';notice='';if(initialEventId){initialEventId='';void load()}else{render();focus()}});dialog.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>{b.onclick=()=>{view=b.dataset.view==='cancelled'?'cancelled':b.dataset.view==='earlier'?'earlier':'upcoming';notice='';render();focus()}});dialog.querySelectorAll<HTMLButtonElement>('[data-person]').forEach(b=>{b.onclick=()=>{if(!p)return;try{pending=practiceChange(p,b.dataset.person||'',b.dataset.confirmed==='true');attempted=false;conflict=false;notice='';render();focus()}catch{notice='Refresh this practice before changing a spot.';render()}}});dialog.querySelector('[data-web]')?.addEventListener('click',()=>{void Browser.open({url:'https://www.tenaceiq.com/captain/practice?'+new URLSearchParams({team:scope.teamName,league:scope.leagueName,flight:scope.flight})}).catch(()=>{if(active()){notice='The website could not be opened. Try again when connected.';render()}})})
 dialog.querySelectorAll<HTMLButtonElement>('[data-practice],[data-practice-unanswered]').forEach(button=>{
  button.onclick=()=>{
   selected=button.dataset.practice||button.dataset.practiceUnanswered||''
   rosterFilter=''
   rosterStatus=button.hasAttribute('data-practice-unanswered')?'unanswered':'all'
   notice=''
   render()
   if(rosterStatus==='unanswered'){
    const heading=dialog.querySelector<HTMLElement>('[data-roster-heading]')
    heading?.focus({preventScroll:true})
    heading?.scrollIntoView({block:'start'})
   }else focus()
  }
 })
 }
 const load=async(eventId='')=>{if(!active())return;const attempt=++version;busy=true;error=false;render();try{const result=await loadPractices(client,owner,()=>active()&&attempt===version,scope,undefined,eventId);if(active()&&attempt===version){
 if(eventId&&data){
  const others=data.practices.filter(row=>row.id!==eventId)
  data={practices:[...result.practices.filter(row=>row.id===eventId),...others].slice(0,40),more:data.more||others.length>=40}
 }else data=result
 pruneUpdateFollowups(data);if(selected&&!data.practices.some(p=>p.id===selected)){selected='';notice='That practice is no longer available in this team view.'}}}catch{if(active()&&attempt===version){data=null;error=true}}finally{if(active()&&attempt===version){busy=false;render();focus()}}};
 dialog.oncancel=e=>{e.preventDefault();close()};document.body.append(dialog);dialog.showModal()
 void load(initialEventId).then(()=>{
  if(initialFocus&&active()&&data&&!error&&!initialEventId)createPractice(undefined,undefined,initialFocus)
 })
 return {dispose,back:close,isOpen:()=>!disposed}
}
