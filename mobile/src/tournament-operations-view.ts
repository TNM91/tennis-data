import {seedAdvice} from './tiq-decisions'
import {openTournamentOverview} from './tournament-overview-view'
import {openScheduleAcknowledgement} from './schedule-acknowledgement-view'
import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {html} from './html'
import {readEventDaySnapshot,readEventDayWrite,eventMatchPhase,type EventDay,type EventDayWrite,type DeskEntry} from '../../lib/native-tournament-operations'
import {formatCalendarDay} from '../../lib/calendar-date'
import {formatTournamentEventTime,tournamentCourtLabel} from '../../lib/tournament-event-presentation'
import {nativeCompetitionTimeZones} from '../../lib/native-competition-time-zones'
import {tennisMatchScoreText} from '../../lib/tennis-match-result'
import type {TournamentOverviewTarget} from '../../lib/native-tournament-attention'
import {currentTournamentCourtTarget,type TournamentCourtReturn,type TournamentCourtTarget} from '../../lib/native-tournament-courts'
import {competitionOpponentsHtml,competitionScheduleHtml} from './competition-match-card'

type DeskAction<T=EventDayWrite>=T extends unknown?Omit<T,'request'|'revision'|'division'>:never
type EntryFields={partner:string;partnerRating:string;state:string;note:string;confirmed:boolean}
type CourtReview={match:Pick<EventDay['plan']['matches'][number],'a'|'b'|'label'|'date'|'time'|'court'>;divisionName:string;zone:string}
export type TournamentDeskMatchTarget=({division:string;match:string}&({action?:'schedule'}|{action:'result';sides:[string,string];slot:[string,string,string]}))|import('../../lib/native-tournament-courts').TournamentRescheduleTarget
type MatchController={dispose:()=>void;back:()=>boolean;isOpen:()=>boolean}
type OpenMatch=(target:TournamentDeskMatchTarget,trigger:HTMLElement,closed:(changed:boolean)=>void)=>MatchController|null
const deskMatchPhases={waiting:'Waiting',ready:'Ready to call',called:'Called',on_court:'On court',finished:'Finished'}
const deskEntryStates={pending:'Pending',confirmed:'Confirmed',waitlisted:'Waitlisted',withdrawn:'Withdrawn'}
const deskSearchKey=(value:string)=>value.trim().replace(/\s+/g,' ').toLocaleLowerCase()
export function tournamentDeskEntryCardHtml(entry:DeskEntry,divisionName:string,editable:boolean,busy:boolean){
 return `<li class="entry-review-card" data-desk-row tabindex="-1" data-desk-entry-row="${html(entry.id)}" data-desk-entry-status="${entry.status}" data-desk-name="${html(deskSearchKey(entry.name))}"><div class="entry-review-heading"><small>${html(divisionName)}</small><span class="entry-review-status" data-state="${entry.status}">${deskEntryStates[entry.status]}</span></div><strong class="entry-review-name">${html(entry.name)}</strong>${editable?`<div class="entry-review-actions"><button type="button" class="secondary entry-review-primary" data-desk-entry="${html(entry.id)}" ${busy?'disabled':''}>Manage entry<span class="sr-only"> ${html(entry.name)}</span></button></div>`:'<p class="entry-review-note">The published field is locked.</p>'}</li>`
}
export function openTournamentOperations(client:SupabaseClient,owner:string,event:string,current:()=>boolean,send:ScenarioSend,trigger:HTMLElement,onClose:(changed:boolean,drawDivision?:string)=>void,initialDivision='',openMatch?:OpenMatch){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog event-day-dialog';dialog.setAttribute('aria-label','Tournament event day')
 let acknowledgement:ReturnType<typeof openScheduleAcknowledgement>|null=null
 let matchTool:MatchController|null=null
 let overview:ReturnType<typeof openTournamentOverview>|null=null
 let disposed=false,busy=false,changed=false,day:EventDay|null=null,division=initialDivision,view:'courts'|'arrivals'|'entries'='courts',query='',notice='',failed=false
 let queueFilter:'all'|keyof typeof deskMatchPhases='all'
 let arrivalFilter:'all'|'outstanding'|'checked_in'='all',arrivalReturn:{name:string;scroll:number}|null=null
 let entryFilter:'all'|DeskEntry['status']='all',entryReturn:{id:string;division:string;scroll:number}|null=null
 let matchReturn:{match:string;name?:string;prefer?:'schedule'|'result'|'queue';scroll:number}|null=null
 let resultReceipt:{division:string;match:string}|null=null
 let overviewReturn:TournamentOverviewTarget|null=null
 let courtOverviewReturn:TournamentCourtReturn|null=null,loadEpoch=0
 let pending:EventDayWrite|null=null,retryAllowed=false,blocked=false,attempted=false,leaving=false,editing:DeskEntry|null=null,fields:EntryFields|null=null,original=''
 let courtReview:CourtReview|null=null
 const divisionComplete=()=>day?.plan.divisions.find(item=>item.id===day!.plan.division)?.status==='completed'
 const currentDesk=()=>!disposed&&current(),active=()=>currentDesk()&&!matchTool?.isOpen()&&!overview?.isOpen(),focus=()=>dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
 const live=(control:HTMLElement)=>active()&&!overview?.isOpen()&&!acknowledgement?.isOpen()&&!busy&&control.isConnected&&dialog.contains(control)&&!(control as HTMLButtonElement).disabled&&!control.closest<HTMLElement>('[data-desk-row]')?.hidden
 const dispose=(drawDivision?:string)=>{if(disposed)return;disposed=true;overview?.dispose();overview=null;matchTool?.dispose();matchTool=null;acknowledgement?.dispose();acknowledgement=null;day=null;pending=null;courtReview=null;fields=null;editing=null;matchReturn=null;resultReceipt=null;arrivalReturn=null;entryReturn=null;overviewReturn=null;dialog.remove();onClose(changed||attempted,drawDivision);if(!drawDivision&&current()&&trigger.isConnected)trigger.focus({preventScroll:true})}
 const recordedMatch=()=>!busy&&!pending&&!editing&&!leaving&&view==='courts'&&day&&resultReceipt?.division===day.plan.division?day.plan.matches.find(match=>match.id===resultReceipt!.match&&match.winner):undefined
 const restoreEntry=()=>{
  if(!entryReturn||!day||view!=='entries'||pending||editing||leaving)return false
  const saved=entryReturn;entryReturn=null
  const row=saved.division===day.plan.division?dialog.querySelector<HTMLElement>(`[data-desk-entry-row="${CSS.escape(saved.id)}"]`):null
  const destination=(row&&!row.hidden?row.querySelector<HTMLElement>('[data-desk-entry]')??row:null)??dialog.querySelector<HTMLElement>('[data-desk-entry-filter]')??dialog.querySelector<HTMLElement>('h2')
  dialog.scrollTop=saved.scroll
  if(destination){destination.focus({preventScroll:true});destination.scrollIntoView({block:'nearest'})}
  return true
 }
 const restoreArrival=()=>{
  if(!arrivalReturn||!day||view!=='arrivals')return false
  const saved=arrivalReturn;arrivalReturn=null
  const row=dialog.querySelector<HTMLElement>(`[data-desk-arrival-row="${CSS.escape(saved.name)}"]`)
  const destination=(row&&!row.hidden?row.querySelector<HTMLElement>('[data-desk-arrival]'):null)??dialog.querySelector<HTMLElement>('[data-desk-arrival-filter]')??dialog.querySelector<HTMLElement>('h2')
  dialog.scrollTop=saved.scroll
  if(destination){destination.focus({preventScroll:true});destination.scrollIntoView({block:'nearest'})}
  return true
 }
 const restoreMatch=()=>{
  if(!matchReturn)return false
  const saved=matchReturn;matchReturn=null
  const row=dialog.querySelector<HTMLElement>(`[data-desk-match="${CSS.escape(saved.match)}"]`)
  const preferred=row&&!row.hidden?(saved.prefer?row.querySelector<HTMLButtonElement>(saved.prefer==='queue'?'[data-desk-call][data-state="queued"]':`[data-desk-${saved.prefer}]`):Array.from(row.querySelectorAll<HTMLButtonElement>('[data-desk-match-arrival]')).find(button=>button.dataset.name===saved.name)):null
  const target=preferred??(row&&!row.hidden?row.querySelector<HTMLElement>('[data-desk-match-arrival],[data-desk-result],[data-desk-call],[data-desk-schedule],[data-desk-result-summary]'):null)
  dialog.scrollTop=saved.scroll
  const receipt=recordedMatch()?.id===saved.match?dialog.querySelector<HTMLElement>('[data-desk-result-receipt]'):null
  const destination=target??receipt??dialog.querySelector<HTMLElement>('[data-desk-phase]')??dialog.querySelector<HTMLElement>('h2')
  if(destination){destination.focus({preventScroll:true});destination.scrollIntoView({block:destination.matches('[data-desk-result-summary],[data-desk-result-receipt]')?'center':'nearest'})}
  return true
 }
 const back=()=>{
  if(overview?.isOpen())return overview.back()
  if(matchTool?.isOpen())return matchTool.back()
  if(acknowledgement?.isOpen())return acknowledgement.back()
  if(!active()){dispose();return true}
  if(busy){if(courtOverviewReturn&&!pending&&!attempted&&!editing&&!leaving){loadEpoch++;busy=false;day=null;openOverview(dialog.querySelector<HTMLElement>('[data-desk-back]')??trigger,courtOverviewReturn)}return true}
  if(leaving){leaving=false;render();focus();return true}
  if(pending){if(attempted)leaving=true;else{pending=null;courtReview=null}render();if(pending||!(restoreEntry()||restoreArrival()||restoreMatch()))focus();return true}
  if(editing){if(JSON.stringify(fields)!==original)leaving=true;else{editing=null;fields=null}render();if(leaving||!restoreEntry())focus();return true}
  if(courtOverviewReturn){openOverview(dialog.querySelector<HTMLElement>('[data-desk-back]')??trigger,courtOverviewReturn);return true}
  dispose();return true
 }
 function openOverview(button:HTMLElement,initial?:TournamentCourtReturn){
  if(!active()||busy||pending||editing||leaving||acknowledgement?.isOpen()||!day&&!initial)return
  overview=openTournamentOverview(client,owner,event,currentDesk,send,button,target=>{
   overview=null;if(!currentDesk())return
   if(!target){courtOverviewReturn=null;if(!day){void load();return}render();(dialog.querySelector<HTMLElement>('[data-desk-overview]')??dialog.querySelector<HTMLElement>('h2'))?.focus({preventScroll:true});return}
   if(target.kind==='draw'){courtOverviewReturn=null;dispose(target.division);return}
   courtOverviewReturn=target.kind==='court-match'?target.returnTo:null
   division=target.division;view=target.kind==='entries'||target.kind==='entry'?'entries':'courts';query='';queueFilter='all';arrivalFilter='all';entryFilter=target.kind==='entries'?'pending':'all';arrivalReturn=null;entryReturn=null;resultReceipt=null
   matchReturn='match'in target?{match:target.match,prefer:target.kind==='court-match'&&target.action==='queue'?'queue':target.kind==='schedule'||target.kind==='court-match'&&target.action==='schedule'?'schedule':target.kind==='court-match'&&target.action==='result'?'result':undefined,scroll:0}:null
   overviewReturn=target;day=null;void load()
  },initial)
 }
 async function load(write?:EventDayWrite,check=false){
  if(!active()||busy)return
  const epoch=++loadEpoch,loadActive=()=>active()&&epoch===loadEpoch
  const incoming=overviewReturn;overviewReturn=null
  busy=true;failed=false;notice=write?'Saving the reviewed change…':check?'Checking the saved change…':'Checking the event desk…';render()
  if(write){attempted=true;retryAllowed=false}
  try{
   const session=await scenarioOwner(client,owner,loadActive)
   const params=new URLSearchParams({event,...(division?{division}:{}),...(check&&pending?{request:pending.request}:{})})
   const response=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/tournaments/operations?'+params,method:write?'POST':'GET',
    headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',...(write?{'Content-Type':'application/json'}:{})},
    ...(write?{data:write}:{}),responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:30000})
   await scenarioOwner(client,owner,loadActive)
   if(!loadActive())return
   if(response.status===409)blocked=true
   if(response.status!==200||response.data?.ok!==true||response.data.scope!=='first-party')throw Error(response.data?.code==='closed'?'This match or division is closed. Discard this change and refresh the desk.':['active','stale','eligibility'].includes(response.data?.code)?'The desk or draw changed. Check the saved change, or discard it and review current details.':'The desk could not be checked. Try again when connected.')
   const fresh=readEventDaySnapshot(response.data.day,owner,event)
   if(division&&fresh.plan.division!==division)throw Error('The selected division changed. Refresh the event desk.')
   changed ||=!!day&&day.plan.revision!==fresh.plan.revision
   day=fresh;division=fresh.plan.division
   if(incoming?.kind==='entry'){
    const entry=fresh.entries.find(e=>e.id===incoming.entry)
    if(entry&&entry.name===incoming.name&&entry.version===incoming.entryVersion&&fresh.revision===incoming.revision&&fresh.plan.divisions.find(d=>d.id===division)?.status==='open'){
     notice='';entryReturn={id:entry.id,division,scroll:0};editing=entry;fields={partner:entry.two,partnerRating:'',state:entry.status==='pending'?'':entry.status,note:'',confirmed:false};original=JSON.stringify(fields)
    }else{query=entry?.name??'';notice=entry?'The entry changed or the published field is locked. Review the current entry before changing the draw.':'This entry is no longer available. Review the current entries.'}
   }
   if(pending&&(write||check)){
    if(fresh.receipt===pending.request){changed=true;pending=null;courtReview=null;editing=null;fields=null;attempted=false;notice='Change saved. The current event desk is shown.'}
    else{retryAllowed=!blocked&&fresh.revision===pending.revision;notice=retryAllowed?'No saved receipt was found. You can retry this same reviewed change.':'No saved receipt was found. Discard this change and review the current desk.'}
   }else if(incoming?.kind!=='entry')notice=incoming&&incoming.revision!==fresh.revision?'The event changed. Current division details are shown.':''
   if(incoming&&incoming.revision!==fresh.revision)changed=true
  }catch(error){if(loadActive()){failed=true;notice=error instanceof Error?error.message:'Event desk unavailable.';if(!pending)day=null}}
  finally{if(loadActive()){busy=false;render();if(incoming?.kind==='court-match')followCourtTarget(incoming);else if(incoming?.kind==='entries'&&day&&!pending&&!editing&&!leaving){const filter=dialog.querySelector<HTMLElement>('[data-desk-entry-filter]');filter?.focus({preventScroll:true});filter?.scrollIntoView({block:'nearest'})}else if(pending||editing||leaving||!(restoreEntry()||restoreArrival()||restoreMatch()))focus()}}
 }
 function followCourtTarget(target:TournamentCourtTarget){
  if(!day||pending||editing||leaving){focus();return}
  const same=currentTournamentCourtTarget(day,target)
  if(!same){notice='This match changed. Review the current match before taking an action.';render()}
  const row=dialog.querySelector<HTMLElement>(`[data-desk-match="${CSS.escape(target.match)}"]`)
  if(!row){notice='This match is no longer in the division. Return to courts to check the current schedule.';render();focus();return}
  const selector=target.action==='queue'?'[data-desk-call][data-state="queued"]':target.action==='call'?'[data-desk-call][data-state="called"]':target.action==='start'?'[data-desk-call][data-state="on_court"]':target.action==='result'?'[data-desk-result]':target.action==='reschedule'?'[data-desk-reschedule]':target.action==='schedule'?'[data-desk-schedule]':target.action==='check-in'?'[data-desk-match-arrival]':''
  const button=same&&selector?row.querySelector<HTMLButtonElement>(selector):null
  if(button&&target.action!=='check-in'){button.click();return}
  row.tabIndex=-1;const destination=button??row;destination.focus({preventScroll:true});destination.scrollIntoView({block:'nearest'});matchReturn=null
 }
 const review=(action:DeskAction)=>{
  if(!day||busy||!active()||divisionComplete())return
  const match=action.action==='court'?day.plan.matches.find(match=>match.id===action.match):undefined
  if(action.action==='court'&&!match)return
  courtReview=match?{match:{...match},divisionName:day.plan.divisions.find(item=>item.id===day!.plan.division)?.name??'',zone:day.plan.zone}:null
  resultReceipt=null
  pending=readEventDayWrite({...action,request:crypto.randomUUID(),revision:day.revision,division:day.plan.division});attempted=false;retryAllowed=false;blocked=false;failed=false;notice='';render();dialog.scrollTop=0;focus()
 }
 function entryForm(){
  if(!editing||!fields)return ''
  const divisionName=day?.plan.divisions.find(d=>d.id===editing!.division)?.name??''
  return `<form class="entry-desk-form" data-desk-entry-form><section class="entry-review-card"><div class="entry-review-heading"><small>${html(divisionName)}</small><span class="entry-review-status" data-state="${editing.status}">${deskEntryStates[editing.status]}</span></div><h3 class="entry-review-name">${html(editing.name)}</h3><p class="entry-review-note">Changes are available before this division’s draw is published. Fees and payments stay unchanged.</p></section>${editing.paired?`<label>Current partner<input name="partner" maxlength="90" required value="${html(fields.partner)}"></label><label>Partner level (if changed)<select name="partnerRating"><option value="">Choose a level</option>${Array.from({length:13},(_,i)=>1+i*.5).map(level=>`<option value="${level}" ${fields!.partnerRating===String(level)?'selected':''}>${level.toFixed(1)}</option>`).join('')}</select></label>`:''}<label>Entry status<select name="state" required><option value="" disabled ${fields.state===''?'selected':''}>Choose an entry decision</option>${Object.entries({confirmed:'Confirmed',waitlisted:'Waitlisted',withdrawn:'Withdrawn'}).map(([value,label])=>`<option value="${value}" ${fields!.state===value?'selected':''}>${label}</option>`).join('')}</select></label><label>Note to player<textarea name="note" maxlength="300" required>${html(fields.note)}</textarea></label><label class="event-day-check"><input type="checkbox" name="confirmed" ${fields.confirmed?'checked':''}>I have checked division eligibility and any partner’s permission.</label><p class="entry-desk-intro">Partner changes are recorded as an organizer update. They do not verify a skill rating.</p><button type="submit" ${busy?'disabled':''}>Review entry change</button></form>`
 }
 function courtFilters(){
  if(!day||view!=='courts')return ''
  const counts={waiting:0,ready:0,called:0,on_court:0,finished:0}
  for(const match of day.plan.matches)counts[eventMatchPhase(day,match)]++
  return `<label>Match status<select data-desk-phase ${busy?'disabled':''}><option value="all">All matches (${day.plan.matches.length})</option>${Object.entries(deskMatchPhases).map(([value,label])=>`<option value="${value}" ${queueFilter===value?'selected':''}>${label} (${counts[value as keyof typeof counts]})</option>`).join('')}</select></label>`
 }
 function arrivalFilters(){
  if(!day||view!=='arrivals')return ''
  const checked=day.arrivals.filter(arrival=>arrival.checkedIn).length,total=day.entrants.length
  return `<p data-desk-arrival-totals>Checked in ${checked} of ${total} entries.</p>${!total?'<p>No entries are listed for this division.</p>':''}<label>Check-in status<select data-desk-arrival-filter ${busy?'disabled':''}>${Object.entries({all:`All entries (${total})`,outstanding:`Not checked in (${total-checked})`,checked_in:`Checked in (${checked})`}).map(([value,label])=>`<option value="${value}" ${arrivalFilter===value?'selected':''}>${label}</option>`).join('')}</select></label>`
 }
 function entryFilters(){
  if(!day||view!=='entries')return ''
  const counts={pending:0,confirmed:0,waitlisted:0,withdrawn:0}
  for(const entry of day.entries)counts[entry.status]++
  return `<label>Entry status<select data-desk-entry-filter ${busy?'disabled':''}><option value="all">All entries (${day.entries.length})</option>${Object.entries(deskEntryStates).map(([value,label])=>`<option value="${value}" ${entryFilter===value?'selected':''}>${label} (${counts[value as DeskEntry['status']]})</option>`).join('')}</select></label>`
 }
 function waitingDetails(match:EventDay['plan']['matches'][number],locked:boolean){
  if(!day)return ''
  const known=match.ready!==false&&[match.a,match.b].every(name=>day!.entrants.includes(name))
  const missing=[!match.date?'date':'',!match.time?'start time':'',!match.court?'court':''].filter(Boolean)
  const arrivals=known?[...new Set([match.a,match.b])].filter(name=>!day!.arrivals.some(arrival=>arrival.name===name&&arrival.checkedIn)):[]
  return `${!known?`<p>${match.ready===false?'Waiting for earlier results.':'Entry details need review.'}</p>`:''}${missing.length?`<p>Schedule needed: ${missing.join(', ')}.</p>${openMatch&&day.plan.divisions.find(division=>division.id===day!.plan.division)?.status==='scheduled'?`<button type="button" class="secondary" data-desk-schedule="${html(match.id)}" ${locked?'disabled':''}>Set time &amp; court</button>`:''}`:''}${arrivals.length?`<p>Check-in needed: ${html(arrivals.join(' · '))}.</p>${(divisionComplete()?[]:arrivals).map(name=>`<button type="button" class="secondary" data-desk-match-arrival="${html(match.id)}" data-name="${html(name)}" ${locked?'disabled':''}>Check in ${html(name)}</button>`).join('')}`:''}`
 }
 function resultActions(match:EventDay['plan']['matches'][number],locked:boolean){
  if(match.winner)return `<p tabindex="-1" data-desk-result-summary>${html([match.winner+' won',tennisMatchScoreText(match.score,match.outcome)].filter(Boolean).join(' · '))}</p>`
  return openMatch&&day&&match.ready!==false&&eventMatchPhase(day,match)==='on_court'&&day.plan.divisions.find(division=>division.id===day!.plan.division)?.status==='scheduled'?`<button type="button" class="secondary" data-desk-result="${html(match.id)}" ${locked?'disabled':''}>Record result</button>`:''
 }
 function recordedResultHtml(){
  const match=recordedMatch()
  return match?`<p tabindex="-1" role="status" data-desk-result-receipt><strong>Result recorded</strong><br>${html(match.a+' vs '+match.b)}<br>${html([match.winner+' won',tennisMatchScoreText(match.score,match.outcome)].filter(Boolean).join(' · '))}</p><button type="button" class="secondary" data-desk-show-result="${html(match.id)}">Show finished match</button>`:''
 }
 function body(){
  if(!day)return ''
  const locked=busy||!!pending||divisionComplete()
  if(view==='arrivals')return `<p>For doubles, check in the entry only when both players are here.</p><ul class="event-day-list">${day.entrants.map(name=>{const checked=day!.arrivals.some(a=>a.name===name&&a.checkedIn);return `<li data-desk-row data-desk-arrival-row="${html(name)}" data-desk-arrival-status="${checked?'checked_in':'outstanding'}" data-desk-name="${html(deskSearchKey(name))}"><strong>${html(name)}</strong><span>${checked?'Checked in':'Not checked in'}</span>${divisionComplete()?'':`<button type="button" class="secondary" data-desk-arrival="${html(name)}" ${locked?'disabled':''}>${checked?'Undo check-in':'Check in'}<span class="sr-only"> ${html(name)}</span></button>`}</li>`}).join('')}</ul>`
  if(view==='entries'){
   const selectedDivision=day.plan.divisions.find(d=>d.id===day!.plan.division)!
   return `<p class="entry-desk-intro">Review withdrawals, waitlists and partner changes before publishing the draw.</p><ul class="event-day-list entry-review-list">${day.entries.map(entry=>tournamentDeskEntryCardHtml(entry,selectedDivision.name,selectedDivision.status==='open',locked)).join('')}</ul>${!day.entries.length?'<p>No entry records are available for this division.</p>':''}`
  }
  const matches=[...day.plan.matches].sort((a,b)=>['on_court','called','ready','waiting','finished'].indexOf(eventMatchPhase(day!,a))-['on_court','called','ready','waiting','finished'].indexOf(eventMatchPhase(day!,b))||a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id))
  return `${divisionComplete()?seedAdvice(matches):''}<p>Division totals: ${matches.filter(m=>eventMatchPhase(day!,m)==='ready').length} ready · ${matches.filter(m=>eventMatchPhase(day!,m)==='on_court').length} on court</p><ul class="event-day-list tournament-desk-matches">${matches.map(match=>{
   const phase=eventMatchPhase(day!,match)
   return `<li data-desk-row data-desk-match="${html(match.id)}" data-desk-phase="${phase}" data-desk-name="${html(deskSearchKey(match.a+' '+match.b+' '+match.court))}">
    <div class="fixture-heading"><p class="competition-date">${html(match.label)}</p><span class="competition-phase" data-phase="${phase}">${deskMatchPhases[phase]}</span></div>
    ${competitionOpponentsHtml(match.a,match.b,'h3')}
    ${competitionScheduleHtml(match.date?formatCalendarDay(match.date):'Date needed',match.time?formatTournamentEventTime(match.time):'Time needed',tournamentCourtLabel(match.court)||'Court needed','Court')}
    ${phase==='waiting'?waitingDetails(match,locked):''}${resultActions(match,locked)}
    ${!divisionComplete()&&(phase==='ready'||phase==='called')?`<button type="button" class="secondary" data-desk-call="${html(match.id)}" data-state="${phase==='ready'?'called':'on_court'}" ${locked?'disabled':''}>${phase==='ready'?'Call match':'Start match'}</button>`:''}
    ${openMatch&&!divisionComplete()&&!match.winner&&match.date&&match.time&&match.court&&(phase==='ready'||phase==='waiting')?`<button type="button" class="secondary" data-desk-reschedule="${html(match.id)}" ${locked?'disabled':''}>Change time &amp; court</button>`:''}
    ${!divisionComplete()&&(phase==='called'||phase==='on_court')?`<button type="button" class="secondary" data-desk-call="${html(match.id)}" data-state="queued" ${locked?'disabled':''}>Return to queue</button>`:''}
    <button type="button" class="secondary" data-desk-ack="${html(match.id)}" ${locked?'disabled':''}>Schedule confirmations</button>
   </li>`
  }).join('')}</ul>${!matches.length?'<p>Publish a reviewed draw to create the match queue.</p>':''}`
 }
 function pendingSummary(){
  if(!pending)return ''
  if(pending.action==='arrival')return (pending.checkedIn?'Check in: ':'Undo check-in: ')+pending.name
  if(pending.action==='registration')return (editing?.one??'Entry')+(pending.partner?' / '+pending.partner:'')
  return (pending.status==='called'?'Call match':pending.status==='on_court'?'Start match':'Return to queue')+': '+(courtReview?.match.label??pending.match)
 }
 function pendingDetails(){
  if(!pending)return ''
  if(pending.action==='registration'){
   const status=deskEntryStates[pending.state],previous=editing&&editing.status!==pending.state?deskEntryStates[editing.status]+' → ':''
   return `<section class="entry-review-card entry-desk-review" aria-label="Entry change being reviewed"><div class="entry-review-heading"><small>Proposed change</small><span class="entry-review-status">${attempted?'Save not confirmed':'Not yet saved'}</span></div><dl class="entry-review-facts"><div><dt>Entry status</dt><dd>${html(previous+status)}</dd></div>${editing?.paired&&editing.two!==pending.partner?`<div><dt>Partner change</dt><dd>${html(editing.two+' → '+pending.partner)}</dd></div>`:''}${pending.partnerRating!==null?`<div><dt>Partner level</dt><dd>${pending.partnerRating.toFixed(1)} · Organizer provided</dd></div>`:''}</dl><div class="entry-desk-player-note"><strong>Note to player</strong><p>${html(pending.note)}</p></div><p class="entry-review-note">Fees and payments stay unchanged.</p></section>`
  }
  if(pending.action==='arrival')return pending.checkedIn?'<p>For doubles, check in only when both players are here.</p>':'<p>Remove this entry’s check-in. Match details stay unchanged.</p>'
  const reviewed=courtReview,match=reviewed?.match
  const zone=reviewed?nativeCompetitionTimeZones[reviewed.zone as keyof typeof nativeCompetitionTimeZones]:undefined
  const context=reviewed&&match?`<div class="tournament-court-review" role="group" aria-label="Match being reviewed"><p><strong>${html(match.a)} vs ${html(match.b)}</strong></p><p class="rating-context">${html(reviewed.divisionName)}<br>${html(formatCalendarDay(match.date))}<br>${html(formatTournamentEventTime(match.time))}${reviewed.zone?' · '+html(zone?zone+' time':reviewed.zone):''}</p><p class="tournament-court-review-court"><strong>${html(tournamentCourtLabel(match.court)||'Court to be confirmed')}</strong></p></div>`:''
  return context+(pending.status==='queued'?'<p>Return this match to the queue. Its scheduled time and court stay unchanged.</p>':'<p>Calling or starting a match requires both entries checked in and an available court.</p>')
 }
 function render(){
  if(!active())return
  const entryView=!!editing||pending?.action==='registration'||!pending&&view==='entries'
  dialog.classList.toggle('entry-review-dialog',entryView)
  dialog.classList.toggle('entry-desk-dialog',entryView)
  dialog.innerHTML=`<header class="competition-header"><button type="button" class="secondary" data-desk-back ${busy?'disabled':''}>${pending||editing?'Back':'Back to draw'}</button>${!pending&&!editing?`<button type="button" class="secondary" data-desk-refresh ${busy?'disabled':''}>Refresh</button>`:''}</header><div class="competition-hero"><small>Tournament operations</small><h2 tabindex="-1">${leaving?'Leave this change?':pending?'Review desk change':editing?'Manage entry':'Event day'}</h2>${day?`<p>${html(day.plan.name)}</p>`:''}</div><p role="${failed?'alert':'status'}">${html(notice)}</p>${recordedResultHtml()}${leaving?`<p>${attempted?'This change may already be saved. Check it before making another change.':'Your unfinished entry change will be discarded.'}</p><button type="button" data-desk-keep>Keep change</button><button type="button" class="secondary" data-desk-discard>Discard and refresh desk</button>`:pending?`<p class="training-note">${html(pendingSummary())}</p>${pendingDetails()}<p>${attempted?'This change may already be saved. Check the saved change before retrying.':'Nothing is saved until you choose Save reviewed change.'}</p>${attempted?'<button type="button" class="secondary" data-desk-check>Check saved change</button>':''}<button type="button" data-desk-save ${busy||attempted&&!retryAllowed?'disabled':''}>${attempted?'Retry same change':'Save reviewed change'}</button>`:editing?entryForm():day?`<label>Division<select data-desk-division ${busy?'disabled':''}>${day.plan.divisions.map(d=>`<option value="${html(d.id)}" ${d.id===day!.plan.division?'selected':''}>${html(d.name)}</option>`).join('')}</select></label><button type="button" class="secondary" data-desk-overview ${busy?'disabled':''}>All divisions</button><nav class="competition-tabs" aria-label="Event desk views">${Object.entries({courts:'Courts',arrivals:'Check-in',entries:'Entries'}).map(([value,label])=>`<button type="button" class="secondary" data-desk-view="${value}" aria-pressed="${view===value}" ${busy?'disabled':''}>${label}</button>`).join('')}</nav>${divisionComplete()?'<p role="status" data-desk-complete>This division is complete. Check-in and court calls are closed. You can still review arrivals and results.</p>':''}<label>Find an entry or court<input type="search" data-desk-search value="${html(query)}" maxlength="120" ${busy?'disabled':''}></label>${courtFilters()}${arrivalFilters()}${entryFilters()}<button type="button" class="secondary" data-desk-clear hidden ${busy?'disabled':''}>Clear filters</button><p data-desk-filter-summary aria-live="polite" aria-atomic="true"></p><p data-desk-empty hidden>${view!=='courts'?'No entries match these filters.':'No entries or matches match these filters.'}</p>${body()}`:''}`
  const backButton=dialog.querySelector<HTMLButtonElement>('[data-desk-back]')
  if(!editing&&!leaving&&(pending?pending.action==='court':view==='courts')){
   dialog.querySelector('.competition-header')?.classList.add('competition-header-compact')
   dialog.querySelector('.competition-hero')?.classList.add('competition-hero-compact')
  }
  if(backButton&&courtOverviewReturn&&!pending&&!editing&&!leaving){backButton.textContent='Back to courts';if(busy&&!attempted)backButton.disabled=false}
  dialog.querySelector<HTMLButtonElement>('[data-desk-overview]')?.addEventListener('click',click=>{const button=click.currentTarget as HTMLButtonElement;if(live(button))openOverview(button)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-desk-schedule],[data-desk-result],[data-desk-reschedule]').forEach(button=>{button.onclick=()=>{
   if(!live(button)||!day||pending||editing||leaving||acknowledgement?.isOpen()||!openMatch)return
   const result=button.hasAttribute('data-desk-result'),reschedule=button.hasAttribute('data-desk-reschedule'),match=day.plan.matches.find(match=>match.id===(result?button.dataset.deskResult:reschedule?button.dataset.deskReschedule:button.dataset.deskSchedule))
   if(!match||match.winner||day.plan.divisions.find(division=>division.id===day!.plan.division)?.status!=='scheduled')return
   if(result?(match.ready===false||eventMatchPhase(day,match)!=='on_court'):reschedule?(!match.date||!match.time||!match.court||!['ready','waiting'].includes(eventMatchPhase(day,match))):(eventMatchPhase(day,match)!=='waiting'||match.date&&match.time&&match.court))return
   const action=result?'result':'schedule'
   matchReturn={match:match.id,prefer:action,scroll:dialog.scrollTop}
   const selection:TournamentDeskMatchTarget=result?{division:day.plan.division,match:match.id,action:'result',sides:[match.a,match.b],slot:[match.date,match.time,match.court]}:reschedule?{division:day.plan.division,match:match.id,action:'reschedule',revision:day.plan.revision,sides:[match.a,match.b],slot:[match.date,match.time,match.court]}:{division:day.plan.division,match:match.id}
   matchTool=openMatch(selection,button,didChange=>{
    matchTool=null;if(!currentDesk())return
    resultReceipt=didChange&&result?{division:selection.division,match:selection.match}:null
    changed ||=didChange;if(matchReturn)matchReturn.prefer=didChange?undefined:action
    void load()
   })
   if(!matchTool)matchReturn=null;else resultReceipt=null
  }})
  dialog.querySelector<HTMLButtonElement>('[data-desk-show-result]')?.addEventListener('click',event=>{
   const button=event.currentTarget as HTMLButtonElement,match=recordedMatch()
   if(!live(button)||button.closest('[hidden]')||!match||button.dataset.deskShowResult!==match.id)return
   if(!deskSearchKey(match.a+' '+match.b+' '+match.court).includes(deskSearchKey(query)))query=''
   queueFilter='finished';matchReturn={match:match.id,scroll:dialog.scrollTop};resultReceipt=null;render();restoreMatch()
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-desk-match-arrival]').forEach(button=>{button.onclick=()=>{
   if(!active()||busy||pending||editing||leaving||acknowledgement?.isOpen()||button.disabled||!button.isConnected||!dialog.contains(button)||view!=='courts'||!day)return
   const match=day.plan.matches.find(match=>match.id===button.dataset.deskMatchArrival),name=button.dataset.name
   if(!match||!name||eventMatchPhase(day,match)!=='waiting'||match.ready===false||![match.a,match.b].every(name=>day!.entrants.includes(name))||![match.a,match.b].includes(name)||day.arrivals.some(arrival=>arrival.name===name&&arrival.checkedIn))return
   matchReturn={match:match.id,name,scroll:dialog.scrollTop};review({action:'arrival',name,checkedIn:true})
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-desk-ack]').forEach(button=>{button.onclick=()=>{if(!live(button)||!day||acknowledgement?.isOpen())return;acknowledgement=openScheduleAcknowledgement(client,owner,'tournament',day.plan.division+':'+button.dataset.deskAck,active,send,button,undefined,{returnLabel:'Back to event day'})}})
  dialog.querySelector('[data-desk-back]')?.addEventListener('click',event=>{const button=event.currentTarget as HTMLButtonElement;if(live(button)||active()&&busy&&courtOverviewReturn&&!pending&&!attempted&&!editing&&!leaving&&!acknowledgement?.isOpen()&&button.isConnected&&dialog.contains(button)&&!button.disabled)back()})
  dialog.querySelector('[data-desk-refresh]')?.addEventListener('click',event=>{if(live(event.currentTarget as HTMLElement))void load()})
  dialog.querySelector('[data-desk-save]')?.addEventListener('click',event=>{if(live(event.currentTarget as HTMLElement)&&pending)void load(pending)})
  dialog.querySelector('[data-desk-check]')?.addEventListener('click',event=>{if(live(event.currentTarget as HTMLElement))void load(undefined,true)})
  dialog.querySelector('[data-desk-keep]')?.addEventListener('click',event=>{if(!live(event.currentTarget as HTMLElement))return;leaving=false;render();focus()})
  dialog.querySelector('[data-desk-discard]')?.addEventListener('click',event=>{if(!live(event.currentTarget as HTMLElement))return;leaving=false;pending=null;courtReview=null;editing=null;fields=null;attempted=false;void load()})
  dialog.querySelector<HTMLSelectElement>('[data-desk-division]')?.addEventListener('change',e=>{const select=e.currentTarget as HTMLSelectElement;if(!live(select)||!day?.plan.divisions.some(division=>division.id===select.value))return;division=select.value;query='';queueFilter='all';arrivalFilter='all';entryFilter='all';arrivalReturn=null;entryReturn=null;matchReturn=null;resultReceipt=null;void load()})
  dialog.querySelectorAll<HTMLButtonElement>('[data-desk-view]').forEach(button=>{button.onclick=()=>{if(!live(button)||pending||editing||leaving||!['courts','arrivals','entries'].includes(button.dataset.deskView??''))return;view=button.dataset.deskView as typeof view;query='';arrivalReturn=null;entryReturn=null;matchReturn=null;resultReceipt=null;render();focus()}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-desk-arrival]').forEach(button=>{button.onclick=()=>{
   if(!live(button)||pending||editing||leaving||view!=='arrivals'||!day)return
   const name=button.dataset.deskArrival
   if(!name||!day.entrants.includes(name))return
   arrivalReturn={name,scroll:dialog.scrollTop};review({action:'arrival',name,checkedIn:!day.arrivals.some(a=>a.name===name&&a.checkedIn)})
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-desk-call]').forEach(button=>{button.onclick=()=>{if(!live(button))return;review({action:'court',match:button.dataset.deskCall!,status:button.dataset.state} as DeskAction)}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-desk-entry]').forEach(button=>{button.onclick=()=>{
   if(!live(button)||pending||editing||leaving||view!=='entries'||!day||day.plan.divisions.find(d=>d.id===day!.plan.division)?.status!=='open')return
   const entry=day.entries.find(entry=>entry.id===button.dataset.deskEntry)
   if(!entry)return
   entryReturn={id:entry.id,division:day.plan.division,scroll:dialog.scrollTop};editing=entry
   fields={partner:entry.two,partnerRating:'',state:entry.status==='pending'?'':entry.status,note:'',confirmed:false};original=JSON.stringify(fields);render();focus()
  }})
  dialog.querySelector('form')?.addEventListener('input',e=>{const el=e.target as HTMLInputElement;if(live(e.currentTarget as HTMLElement)&&fields&&el.name in fields)fields={...fields,[el.name]:el.type==='checkbox'?el.checked:el.value}})
  dialog.querySelector('form')?.addEventListener('change',e=>{const el=e.target as HTMLInputElement;if(live(e.currentTarget as HTMLElement)&&fields&&el.name in fields)fields={...fields,[el.name]:el.type==='checkbox'?el.checked:el.value}})
  dialog.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();if(!live(e.currentTarget as HTMLElement)||!editing||!fields)return;try{if(!['confirmed','waitlisted','withdrawn'].includes(fields.state))throw Error('Choose an entry decision.');if(fields.state==='confirmed'&&!fields.confirmed||editing.paired&&fields.partner!==editing.two&&(!fields.confirmed||!fields.partnerRating))throw Error('Confirm partner permission, eligibility and the new partner’s level.');review({action:'registration',id:editing.id,state:fields.state,partner:fields.partner,partnerRating:fields.partnerRating?Number(fields.partnerRating):null,note:fields.note,confirmed:fields.confirmed} as DeskAction)}catch(error){notice=error instanceof Error?error.message:'Check entry details.';failed=true;render()}})
  const filter=()=>{
   const rows=Array.from(dialog.querySelectorAll<HTMLElement>('[data-desk-row]')),hasFilter=!!query.trim()||view==='courts'&&queueFilter!=='all'||view==='arrivals'&&arrivalFilter!=='all'||view==='entries'&&entryFilter!=='all'
   let count=0
   for(const row of rows){row.hidden=!row.dataset.deskName?.includes(deskSearchKey(query))||view==='courts'&&queueFilter!=='all'&&row.dataset.deskPhase!==queueFilter||view==='arrivals'&&arrivalFilter!=='all'&&row.dataset.deskArrivalStatus!==arrivalFilter||view==='entries'&&entryFilter!=='all'&&row.dataset.deskEntryStatus!==entryFilter;if(!row.hidden)count++}
   const empty=dialog.querySelector<HTMLElement>('[data-desk-empty]');if(empty){empty.hidden=count>0||!hasFilter||rows.length===0;if(view==='arrivals')empty.textContent=arrivalFilter==='outstanding'&&!query.trim()&&rows.length>0&&rows.every(row=>row.dataset.deskArrivalStatus==='checked_in')?'All entries are checked in. Clear filters to review them.':'No entries match these filters.'}
   const summary=dialog.querySelector<HTMLElement>('[data-desk-filter-summary]');if(summary)summary.textContent=`Showing ${count} of ${rows.length} ${view==='courts'?'matches':'entries'}.`
   const clear=dialog.querySelector<HTMLButtonElement>('[data-desk-clear]');if(clear)clear.hidden=!hasFilter
  }
  const canFilter=(control:HTMLElement)=>live(control)&&!pending&&!editing&&!leaving
  dialog.querySelector<HTMLSelectElement>('[data-desk-phase]')?.addEventListener('change',event=>{
   const select=event.currentTarget as HTMLSelectElement
   if(!canFilter(select)||select.disabled||view!=='courts'||select.value!=='all'&&!Object.hasOwn(deskMatchPhases,select.value))return
   queueFilter=select.value as typeof queueFilter;filter()
  })
  dialog.querySelector<HTMLSelectElement>('[data-desk-arrival-filter]')?.addEventListener('change',event=>{
   const select=event.currentTarget as HTMLSelectElement
   if(!canFilter(select)||view!=='arrivals'||!['all','outstanding','checked_in'].includes(select.value))return
   arrivalFilter=select.value as typeof arrivalFilter;filter()
  })
  dialog.querySelector<HTMLSelectElement>('[data-desk-entry-filter]')?.addEventListener('change',event=>{
   const select=event.currentTarget as HTMLSelectElement
   if(!canFilter(select)||view!=='entries'||select.value!=='all'&&!Object.hasOwn(deskEntryStates,select.value))return
   entryFilter=select.value as typeof entryFilter;filter()
  })
  dialog.querySelector<HTMLInputElement>('[data-desk-search]')?.addEventListener('input',event=>{const input=event.currentTarget as HTMLInputElement;if(canFilter(input)){query=input.value;filter()}})
  dialog.querySelector<HTMLButtonElement>('[data-desk-clear]')?.addEventListener('click',event=>{
   const button=event.currentTarget as HTMLButtonElement;if(!canFilter(button)||button.disabled)return
   query='';if(view==='courts')queueFilter='all';if(view==='arrivals')arrivalFilter='all';if(view==='entries')entryFilter='all'
   const input=dialog.querySelector<HTMLInputElement>('[data-desk-search]'),select=dialog.querySelector<HTMLSelectElement>('[data-desk-phase],[data-desk-arrival-filter],[data-desk-entry-filter]')
   if(input)input.value='';if(select)select.value='all';filter();(select??input)?.focus({preventScroll:true})
  });filter()
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);dialog.showModal();void load();return {dispose,back,isOpen:()=>!disposed}
}
