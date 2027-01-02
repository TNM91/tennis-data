import {seasonTarget} from './season-outlook'
import {createScoreDashboard} from './captain-score-dashboard'
import {seasonLineupBook} from './season-lineup-drafts'
import {mountSharedSeason,seasonRequest,watchRequest,hubRequest} from './shared-season'
import {seasonLaunch} from './season-launch'
import {mountSeason,seasonDrafts} from './season-drafts'
import {openLineupBoard} from './lineup-board'
import {connectMatchAlerts} from './team-match-alert-options'
import {lineupInsights,seasonStats} from './team-season'
import {tryPair,type PairPlan} from './season-performance'
import {opponentHistory} from './season-matchup'
import {assignmentPrompt,lineupCard} from './captain-lineup-card'
import {openLineupCard} from './captain-lineup-card-view'
import {sameFixture} from '../../lib/captain-season-setup'
import {captainHistoryLoader} from './team-results-view'
import {captainCoverLoader,type CoverDetails} from './captain-cover'
import type {TeamResults} from '../../lib/team-results-contract'
import type {SupabaseClient} from '@supabase/supabase-js'
import {loadPracticePairs} from './lineup-practice'
import {privateTeamRoomId,teamLeagueLabel} from '../../lib/private-team-contract'
import {formatCalendarDay} from '../../lib/calendar-date'
import {nextMatchTime,venueZoneName} from './team-match-time'
export {nextMatchTime} from './team-match-time'
import {readTeamNextMatchChange,type ReviewedNextMatch,type TeamNextMatchChange} from '../../lib/team-fixtures-contract'
import {maxTeamLineupCourts,readTeamLineupChange,type MatchLineupCourt,type TeamLineupChange,type TeamLineupReplyChange,type LineupReplyChoice} from '../../lib/team-match-lineup-contract'
import {isTeamMatchChoice,teamReplyLabels,type TeamMatchReplies,type TeamMatchReplyChange} from '../../lib/team-match-replies-contract'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {html} from './match-details'
import {calendarMatchExport,calendarMatchVenueHref,shiftCalendarDay} from './calendar-data'
import {Browser} from './native-browser'
import {exportCoachFile} from './native-coach-files'
import {warmupPlan} from './team-day-insights'
import {bindCourtFocus} from './court-focus'
import {courtLabels,matchLineupFields,matchLineupMessage,plannedLineupHtml,lineupNames} from './team-match-lineup'
import {courtCheckInRequest,saveTeamLineupReplyRequest,saveTeamMatchLineupRequest,teamMatchRepliesRequest} from './team-match-replies-data'
import {canImportTeamSeason,teamNextMatchRequest,TeamNextMatchError,type TeamMatchRoom,type TeamNextMatchSchedule} from './team-room-data'
import {openCaptainImport} from './captain-import-view'
import {matchDayDraft,type SeasonHandoff} from './season-handoff'
import type {TacticalBoardReference} from '../../lib/tactical/board-reference'
import {TacticsLibrary} from './coach-tactics-data'
import {openSharedTactics} from './shared-tactics-view'
import {courtPriorities,ownSharedCourtHtml, teamMatchReadiness, teamReadinessHtml, type ReadinessAction, type TeamMatchSection} from './team-match-readiness'
import {availableLineupReserves,lineupAssignmentFollowups,lineupAvailabilityFollowup,lineupConfirmationReminder,lineupPlayerConfirmationReminder,lineupConfirmationSummary,lineupPublicationHtml,lineupPublishComparison,lineupPublishPreviewHtml,setLineupResponseView,type LineupResponseView} from './team-lineup-publication'
import {lineupReplacementContext,lineupReplacementHtml,lineupReplacementTarget,replaceLineupPlayer,type LineupReplacementTarget} from './team-lineup-replacement'
import {lineupSwapContext,lineupSwapReviewHtml,swapLineupPlayers,type LineupSwapReview} from './team-lineup-swap'
import {lineupCheckHtml} from './lineup-preflight'
import {privateCourtReviewNavigationHtml,privateLineupReview,privateLineupReviewHtml} from './team-lineup-private-review'
import {captainMatchStatus} from './captain-match-status'
import {playerAssignmentSnapshot,playerAssignmentChanges,playerAssignmentUpdateHtml,type PlayerAssignmentUpdate} from './player-assignment-review'
import {mountMatchStrength} from './match-strength-view'
import {saveMatchStrength} from './team-match-replies-data'
import {matchReplyRosterHtml,setMatchRosterFilter,type MatchRosterFilter} from './team-match-availability'
import {openTeamMatchReminder} from './team-match-reminder-view'
import {firstPartyBuild} from './build-scope'
import {teamResultScorecardKey} from '../../lib/team-results-contract'
import type {TeamScoreDraftSession} from './team-score-drafts'
import {openCaptainShare} from './captain-match-share'
import {openMatchGamePlan} from './match-game-plan-view'
import {openMatchBackups} from './match-backups-view'
import {openCaptainPlanReview} from './captain-plan-review'
import {openMatchChecklist} from './match-checklist-view'
import {backupStore,matchDayLineupGuard,withdrawalDraft,type WithdrawalSwap} from './match-backups'
import {openCourtNames} from './captain-court-names'
import {captainBackupsRequest,matchDeskRequest,type MatchDesk} from './team-match-replies-data'
import {lineupAccessButton,openLineupEditors} from './team-lineup-editors'
import {requestMatchDay} from './team-live-day'
import {courtArrivalLabels,isCourtArrival,type CourtArrival,type CourtCheckInChange} from '../../lib/native-team-court-check-in'
import {bindCourtOverview,showCourtBackups,courtCheckInBoardHtml,courtCheckInChange,courtCheckInControlsHtml} from './team-court-check-in'
import './team-match-readiness.css'
import websiteUi from '../generated/website-ui.json'


export function teamNextMatchHtml(match:ReviewedNextMatch){
 return `<strong>${match.side==='home'?'Home · ':match.side==='away'?'Away · ':''}vs ${html(match.opponent)}</strong>
  <p>${html(formatCalendarDay(match.date,false))} · ${html(nextMatchTime(match)||'Time to be confirmed')}</p>
  <p>${html(match.facility||'Court to be confirmed')}</p>`
}

const publishedNotice='Lineup published. Assigned players can confirm in Next match.'
const privateNotice='Private lineup saved. Your published lineup is unchanged.'
const matchSlot=(match:ReviewedNextMatch)=>[
 formatCalendarDay(match.date,false),nextMatchTime(match)||'Time to be confirmed',match.facility||'Court to be confirmed',
].join(' · ')

function matchRepliesHtml(replies:TeamMatchReplies,busy:boolean,pending:boolean,expanded:boolean,canRemind:boolean){
 const choices=Object.entries(teamReplyLabels)
 return `<section class="team-match-replies" aria-labelledby="team-match-replies-title">
  <h3 id="team-match-replies-title" tabindex="-1">Can you play?</h3>
  <div class="team-match-reply-actions">${choices.map(([choice,label])=>
   `<button type="button" class="secondary" data-match-reply="${choice}" aria-pressed="${replies.own?.choice===choice}" ${busy||pending?'disabled':''}>${label}</button>`).join('')}</div>
  ${firstPartyBuild&&replies.own?.choice==='in'&&replies.strength&&!busy&&!pending?'<div data-strength-slot></div>':''}
  ${matchReplyRosterHtml(replies,expanded,canRemind,canRemind&&firstPartyBuild)}
 </section>`
}

export type PublishedDayEntry={fromMatch:'scores'|'check-in';revision:string;lineupVersion:string}
export function openTeamNextMatch(client:SupabaseClient,owner:string,room:TeamMatchRoom,current:()=>boolean,
 onClose:(changed:boolean,message?:string,kind?:'lineup'|'schedule'|'sub',day?:PublishedDayEntry)=>void,canDraftUpdate:()=>boolean,
 {previousMatch,calendarSchedule,openResults,focusSection,briefAssignment,subReview,seasonReminder,shortageId,reviewDate,remindedRevision,remindedLineupVersion,seasonPlan,seasonStart,seasonLineupId,scoreDrafts,backupStamp,verifyCaptain,daySource}:{
  daySource?:'My Lab'|'team chat'|'Calendar'
  briefAssignment?:PlayerAssignmentUpdate['before']
  verifyCaptain?:(current:()=>boolean)=>Promise<boolean>
  backupStamp?:string
  scoreDrafts?:TeamScoreDraftSession
  seasonStart?:'schedule'|'answers'|'lineups'
  seasonLineupId?:string
  seasonPlan?:SeasonHandoff|PairPlan
  previousMatch?:ReviewedNextMatch;calendarSchedule?:TeamNextMatchSchedule;openResults?:(fixtureId?:string,correctionRevision?:string)=>void;focusSection?:TeamMatchSection
  subReview?:WithdrawalSwap&{revision:string}
  shortageId?:string;reviewDate?:string;seasonReminder?:boolean;remindedRevision?:string;remindedLineupVersion?:string
 }={}){
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog team-next-match-dialog team-match-planning-sheet'
 dialog.setAttribute('aria-label','Next match')
 document.body.append(dialog)
 const localZone=Intl.DateTimeFormat().resolvedOptions().timeZone
 let disposed=false,busy=false,changed=false,notice='',removing=false
 let wasHidden=document.visibilityState!=='visible',needsRecheck=false
 const returnNote='Match details and replies may have changed while you were away. Reload when you’re ready.'
 let schedule:TeamNextMatchSchedule|null=null,draft:ReviewedNextMatch|null=null,pending:TeamNextMatchChange|null=null
 const resumeMessage=()=>draft&&!pending?'Your edits are still here. Check the match details before saving for the team.':returnNote
 let replies:TeamMatchReplies|null=null,pendingReply:TeamMatchReplyChange|null=null
 let matchDesk:MatchDesk|undefined
 let lineup:MatchLineupCourt[]|null=null
 let withdrawal:WithdrawalSwap|undefined
 let fromSeason:SeasonHandoff|undefined
 let replacementTarget:LineupReplacementTarget|null=null
 let swapReview:LineupSwapReview|null=null
 let pendingLineup:TeamLineupChange|null=null,lineupConflict=false
 let publicationReview:TeamLineupChange|null=null,confirmationReview:TeamLineupReplyChange|null=null,pendingConfirmation:TeamLineupReplyChange|null=null
 let pendingCheckIn:CourtCheckInChange|null=null
 let assignmentUpdate:PlayerAssignmentUpdate|null=null
 let confirmationReceipt:LineupReplyChoice|null=null
 let returnFromOwnAvailability=false
 let previousSlot:ReviewedNextMatch|null=null
 let scheduleAnnouncement:{revision:string;previous:ReviewedNextMatch}|null=null
 let rosterExpanded=false
 let rosterFilter:MatchRosterFilter='all'
 const boardPlans:MatchLineupCourt[][]=[]
 let history:TeamResults|undefined,comparison:MatchLineupCourt[]|undefined
 let privateReviewExpanded=false
 let reviewingPrivateCourt:number|null=null
 let responseView:LineupResponseView='attention'
 let responseViewRevision:string|null=null
 let reminderReloadNotice=''
 let entrySection=focusSection
 let readinessReturn: 'time'|'venue'|'lineup'|'confirmations'|null=null
 type AssignmentReviewReturn={revision:string;version:string;profileId:string;court:string;view:LineupResponseView;scroll:number;offset:number;fromReadiness?:boolean}
 let assignmentReviewReturn:AssignmentReviewReturn|null=null
 let tacticsChoice:TacticalBoardReference|null|undefined
 let boardOptions:{name:string;reference:TacticalBoardReference}[]|undefined
 let tacticsViewer:ReturnType<typeof openSharedTactics>|null=null
 let reminderView:ReturnType<typeof openTeamMatchReminder>|null=null
 let importView:ReturnType<typeof openCaptainImport>|null=null
 let boardBack:(()=>void)|undefined
 let editingDirty=false,leavePrompt:HTMLDialogElement|null=null
 const active=()=>!disposed&&current()
 let loadBackupHistory=captainHistoryLoader(client,owner,room,active)
 let loadCover=captainCoverLoader(client,owner,room,active,loadBackupHistory)
 let positions:CoverDetails['positions']
 async function backupDetails(){
  const loader=loadCover
  const details=await loader()
  if(!active()||loader!==loadCover||needsRecheck)return {}
  history=details.history??history
  positions=details.positions??positions
  return {history,positions}
 }
 let captainSheet:{close:()=>void;dispose:()=>void;invalidate?:()=>void}|undefined
 const scoreChecks=room.captainPlan!=='free'&&firstPartyBuild&&room.manualFixture&&openResults?createScoreDashboard(client,owner,room,dialog,active,(fixture,revision)=>{
  if(!active()||busy||needsRecheck)return
  close()
  if(disposed)openResults(fixture,revision)
 }):undefined
 const dispose=()=>{disposed=true;scoreChecks?.dispose();captainSheet?.dispose();document.removeEventListener('visibilitychange',onVisibility);leavePrompt?.remove();leavePrompt=null;tacticsViewer?.dispose();reminderView?.dispose();importView?.dispose();dialog.remove()}
 function onVisibility(){
  if(!active())return
  if(document.visibilityState!=='visible'){wasHidden=true;return}
  if(!wasHidden)return
  wasHidden=false;needsRecheck=true
  captainSheet?.invalidate?.()
  dialog.querySelector('[data-day-launch]')?.remove()
  dialog.querySelector('[data-plan-tools]')?.setAttribute('hidden','')
  dialog.querySelector('[data-open-plan-review]')?.setAttribute('hidden','')
  dialog.querySelector('[data-match-checklist]')?.setAttribute('hidden','')
  scoreChecks?.invalidate()
  if(confirmationReceipt){
   confirmationReceipt=null;notice='';render()
   const note=dialog.querySelector<HTMLElement>('[data-match-return-note]')
   note?.setAttribute('tabindex','-1');note?.focus();note?.scrollIntoView({block:'start'});return
  }
  // Keep form nodes and their caret; returning must not re-render unsaved inputs.
  if(!dialog.querySelector('[data-match-return-note]')){
   const note=document.createElement('p');note.className='rating-context';note.dataset.matchReturnNote='';note.setAttribute('role','note');note.setAttribute('aria-live','polite');note.textContent=resumeMessage()
   dialog.querySelector('.team-invite-heading,.season-planner-top')?.after(note)
  }
  dialog.querySelector<HTMLElement>('.team-court-check-ins')?.setAttribute('hidden','')
  dialog.querySelector<HTMLElement>('.court-priorities')?.setAttribute('hidden','')
  dialog.querySelector<HTMLElement>('[data-open-lineup-card]')?.setAttribute('hidden','')
  dialog.querySelectorAll<HTMLButtonElement>('[data-court-arrival],[data-retry-court-arrival]').forEach(button=>{button.disabled=true})
  const state=dialog.querySelector<HTMLElement>('[data-match-readiness-state]')
  if(state){
   state.dataset.matchReadinessState='unchecked'
   const label=state.querySelector('strong');if(label)label.textContent='Recheck match readiness'
   if(state.nextElementSibling)state.nextElementSibling.textContent=returnNote
   const action=state.closest('section')?.querySelector<HTMLButtonElement>('.team-readiness-primary [data-readiness-action]')
   if(action){action.dataset.readinessAction='reload';if(action.firstChild)action.firstChild.textContent='Recheck match readiness'}
  }
 }
 const returnToMatch=async(fallback='h2')=>{
  fromSeason=undefined
  withdrawal=undefined
  const source=readinessReturn
  const review=assignmentReviewReturn
  const recheck=review&&lineup&&editingDirty&&!needsRecheck&&!lineupConflict&&schedule?.revision===review.revision?schedule:null
  draft=null;lineup=null;replacementTarget=null;swapReview=null;publicationReview=null;confirmationReview=null;editingDirty=false;reviewingPrivateCourt=null;readinessReturn=null;notice=''
  if(recheck){
   // A player may have replied since the captain last checked the replacement.
   busy=true;notice='Checking the latest replies…'
   const request=refreshReplies(recheck)
   render()
   const error=await request
   busy=false
   if(!active()||schedule!==recheck||assignmentReviewReturn!==review)return
   if(!error)notice=''
  }
  render()
  if(restoreAssignmentReviewReturn())return
  focus(source==='confirmations'?'.team-lineup-publication h3':source?`[data-readiness-action="${source}"]`:fallback)
 }
 const close=()=>{
  if(scoreChecks?.back())return
  if(captainSheet){captainSheet.close();return}
  if(importView?.isOpen()){importView.close();return}
  if(reminderView?.isOpen()){reminderView.close();return}
  if(!active()){dispose();return}
  if(tacticsViewer?.isOpen()){tacticsViewer.dispose();return}
  if(dialog.querySelector('dialog.lineup-board[open]')){boardBack?.();return}
  if(leavePrompt){leavePrompt.querySelector<HTMLButtonElement>('[data-keep]')?.click();return}
  if(busy)return
  if(pending||pendingReply||pendingLineup||pendingConfirmation){notice='Retry the same change or reload the match to check whether it saved.';render();focusFeedback();return}
  if(swapReview){cancelSwapReview();return}
  if(replacementTarget?.preview){backToPlayers();return}
  if(replacementTarget){cancelReplacement();return}
  if(confirmationReview){cancelConfirmation();return}
  if(publicationReview){publicationReview=null;notice='';render();focus('[data-review-publication]');return}
  if((draft||lineup)&&editingDirty){
   const previous=document.activeElement instanceof HTMLElement?document.activeElement:null
   const prompt=document.createElement('dialog');leavePrompt=prompt
   prompt.className='team-invite-dialog team-readiness-discard';prompt.setAttribute('aria-label','Keep match edits')
   prompt.innerHTML=`<h2>Keep your edits?</h2><p>${fromSeason?'Discarding this draft clears your court picks. The match and replies stay in Match Day.':'Your unsaved match details or court assignments will be discarded.'}</p><button type="button" data-keep>Keep editing</button><button type="button" class="secondary" data-discard>Discard edits and return to match</button>`
   const keep=()=>{if(leavePrompt!==prompt||!prompt.isConnected)return;prompt.remove();leavePrompt=null;if(active()&&previous?.isConnected)previous.focus({preventScroll:true})}
   prompt.querySelector<HTMLButtonElement>('[data-keep]')!.onclick=keep
   prompt.querySelector<HTMLButtonElement>('[data-discard]')!.onclick=()=>{if(leavePrompt!==prompt||!prompt.isConnected||!active())return;prompt.remove();leavePrompt=null;returnToMatch()}
   prompt.oncancel=event=>{event.preventDefault();keep()}
   dialog.append(prompt);prompt.showModal();prompt.querySelector<HTMLButtonElement>('[data-keep]')!.focus();return
  }
  if(draft||lineup){returnToMatch();return}
  const recheck=calendarSchedule&&(!schedule||needsRecheck||schedule.revision!==calendarSchedule.revision)
  dispose();onClose(changed||!!recheck)
 }
 const focus=(target='h2')=>(dialog.querySelector<HTMLElement>(target)??dialog.querySelector<HTMLElement>('h2'))?.focus({preventScroll:true})
 const focusFeedback=()=>dialog.querySelector<HTMLElement>('[role="status"]')?.focus()
 const restoreAssignmentReviewReturn=()=>{
  const origin=assignmentReviewReturn;assignmentReviewReturn=null
  if(!origin||!active())return false
  const checked=!needsRecheck&&!lineupConflict&&replies?.lineupRoster!==undefined&&replies?.lineupReplies!==undefined
  if(checked&&schedule?.revision===origin.revision&&replies?.sharedLineup?.version===origin.version){
   responseView=origin.view
   const host=dialog.querySelector<HTMLElement>('[data-lineup-followups]')
   if(host)setLineupResponseView(host,responseView)
   if(origin.fromReadiness){
    const shortcut=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-ready-replace]'))
     .find(button=>button.dataset.readyReplace===origin.profileId&&button.dataset.readyLabel===origin.court)
    const target=shortcut??host?.querySelector<HTMLElement>('.lineup-courts h4')
    if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'center'});return true}
   }
   const row=Array.from(dialog.querySelectorAll<HTMLElement>('[data-assignment-player]'))
    .find(row=>row.dataset.assignmentPlayer===origin.profileId&&row.dataset.assignmentCourt===origin.court&&!row.hidden)
   if(row){
    const target=row.querySelector<HTMLButtonElement>('[data-review-lineup-player]:not(:disabled)')??row
    dialog.scrollTop=origin.scroll
    dialog.scrollTop+=row.getBoundingClientRect().top-dialog.getBoundingClientRect().top-origin.offset
    target.focus({preventScroll:true})
    const rect=target.getBoundingClientRect(),bounds=dialog.getBoundingClientRect()
    if(rect.top<bounds.top||rect.bottom>bounds.bottom)target.scrollIntoView({block:'nearest'})
    return true
   }
  }
  const selector=!checked||!schedule?.nextMatch||!replies?.sharedLineup?'[data-match-load]':'.team-lineup-publication h3'
  focus(selector);dialog.querySelector<HTMLElement>(selector)?.scrollIntoView({block:'start'})
  return true
 }
 const cancelConfirmation=()=>{
  if(!active()||busy||pendingConfirmation||!confirmationReview)return
  const choice=confirmationReview.choice
  confirmationReview=null;notice='';render()
  const target=`[data-lineup-reply="${choice}"]`
  focus(target);dialog.querySelector<HTMLElement>(target)?.scrollIntoView({block:'center'})
 }
 const backToPlayers=()=>{
  if(!active()||busy||!replacementTarget?.preview)return
  const id=replacementTarget.preview
  delete replacementTarget.preview
  render()
  dialog.querySelector<HTMLButtonElement>(`[data-choose-lineup-replacement="${CSS.escape(id)}"]`)?.focus()
 }
 const cancelReplacement=()=>{
  const target=replacementTarget
  replacementTarget=null;swapReview=null;notice='';render()
  focus(target?`[data-match-lineup-player="${target.court}:${target.slot}"]`:'[data-match-lineup] h3')
 }
 const cancelSwapReview=()=>{
  const player=swapReview?.other.player
  swapReview=null;notice='';render()
  focus(player?`[data-review-lineup-swap="${player}"]`:'.team-lineup-replacement h3')
 }
 let captain=room.manualFixture&&room.canScheduleMatch
 let jumpToGap=shortageId??reviewDate
 let season=captain&&firstPartyBuild?seasonDrafts(owner,room.id):null
 let selectedDraft:ReviewedNextMatch|null=null
 let startNew=Boolean(captain&&previousMatch)
 const blankMatch=():ReviewedNextMatch=>({opponent:'',date:'',time:'',timeZone:localZone,facility:''})
 const refreshReplies=async(snapshot:TeamNextMatchSchedule)=>{
  replies=null;matchDesk=undefined
  if(!room.manualFixture||!snapshot.nextMatch||!snapshot.revision||!active())return
  try{
   const result=await matchDeskRequest(client,owner,active,room,snapshot.revision)
   replies=result.replies;matchDesk=result.desk
  }
  catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Availability couldn’t load. Reload the match.';return cause instanceof Error?cause:new Error(notice)}
  return null
 }
 const reviewScheduleChange=(before:TeamNextMatchSchedule|undefined,latest:TeamNextMatchSchedule)=>{
  if(!before?.nextMatch||(before.revision===latest.revision&&latest.nextMatch))return
  changed=true
  previousSlot=latest.nextMatch?before.nextMatch:null
  notice=latest.nextMatch?'The team schedule changed. Review the latest match.':'This match is no longer upcoming.'
 }
 const enterFromBrief=()=>{
  const section=entrySection;entrySection=undefined
  if(section==='add'&&schedule&&captain&&room.manualFixture){
   if(schedule.nextMatch){notice='A match has already been scheduled. Review the latest details.';return '[role="status"]'}
   draft=blankMatch()
   return '[name="opponent"]'
  }
  if(!schedule?.nextMatch)return 'h2'
  if(section==='time'||section==='venue'||section==='lineup'){
   if(!captain||!replies?.lineupRoster){notice='Captain access could not be confirmed. Review the match before editing.';return '[role="status"]'}
   if(section==='lineup'){
    if(!replies.savedLineup&&!replies.lineupRoster.some(player=>player.choice!=='out')){
     notice='Availability changed. Review the latest replies before planning.';return '[role="status"]'
    }
    lineup=structuredClone(replies.savedLineup?.courts??[]);readinessReturn='confirmations'
    return '[data-match-lineup] h3'
   }
   if(section==='time'?schedule.nextMatch.time:schedule.nextMatch.facility){
    notice=section==='time'?'The start time is already set. Review the latest match.':'The venue is already set. Review the latest match.'
    return '[role="status"]'
   }
   draft={...schedule.nextMatch};readinessReturn=section
   return section==='time'?'[name="time"]':'[name="facility"]'
  }
  if(section==='availability'&&shortageId&&replies?.team)return '[data-match-reply-roster]>summary'
  // My Lab combines RSVP and lineup. Once the player is in, land on the assigned court.
  if(section==='availability'&&daySource==='My Lab'&&!captain&&!needsRecheck&&replies?.own?.choice==='in'&&
     replies.sharedLineup?.courts.some(court=>court.players.includes(owner)))return '.team-own-court h3'
  if(section==='availability'&&replies)return '#team-match-replies-title'
  // The dialog just read both records. Only skip the extra overview when the
  // assignment the player saw in chat still matches that fresh snapshot.
  if(section==='publication'&&briefAssignment?.court&&!captain&&!needsRecheck){
   const update={before:briefAssignment,after:playerAssignmentSnapshot(schedule,replies,owner)}
   if(briefAssignment.revision!==schedule.revision||briefAssignment.version!==replies?.sharedLineup?.version||
      playerAssignmentChanges(update,nextMatchTime).length){
    assignmentUpdate=update
    notice='The match or your assignment changed. Review the latest details before responding.'
    return '.team-assignment-updates h3'
   }
   if(schedule.revision&&replies?.sharedLineup&&update.after.court&&replies.own?.choice==='in'&&!replies.lineupReply){
    confirmationReview={revision:schedule.revision,version:replies.sharedLineup.version,id:crypto.randomUUID(),expected:null,choice:'confirmed'}
    return '[data-confirmation-heading]'
   }
  }
  if(section==='publication'&&remindedLineupVersion&&replies?.sharedLineup)return '.team-own-court h3'
  return section==='publication'?'.team-lineup-publication h3':'h2'
 }
 const stillAccepted=async(revision:string,version:string,player:string,reserve:string,stamp:string)=>{
  const {day}=await requestMatchDay(client,owner,room,{revision,lineup:{version}},{kind:'read'},active)
  return day?.captain&&day.invitations?.some(i=>i.player===player&&i.reserve===reserve&&i.stamp===stamp&&i.state==='available')
 }
 const previewAccepted=async(review:NonNullable<typeof subReview>,latest:TeamMatchReplies|null)=>{
  const {revision,version,player,reserve,stamp}=review
  const shared=latest?.sharedLineup,saved=latest?.savedLineup
  if(!captain||schedule?.revision!==revision||shared?.version!==version||!saved||!latest?.lineupRoster)return false
  const court=shared.courts.findIndex(c=>c.players.includes(player)),original=shared.courts[court],plan=saved.courts[court]
  if(!plan||!original||original.format!==plan.format||original.players.join()!==plan.players.join())return false
  const target=lineupReplacementTarget(saved.courts,court,plan.players.indexOf(player))
  if(!target||!lineupReplacementContext(saved.courts,latest.lineupRoster,target)?.candidates.some(c=>c.id===reserve))return false
  if(!await stillAccepted(revision,version,player,reserve,stamp)||!active())return false
  lineup=structuredClone(saved.courts)
  replacementTarget={...target,preview:reserve,accepted:{stamp,version}}
  readinessReturn='confirmations'
  return true
 }
 const load=async(plan?:SeasonHandoff|PairPlan)=>{
  let openedPreview=false
  let openBackups=false
  let swapReviewReplies:TeamMatchReplies|undefined
  let pairedCourt:number|undefined
  if(busy||!active())return
  scoreChecks?.invalidate()
  fromSeason=undefined
  withdrawal=undefined
  const recheckAssignments=Boolean(reminderReloadNotice)
  reminderReloadNotice=''
  if(recheckAssignments||remindedLineupVersion)entrySection='publication'
  needsRecheck=false
  const before=schedule??calendarSchedule
  const priorAssignment=!captain&&schedule?.revision&&replies
   ?playerAssignmentSnapshot(schedule,replies,owner):null
  boardPlans.length=0;comparison=undefined;history=undefined
  loadBackupHistory=captainHistoryLoader(client,owner,room,active)
  positions=undefined
  loadCover=captainCoverLoader(client,owner,room,active,loadBackupHistory)
  busy=true;pending=null;pendingReply=null;pendingLineup=null;lineupConflict=false;lineup=null;replacementTarget=null;swapReview=null;editingDirty=false;privateReviewExpanded=false;reviewingPrivateCourt=null
  publicationReview=null;confirmationReview=null;pendingConfirmation=null;assignmentUpdate=null;confirmationReceipt=null;assignmentReviewReturn=null;returnFromOwnAvailability=false
  pendingCheckIn=null
  tacticsChoice=undefined;boardOptions=undefined
  replies=null;draft=null;removing=false;schedule=null;notice='Loading your next match…';render()
  try{
   if(seasonLineupId&&seasonStart==='lineups'){
    const {desk}=await hubRequest(client,owner,active,room,{kind:'desk'})
    if(!desk?.sharedLineups?.some(s=>s.id===seasonLineupId)){
     notice='This draft is no longer available. Check Season lineups in team chat.';return
    }
    captain=true
    room.canScheduleMatch=true
   }
   if(shortageId){
    const plan=await watchRequest(client,owner,active,room,null)
    if(!plan.hours){notice='Shortage alerts are off for this team.';return}
    captain=true
    room.canScheduleMatch=true
   }
   // My Lab knows the team, but not the member's current role. The schedule
   // authorizes its own read. Wait for both before exposing captain controls.
   const [latest,access]=await Promise.all([
    teamNextMatchRequest(client,owner,active,room),
    verifyCaptain?.(active).catch(()=>false),
   ])
   if(!active())return
   if(access!==undefined){
    room.canScheduleMatch=captain=access
    season=captain&&firstPartyBuild?seasonDrafts(owner,room.id):null
    if(!captain)entrySection=entrySection==='add'?undefined:'availability'
    verifyCaptain=undefined
   }
   schedule=latest;notice=''
   if(jumpToGap&&jumpToGap!==schedule.revision)entrySection=undefined
   if(jumpToGap===schedule.revision)jumpToGap=undefined
   if(seasonReminder&&remindedRevision&&schedule.revision!==remindedRevision){
    entrySection=undefined
    return
   }
   if(remindedRevision&&(!schedule.nextMatch||schedule.revision!==remindedRevision)){
    schedule=null
    notice='This reminder is for a match slot that has changed. Check your team’s latest schedule.'
    return
   }
   reviewScheduleChange(before,schedule)
   if(startNew){
    startNew=false
    if(schedule.nextMatch)notice='Your next match is already scheduled.'
    else if(season?.read().some(m=>m.date>=todayDateKey(new Date(),m.timeZone)))notice='Review a season draft or add a match.'
    else draft=blankMatch()
   }
   const repliesError=await refreshReplies(schedule)
   if(backupStamp){
    if(!active())return
    const latest=replies as TeamMatchReplies|null
    if(repliesError||!latest?.lineupRoster||!latest.savedLineup||needsRecheck){
     schedule=null
     notice=repliesError?'Couldn’t check the shared plan. Reload the match.':
      'The saved lineup or your captain access changed. Check the latest match in team chat.'
     return
    }
    captain=true
    room.canScheduleMatch=true
    entrySection='lineup'
    openBackups=true
    return
   }
   if(plan&&'ids' in plan){
    if(!active())return
    if(!captain||!schedule.nextMatch||schedule.revision!==plan.revision||!replies||needsRecheck){
     notice='Couldn’t verify this pair for the next match. Review the schedule and replies.'
     return
    }
    const latest=await captainHistoryLoader(client,owner,room,active,true)().catch(()=>null)
    if(!active())return
    if(!latest){
     notice='Couldn’t verify the pair’s record. Recheck availability in Team results.'
     return
    }
    const stats=seasonStats(latest)
    const proposed=!needsRecheck&&tryPair(plan,stats.pairs,schedule.revision,replies,opponentHistory(schedule.nextMatch,stats)?.together)
    if(!proposed){
     notice='The pairing, replies or lineup changed. Your saved picks are unchanged.'
     return
    }
    history=latest
    lineup=proposed;editingDirty=true;pairedCourt=plan.court
    notice=courtLabels(proposed)[plan.court]+' added to your private draft. Review the lineup before saving.'
    return
   }
   if(plan){
    const draftPlan=captain&&matchDayDraft(plan,schedule,replies)
    if(!draftPlan){
     notice='Couldn’t match the suggestion to an empty lineup. Check the latest match and assignments.'
     return
    }
    lineup=draftPlan.courts;editingDirty=true;fromSeason=plan;entrySection=undefined
    notice=draftPlan.changed?'Replies changed. Check the open spots before saving.':''
    return
   }
   if(subReview){
    const review=subReview;subReview=undefined
    if(review.withdrawal){
     const next=await previewWithdrawal(review,replies).catch(()=>undefined)
     if(!active())return
     if(!next||needsRecheck){
      notice='This withdrawal or backup changed. Check Match Day again before making a swap.'
      return
     }
     withdrawal=review
     lineup=next.courts;editingDirty=true
     if(next.ready)swapReviewReplies=next.replies
     else notice='Backup added to your private draft. Check the other starters before publishing.'
     return
    }
    openedPreview=await previewAccepted(review,replies).catch(()=>false)
    if(!openedPreview)notice='Could not verify this replacement. Check Match Day and the latest lineup before editing.'
    return
   }
   if(priorAssignment&&repliesError===null&&priorAssignment.revision===schedule.revision){
    const after=playerAssignmentSnapshot(schedule,replies,owner)
    if(priorAssignment.version!==after.version&&(priorAssignment.court||after.court)){
     assignmentUpdate={before:priorAssignment,after}
    }
   }
   if(remindedLineupVersion&&repliesError)notice='Couldn’t check your court assignment. Reload the match.'
   if(recheckAssignments&&repliesError)reminderReloadNotice=notice
  }
  catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t load the next match. Try again.'
   if(recheckAssignments)reminderReloadNotice=notice
  }
  finally{if(active()){
   busy=false
   const fromBrief=Boolean(entrySection)
   const target=fromSeason?'[data-match-lineup] h3':openedPreview?'.replacement-preview h3':draft?'[name="opponent"]':notice?'[role="status"]':assignmentUpdate?'.team-assignment-updates h3':enterFromBrief()
   if(assignmentUpdate)entrySection=undefined
   if(recheckAssignments&&!reminderReloadNotice)entrySection=undefined
   render()
   if(fromSeason)dialog.scrollTop=0
   focus(target)
   if(plan&&'ids' in plan){
    const court=pairedCourt===undefined?null:dialog.querySelector<HTMLElement>(`[data-match-lineup-player="${pairedCourt}:0"]`)?.closest('fieldset')
    if(court){
     court.tabIndex=-1
     court.focus({preventScroll:true})
     court.scrollIntoView({block:'center'})
    }else dialog.querySelector<HTMLElement>(target)?.scrollIntoView({block:'center'})
   }
   if(fromBrief&&(target==='[data-confirmation-heading]'||target==='[data-match-lineup] h3'&&room.captainPlan==='free'))dialog.scrollTop=0
   else if(openedPreview||fromBrief||assignmentUpdate)dialog.querySelector<HTMLElement>(target)?.scrollIntoView({block:'start'})
   if(swapReviewReplies)void reviewPublication(swapReviewReplies)
   if(openBackups)dialog.querySelector<HTMLButtonElement>('[data-open-backups]')?.click()
  }}
 }
 const save=async(change:TeamNextMatchChange)=>{
  if(busy||!active())return
  const before=schedule?.nextMatch
  busy=true;pending=change;notice='Saving the team schedule…';render()
  try{
   schedule=await teamNextMatchRequest(client,owner,active,room,change)
   changed=true;pending=null;draft=null;removing=false;editingDirty=false;readinessReturn=null
   previousSlot=change.nextMatch&&before?before:null
   scheduleAnnouncement=previousSlot&&schedule.revision?{revision:schedule.revision,previous:previousSlot}:null
   notice=change.nextMatch?(before?'Match updated. Teammates need to reply again.':'Match shared with your team.'):'Match removed from the team schedule.'
   if(selectedDraft&&change.nextMatch&&!before&&!season?.remove(selectedDraft))notice+=' The private draft could not be cleared.'
   selectedDraft=null
   await refreshReplies(schedule)
  }catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'The save could not be confirmed. Retry the same change.'
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){
    pending=null;removing=false
    if(cause.status===400)draft=change.nextMatch
    else{draft=null;schedule=null}
   }
  }finally{if(active()){busy=false;render();focus('[role="status"]')}}
 }
 const reply=async(change:TeamMatchReplyChange)=>{
  if(busy||!active()||!schedule)return
  const before=playerAssignmentSnapshot(schedule,replies,owner)
  const refreshContext=Boolean((firstPartyBuild&&change.choice==='in')||replies?.team||replies?.sharedLineup||returnFromOwnAvailability)
  let assignmentReady=false,matchChanged=false
  busy=true;pendingReply=change;notice='Saving your reply…';render()
  try{
   const result=await teamMatchRepliesRequest(client,owner,active,room,change.revision,change)
   if(!active())return
   replies=result;pendingReply=null;changed=true;notice='Your reply is saved.'
   const refreshError=refreshContext?await refreshReplies(schedule):null
   if(!active())return
   if(refreshError){
    if(refreshError instanceof TeamNextMatchError&&refreshError.status===409){
     try{
      schedule=await teamNextMatchRequest(client,owner,active,room)
      if(!active())return
      const error=await refreshReplies(schedule)
      if(!active())return
      if(error)throw error
      assignmentUpdate={before,after:playerAssignmentSnapshot(schedule,replies,owner)};matchChanged=true
      notice='The match changed after your reply. Review the latest details and availability.'
     }catch{schedule=null;replies=null;assignmentUpdate=null;notice='Your reply was saved. Reload to check the latest match.'}
    }else{
     replies=refreshError instanceof TeamNextMatchError&&refreshError.status===403?null:result
     if(!replies)schedule=null
     assignmentUpdate=null;notice='Your reply is saved. Reload the match to check your current assignment.'
    }
   }else if(replies?.sharedLineup){
    const after=playerAssignmentSnapshot(schedule,replies,owner)
    if(before.version!==after.version){assignmentUpdate={before,after};matchChanged=true;notice='Your reply is saved. The published lineup changed; review your current assignment.'}
    else{
     if(assignmentUpdate)assignmentUpdate={...assignmentUpdate,after}
     assignmentReady=replies.own?.choice==='in'&&Boolean(after.court)&&(!captain||returnFromOwnAvailability)
     if(assignmentReady)notice='Your reply is saved. Review your current court assignment next.'
    }
   }
   returnFromOwnAvailability=false
  }catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'Your reply could not be confirmed. Retry the same reply.'
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){
    pendingReply=null;replies=null
    if(cause.status===409){
     const before=schedule
     try{
      schedule=await teamNextMatchRequest(client,owner,active,room)
      notice='Your reply changed. Review the latest reply.'
      reviewScheduleChange(before??undefined,schedule)
      await refreshReplies(schedule)
     }catch{
      schedule=null;notice='Couldn’t check the latest match. Reload the match.'
     }
    }
   }
  }finally{if(active()){
   busy=false;render()
   const target=matchChanged?'.team-assignment-updates h3':assignmentReady?'.team-lineup-publication h3':null
   if(target){focus(target);dialog.querySelector<HTMLElement>(matchChanged?'.team-assignment-updates':target)?.scrollIntoView({block:'start'})}
   else focusFeedback()
  }}
 }
 const draftAvailabilityMessage=async(kind:'reminder'|'schedule'|'sub')=>{
  if(!active()||!captain||busy||pendingReply||!schedule?.nextMatch||!schedule.revision)return
  const {nextMatch,revision}=schedule
  const previous=kind==='schedule'&&scheduleAnnouncement?.revision===revision?scheduleAnnouncement.previous:null
  if(kind==='schedule'?!previous:kind==='reminder'&&!replies?.awaitingTeammates)return
  const draftNotice=kind==='sub'?'Finish your current chat draft before asking for a sub.':kind==='schedule'?'Finish your current chat draft before drafting a schedule update.':'Finish your current chat draft before drafting a reminder.'
  if(!canDraftUpdate()){notice=draftNotice;render();focusFeedback();return}
  busy=true;notice='Checking the latest replies…';render()
  try{
   const latest=await teamMatchRepliesRequest(client,owner,active,room,revision)
   if(!active())return
   replies=latest
   if(!latest.team){notice='Captain access is required to draft a team update.';return}
   if(kind==='reminder'&&!latest.awaitingTeammates){
    notice=latest.rosterComplete?'Your teammates have replied.':'The teammates shown here have replied.'
    return
   }
   if(!canDraftUpdate()){notice=draftNotice;return}
   const time=nextMatchTime(nextMatch)
   const when=formatCalendarDay(nextMatch.date,false)+(time?' at '+time:'')
   const where=nextMatch.facility?' ('+nextMatch.facility+')':''
   const message=kind==='sub'
    ?`Can anyone sub against ${nextMatch.opponent} on ${when}${where}? Please reply here if you can play.`
    :previous
    ?`Match update vs ${nextMatch.opponent}\nPreviously · ${matchSlot(previous)}\nNow · ${matchSlot(nextMatch)}\nPlease open Team → Next match and confirm whether you can play.`
    :`Quick availability check for our match vs ${nextMatch.opponent} on ${when}${where}. If you haven’t replied yet, open Team → Next match and tap In, Maybe, or Out.`
   dispose()
   onClose(changed,message,kind==='sub'?'sub':previous?'schedule':undefined)
  }catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check the latest replies. Reload the match.'
  }finally{if(active()){busy=false;render();focus('[role="status"]')}}
 }
 const draftLineup=async(privateDraft=false)=>{
  const roster=replies?.lineupRoster,match=schedule?.nextMatch,revision=schedule?.revision
  if(!active()||!captain||busy||pendingReply||pendingLineup||!lineup?.length||!roster||!match||!revision)return
  const draftNotice='Finish your current chat draft before drafting a lineup.'
  if(!privateDraft&&!canDraftUpdate()){notice=draftNotice;render();focusFeedback();return}
  const when=formatCalendarDay(match.date,false)
  const time=nextMatchTime(match)
  const matchLabel=`our match vs ${match.opponent} on ${when}${time?' at '+time:''}${match.facility?' ('+match.facility+')':''}`
  let reviewedMessage:string
  const label=privateDraft?room.teamName+' vs '+match.opponent+' on '+when+(time?' at '+time:''):matchLabel
  try{reviewedMessage=matchLineupMessage(lineup,roster,label,privateDraft)}
  catch(cause){notice=cause instanceof Error?cause.message:'Check the court assignments.';render();focusFeedback();return}
  busy=true;notice='Checking the latest replies…';render()
  try{
   const latest=await teamMatchRepliesRequest(client,owner,active,room,revision)
   if(!active())return
   if(!latest.lineupRoster){lineupConflict=true;notice='Captain access is required to draft a lineup.';return}
   // A share must never advance the expected version underneath unsaved picks.
   if(latest.savedLineup?.version!==replies?.savedLineup?.version){
    lineupConflict=true;notice='Another captain saved changes. Check the latest lineup before sharing.';return
   }
   replies=latest
   const currentChoices=new Map(latest.lineupRoster.map(player=>[player.id,player.choice]))
   const previousChoices=new Map(roster.map(player=>[player.id,player.choice]))
   const lineupChanged=lineup.some(court=>court.players.some(id=>currentChoices.get(id)!==previousChoices.get(id)))
   if(lineupChanged||matchLineupMessage(lineup,latest.lineupRoster,label,privateDraft)!==reviewedMessage){
    notice='Availability or roster details changed. Review your picks before drafting.';return
   }
   if(privateDraft){
    notice=''
    captainSheet=openCaptainShare(client,owner,active,'lineup',reviewedMessage,()=>{
     captainSheet=undefined
     dialog.querySelector<HTMLButtonElement>('[data-captain-share]')?.focus()
    })
    return
   }
   if(!canDraftUpdate()){notice=draftNotice;return}
   dispose();onClose(changed,reviewedMessage,'lineup')
  }catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check the latest lineup. Try again.'
  }finally{if(active()){busy=false;render();if(!captainSheet)focusFeedback()}}
 }
 const previewWithdrawal=async(swap:WithdrawalSwap&{revision:string},latest:TeamMatchReplies|null)=>{
  if(!captain||!latest?.lineupRoster||!active()||needsRecheck||schedule?.revision!==swap.revision||
     latest.sharedLineup?.version!==swap.version||latest.savedLineup?.version!==swap.version)return
  const [plan,{day}]=await Promise.all([captainBackupsRequest(client,owner,active,room,swap.revision),
   requestMatchDay(client,owner,room,{revision:swap.revision,lineup:latest.sharedLineup},{kind:'read'},active)])
  if(!active()||needsRecheck||!day||(plan.pairs.length?plan.stamp:null)!==swap.withdrawal?.sharedStamp)return
  const backups=plan.pairs.length?new Map(plan.pairs):await backupStore(owner,room.id,swap.revision).load()
  if(!active()||needsRecheck)return
  const courts=withdrawalDraft(swap,latest,day,backups)
  if(!courts)return
  const confirmed=new Set(latest.lineupRoster.filter(p=>p.choice==='in').map(p=>p.id))
  return {courts,replies:latest,ready:courts.every(c=>c.players.every(id=>confirmed.has(id)))}
 }
 const reviewPublication=async(verifiedReplies?:TeamMatchReplies)=>{
  if(!active()||!captain||busy||pendingLineup||lineupConflict||!lineup||!schedule?.revision||!replies?.lineupRoster)return
  const change=readTeamLineupChange({revision:schedule.revision,expected:replies.savedLineup?.version??null,
   version:crypto.randomUUID(),courts:structuredClone(lineup),tactics:tacticsChoice,publish:true})
  if(!change){notice='Fill every court and choose each teammate only once.';render();focusFeedback();return}
  const previous=new Map(replies.lineupRoster.map(player=>[player.id,player.choice]))
  busy=true;notice='Checking the latest court assignments and availability…';render()
  try{
   const latest=verifiedReplies??await teamMatchRepliesRequest(client,owner,active,room,change.revision)
   if(!active())return
   if((latest.savedLineup?.version??null)!==change.expected){lineupConflict=true;notice='Another captain updated the draft. Reload the match before publishing.';return}
   replies=latest
   const roster=latest.lineupRoster
   if(!roster){lineupConflict=true;notice='Captain access could not be confirmed. Reload the match.';return}
   const current=new Map(roster.map(player=>[player.id,player.choice]))
   if(change.courts.some(court=>court.players.some(id=>!current.has(id)||current.get(id)==='out'||current.get(id)!==previous.get(id)))){
    notice='Availability or roster details changed. Review your picks before publishing.';return
   }
   if(fromSeason&&change.courts.some(c=>c.players.some(id=>current.get(id)!=='in'))){
    notice='Only players marked In can start this lineup. Review your courts.';return
   }
   if(firstPartyBuild)change.reviewedReplies=change.courts.flatMap(c=>c.players.map(id=>{
    const choice=current.get(id)
    return choice==='in'||choice==='maybe'?choice:null
   }))
   publicationReview=change;notice=''
   if(firstPartyBuild&&latest.sharedLineup&&lineupPublishComparison(change.courts,roster,latest.sharedLineup).changes.length)change.notifyChanges=true
  }catch(cause){notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check the lineup. Reload the match.'}
  finally{if(active()){busy=false;render();if(publicationReview)dialog.scrollTop=0;focus(publicationReview?'.team-lineup-publish-preview h3':'[role="status"]')}}
 }
 const reviewConfirmation=async(choice:LineupReplyChoice)=>{
  if(!active()||busy||pendingConfirmation||!schedule?.revision||!replies?.sharedLineup)return
  const before=playerAssignmentSnapshot(schedule,replies,owner)
  const version=replies.sharedLineup.version,expected=replies.lineupReply?.id??null
  let assignmentChanged=false
  busy=true;notice='Checking your current assignment…';render()
  try{
   const latestSchedule=await teamNextMatchRequest(client,owner,active,room)
   if(!active())return
   const latest=latestSchedule.revision&&latestSchedule.nextMatch?await teamMatchRepliesRequest(client,owner,active,room,latestSchedule.revision):null
   if(!active())return
   const update={before,after:playerAssignmentSnapshot(latestSchedule,latest,owner)}
   schedule=latestSchedule;replies=latest
   if(before.revision!==schedule.revision||latest?.sharedLineup?.version!==version||(latest?.lineupReply?.id??null)!==expected||playerAssignmentChanges(update,nextMatchTime).length){
    changed=true;assignmentChanged=true;assignmentUpdate=update;notice='The match or your assignment changed. Review the latest details before responding.';return
   }
   if(!latest?.sharedLineup||!schedule.revision)return
   if(!Object.hasOwn(latest.sharedLineup.names,owner)||choice==='confirmed'&&latest.own?.choice==='out'){
    notice='Check your current assignment and match availability before confirming.';return
   }
   confirmationReview={revision:schedule.revision,version,id:crypto.randomUUID(),expected,choice};notice=''
  }catch(cause){
   if(cause instanceof TeamNextMatchError&&cause.status===403){schedule=null;replies=null;assignmentUpdate=null}
   notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check your assignment. Reload the match.'
  }
  finally{if(active()){
   busy=false;render();if(confirmationReview)dialog.scrollTop=0
   if(confirmationReview||assignmentChanged)focus(confirmationReview?'[data-confirmation-heading]':'.team-assignment-updates h3')
   else focusFeedback()
   if(confirmationReview)dialog.querySelector<HTMLElement>('[data-confirmation-heading]')?.scrollIntoView({block:'start'})
   if(assignmentChanged&&!confirmationReview)dialog.querySelector<HTMLElement>('.team-assignment-updates')?.scrollIntoView({block:'start'})
  }}
 }
 const confirmAssignment=async()=>{
  const change=pendingConfirmation??confirmationReview
  if(!active()||busy||!change||!schedule)return
  const before=playerAssignmentSnapshot(schedule,replies,owner)
  busy=true;pendingConfirmation=change;notice='Saving your lineup response…';render()
  try{
   await saveTeamLineupReplyRequest(client,owner,active,room,change)
   if(!active())return
   changed=true;pendingConfirmation=null;confirmationReview=null;assignmentUpdate=null;confirmationReceipt=null
   notice=change.choice==='confirmed'?'Your assignment is confirmed.':'Your captain can see your change request.'
   // The write is settled. A failed or changed read must never retry that write.
   try{
    const latestSchedule=await teamNextMatchRequest(client,owner,active,room)
    if(!active())return
    const latest=latestSchedule.nextMatch&&latestSchedule.revision?await teamMatchRepliesRequest(client,owner,active,room,latestSchedule.revision):null
    if(!active())return
    schedule=latestSchedule;replies=latest
    const after=playerAssignmentSnapshot(schedule,replies,owner)
    const detailsChanged=playerAssignmentChanges({before:{...before,response:after.response},after},nextMatchTime).length>0
    if(before.revision!==after.revision||change.version!==after.version||detailsChanged||latest?.lineupReply?.version!==change.version||latest.lineupReply.choice!==change.choice){
     assignmentUpdate={before,after}
     notice='Your response was saved. The match or your assignment changed afterward. Review the latest details.'
    }else{needsRecheck=false;confirmationReceipt=change.choice}
   }catch{
    if(!active())return
    schedule=null;replies=null
    notice='Your response was saved. Reload the match to check your current assignment.'
   }
  }catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'Your confirmation could not be confirmed. Retry the same confirmation.'
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){
    pendingConfirmation=null;confirmationReview=null;replies=null;assignmentUpdate=null
    if(cause.status===409){
     try{
      const latestSchedule=await teamNextMatchRequest(client,owner,active,room)
      if(!active())return
      const latest=latestSchedule.nextMatch&&latestSchedule.revision?await teamMatchRepliesRequest(client,owner,active,room,latestSchedule.revision):null
      if(!active())return
      schedule=latestSchedule;replies=latest;changed=true
      assignmentUpdate={before,after:playerAssignmentSnapshot(schedule,replies,owner)}
      notice='The match, published lineup, or your reply changed. Review the latest details before responding.'
     }catch{schedule=null;notice='Couldn’t check the latest match. Reload before responding.'}
    }else if(cause.status===403)schedule=null
   }
  }finally{if(active()){
   busy=false;render()
   const target=assignmentUpdate?'.team-assignment-updates h3':confirmationReceipt?'[data-confirmation-receipt] h3':null
   if(target){
    focus(target)
    if(confirmationReceipt)dialog.scrollTop=0
    else dialog.querySelector<HTMLElement>(target)?.scrollIntoView({block:'start'})
   }
   else focusFeedback()
  }}
 }
 const draftPublishedLineup=async()=>{
  if(!active()||!captain||busy||!schedule?.revision||!schedule.nextMatch||!replies?.sharedLineup)return
  if(!canDraftUpdate()){notice='Finish your current chat draft before drafting a lineup update.';render();focusFeedback();return}
  const version=replies.sharedLineup.version,match=schedule.nextMatch
  busy=true;notice='Checking the published lineup…';render()
  try{
   const latest=await teamMatchRepliesRequest(client,owner,active,room,schedule.revision)
   if(!active())return
   replies=latest
   if(latest.sharedLineup?.version!==version||!latest.lineupRoster){notice='The published lineup changed. Review the latest plan.';return}
   const when=formatCalendarDay(match.date,false),time=nextMatchTime(match)
   const message=matchLineupMessage(latest.sharedLineup.courts,latest.lineupRoster,
    `our match vs ${match.opponent} on ${when}${time?' at '+time:''}${match.facility?' ('+match.facility+')':''}`)+
    '\n\n'+assignmentPrompt
   if(message.length>2400){notice='This published lineup is too long for one chat message.';return}
   if(!canDraftUpdate()){notice='Finish your current chat draft before drafting a lineup update.';return}
   dispose();onClose(changed,message,'lineup')
  }catch(cause){notice=cause instanceof Error?cause.message:'Couldn’t check the published lineup. Reload the match.'}
  finally{if(active()){busy=false;render();focusFeedback()}}
 }
 const draftConfirmationReminder=async(profileId?:string)=>{
  if(!active()||!captain||busy||pending||pendingReply||pendingLineup||pendingConfirmation||!schedule?.revision||!schedule.nextMatch||!replies?.sharedLineup)return
  if(profileId&&(profileId===owner||!lineupConfirmationSummary(replies).rows.some(row=>row.id===profileId&&row.status==='awaiting')))return
  const draftNotice='Finish your current chat draft before drafting a confirmation reminder.'
  if(!canDraftUpdate()){notice=draftNotice;render();focusFeedback();return}
  const version=replies.sharedLineup.version,{revision,nextMatch:match}=schedule
  busy=true;notice='Checking assignment confirmations…';render()
  try{
   const latest=await teamMatchRepliesRequest(client,owner,active,room,revision)
   if(!active())return
   replies=latest
   if(latest.sharedLineup?.version!==version){notice='The published lineup changed. Review the latest assignments before reminding your team.';return}
   const time=nextMatchTime(match)
   const matchLabel=`our match vs ${match.opponent} on ${formatCalendarDay(match.date,false)}${time?' at '+time:''}${match.facility?' ('+match.facility+')':''}`
   const message=profileId?lineupPlayerConfirmationReminder(latest,profileId,matchLabel):lineupConfirmationReminder(latest,matchLabel,owner)
   if(!message){notice=profileId?'That player no longer needs a confirmation reminder. Review the latest replies.':'No teammates are awaiting confirmation. Review any remaining changes.';return}
   if(!canDraftUpdate()){notice=draftNotice;return}
   dispose();onClose(changed,message,'lineup')
  }catch(cause){
   if(!active())return
   replies=null
   if(cause instanceof TeamNextMatchError&&(cause.status===403||cause.status===409))schedule=null
   notice=cause instanceof TeamNextMatchError&&cause.status===409?'The match changed. Reload to review the latest details before drafting a reminder.':
    cause instanceof Error?cause.message:'Couldn’t check the assignment responses. Reload the match.'
   reminderReloadNotice=cause instanceof TeamNextMatchError?notice:''
  }
  finally{if(active()){busy=false;render();focusFeedback()}}
 }
 const draftAssignmentAvailability=async(profileId:string)=>{
  if(!active()||!captain||busy||pending||pendingReply||pendingLineup||pendingConfirmation||profileId===owner||!schedule?.revision||!schedule.nextMatch||!replies?.sharedLineup)return
  const draftNotice='Finish your current chat draft before drafting an availability follow-up.'
  if(!canDraftUpdate()){notice=draftNotice;render();focusFeedback();return}
  const before=schedule,version=replies.sharedLineup.version
  busy=true;replies=null;notice='Checking the match and this player’s availability…';render()
  try{
   const latestSchedule=await teamNextMatchRequest(client,owner,active,room)
   if(!active())return
   schedule=latestSchedule
   if(!latestSchedule.nextMatch||latestSchedule.revision!==before.revision){
    await refreshReplies(latestSchedule)
    if(!active())return
    reviewScheduleChange(before,latestSchedule)
    notice='The match changed. Review the latest details before drafting an availability follow-up.';return
   }
   const latest=await teamMatchRepliesRequest(client,owner,active,room,before.revision!)
   if(!active())return
   replies=latest
   if(latest.sharedLineup?.version!==version){notice='The published lineup changed. Review the latest assignments before drafting a follow-up.';return}
   const match=latestSchedule.nextMatch,time=nextMatchTime(match)
   const message=lineupAvailabilityFollowup(latest,profileId,`our match vs ${match.opponent} on ${formatCalendarDay(match.date,false)}${time?' at '+time:''}${match.facility?' ('+match.facility+')':''}`)
   if(!message){notice='That player no longer needs an availability follow-up. Review the latest replies.';return}
   if(!canDraftUpdate()){notice=draftNotice;return}
   dispose();onClose(changed,message)
  }catch(cause){notice=cause instanceof Error?cause.message:'Couldn’t check this player’s availability. Reload the match.'}
  finally{if(active()){busy=false;render();focusFeedback()}}
 }
 const saveLineup=async(publish=false)=>{
  const revision=schedule?.revision,roster=replies?.lineupRoster
  if(!active()||!captain||busy||lineupConflict||!lineup||!revision||!roster)return
  const change=pendingLineup??(publish?publicationReview:readTeamLineupChange({revision,expected:replies?.savedLineup?.version??null,
   version:crypto.randomUUID(),courts:structuredClone(lineup),tactics:tacticsChoice,publish:false}))
  if(!change){notice='Fill every court and choose each teammate only once.';render();focusFeedback();return}
  const eligible=new Set(roster.filter(player=>player.choice!=='out').map(player=>player.id))
  if(!pendingLineup&&change.courts.some(court=>court.players.some(id=>!eligible.has(id)))){
   notice='Replace unavailable players before saving.';render();focusFeedback();return
  }
  const handoff=!!fromSeason
  const swap=withdrawal&&change.courts.some(c=>c.players.includes(withdrawal!.reserve))?withdrawal:undefined
  let showReminders=false
  // A retry must replay its original operation, even if that write has already landed.
  if((handoff||change.publish||swap)&&!pendingLineup){
   busy=true;notice='Rechecking the lineup and replies…';render()
   let verified=false
   try{
    const latest=await teamMatchRepliesRequest(client,owner,active,room,revision)
    if(!active())return
    const priorPublished=replies?.sharedLineup?.version
    replies=latest
    if(!latest.lineupRoster||(latest.savedLineup?.version??null)!==change.expected||
      latest.sharedLineup?.version!==priorPublished||handoff&&latest.sharedLineup){
     publicationReview=null;lineupConflict=true;notice='The lineup or captain access changed. Reload before editing.';return
    }
    const current=new Map(latest.lineupRoster.map(p=>[p.id,p]))
    const picks=change.courts.flatMap(c=>c.players)
    if(handoff&&picks.some(id=>current.get(id)?.choice!=='in')){
     publicationReview=null;notice='Only players marked In can start this lineup. Check the latest replies and adjust your courts.';return
    }
    const before=new Map(roster.map(p=>[p.id,p]))
    if(picks.some(id=>!current.has(id)||current.get(id)?.choice!==before.get(id)?.choice||current.get(id)?.name!==before.get(id)?.name)){
     publicationReview=null;notice='A player’s reply or roster details changed. Review your courts again. Nothing was published.';return
    }
    if(swap){
     if(!await previewWithdrawal({...swap,revision},latest)){
      publicationReview=null;lineupConflict=true
      notice='The withdrawal, lineup or backup changed. Reload Match Day to check coverage. Nothing was saved.'
      return
     }
     if(!active())return
    }else if(firstPartyBuild&&room.captainPlan!=='free'&&change.publish&&latest.sharedLineup){
     const live=await requestMatchDay(client,owner,room,{revision,lineup:latest.sharedLineup},{kind:'read'},active)
     if(!active())return
     const warning=live.day?.captain&&!needsRecheck?matchDayLineupGuard(live.day):
      'Couldn’t confirm Match Day status. Reload Next match before publishing.'
     if(warning){publicationReview=null;notice=warning;return}
    }
    verified=true
   }catch{
    notice='Couldn’t verify the latest replies. Nothing was saved. Try again.';return
   }finally{
    if(active()&&!verified){busy=false;render();focusFeedback()}
   }
  }
  busy=true;pendingLineup=change;notice='Saving your lineup…';render()
  try{
   const result=await saveTeamMatchLineupRequest(client,owner,active,room,change)
   if(!active()||!replies)return
   replies={...replies,...result};changed=true;pendingLineup=null;lineup=null;swapReview=null;publicationReview=null;editingDirty=false;readinessReturn=null;assignmentReviewReturn=null
   withdrawal=undefined
   fromSeason=undefined
   notice=change.publish?publishedNotice:privateNotice
   if(schedule)await refreshReplies(schedule)
   showReminders=handoff&&!!change.publish&&replies?.sharedLineup?.version===change.version
  }catch(cause){
   notice=cause instanceof TeamNextMatchError?cause.message:'The lineup save could not be confirmed. Retry the same lineup.'
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){
    pendingLineup=null;publicationReview=null;lineupConflict=cause.status!==412
    if(cause.status===412){
     const latest=await teamMatchRepliesRequest(client,owner,active,room,revision).catch(()=>null)
     if(!active())return
     if(latest?.lineupRoster&&(latest.savedLineup?.version??null)===change.expected)replies=latest
     else{lineupConflict=true;notice='Replies changed. Reload the latest match. Nothing was published.'}
    }
   }
  }finally{if(active()){
   busy=false;render()
   const remind=showReminders&&dialog.querySelector<HTMLButtonElement>('[data-private-lineup-reminder]')
   if(remind){remind.focus({preventScroll:true});remind.scrollIntoView({block:'center'})}
   else if(dialog.querySelector('[data-lineup-receipt]')){dialog.scrollTop=0;focus('[data-lineup-receipt] h3')}
   else focusFeedback()
  }}
 }
 const chooseReplacement=async(player:string)=>{
  if(!active()||!captain||busy||pending||pendingReply||pendingLineup||lineupConflict||!lineup||!replacementTarget||!schedule?.revision||!replies?.lineupRoster)return
  if(replacementTarget.preview!==player)return
  const target={...replacementTarget},revision=schedule.revision,version=replies.savedLineup?.version??null
  busy=true;notice='Checking availability before changing this court…';render()
  try{
   const latest=await teamMatchRepliesRequest(client,owner,active,room,revision)
   if(!active())return
   replies=latest
   if(!latest.lineupRoster){lineupConflict=true;replacementTarget=null;notice='Captain access could not be confirmed. Reload the match.';return}
   if((latest.savedLineup?.version??null)!==version){lineupConflict=true;replacementTarget=null;notice='Another captain updated the private lineup. Reload the match before replacing a player.';return}
   if(target.cover&&latest.sharedLineup?.version!==target.cover.version){
    lineupConflict=true;replacementTarget=null;notice='The published lineup changed. Reload the match before replacing a player.';return
   }
   if(target.cover?.withdrawn&&!latest.lineupRoster.some(p=>p.id===target.player&&p.choice==='out')){
    replacementTarget=null;notice='That player is no longer marked Out. Check the latest replies before changing this court.';return
   }
   if(target.accepted){
    const check=target.accepted
    if(latest.sharedLineup?.version!==check.version||!await stillAccepted(revision,check.version,target.player,player,check.stamp).catch(()=>false)){
     replacementTarget=null;lineupConflict=true;notice='This reply is no longer available. Check Match Day before editing.';return
    }
    if(!active())return
   }
   const context=lineupReplacementContext(lineup,latest.lineupRoster,target)
   const candidate=context?.candidates.find(candidate=>candidate.id===player)
   lineup=replaceLineupPlayer(lineup,latest.lineupRoster,target,player)
   replacementTarget=null;swapReview=null;editingDirty=true
   notice=`${candidate!.name} selected for ${context!.label}. Review and publish when you’re ready.`
  }catch(cause){
   if(cause instanceof TeamNextMatchError){
    if(cause.status===409||cause.status===403){lineupConflict=true;replacementTarget=null;notice=cause.message}
    else notice='Couldn’t check availability. Choose a teammate again to retry.'
   }else notice=cause instanceof Error?cause.message:'Couldn’t check availability. Choose a teammate again to retry.'
   if(replacementTarget)delete replacementTarget.preview
  }
  finally{if(active()){busy=false;render();focusFeedback()}}
 }
 const reviewCourtSwap=async(player:string,apply=false)=>{
  if(!active()||!captain||busy||pending||pendingReply||pendingLineup||lineupConflict||!lineup||!replacementTarget||!schedule?.revision||!replies?.lineupRoster||apply&&!swapReview)return
  const source={...replacementTarget},revision=schedule.revision,version=replies.savedLineup?.version??null
  const reviewed=swapReview
  if(apply&&reviewed&&(JSON.stringify(lineup)!==JSON.stringify(reviewed.before)||reviewed.other.player!==player||reviewed.version!==version)){
   swapReview=null;notice='Your private plan changed. Review the swap again.';render();focusFeedback();return
  }
  busy=true;notice='Checking both players and the latest private lineup…';render()
  try{
   const latest=await teamMatchRepliesRequest(client,owner,active,room,revision)
   if(!active())return
   replies=latest
   if(!latest.lineupRoster){lineupConflict=true;replacementTarget=null;swapReview=null;notice='Captain access could not be confirmed. Reload the match.';return}
   if((latest.savedLineup?.version??null)!==version){lineupConflict=true;replacementTarget=null;swapReview=null;notice='Another captain updated the private lineup. Reload the match before swapping courts.';return}
   const candidate=lineupSwapContext(lineup,latest.lineupRoster,source)?.candidates.find(row=>row.id===player)
   const other=apply&&reviewed?reviewed.other:candidate?{court:candidate.court,slot:candidate.slot,player:candidate.id}:null
   if(!other){swapReview=null;notice='A player is no longer available for this swap. Review the latest replies.';return}
   const next=swapLineupPlayers(lineup,latest.lineupRoster,source,other)
   const names=Object.fromEntries(lineupNames(latest.lineupRoster))
   if(apply){lineup=next;swapReview=null;replacementTarget=null;editingDirty=true;notice=`${names[source.player]} and ${names[other.player]} swapped courts in your private plan. Review and publish when you’re ready.`}
   else{swapReview={before:structuredClone(lineup),after:next,names,source,other,version};notice=''}
  }catch(cause){
   if(cause instanceof TeamNextMatchError&&(cause.status===409||cause.status===403)){lineupConflict=true;replacementTarget=null;swapReview=null;notice=cause.message}
   else if(cause instanceof TeamNextMatchError)notice='Couldn’t check the swap. Nothing changed. Try again when you’re ready.'
   else{swapReview=null;notice=cause instanceof Error?cause.message:'Couldn’t check the swap. Review the players again.'}
  }finally{if(active()){busy=false;render();if(swapReview&&!notice){focus('.team-lineup-swap-review h3');dialog.querySelector('.team-lineup-swap-review')?.scrollIntoView({block:'start'})}else focusFeedback()}}
 }
 async function chooseTactics() {
  if (!active() || !captain || !lineup || busy || pendingLineup) return
  busy=true;notice='Loading saved boards…';render()
  try {
   const {scenarios}=await new TacticsLibrary(client,owner,active).load()
   if (!active()) return
   boardOptions=scenarios.map(board=>({name:board.name,reference:{id:board.id,updatedAt:board.updatedAt}}))
   notice=boardOptions.length?'':'Save a board in Tactics before attaching it.'
  } catch { if(active())notice='Saved boards couldn’t load. Try again.' }
  finally { if(active()){busy=false;render();focus(boardOptions?.length?'[data-tactics-choice]':'[role=status]')} }
 }
 const openMatchAction=async(action:'maps'|'calendar')=>{
  if(!active()||busy||pendingReply||!schedule?.nextMatch)return
  const shown=schedule
  busy=true;notice=action==='maps'?'Checking the latest venue…':'Checking the match before sharing…';render()
  try{
   const latest=await teamNextMatchRequest(client,owner,active,room)
   if(!active())return
   if(!latest.nextMatch||latest.revision!==shown.revision||JSON.stringify(latest.nextMatch)!==JSON.stringify(shown.nextMatch)){
    schedule=latest
    reviewScheduleChange(shown,latest)
    await refreshReplies(latest)
    notice=action==='maps'
     ?latest.nextMatch?'The match changed. Review the updated venue.':'There’s no upcoming match.'
     :latest.nextMatch?'The match changed. Review the updated details before sharing.':'There’s no upcoming match to export.'
    return
   }
   const match=latest.nextMatch
   if(action==='maps'){
    const url=calendarMatchVenueHref({location:match.facility})
    if(!url){notice='The venue is still to be confirmed.';return}
    notice=''
    try{await Browser.open({url})}
    catch{notice='Couldn’t open Apple Maps. Try again.'}
    return
   }
   const fingerprint=new TextEncoder().encode(JSON.stringify([room.id,match.date,match.opponent]))
   const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',fingerprint))
   const key='team-match-'+Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('')
   const ics=calendarMatchExport({
    key,title:room.teamName+' vs '+match.opponent,date:match.date,time:match.time,location:match.facility,
   },match.timeZone,{allowDateOnly:true})
   if(!ics){notice='The match start time is invalid in the venue time zone.';return}
   await exportCoachFile(owner,active,new Blob([ics],{type:'text/calendar'}),'TenAceIQ-team-match.ics')
   if(active())notice='Calendar file prepared. Add it to your preferred calendar.'
  }catch{
   if(active())notice=action==='maps'?'Couldn’t check the latest venue. Try again.':'Couldn’t share the calendar file. Try again.'
  }finally{if(active()){busy=false;render();focus(notice?'[role="status"]':'[data-open-match-maps]')}}
 }
 const saveCourtArrival=async(status?:CourtArrival)=>{
  const revision=schedule?.revision,shared=replies?.sharedLineup,arrivals=replies?.arrivals
  if(!active()||busy||needsRecheck||!revision||!shared||!arrivals||!Object.hasOwn(shared.names,owner)||
     (!pendingCheckIn&&(!status||arrivals.own?.status===status)))return
  const change=pendingCheckIn??courtCheckInChange(revision,shared.version,arrivals.own,status!)
  if(change.revision!==revision||change.lineupVersion!==shared.version)return
  busy=true;pendingCheckIn=change;notice='Saving check-in…';render()
  try{
   const snapshot=await courtCheckInRequest(client,owner,active,room,undefined,change)
   if(!active()||!replies||!snapshot)return
   replies={...replies,arrivals:snapshot.arrivals};pendingCheckIn=null;changed=true
   notice=`Check-in saved · ${courtArrivalLabels[change.status]}`
  }catch(cause){
   if(!active())return
   notice=cause instanceof Error?cause.message:'Couldn’t confirm check-in. Retry the same update.'
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){pendingCheckIn=null;replies={...replies!,arrivals:undefined}}
  }finally{
   if(active()){
    busy=false;render()
    const target=dialog.querySelector<HTMLElement>(pendingCheckIn?'[data-retry-court-arrival]':`[data-court-arrival="${change.status}"]`)
    if(target){
     target.focus({preventScroll:true})
     const step=target.closest('.team-own-court')
     const visible=step&&step.clientHeight<dialog.clientHeight?step:target
     visible.scrollIntoView({block:'nearest'})
    }else focusFeedback()
   }
  }
 }
 const render=()=>{
  if(!active())return
  if(seasonReminder&&remindedRevision&&schedule&&schedule.revision!==remindedRevision){
   dialog.innerHTML='<h2 tabindex="-1">Season RSVP</h2><div data-shared-season><details class="season-desk"><summary>Team season</summary><p aria-live="polite"></p><div data-season-list></div></details></div><button class="secondary" type="button" data-match-close>Back to updates</button>'
   const host=dialog.querySelector<HTMLElement>('[data-shared-season]')!
   dialog.querySelector('[data-match-close]')?.addEventListener('click',close)
   mountSharedSeason(host,false,null,false,seasonTarget(owner,room.id),
    change=>seasonRequest(client,owner,()=>active()&&host.isConnected,room,change),
    ()=>{changed=true},undefined,remindedRevision)
   return
  }
  if(reminderReloadNotice&&(notice!==reminderReloadNotice||draft||lineup||confirmationReview||publicationReview||removing)){
   reminderReloadNotice=''
   if(entrySection==='publication')entrySection=undefined
  }
  const priorReview=dialog.querySelector<HTMLDetailsElement>('[data-private-lineup-review]')
  if(priorReview&&lineup)privateReviewExpanded=priorReview.open
  if(schedule?.revision&&schedule.revision!==responseViewRevision){
   responseView='attention';responseViewRevision=schedule.revision
   rosterExpanded=shortageId===schedule.revision&&!!replies?.team
   rosterFilter=rosterExpanded&&replies?.awaiting?'awaiting':'all'
  }
  if(rosterFilter==='awaiting'&&replies?.team&&!replies.awaiting)rosterFilter='all'
  const zones=draft?[...new Set([draft.timeZone,localZone,'America/New_York','America/Chicago','America/Denver','America/Phoenix','America/Los_Angeles','America/Anchorage','Pacific/Honolulu'])]:[]
  const reusableVenue=draft&&!schedule?.nextMatch&&previousMatch?.facility?previousMatch:null
  const repeatSlot=reusableVenue?.time?reusableVenue:null
  const venueToday=repeatSlot?todayDateKey(new Date(),repeatSlot.timeZone):''
  // Count calendar weeks in the venue zone, including when a result was posted late.
  const weeksAhead=repeatSlot?Math.max(1,Math.floor((Date.parse(venueToday)-Date.parse(repeatSlot.date))/604800000)+1):0
  const weeklyDate=repeatSlot?shiftCalendarDay(repeatSlot.date,7*weeksAhead):''
  const reusableTime=draft&&!schedule?.nextMatch?previousMatch?.time:''
  const shared=replies?.sharedLineup
  if(responseView==='revised'&&replies&&!replies.revisedCourts?.length)responseView='attention'
  const ownIndex=shared&&!needsRecheck?shared.courts.findIndex(c=>c.players.includes(owner)):-1
  const partner=shared?.courts[ownIndex]?.players.find(id=>id!==owner)
  const mapsUrl=schedule?.nextMatch&&calendarMatchVenueHref({location:schedule.nextMatch.facility})
  const savedTactics=replies?.savedLineup?.tactics
  const boardChoice=tacticsChoice===undefined?savedTactics?.reference:tacticsChoice
  const boardIndex=boardChoice?boardOptions?.findIndex(item=>item.reference.id===boardChoice.id&&item.reference.updatedAt===boardChoice.updatedAt)??-1:-1
  const boardChoiceName=boardIndex>=0?boardOptions?.[boardIndex].name:tacticsChoice===undefined?savedTactics?.board.name:undefined
  const reserves=lineup&&replies?.lineupRoster?availableLineupReserves(lineup,replies.lineupRoster):[]
  const savedCourts=replies?.savedLineup?.courts
  const free=captain&&room.captainPlan==='free'
  const receipt=free&&!busy&&!needsRecheck&&!lineup&&!draft&&(notice===publishedNotice||notice===privateNotice)
  const compact=Boolean(schedule?.nextMatch&&(free&&lineup||confirmationReview||confirmationReceipt||receipt))
  dialog.toggleAttribute('data-court-flow',compact)
  dialog.toggleAttribute('data-free-editor',Boolean(free&&lineup&&!publicationReview))
  const reviewButton=!free&&firstPartyBuild&&room.manualFixture&&captain&&replies?.savedLineup&&!pendingLineup&&!lineupConflict&&!needsRecheck?
   '<button type="button" class="secondary" data-open-plan-review>Captain review · Saved plan</button>':''
  const readinessCourts=shared?.courts??savedCourts
  const readiness=teamMatchReadiness(readinessCourts,replies)
  const matchStatus=needsRecheck?{...captainMatchStatus(schedule,replies),state:'unchecked' as const,label:'Recheck match readiness',detail:returnNote,next:{key:'reload' as const,label:'Recheck match readiness'}}:captainMatchStatus(schedule,replies)
  const canCheck=!free&&firstPartyBuild&&room.manualFixture&&captain&&schedule?.revision&&!pendingLineup&&!pendingConfirmation&&!needsRecheck
  if(canCheck&&matchStatus.state==='ready')matchStatus.label='Published players confirmed'
  const deskButton=!free&&matchDesk&&replies&&schedule?.revision&&!busy&&!pendingReply&&!pendingLineup&&!removing&&!needsRecheck?
   lineupAccessButton(captain?{...matchDesk,draft:replies.savedLineup}:matchDesk):''
  const namesButton=firstPartyBuild&&captain&&scoreDrafts?.owner===owner&&schedule?.revision&&schedule.nextMatch&&!busy&&!pendingReply&&!removing&&!needsRecheck?
   '<button type="button" class="secondary" data-courtside-names>Courtside names</button>':''
  // Only link to the published lineup. Drafts and unconfirmed writes stay in this sheet.
  const today=()=>schedule?.nextMatch&&schedule.nextMatch.date===todayDateKey(new Date(),schedule.nextMatch.timeZone)
  const dayEntry:PublishedDayEntry|undefined=firstPartyBuild&&daySource&&room.manualFixture&&shared&&schedule?.revision&&today()&&
   (captain||ownIndex>=0&&replies?.own?.choice!=='out')&&!needsRecheck&&!removing&&!busy&&!pending&&!pendingReply&&
   !pendingConfirmation&&!pendingCheckIn&&!pendingLineup&&!assignmentUpdate&&!draft&&!lineup&&
   (!confirmationReceipt||confirmationReceipt==='confirmed'&&replies?.own?.choice==='in')?
    {fromMatch:confirmationReceipt&&replies?.arrivals?.own?.status!=='here'?'check-in':'scores',
     revision:schedule.revision,lineupVersion:shared.version}:undefined
  const dayLink=dayEntry?`<button type="button" class="secondary" data-day-launch aria-haspopup="dialog">
    <span aria-hidden="true">${dayEntry.fromMatch==='scores'?websiteUi.icons.progress:websiteUi.icons.matchup}</span>
    <span>${dayEntry.fromMatch==='check-in'?'Check in for your court':'Open live scores'}</span>
    <span aria-hidden="true">›</span></button>`:''
  const returnLabel=remindedLineupVersion?'Back to updates':'Back to '+(daySource??'team chat')
  const teamSeason=firstPartyBuild&&room.manualFixture&&!busy&&!pendingReply&&!removing&&!needsRecheck?
   '<div data-shared-season><details class="season-desk"><summary>Team season</summary><p aria-live="polite"></p><div data-season-list></div></details></div>':''
  const matchScoresAvailable=!schedule?.nextMatch||!schedule.nextMatch.time&&
   schedule.nextMatch.date<=todayDateKey(new Date(),schedule.nextMatch.timeZone)
  const readinessActions:ReadinessAction[]=[]
  if(!free&&captain&&schedule?.nextMatch&&!busy&&!pendingReply&&!pendingLineup){
   if(matchStatus.next)readinessActions.push(matchStatus.next)
   if(!schedule.nextMatch.time)readinessActions.push({key:'time',label:'Set the start time'})
   if(!schedule.nextMatch.facility)readinessActions.push({key:'venue',label:'Add the venue'})
   if(!replies||!replies.lineupRoster)readinessActions.push({key:'reload',label:'Recheck availability'})
   else {
    if(shared&&replies.savedLineup&&shared.version!==replies.savedLineup.version)readinessActions.push({key:'lineup',label:'Review private lineup'})
    else if(readiness.attention.length)readinessActions.push({key:'lineup',label:'Review assigned players'})
    if(readiness.awaiting)readinessActions.push({key:'availability',label:'Review unanswered replies'})
    if(!readiness.hasLineup&&replies.lineupRoster.some(player=>player.choice!=='out'))readinessActions.push({key:'lineup',label:'Add court assignments'})
   }
  }
  const uniqueReadinessActions=readinessActions.filter((action,index)=>readinessActions.findIndex(other=>other.key===action.key)===index)
  if(reusableVenue&&!zones.includes(reusableVenue.timeZone))zones.push(reusableVenue.timeZone)
  const direct=!free&&seasonStart==='lineups'&&captain&&firstPartyBuild&&schedule&&!busy&&!needsRecheck&&!lineup&&!draft
  dialog.setAttribute('aria-label',direct?'Season lineups':'Next match')
  dialog.innerHTML=direct?`<div class="season-planner-top"><h2 tabindex="-1">${html(room.teamName)}</h2>
   <button type="button" class="secondary" data-match-close>Done</button></div>
   <div data-shared-season data-planner><details class="season-desk"><summary>Team season</summary>
    <p aria-live="polite"></p><div data-season-list></div></details></div>`:
   `<header class="team-invite-heading team-match-planning-heading"><span class="team-match-planning-symbol" aria-hidden="true">${websiteUi.icons.calendar}</span><div><span class="team-match-planning-eyebrow">MATCH DAY</span><h2 tabindex="-1">Next match</h2></div></header>
   ${needsRecheck?'<p class="rating-context" data-match-return-note role="note" aria-live="polite">'+html(resumeMessage())+'</p>':''}
   ${compact?`<div class="court-team-name">${html(room.teamName)}</div>`:
   `<div class="team-match-planning-context"><strong>${html(room.teamName)}</strong><span>${html(teamLeagueLabel(room))}${room.flight?' · '+html(room.flight):''}</span></div>`}
   ${receipt?`<section data-lineup-receipt><h3 tabindex="-1">${notice===publishedNotice?'Lineup published':'Private lineup saved'}</h3>
    <p>${notice===publishedNotice?'Players can now confirm their courts in Next match.':'The team’s published lineup hasn’t changed.'}</p>
    ${notice===publishedNotice?dayLink:''}
    <button type="button" data-confirmation-chat>${returnLabel}</button></section>`:''}
   ${assignmentUpdate?playerAssignmentUpdateHtml(assignmentUpdate,nextMatchTime,!confirmationReview&&!busy):''}
   ${confirmationReceipt&&schedule?.nextMatch?`<div data-confirmation-receipt role="region" aria-label="Saved lineup response"><h3 tabindex="-1">${confirmationReceipt==='confirmed'?'Assignment confirmed':'Change requested'}</h3>
    ${dayEntry?'':`<p>${confirmationReceipt==='confirmed'?'Your captain can see that you have checked this assignment.':'Your captain can see that you need a different court or partner.'}</p>`}
    <div class="team-invite-preview">${teamNextMatchHtml(schedule.nextMatch)}</div>${ownSharedCourtHtml(shared,owner,'',true)}
    <p>Your availability · ${replies?.own?teamReplyLabels[replies.own.choice]:'Not replied'}</p>
    ${dayEntry?dayLink:`<p>${replies?.own?.choice==='in'?'Your match availability is unchanged.':'This response does not say whether you can play. Review the match to update your availability.'}</p>`}
    <button type="button" ${dayEntry?'class="secondary"':''} data-confirmation-chat>${returnLabel}</button>
    <button type="button" class="secondary" data-confirmation-match>Review match</button></div>`
    :confirmationReview&&schedule?.nextMatch?`<h3 tabindex="-1" data-confirmation-heading>${confirmationReview.choice==='confirmed'?'Confirm your assignment':'Request an assignment change'}</h3>
    <div class="team-invite-preview">${teamNextMatchHtml(schedule.nextMatch)}</div>${ownSharedCourtHtml(shared,owner,'',true)}
    <p>Your availability · ${replies?.own?teamReplyLabels[replies.own.choice]:'Not replied'}</p>
    <p>${confirmationReview.choice==='confirmed'?'Check your court and match time. Confirming won’t change your availability.':'Your captain will see that you need a different assignment. Use Can you play? to change match availability.'}</p>
    <button type="button" data-confirm-assignment ${busy||pendingConfirmation?'disabled':''}>${confirmationReview.choice==='confirmed'?'Confirm assignment':'Send change request'}</button>
    ${!busy&&!pendingConfirmation?`${briefAssignment&&confirmationReview.choice==='confirmed'?'<button type="button" class="secondary" data-brief-change>Request a change</button>':''}<button type="button" class="secondary" data-cancel-confirmation>Back to match</button>`:''}`
    :publicationReview&&schedule?.nextMatch?`<div class="team-invite-preview">${teamNextMatchHtml(schedule.nextMatch)}</div>
    ${lineupPublishPreviewHtml(publicationReview.courts,replies?.lineupRoster??[],shared)}
    ${fromSeason?'<p class="rating-context">Publishing shows these courts to the team. Review private reminders separately after publishing.</p>':''}
    ${lineupCheckHtml(publicationReview.courts,replies,true,Boolean(busy||pendingLineup||lineupConflict),fromSeason)}
    ${free?'':`<p>${boardChoice?'Includes your selected tactics board.':'Court assignments only. You can add tactics later.'}</p>`}
    ${firstPartyBuild&&shared&&lineupPublishComparison(publicationReview.courts,replies?.lineupRoster??[],shared).changes.length?`<label class="publish-alert">
     <input type="checkbox" data-notify-changes ${publicationReview.notifyChanges?'checked':''} ${busy||pendingLineup?'disabled':''} aria-label="Notify affected players">
     <span><strong>Notify affected players</strong><small>Send a private update for new or changed courts, partner changes and removals. Existing match alerts still apply.</small></span>
    </label>`:''}
    <button type="button" data-publish-lineup ${busy||pendingLineup?'disabled':''}>Publish lineup</button>
    ${!busy&&!pendingLineup?'<button type="button" class="secondary" data-back-publication>Back to editing</button>':''}`
    :lineup&&schedule?.nextMatch?`<div class="team-invite-preview">${teamNextMatchHtml(schedule.nextMatch)}</div>
    <form data-match-lineup>
     <h3 tabindex="-1" ${replacementTarget?'hidden':''}>Plan lineup</h3>
     ${free?namesButton:!replacementTarget&&schedule?.nextMatch?`<div class="captain-match-strip"><strong>${html(schedule.nextMatch.opponent)} · ${html(formatCalendarDay(schedule.nextMatch.date))}</strong>
      ${namesButton}</div>`:''}
     ${!replacementTarget?deskButton:''}
     ${fromSeason&&!replacementTarget?`<div class="lineup-origin"><strong>Match Day · Private draft</strong>
      <span>Replies carried over. Only players marked In can start. Adjust your courts before publishing.</span></div>`:
      free?(lineup.length?'':'<p>Add a court, then choose your players.</p>'):
      `<p ${replacementTarget?'hidden':''}>Confirm Maybe and unanswered replies before publishing.</p>`}
     ${!free&&!busy&&!pendingLineup&&!replacementTarget&&!lineupConflict&&captain&&replies?.lineupRoster?`<button type="button" data-build-courts>Open lineup board</button>
      <p class="rating-context">Drag or tap to move players and see suggested doubles pairs.</p>
      ${firstPartyBuild&&!swapReview&&!needsRecheck?`<div data-plan-tools>
       <button type="button" class="secondary" data-opponent-plan>Opponent game plan</button>
       <button type="button" class="secondary" data-open-backups>Backup lineup</button>
       ${reviewButton}
      </div>`:''}`:''}
     ${free?'':`<div data-lineup-readiness ${replacementTarget?'hidden':''}>${teamReadinessHtml(replies,lineup,true)}</div>`}
     ${!free&&!busy&&!replacementTarget&&!pendingLineup&&!lineupConflict?`<details class="md-season" data-rotation><summary>Compare lineups &amp; rotation</summary>
       <button type="button" class="secondary" data-compare>Remember this lineup</button>
       <p>Keep one option here while you edit. Only publishing changes your team’s courts.</p>
       <div data-rotation-body></div></details>`:''}
     ${free?'':`<div data-lineup-private-review ${replacementTarget?'hidden':''}>${privateLineupReviewHtml(lineup,replies,privateReviewExpanded,Boolean(busy||pendingLineup||lineupConflict))}</div>`}
     <fieldset class="team-lineup-editor" aria-label="Court assignments" ${busy||pendingLineup||lineupConflict?'disabled':''}>
      ${swapReview?lineupSwapReviewHtml(swapReview):replacementTarget?lineupReplacementHtml(lineup,replies?.lineupRoster??[],replacementTarget,replies?.rosterComplete===true,history,schedule?.revision??undefined,
       Boolean(firstPartyBuild&&captain&&assignmentReviewReturn?.fromReadiness&&!editingDirty&&!needsRecheck&&replacementTarget.preview!==owner&&shared&&replacementTarget.player===assignmentReviewReturn.profileId&&!Object.hasOwn(shared.names,replacementTarget.preview??'')),positions):''}
      <div ${replacementTarget?'hidden':''}>
      ${matchLineupFields(lineup,replies?.lineupRoster??[],free)}
      <section class="team-lineup-reserves" aria-label="Available teammates"><h3>${free?'Available · In':'Available teammates'}</h3><p>${reserves.length?reserves.map(player=>html(player.name)).join(' · '):'No unassigned teammates marked In.'}</p>${free?'':'<p>Choose a replacement in the court’s player list, then review and publish the update.</p>'}</section>
      ${lineup.length<maxTeamLineupCourts?`<div class="team-result-actions">
       <button type="button" class="secondary" data-add-lineup-court="singles">Add singles court</button>
       <button type="button" class="secondary" data-add-lineup-court="doubles">Add doubles court</button>
      </div>`:''}
      ${free?'':`<section class="team-lineup-tactics">
       <h4>Tactics board</h4>
       ${boardOptions?.length?`<label>Saved tactics board<select data-tactics-choice>
        <option value="" ${!boardChoice?'selected':''}>No tactics board</option>
        ${savedTactics?`<option value="keep" ${boardChoice&&boardIndex<0?'selected':''}>Keep shared board · ${html(savedTactics.board.name)}</option>`:''}
        ${boardOptions.map((board,index)=>`<option value="${index}" ${index===boardIndex?'selected':''}>${html(board.name)}</option>`).join('')}
       </select></label>`:`<button type="button" class="secondary" data-load-tactics>Choose saved board</button>
        ${boardChoiceName?`<p>${html(boardChoiceName)}</p><button type="button" class="secondary" data-detach-tactics>Remove board</button>`:''}`}
       <p class="rating-context">Optional. Publish court assignments with or without a board.</p>
      </section>`}
      ${lineup.length?`<div data-publish-check>${lineupCheckHtml(lineup,replies,false,false,fromSeason)}</div>
       <button type="submit" data-review-publication>${free?'Review lineup':'Review &amp; publish lineup'}</button>
       <button type="submit" class="secondary" data-save-lineup>${free?'Save private draft':'Save lineup'}</button>
       ${firstPartyBuild&&!free?'<button type="button" class="secondary" data-captain-share>Share with co-captain</button>':''}
       <button type="submit" class="secondary" data-draft-lineup>Draft lineup in chat</button>`:''}
      ${free?'':'<p class="rating-context">Save for captains and your match editor. Share a copy for feedback. Publish to confirm courts for the team.</p>'}
      </div>
     </fieldset>
     ${!busy&&!pendingLineup&&!lineupConflict&&!replacementTarget?'<button type="button" class="secondary" data-discard-lineup>Cancel edit</button>':''}
    </form>`:!pending&&draft?`<form data-match-form>
    <fieldset class="team-match-editor-section"><legend>Matchup</legend>
    <label>Opponent<input name="opponent" type="text" maxlength="120" required value="${html(draft.opponent)}"></label>
    </fieldset>
    <fieldset class="team-match-editor-section"><legend>When</legend>
    ${repeatSlot?`<button type="button" class="secondary weekly-slot" data-weekly-slot>
     <strong>Reuse weekly slot</strong><span>${html(formatCalendarDay(weeklyDate))} · ${html(nextMatchTime({...repeatSlot,date:weeklyDate}))}</span>
     <span>${html(repeatSlot.facility)}</span></button>`:''}
    <label>Match date<input name="date" type="date" required value="${html(draft.date)}"></label>
    <div class="team-match-date-shortcuts" role="group" aria-label="Date shortcuts">
     <button type="button" class="secondary" data-match-date-offset="0">Today</button>
     <button type="button" class="secondary" data-match-date-offset="1">Tomorrow</button>
     <button type="button" class="secondary" data-match-date-offset="7">In 7 days</button>
    </div>
    <label>Start time<input name="time" type="time" value="${html(draft.time)}"></label>
    ${reusableTime?'<button type="button" class="secondary" data-reuse-match-time>Use last start time</button>':''}
    <label>Venue time zone<select name="timeZone">${zones.map(zone=>`<option value="${html(zone)}" ${zone===draft?.timeZone?'selected':''}>${html(venueZoneName(zone))}</option>`).join('')}</select></label>
    </fieldset>
    <fieldset class="team-match-editor-section"><legend>Where</legend>
    <label>Court or facility<input name="facility" type="text" maxlength="160" value="${html(draft.facility)}"></label>
    ${reusableVenue?`<button type="button" class="secondary" data-reuse-match-venue>Use last venue<span class="sr-only"> (${html(reusableVenue.facility)})</span></button>`:''}
    </fieldset>
    ${schedule?.nextMatch?'<p class="team-match-edit-notice">Saving changes asks teammates to reply again.</p>':''}
    <div class="team-match-editor-actions"><button type="submit">Save for team</button><button type="button" class="secondary" data-match-cancel>Cancel edit</button></div>
   </form>`:!pending&&schedule?`
    ${dayEntry?'':teamSeason}
    ${!free&&captain&&scoreChecks&&!busy&&!pendingReply&&!pendingLineup&&!pendingConfirmation&&!removing&&!needsRecheck?'<div data-score-dashboard hidden></div>':''}
    ${schedule.nextMatch?`<div class="team-invite-preview team-match-overview">
     ${shared&&ownIndex>=0&&!removing?`<div class="md-ticket"><small>Your match · ${courtLabels(shared.courts)[ownIndex]}</small>
      <strong>${partner?'With '+html(shared.names[partner]):'Singles'}</strong></div>`:''}
     ${teamNextMatchHtml(schedule.nextMatch)}
      ${previousSlot?`<p class="team-match-previous">Previously · ${html(matchSlot(previousSlot))}</p>`:''}
      ${!receipt&&(captain||!replies?.arrivals)?dayLink:''}</div>
     ${captain&&!busy&&!pendingReply&&!removing&&!needsRecheck?`<div class="captain-match-strip">
      ${canCheck?`<button type="button" class="secondary" data-match-checklist aria-haspopup="dialog">
       <span aria-hidden="true">${websiteUi.icons.matchup}</span>
       <span>Match checklist<small>Lineup, reviews, confirmations &amp; backups</small></span><span aria-hidden="true">›</span>
      </button>`:''}
      ${replies?.savedLineup||replies?.lineupRoster?.some(player=>player.choice!=='out')?
       `<button type="button" class="secondary" data-plan-lineup>${replies?.savedLineup?'Edit saved lineup':'Plan lineup'}</button>`:
       '<span>Check the team roster and availability to start a lineup.</span>'}
      ${namesButton}${reviewButton}</div>`:''}
     ${deskButton}
     ${!removing?`<div class="team-match-essentials" role="group" aria-label="Directions and calendar">
      ${mapsUrl?`<button type="button" class="secondary" data-open-match-maps aria-label="Find in Apple Maps" ${busy||pendingReply?'disabled':''}><span class="team-match-essentials-icon" aria-hidden="true">${websiteUi.icons.explore}</span><span>Apple Maps</span></button>`:''}
      <button type="button" class="secondary" data-share-match-calendar aria-label="Share calendar file" ${busy||pendingReply?'disabled':''}><span class="team-match-essentials-icon" aria-hidden="true">${websiteUi.icons.calendar}</span><span>Share calendar</span></button>
     </div><p class="rating-context team-match-calendar-note">One-time copy. ${schedule.nextMatch.time?'90-minute calendar event.':'All-day calendar event.'}</p>`:''}`:
     '<p>No upcoming match is scheduled.</p>'}
    ${captain&&firstPartyBuild&&!schedule.nextMatch&&!busy?'<p class="rating-context">Add a match to collect replies and set courts.</p>':''}
    ${captain&&openResults&&!busy&&matchScoresAvailable?`${schedule.revision?'<p>Enter a score, resume a draft or review a posted result.</p>':''}<button type="button" class="secondary" data-match-open-results>${schedule.revision?'Open match scores':'Open team results'}</button>`:''}
    ${schedule.nextMatch&&!removing?(captain?teamReadinessHtml(replies,readinessCourts,false,uniqueReadinessActions,matchStatus):''):''}
    ${firstPartyBuild&&captain&&shared&&schedule.nextMatch&&!removing&&!needsRecheck&&!busy&&!pendingReply?
     '<button type="button" class="secondary" data-open-lineup-card aria-haspopup="dialog">Preview team lineup card</button>':''}
    ${!free&&captain&&schedule.revision&&schedule.nextMatch?.time&&!removing&&!busy&&!needsRecheck&&firstPartyBuild?`<details class="md-season" data-auto-alerts>
     <summary>Automatic match alerts</summary><div data-options></div><p data-alert-feedback aria-live="polite" aria-atomic="true"></p></details>`:''}
    ${!free&&captain&&shared&&replies?.arrivals&&!removing&&!needsRecheck?courtCheckInBoardHtml(shared,replies.arrivals,owner):''}
    ${schedule.nextMatch&&!removing?lineupPublicationHtml(replies,owner,Boolean(captain),busy||Boolean(pendingReply||pendingConfirmation),responseView,
      {privateReminders:firstPartyBuild&&!free,remindedMatch:remindedLineupVersion?{slot:matchSlot(schedule.nextMatch),
        changed:shared?.version!==remindedLineupVersion}:undefined,
       arrivalControls:replies?.arrivals&&!needsRecheck?courtCheckInControlsHtml(replies.arrivals.own,
        busy||Boolean(pendingReply||pendingConfirmation),Boolean(pendingCheckIn))+(captain?'':dayLink):undefined}):''}
    ${shared&&ownIndex>=0&&!removing?`<details class="md-plan"><summary>Warm-up &amp; first point</summary>${warmupPlan(shared,owner)}</details>`:''}
    ${captain&&shared&&!removing?`<button type="button" class="secondary" data-draft-published-lineup ${busy||pendingReply?'disabled':''}>Draft published lineup in chat</button>`:''}
    ${replies&&!removing?matchRepliesHtml(replies,busy,Boolean(pendingReply),rosterExpanded,
     Boolean(!free&&captain&&!busy&&!pendingReply&&replies.awaitingTeammates)):''}
    ${dayEntry?teamSeason:''}
    ${captain&&replies?.team&&schedule.nextMatch&&!removing&&!needsRecheck&&canDraftUpdate()?
     `<button type="button" class="secondary" data-draft-sub ${busy||pendingReply?'disabled':''}>Ask for a sub in chat</button>`:''}
    ${captain&&schedule.nextMatch&&scheduleAnnouncement?.revision===schedule.revision&&!removing?
     `<button type="button" class="secondary" data-draft-match-change ${busy||pendingReply?'disabled':''}>Draft schedule update in chat</button>`:''}
    ${!removing&&shared?`<section class="team-lineup-tactics"><h3>Shared match plan</h3>
      ${plannedLineupHtml(shared)}${shared.tactics?`<button type="button" class="secondary" data-view-match-tactics>Open tactics board · ${html(shared.tactics.board.name)}</button>`:''}</section>`
      :!removing&&replies?.savedLineup?plannedLineupHtml(replies.savedLineup):''}
    ${removing?`<p>Remove this match from the team schedule?</p><button type="button" data-match-remove-confirm>Remove from schedule</button><button type="button" class="secondary" data-match-cancel>Keep match</button>`
     :captain&&!busy&&!pendingReply?`<button type="button" data-match-edit>${schedule.nextMatch?'Edit match':'Add match'}</button>
      ${season&&!needsRecheck?'<div data-season-host></div>':''}
      ${schedule.nextMatch?'<button type="button" class="secondary" data-match-remove>Remove match</button>':''}`:''}`:''}
   <p role="status" tabindex="-1" ${confirmationReceipt||receipt?'class="sr-only"':''}>${html(notice)}</p>
   ${!busy&&pending?'<button type="button" data-match-retry>Retry same change</button>':''}
   ${!busy&&pendingReply?'<button type="button" data-match-reply-retry>Retry same reply</button>':''}
   ${!busy&&pendingLineup?'<button type="button" data-match-lineup-retry>Retry same lineup</button>':''}
   ${!busy&&pendingConfirmation?'<button type="button" data-confirmation-retry>Retry same confirmation</button>':''}
   ${!confirmationReceipt&&!busy&&!draft&&(!lineup||pendingLineup||lineupConflict)&&(!confirmationReview||pendingConfirmation)&&(!publicationReview||pendingLineup)?`<button type="button" class="secondary" data-match-load>${reminderReloadNotice?'Recheck assignments':'Reload match'}</button>`:''}
   ${!lineup&&!confirmationReview&&!confirmationReceipt?`<button type="button" class="secondary" data-match-close ${busy?'disabled':''}>${draft?'Back to match':remindedRevision||shortageId?'Back to updates':'Close'}</button>`:''}`
  // Reserve space for the action instead of floating it over the last player.
  // Keep the submit button associated with the original form and its validation.
  const editor=free&&lineup&&!publicationReview&&!replacementTarget&&!busy&&!pendingLineup&&!lineupConflict?
   dialog.querySelector<HTMLFormElement>('[data-match-lineup]'):null
  const review=editor?.querySelector<HTMLButtonElement>('[data-review-publication]')
  if(editor&&review){
   const content=document.createElement('div')
   content.className='court-editor-scroll'
   editor.id='manual-court-editor'
   review.setAttribute('form',editor.id)
   content.append(...Array.from(dialog.childNodes))
   dialog.append(content,review)
  }
  if(firstPartyBuild&&schedule?.nextMatch&&shared&&ownIndex>=0&&!needsRecheck&&!busy&&replies?.own?.choice!=='out'){
   bindCourtFocus(dialog,client,owner,active,schedule.nextMatch,shared)
  }
  const strengthSlot=dialog.querySelector<HTMLElement>('[data-strength-slot]')
  if(strengthSlot&&schedule?.revision&&replies?.strength&&!needsRecheck){
   const revision=schedule.revision,context=replies
   const valid=()=>active()&&strengthSlot.isConnected&&!needsRecheck&&!busy&&context===replies&&revision===schedule?.revision
   mountMatchStrength(strengthSlot,client,owner,replies.strength,valid,async change=>{
    const note=await saveMatchStrength(client,owner,valid,room,revision,change)
    if(valid()){
     context.strength=note
     const self=context.lineupRoster?.find(p=>p.id===owner)
     if(self){if(note.skill)self.strength=note.skill;else delete self.strength}
    }
    return note
   })
  }
  const alerts=dialog.querySelector<HTMLDetailsElement>('[data-auto-alerts]')
  if(alerts&&schedule?.revision)connectMatchAlerts(alerts,client,owner,room,schedule.revision,()=>active()&&!needsRecheck&&!busy)
  const builder=dialog.querySelector<HTMLButtonElement>('[data-build-courts]')
  if(builder)builder.onclick=()=>{
   if(!active()||!builder.isConnected||busy||!lineup||!replies?.lineupRoster||dialog.querySelector('dialog.lineup-board'))return
   const valid=()=>active()&&builder.isConnected&&!busy
   boardBack=openLineupBoard(dialog,lineup,replies.lineupRoster,async needsCover=>{
    if(needsCover)return backupDetails()
    if(!history){
     const stats=await loadBackupHistory()
     if(!valid())throw Error()
     history=stats
    }
    return {history}
   },next=>{
    if(!valid()||!lineup||lineupConflict||pendingLineup)return
    lineup=next;editingDirty=true;reviewingPrivateCourt=null
    notice='Private draft updated. Save or review before publishing.'
    render();focus('[data-build-courts]')
   },boardPlans,firstPartyBuild&&privateTeamRoomId(room.leagueName)?()=>loadPracticePairs(client,owner,room,replies!.lineupRoster!.map(p=>p.id),valid):undefined,schedule?.revision??undefined)
  }
  const planReview=dialog.querySelector<HTMLButtonElement>('[data-open-plan-review]')
  const checklist=dialog.querySelector<HTMLButtonElement>('[data-match-checklist]')
  if(checklist)checklist.onclick=()=>{
   if(!liveButton(checklist)||captainSheet||!captain||needsRecheck||pendingReply||pendingLineup||
      pendingConfirmation||!schedule?.revision||!schedule.nextMatch)return
   const {revision,nextMatch}=schedule
   const current=()=>liveButton(checklist)&&!!captain&&!needsRecheck&&schedule?.revision===revision
   captainSheet=openMatchChecklist({
    client,owner,room,current,revision,match:nextMatch,
    finish:(target,snapshot,swap)=>{
     captainSheet=undefined
     if(!active()||!checklist.isConnected||schedule?.revision!==revision)return
     if(target==='reload'){void load();return}
     if(!current())return
     if(!snapshot){checklist.focus();return}
     replies=snapshot.replies
     matchDesk=snapshot.desk
     if(target==='lineup'||target==='publish'){
      readinessReturn=null
      startLineup()
      if(swap){
       lineup=swap.courts;editingDirty=true
       notice=swap.count+(swap.count===1?' swap':' swaps')+' applied to your private draft. Review the lineup before publishing.'
       render();focusFeedback()
      }else if(target==='publish')void reviewPublication()
      return
     }
     if(target==='players')responseView=lineupAssignmentFollowups(replies).attention?'attention':'all'
     if(target==='availability'){rosterExpanded=true;rosterFilter='all'}
     render()
     if(target==='time'||target==='venue'){
      dialog.querySelector<HTMLButtonElement>('[data-readiness-action="'+target+'"]')?.click()
      return
     }
     const selector=target==='published'?'.team-lineup-publication h3':
      target==='players'?'[data-lineup-followups] h4, .team-lineup-response-views [aria-pressed="true"]':
      target==='courts'?'.team-court-check-ins h3':target==='availability'?'#team-match-replies-title':'[data-match-checklist]'
     const next=dialog.querySelector<HTMLElement>(selector)??dialog.querySelector<HTMLElement>('.team-lineup-publication h3')
     next?.focus({preventScroll:true})
     next?.scrollIntoView({block:target==='close'?'nearest':'start'})
    },
   })
  }
  if(planReview)planReview.onclick=()=>{
   if(!liveButton(planReview)||captainSheet||!captain||!replies?.savedLineup||needsRecheck||
      pendingLineup||lineupConflict||!schedule?.revision||!schedule.nextMatch)return
   const {revision,nextMatch}=schedule
   const current=()=>liveButton(planReview)&&!!captain&&!needsRecheck&&!pendingLineup&&!lineupConflict&&schedule?.revision===revision
   captainSheet=openCaptainPlanReview({
    client,owner,room,current,revision,lineup:replies.savedLineup.version,
    title:nextMatch.opponent+' · '+formatCalendarDay(nextMatch.date),
    finish:()=>{captainSheet=undefined;if(current())planReview.focus()},
   })
  }
  const backups=dialog.querySelector<HTMLButtonElement>('[data-open-backups]')
  if(backups)backups.onclick=()=>{
   if(!liveButton(backups)||captainSheet||!captain||!lineup||!replies?.lineupRoster||needsRecheck||
      pendingLineup||lineupConflict||!schedule?.revision||!schedule.nextMatch)return
   const {revision,nextMatch}=schedule
   const fromUpdate=backupStamp
   backupStamp=undefined
   const current=()=>liveButton(backups)&&!!captain&&!needsRecheck&&!pendingLineup&&!lineupConflict&&schedule?.revision===revision
   captainSheet=openMatchBackups({
    client,owner,room,current,revision,fromUpdate,initial:lineup,saved:replies.savedLineup?.version,shared:replies.sharedLineup?.version,
    title:nextMatch.opponent+' · '+formatCalendarDay(nextMatch.date),
    finish:update=>{
     captainSheet=undefined
     if(!current()||!lineup)return
     if(!update&&fromUpdate){dispose();onClose(changed);return}
     if(!update){backups.focus();return}
     lineup=update.courts;replies=update.replies;editingDirty=true;reviewingPrivateCourt=null
     notice=update.count+(update.count===1?' swap':' swaps')+' applied to your private draft. Review the lineup before publishing.'
     render();focusFeedback()
    },
   })
  }
  const prep=dialog.querySelector<HTMLButtonElement>('[data-opponent-plan]')
  if(prep)prep.onclick=()=>{
   if(!liveButton(prep)||captainSheet||!captain||!lineup||!replies?.lineupRoster||needsRecheck||
      pendingLineup||lineupConflict||!schedule?.revision||!schedule.nextMatch)return
   const revision=schedule.revision
   const current=()=>liveButton(prep)&&!!captain&&!needsRecheck&&!pendingLineup&&!lineupConflict&&schedule?.revision===revision
   captainSheet=openMatchGamePlan({
    client,owner,room,current,revision,match:schedule.nextMatch,initial:lineup,version:replies.savedLineup?.version,
    loadHistory:valid=>captainHistoryLoader(client,owner,room,valid,true)(),
    finish:(setup,update)=>{
     captainSheet=undefined
     if(!current()||!lineup)return
     if(update){
      const before=lineup
      const first=update.courts.findIndex((court,i)=>court.players.some((id,j)=>id!==before[i].players[j]))
      const slot=update.courts[first].players.findIndex((id,j)=>id!==before[first].players[j])
      lineup=update.courts;replies=update.replies;history=update.history
      editingDirty=true;reviewingPrivateCourt=null
      notice='Suggestions added to your private draft. Review each court before publishing.'
      render()
      dialog.querySelector<HTMLElement>(`[data-match-lineup-player="${first}:${slot}"]`)?.focus()
     }else if(setup)dialog.querySelector<HTMLElement>('[data-add-lineup-court]')?.focus()
     else prep.focus()
    },
   })
  }
  const rotation=dialog.querySelector<HTMLDetailsElement>('[data-rotation]')
  const paintRotation=()=>{
   if(!rotation?.isConnected||!lineup||!history)return
   rotation.querySelector('[data-rotation-body]')!.innerHTML=lineupInsights(history,replies?.lineupRoster??[],lineup,comparison)
   rotation.querySelector('[data-compare]')!.textContent=comparison?'Replace saved comparison':'Remember this lineup'
  }
  if(rotation){
   const valid=()=>active()&&rotation.isConnected&&!busy
   rotation.querySelector<HTMLButtonElement>('[data-compare]')!.onclick=()=>{
    if(!valid()||!lineup)return
    comparison=structuredClone(lineup);paintRotation()
   }
   rotation.ontoggle=async()=>{
    if(!valid()||!rotation.open)return
    if(history){paintRotation();return}
    const body=rotation.querySelector('[data-rotation-body]')!
    body.textContent='Checking previous courts…'
    try{
     const stats=await loadBackupHistory()
     if(!valid())return
     history=stats;paintRotation()
    }catch{if(valid())body.textContent='Can’t load previous courts. Reopen to try again.'}
   }
  }
  const liveButton=(button:HTMLButtonElement)=>active()&&!busy&&button.isConnected&&dialog.contains(button)&&!button.disabled
  const availability=dialog.querySelector<HTMLElement>('[data-match-availability]')
  const roster=availability?.querySelector<HTMLDetailsElement>('[data-match-reply-roster]')
  const summary=roster?.querySelector('summary')
  const showRoster=(filter:MatchRosterFilter)=>{
   if(!availability||!roster)return
   rosterFilter=filter
   rosterExpanded=true
   roster.open=true
   setMatchRosterFilter(availability,filter)
  }
  if(availability&&roster&&summary){
   setMatchRosterFilter(availability,rosterFilter)
   roster.ontoggle=()=>{if(roster.isConnected)rosterExpanded=roster.open}
   for(const button of availability.querySelectorAll<HTMLButtonElement>('[data-match-roster-filter]')){
    button.disabled=busy||Boolean(pendingReply)
    button.onclick=()=>{
     if(!liveButton(button))return
     const choice=button.dataset.matchRosterFilter
     if(choice!=='awaiting'&&!isTeamMatchChoice(choice))return
     button.focus({preventScroll:true})
     showRoster(rosterFilter===choice?'all':choice)
     summary.scrollIntoView({block:'nearest'})
    }
   }
   const reset=availability.querySelector<HTMLButtonElement>('[data-match-roster-reset]')!
   reset.disabled=busy||Boolean(pendingReply)
   reset.onclick=()=>{
    if(!liveButton(reset))return
    showRoster('all')
    summary.focus()
   }
   const remind=availability.querySelector<HTMLButtonElement>('[data-match-roster-reminder]')
   if(remind)remind.onclick=()=>{
    if(!liveButton(remind)||reminderView?.isOpen()||!schedule?.revision||!schedule.nextMatch)return
    remind.focus({preventScroll:true})
    const revision=schedule.revision
    reminderView=openTeamMatchReminder(client,owner,room,revision,schedule.nextMatch,active,sent=>{
     reminderView=null
     if(!active())return
     if(!sent){if(remind.isConnected)remind.focus({preventScroll:true});return}
     void load().then(()=>{
      if(!active()||schedule?.revision!==revision||rosterFilter!=='awaiting')return
      const target=dialog.querySelector<HTMLElement>('[data-match-roster-reminder]')??dialog.querySelector<HTMLElement>('[data-match-reply-roster]>summary')
      target?.focus()
     })
    })
   }
  }
  bindCourtOverview(dialog)
  if(!free)scoreChecks?.mount()
  dialog.querySelector('[data-match-close]')?.addEventListener('click',close)
  dialog.querySelector<HTMLButtonElement>('[data-day-launch]')?.addEventListener('click',event=>{
   if(!liveButton(event.currentTarget as HTMLButtonElement)||!dayEntry||document.hidden||needsRecheck||
      schedule?.revision!==dayEntry.revision||replies?.sharedLineup?.version!==dayEntry.lineupVersion)return
   if(!today()){void load();return}
   dispose()
   onClose(changed,undefined,undefined,dayEntry)
  })
  dialog.querySelector('[data-match-open-results]')?.addEventListener('click',()=>{
   if(!active()||busy||!openResults)return
   close()
   if(disposed)openResults(schedule?.revision??undefined)
  })
  dialog.querySelector<HTMLButtonElement>('[data-match-load]')?.addEventListener('click',event=>{
   if(liveButton(event.currentTarget as HTMLButtonElement))void load()
  })
  dialog.querySelector<HTMLButtonElement>('[data-match-retry]')?.addEventListener('click',()=>{if(pending)void save(pending)})
  dialog.querySelector<HTMLButtonElement>('[data-match-reply-retry]')?.addEventListener('click',()=>{if(pendingReply)void reply(pendingReply)})
  dialog.querySelector('[data-match-lineup-retry]')?.addEventListener('click',()=>{if(pendingLineup)void saveLineup()})
  const notifyChanges=dialog.querySelector<HTMLInputElement>('[data-notify-changes]')
  if(notifyChanges)notifyChanges.onchange=()=>{
   if(!publicationReview||busy||pendingLineup)return
   if(notifyChanges.checked)publicationReview.notifyChanges=true
   else delete publicationReview.notifyChanges
  }
  dialog.querySelector('[data-publish-lineup]')?.addEventListener('click',()=>{void saveLineup(true)})
  dialog.querySelector('[data-back-publication]')?.addEventListener('click',()=>{publicationReview=null;render();focus('[data-review-publication]')})
  dialog.querySelectorAll<HTMLButtonElement>('[data-confirm-assignment],[data-confirmation-retry]').forEach(button=>button.onclick=()=>{if(liveButton(button))void confirmAssignment()})
  dialog.querySelector<HTMLButtonElement>('[data-confirmation-chat]')?.addEventListener('click',event=>{if(liveButton(event.currentTarget as HTMLButtonElement))close()})
  dialog.querySelector<HTMLButtonElement>('[data-confirmation-match]')?.addEventListener('click',event=>{
   if(!liveButton(event.currentTarget as HTMLButtonElement)||!confirmationReceipt)return
   confirmationReceipt=null;notice='';render();focus('.team-lineup-publication h3')
   dialog.querySelector<HTMLElement>('.team-lineup-publication')?.scrollIntoView({block:'start'})
  })
  dialog.querySelector('[data-draft-published-lineup]')?.addEventListener('click',()=>{void draftPublishedLineup()})
  dialog.querySelector<HTMLButtonElement>('[data-open-lineup-card]')?.addEventListener('click',event=>{
   const trigger=event.currentTarget as HTMLButtonElement
   if(!liveButton(trigger)||!shared||!captain||captainSheet||needsRecheck||!schedule?.nextMatch||!schedule.revision)return
   const {revision,nextMatch}=schedule
   const valid=()=>active()&&trigger.isConnected&&captain===true&&!needsRecheck
   captainSheet=openLineupCard(owner,active,async()=>{
    if(!valid())return
    const latest=await teamNextMatchRequest(client,owner,valid,room)
    if(!valid()||latest.revision!==revision||!latest.nextMatch||!sameFixture(latest.nextMatch,nextMatch))return
    const current=await teamMatchRepliesRequest(client,owner,valid,room,revision)
    if(valid()&&current.sharedLineup?.version===shared.version)return lineupCard(room.teamName,nextMatch,current)
   },()=>{
    captainSheet=undefined
    if(active()&&needsRecheck)void load()
    else if(active())trigger.focus()
   })
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-private-lineup-reminder],[data-revised-reminder]').forEach(remindLineup=>{remindLineup.onclick=()=>{
   if(!liveButton(remindLineup)||!captain||reminderView?.isOpen()||!schedule?.nextMatch||!schedule.revision||!shared)return
   const revised=remindLineup.hasAttribute('data-revised-reminder')
   const ids=revised&&replies?new Set(lineupConfirmationSummary(replies).rows.filter(r=>r.revised&&r.status==='awaiting'&&r.id!==owner).map(r=>r.id)):undefined
   if(revised&&!ids?.size)return
   remindLineup.focus({preventScroll:true})
   const revision=schedule.revision
   reminderView=openTeamMatchReminder(client,owner,room,revision,schedule.nextMatch,active,sent=>{
    reminderView=null
    if(!active())return
    if(!sent){if(remindLineup.isConnected)remindLineup.focus({preventScroll:true});return}
    entrySection='publication'
    void load()
   },shared.version,ids)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-draft-confirmation-reminder],[data-draft-player-confirmation]').forEach(button=>button.onclick=()=>{
   if(liveButton(button))void draftConfirmationReminder(button.dataset.draftPlayerConfirmation)
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-draft-availability-followup]').forEach(button=>{button.onclick=()=>{void draftAssignmentAvailability(button.dataset.draftAvailabilityFollowup!)}})
  const refreshCourts=dialog.querySelector<HTMLButtonElement>('[data-refresh-courts]')
  if(refreshCourts&&captain&&!busy&&!draft&&!lineup&&!pending&&!pendingReply&&!pendingLineup&&!pendingConfirmation&&!pendingCheckIn&&!confirmationReview&&!confirmationReceipt){
   refreshCourts.hidden=false
   refreshCourts.onclick=async()=>{
    if(!liveButton(refreshCourts))return
    entrySection='publication'
    await load()
    if(active()&&!busy&&!notice)focus('.lineup-courts h4')
   }
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-court-jump],[data-prep-court]').forEach(button=>{button.onclick=()=>{
   if(!liveButton(button)||!captain||pendingReply||pendingLineup||pendingConfirmation)return
   const prep=button.dataset.prepCourt
   if(needsRecheck||!replies||!readinessCourts)return
   if(prep!==undefined&&!shared){
    startLineup()
    const court=dialog.querySelector<HTMLElement>(`[data-match-lineup-player="${prep}:0"]`)?.closest('fieldset')
    if(court){court.tabIndex=-1;court.focus({preventScroll:true});court.scrollIntoView({block:'center'})}
    return
   }
   const target=prep===undefined?button.dataset.courtJump:
    courtPriorities(readinessCourts,replies).find(c=>c.index===Number(prep))?.target
   const host=(prep===undefined?button.closest<HTMLElement>('[data-lineup-followups]'):dialog.querySelector<HTMLElement>('[data-lineup-followups]'))
   const row=host&&Array.from(host.querySelectorAll<HTMLElement>('[data-assignment-player]')).find(el=>el.dataset.assignmentPlayer===target)
   if(!host||!row)return
   if(row.hidden){responseView='all';setLineupResponseView(host,responseView)}
   row.focus({preventScroll:true})
   row.scrollIntoView({block:'center'})
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-assignment-view]').forEach(button=>{button.onclick=()=>{
   if(!active()||!captain||busy||pendingReply||pendingLineup||pendingConfirmation)return
   const view=button.dataset.assignmentView
   if(view!=='attention'&&view!=='all'&&view!=='revised')return
   responseView=view
   const host=dialog.querySelector<HTMLElement>('[data-lineup-followups]')
   if(host)setLineupResponseView(host,responseView)
  }})
  dialog.querySelector<HTMLButtonElement>('[data-cancel-confirmation]')?.addEventListener('click',event=>{if(liveButton(event.currentTarget as HTMLButtonElement))cancelConfirmation()})
  dialog.querySelector<HTMLButtonElement>('[data-brief-change]')?.addEventListener('click',event=>{
   if(liveButton(event.currentTarget as HTMLButtonElement)&&confirmationReview&&!pendingConfirmation){
    confirmationReview={...confirmationReview,choice:'needs_change'}
    render();dialog.scrollTop=0;focus('[data-confirmation-heading]')
   }
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-lineup-reply]').forEach(button=>{button.onclick=()=>{if(liveButton(button))void reviewConfirmation(button.dataset.lineupReply as LineupReplyChoice)}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-court-arrival],[data-retry-court-arrival]').forEach(button=>{button.onclick=()=>{
   if(!liveButton(button))return
   if(isCourtArrival(button.dataset.courtArrival))void saveCourtArrival(button.dataset.courtArrival)
   else if(button.hasAttribute('data-retry-court-arrival')&&pendingCheckIn)void saveCourtArrival()
  }})
  dialog.querySelector<HTMLButtonElement>('[data-open-own-assignment]')?.addEventListener('click',event=>{
   if(!liveButton(event.currentTarget as HTMLButtonElement)||!captain||!replies?.sharedLineup?.courts.some(court=>court.players.includes(owner)))return
   const heading=dialog.querySelector<HTMLElement>('.team-own-court h3')
   heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'})
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-open-own-availability],[data-open-assignment-availability]').forEach(button=>button.addEventListener('click',()=>{
   if(!active()||busy||pendingReply||pendingConfirmation)return
   returnFromOwnAvailability=true
   focus('#team-match-replies-title');dialog.querySelector<HTMLElement>('.team-match-replies')?.scrollIntoView({block:'start'})
  }))
  dialog.querySelector<HTMLButtonElement>('[data-draft-sub]')?.addEventListener('click',()=>{void draftAvailabilityMessage('sub')})
  dialog.querySelector<HTMLButtonElement>('[data-draft-match-reminder]')?.addEventListener('click',()=>{void draftAvailabilityMessage('reminder')})
  dialog.querySelector<HTMLButtonElement>('[data-draft-match-change]')?.addEventListener('click',()=>{void draftAvailabilityMessage('schedule')})
  dialog.querySelector<HTMLButtonElement>('[data-open-match-maps]')?.addEventListener('click',()=>{void openMatchAction('maps')})
  dialog.querySelector<HTMLButtonElement>('[data-share-match-calendar]')?.addEventListener('click',()=>{void openMatchAction('calendar')})
  const startLineup=(player?:string,origin:AssignmentReviewReturn|null=null)=>{
   if(!active()||!captain||busy||pendingReply||pendingLineup)return
   assignmentReviewReturn=origin
   lineup=structuredClone(replies?.savedLineup?.courts??[]);replacementTarget=null;swapReview=null;tacticsChoice=undefined;editingDirty=false;privateReviewExpanded=false;reviewingPrivateCourt=null;notice='';render();dialog.scrollTop=0;focus('[data-match-lineup] h3')
   if(player){
    const court=lineup.findIndex(court=>court.players.includes(player))
    if(court>=0){
     const slot=lineup[court].players.indexOf(player)
     replacementTarget=lineupReplacementTarget(lineup,court,slot)
     // The private draft may have freed a player who still has a public assignment.
     const published=replies?.sharedLineup
     if(replacementTarget&&published)replacementTarget.cover={
      version:published.version,assigned:new Set(published.courts.flatMap(c=>c.players)),
      withdrawn:!!replies?.lineupRoster?.some(p=>p.id===player&&p.choice==='out')
     }
     render()
     const heading=dialog.querySelector<HTMLElement>('.team-lineup-replacement h3')
     heading?.focus();heading?.scrollIntoView({block:'start'})
    }else{
     notice='This player is already outside your private lineup. Review and publish your edits when ready.';render();focus('[role="status"]')
    }
   }
  }
  const reviewAssignmentCourt=async(profileId:string,button:HTMLButtonElement,backup=false)=>{
   if(!active()||!captain||busy||pending||pendingReply||pendingLineup||pendingConfirmation||!schedule?.revision||!schedule.nextMatch||!replies?.sharedLineup)return
   if(!backup&&!lineupConfirmationSummary(replies).rows.some(row=>row.id===profileId&&row.status==='review'))return
   const revision=schedule.revision,version=replies.sharedLineup.version,privateVersion=replies.savedLineup?.version??null
   const fromReadiness=button.hasAttribute('data-ready-replace')
   const row=fromReadiness?button:button.closest<HTMLElement>('[data-assignment-player]')
   const court=row?.dataset.assignmentCourt??button.dataset.readyLabel
   const origin:AssignmentReviewReturn|null=row&&court?{revision,version,profileId,court,view:responseView,fromReadiness,
    scroll:dialog.scrollTop,offset:row.getBoundingClientRect().top-dialog.getBoundingClientRect().top}:null
   let ready=false
   busy=true;notice='Checking this court and the latest replies…';render()
   try{
    // This endpoint checks the current schedule revision before returning replies.
    const latest=await teamMatchRepliesRequest(client,owner,active,room,revision)
    if(!active())return
    replies=latest;needsRecheck=false
    if(!latest?.lineupRoster){schedule=null;replies=null;notice='Captain access could not be confirmed. Reload the match.';return}
    if(latest.sharedLineup?.version!==version){changed=true;notice='The published lineup changed. Review the latest assignments before changing a court.';return}
    if(latest.lineupReplies===undefined){replies=null;notice='Assignment responses could not be checked. Reload the match.';return}
    if((latest.savedLineup?.version??null)!==privateVersion){changed=true;notice='The private lineup changed. Review your saved edits before changing this court.';return}
    const assignment=lineupConfirmationSummary(latest).rows.find(row=>row.id===profileId)
    if(assignment?.status==='unknown'){notice='This player’s assignment could not be checked. Reload the match.';return}
    const needsBackup=latest.arrivals?.team?.some(a=>a.player===profileId&&a.status==='running_late')||
     latest.lineupRoster.some(p=>p.id===profileId&&p.choice==='out')
    if(backup?!needsBackup:assignment?.status!=='review'){changed=true;notice='This assignment no longer needs a court review. Check the latest responses.';return}
    if(backup||fromReadiness){
     const index=latest.sharedLineup.courts.findIndex(c=>c.players.includes(profileId))
     const saved=latest.savedLineup?.courts[index],published=latest.sharedLineup.courts[index]
     if(!saved||!published||saved.format!==published.format||saved.players.join()!==published.players.join()){
      notice='This court differs in your private lineup. Review your saved lineup before replacing a player.';return
     }
    }
    if(fromReadiness||backup||needsBackup){
     // Keep the candidate order stable once the picker opens, even on a slow connection.
     const loader=loadCover
     await backupDetails()
     if(!active()||loader!==loadCover||needsRecheck){notice='Reload the match to check the current lineup.';return}
    }
    ready=true
   }catch(cause){
    if(!active())return
    replies=null
    if(cause instanceof TeamNextMatchError&&cause.status===409){
     changed=true;schedule=null;notice='The match changed. Reload to review the latest details before changing a court.'
    }else{
     if(cause instanceof TeamNextMatchError&&cause.status===403)schedule=null
     notice=cause instanceof TeamNextMatchError?cause.message:'Couldn’t check this court. Reload the match.'
    }
   }finally{if(active()){
    busy=false
    if(ready){readinessReturn='confirmations';startLineup(profileId,origin)}
    else{render();focusFeedback()}
   }}
  }
  if(!free&&shared&&captain&&schedule?.revision&&!busy&&!needsRecheck)showCourtBackups(dialog,shared,replies,(id,button)=>{
   if(liveButton(button))void reviewAssignmentCourt(id,button,true)
  },backupDetails,schedule.revision)
  dialog.querySelector('[data-review-private-lineup]')?.addEventListener('click',()=>{readinessReturn='confirmations';startLineup()})
  dialog.querySelectorAll<HTMLButtonElement>('[data-ready-replace]').forEach(button=>{button.onclick=()=>{
   if(liveButton(button))void reviewAssignmentCourt(button.dataset.readyReplace!,button)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-review-lineup-player]').forEach(button=>{button.onclick=()=>{
   if(liveButton(button))void reviewAssignmentCourt(button.dataset.reviewLineupPlayer!,button)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-find-lineup-replacement]').forEach(button=>{button.onclick=()=>{
   if(!active()||!captain||busy||pendingLineup||lineupConflict||!lineup)return
   const [court,slot]=button.dataset.findLineupReplacement!.split(':').map(Number)
   replacementTarget=lineupReplacementTarget(lineup,court,slot);notice='';render()
   const heading=dialog.querySelector<HTMLElement>('.team-lineup-replacement h3')
   heading?.focus();heading?.scrollIntoView({block:'start'})
  }})
  dialog.querySelector('[data-cancel-lineup-replacement]')?.addEventListener('click',cancelReplacement)
  const invite=dialog.querySelector<HTMLButtonElement>('[data-invite-reserve]')
  if(invite)invite.onclick=async()=>{
   const target=replacementTarget,revision=schedule?.revision
   const status=dialog.querySelector<HTMLElement>('[data-invite-status]')
   if(!status||!liveButton(invite)||!target?.preview||!shared||!revision||needsRecheck||editingDirty||!captain)return
   const player=target.player,reserve=target.preview
   busy=true;invite.disabled=true;status.textContent='Sending privately…'
   try{
    const result=await requestMatchDay(client,owner,room,{revision,lineup:shared},
     {kind:'invite',player,reserve,court:target.court+1,expected:null},active)
    if(!active()||!status.isConnected)return
    status.textContent=result.day?.invitations?.some(r=>r.player===player&&r.state==='waiting')
     ?'Invitation sent. Track the reply in Match Day. Your lineup hasn’t changed.'
     :'Invitation unavailable. Check Match Day for an existing request or changed availability.'
   }catch{
    status.textContent='Couldn’t verify delivery. Check Match Day before trying again.'
   }finally{
    busy=false
    if(active()&&status.isConnected){invite.hidden=true;status.focus()}
   }
  }
  const compare=dialog.querySelector<HTMLButtonElement>('[data-compare-backups]')
  if(compare)compare.onclick=async()=>{
   if(!liveButton(compare)||!captain||!replacementTarget||lineupConflict)return
   compare.disabled=true
   compare.textContent='Checking team results…'
   try{
    const results=await backupDetails()
    if(!active()||!compare.isConnected||busy)return
    if(!results.history&&!results.positions?.size)throw Error()
    const moveFocus=document.activeElement===compare||document.activeElement===document.body
    render()
    if(moveFocus)focus('[data-choose-lineup-replacement]')
   }catch{
    if(!active()||!compare.isConnected)return
    compare.disabled=false
    compare.textContent='Results unavailable · Retry'
   }
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-review-lineup-swap]').forEach(button=>{button.onclick=()=>{void reviewCourtSwap(button.dataset.reviewLineupSwap!)}})
  dialog.querySelector('[data-apply-lineup-swap]')?.addEventListener('click',()=>{if(swapReview)void reviewCourtSwap(swapReview.other.player,true)})
  dialog.querySelector('[data-cancel-lineup-swap]')?.addEventListener('click',cancelSwapReview)
  dialog.querySelectorAll<HTMLButtonElement>('[data-choose-lineup-replacement]').forEach(button=>{button.onclick=()=>{
   if(!liveButton(button)||!replacementTarget||lineupConflict)return
   delete replacementTarget.accepted
   replacementTarget.preview=button.dataset.chooseLineupReplacement
   notice='';render()
   const heading=dialog.querySelector<HTMLElement>('.replacement-preview h3')
   heading?.focus();heading?.scrollIntoView({block:'start'})
  }})
  const apply=dialog.querySelector<HTMLButtonElement>('[data-apply-replacement]')
  if(apply)apply.onclick=()=>{if(liveButton(apply)&&replacementTarget?.preview)void chooseReplacement(replacementTarget.preview)}
  const back=dialog.querySelector<HTMLButtonElement>('[data-back-replacement]')
  if(back)back.onclick=()=>{if(liveButton(back))backToPlayers()}
  dialog.querySelectorAll<HTMLButtonElement>('[data-readiness-action]').forEach(button=>{button.onclick=()=>{
   if(!active()||busy||pendingReply||pendingLineup)return
   const key=button.dataset.readinessAction
   if(key==='reload'){void load();return}
   if(key==='publication'){
    const heading=dialog.querySelector<HTMLElement>(button.closest('.team-assignment-updates')?'.team-own-court h3':'.team-lineup-publication h3')
    heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'});return
   }
   if(key==='availability'){
    showRoster('awaiting')
    summary?.focus()
    return
   }
   if(key==='lineup'){readinessReturn='lineup';startLineup();return}
   if((key==='time'||key==='venue')&&schedule?.nextMatch){
    readinessReturn=key;editingDirty=false;notice='';draft={...schedule.nextMatch};render();focus(key==='time'?'[name="time"]':'[name="facility"]')
   }
  }})
  dialog.querySelector('[data-lineup-access]')?.addEventListener('click',()=>{
   if(!active()||busy||captainSheet||!schedule?.revision||!schedule.nextMatch||!matchDesk)return
   const match=schedule.nextMatch, revision=schedule.revision
   const before=captain?{...matchDesk,draft:replies?.savedLineup}:matchDesk
   captainSheet=openLineupEditors(client,owner,room,revision,match.opponent+' · '+formatCalendarDay(match.date),
    before,lineupConflict,()=>active()&&schedule?.revision===revision,(latest,useLatest)=>{
     captainSheet=undefined
     if(!active()||schedule?.revision!==revision)return
     if(!latest){notice='Reload the match to check editing access.';render();focusFeedback();return}
     matchDesk=latest.desk
     if(lineup&&(lineupConflict||!latest.replies.lineupRoster||latest.replies.savedLineup?.version!==replies?.savedLineup?.version)){
      if(!useLatest||!latest.replies.lineupRoster){
       lineupConflict=true;notice='Your picks are still here. Reload the latest lineup before continuing.'
       render();focusFeedback();return
      }
      lineup=structuredClone(latest.replies.savedLineup?.courts??[])
      withdrawal=undefined
      publicationReview=null;lineupConflict=false;editingDirty=false;tacticsChoice=undefined
      fromSeason=undefined;reviewingPrivateCourt=null;privateReviewExpanded=false;notice='Latest lineup loaded.'
     }
     replies=latest.replies
     render()
     dialog.querySelector<HTMLButtonElement>('[data-lineup-access]')?.focus()
    })
  })
  dialog.querySelector('[data-captain-share]')?.addEventListener('click',()=>{
   if(!captainSheet&&!lineupConflict&&!needsRecheck)void draftLineup(true)
  })
  dialog.querySelector('[data-courtside-names]')?.addEventListener('click',()=>{
   if(!active()||busy||captainSheet||!captain||!schedule?.revision||!schedule.nextMatch||!scoreDrafts||scoreDrafts.owner!==owner)return
   const match=schedule.nextMatch
   captainSheet=openCourtNames(scoreDrafts,teamResultScorecardKey(room.id,schedule.revision),
    match.opponent+' · '+formatCalendarDay(match.date),lineup?.length||replies?.savedLineup?.courts.length||1,active,()=>{
     captainSheet=undefined
     dialog.querySelector<HTMLButtonElement>('[data-courtside-names]')?.focus()
    })
  })
  dialog.querySelector('[data-plan-lineup]')?.addEventListener('click',()=>{
   readinessReturn=null;startLineup()
  })
  dialog.querySelector<HTMLButtonElement>('[data-discard-lineup]')?.addEventListener('click',event=>{
   if(!liveButton(event.currentTarget as HTMLButtonElement))return
   if(fromSeason){close();return}
   void returnToMatch('[data-plan-lineup]')
  })
  dialog.querySelector('[data-load-tactics]')?.addEventListener('click',()=>{void chooseTactics()})
  dialog.querySelector('[data-detach-tactics]')?.addEventListener('click',()=>{tacticsChoice=null;editingDirty=true;render();focus('[data-load-tactics]')})
  const tacticsSelect=dialog.querySelector<HTMLSelectElement>('[data-tactics-choice]')
  if(tacticsSelect)tacticsSelect.onchange=()=>{
   const value=tacticsSelect.value
   tacticsChoice=value==='keep'?undefined:value?boardOptions?.[Number(value)]?.reference??null:null
   editingDirty=true
   render();focus('[data-tactics-choice]')
  }
  const openBoard=dialog.querySelector<HTMLButtonElement>('[data-view-match-tactics]')
  if(openBoard&&shared?.tactics){
   const board=shared.tactics.board
   openBoard.onclick=()=>{if(active()&&!tacticsViewer?.isOpen())tacticsViewer=openSharedTactics(openBoard,active,async()=>board)}
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-add-lineup-court]').forEach(button=>{button.onclick=()=>{
   if(!lineup||lineup.length>=maxTeamLineupCourts)return
   const format=button.dataset.addLineupCourt==='singles'?'singles':'doubles'
   lineup.push({format,players:format==='singles'?['']:['','']});editingDirty=true;notice='';render()
   const added=dialog.querySelector<HTMLElement>(`[data-match-lineup-player="${lineup.length-1}:0"]`)
   added?.focus()
   if(free)added?.closest('fieldset')?.scrollIntoView({block:'nearest'})
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-remove-lineup-court]').forEach(button=>{button.onclick=()=>{
   if(!lineup)return
   const index=Number(button.dataset.removeLineupCourt)
   if(reviewingPrivateCourt!==null){
    if(reviewingPrivateCourt===index)reviewingPrivateCourt=null
    else if(reviewingPrivateCourt>index)reviewingPrivateCourt--
   }
   lineup.splice(index,1);editingDirty=true;notice='';render()
   const target=lineup.length?`[data-match-lineup-player="${Math.min(index,lineup.length-1)}:0"]`:'[data-add-lineup-court]'
   dialog.querySelector<HTMLElement>(target)?.focus()
  }})
  const canNavigatePrivateReview=()=>active()&&lineup&&!busy&&!pendingLineup&&!lineupConflict&&!replacementTarget
  const goToPrivateCourt=(court:number)=>{
   if(!canNavigatePrivateReview()||!lineup)return
   const row=privateLineupReview(lineup,replies).rows.find(row=>row.court===court)
   if(!row)return
   reviewingPrivateCourt=court;wireCourtReviewNavigation()
   const target=row.issues.length?dialog.querySelector<HTMLElement>(`[data-match-lineup-player="${court}:${row.issues[0].slot}"]`):
    dialog.querySelectorAll<HTMLElement>('.lineup-court legend')[court]
   if(target){if(target.tagName==='LEGEND')target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})}
  }
  const wireCourtReviewNavigation=()=>{
   dialog.querySelector('.team-court-review-shortcuts')?.remove()
   if(!lineup||reviewingPrivateCourt===null||replacementTarget)return
   const court=dialog.querySelectorAll('.lineup-court')[reviewingPrivateCourt]
   const remove=court?.querySelector('[data-remove-lineup-court]')
   remove?.insertAdjacentHTML('beforebegin',privateCourtReviewNavigationHtml(lineup,replies,reviewingPrivateCourt,Boolean(busy||pendingLineup||lineupConflict)))
   court?.querySelector<HTMLButtonElement>('[data-return-private-review]')?.addEventListener('click',()=>{
    if(!canNavigatePrivateReview())return
    const index=reviewingPrivateCourt
    reviewingPrivateCourt=null
    const details=dialog.querySelector<HTMLDetailsElement>('[data-private-lineup-review]')
    if(!details)return
    privateReviewExpanded=true;details.open=true
    const target=details.querySelector<HTMLElement>(`[data-review-private-court="${index}"]`)??details.querySelector<HTMLElement>('summary')
    dialog.querySelector('.team-court-review-shortcuts')?.remove()
    target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'})
   })
   court?.querySelector<HTMLButtonElement>('[data-next-private-court]')?.addEventListener('click',event=>{
    goToPrivateCourt(Number((event.currentTarget as HTMLButtonElement).dataset.nextPrivateCourt))
   })
  }
  const wirePrivateReview=()=>{
   const details=dialog.querySelector<HTMLDetailsElement>('[data-private-lineup-review]')
   if(details)details.ontoggle=()=>{if(details.isConnected)privateReviewExpanded=details.open}
   dialog.querySelectorAll<HTMLButtonElement>('[data-review-private-court]').forEach(button=>{button.onclick=()=>{
    if(!active()||!lineup||busy||pendingLineup||lineupConflict||replacementTarget)return
    goToPrivateCourt(Number(button.dataset.reviewPrivateCourt))
   }})
   wireCourtReviewNavigation()
  }
  const wirePublishCheck=()=>{
   dialog.querySelectorAll<HTMLButtonElement>('[data-fix-spot]').forEach(button=>{button.onclick=()=>{
    if(!canNavigatePrivateReview()||!lineup||!captain||!button.isConnected)return
    const key=button.dataset.fixSpot!
    if(publicationReview){publicationReview=null;notice='';render()}
    const [court,slot]=key.split(':').map(Number)
    const select=dialog.querySelector<HTMLSelectElement>(`[data-match-lineup-player="${court}:${slot}"]`)
    if(!select)return
    reviewingPrivateCourt=court
    wireCourtReviewNavigation()
    select.focus({preventScroll:true})
    select.scrollIntoView({block:'center'})
   }})
  }
  wirePublishCheck()
  wirePrivateReview()
  dialog.querySelectorAll<HTMLSelectElement>('[data-match-lineup-player]').forEach(select=>{select.onchange=()=>{
   if(!lineup)return
   const [court,slot]=select.dataset.matchLineupPlayer!.split(':').map(Number)
   lineup[court].players[slot]=select.value
   paintRotation()
   editingDirty=true
   const preview=dialog.querySelector('[data-lineup-readiness]')
   if(preview)preview.innerHTML=teamReadinessHtml(replies,lineup,true)
   const review=dialog.querySelector('[data-lineup-private-review]')
   if(review){
    privateReviewExpanded=dialog.querySelector<HTMLDetailsElement>('[data-private-lineup-review]')?.open??privateReviewExpanded
    review.innerHTML=privateLineupReviewHtml(lineup,replies,privateReviewExpanded,Boolean(busy||pendingLineup||lineupConflict));wirePrivateReview()
   }
   const check=dialog.querySelector('[data-publish-check]')
   if(check){check.innerHTML=lineupCheckHtml(lineup,replies,false,false,fromSeason);wirePublishCheck()}
   const reserveCopy=dialog.querySelector('.team-lineup-reserves p')
   const available=availableLineupReserves(lineup,replies?.lineupRoster??[])
   if(reserveCopy)reserveCopy.textContent=available.length?available.map(player=>player.name).join(' · '):'No unassigned teammates marked In.'
  }})
  dialog.querySelector<HTMLFormElement>('[data-match-lineup]')?.addEventListener('submit',event=>{
   event.preventDefault()
   if(event.submitter?.hasAttribute('data-review-publication'))void reviewPublication()
   else if(event.submitter?.hasAttribute('data-save-lineup'))void saveLineup()
   else void draftLineup()
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-match-reply]').forEach(button=>{button.onclick=()=>{
   const choice=button.dataset.matchReply
   if(!schedule?.revision||!replies||!isTeamMatchChoice(choice)||choice===replies.own?.choice)return
   void reply({choice,revision:schedule.revision,id:crypto.randomUUID(),expected:replies.own?.id??null})
  }})
  const sharedHost=dialog.querySelector<HTMLElement>('[data-shared-season]')
  if(sharedHost&&schedule)mountSharedSeason(sharedHost,!!captain,schedule.revision,!!schedule.nextMatch,seasonTarget(owner,room.id,replies?.savedLineup?.courts),
   change=>seasonRequest(client,owner,()=>active()&&sharedHost.isConnected,room,change),
   activated=>{changed=true;if(activated)void load()},free?undefined:(row,button)=>{
    if(!captain||!active()||reminderView?.isOpen()||!button.isConnected)return
    reminderView=openTeamMatchReminder(client,owner,room,row.id,row.match,active,sent=>{
     reminderView=null
     if(!active()||!button.isConnected)return
     if(sent)button.textContent='Reminder sent'
     button.focus({preventScroll:true})
    },undefined,undefined,true)
   },undefined,free?undefined:edit=>watchRequest(client,owner,()=>active()&&sharedHost.isConnected,room,edit),jumpToGap,{
    start:seasonStart,
    startDate:seasonLineupId,
    book:captain&&!free?seasonLineupBook(owner,room.id):undefined,
    sharePreview:captain&&!free?{team:room.teamName,open:(text,done)=>{
     if(!active()||busy||captainSheet||!sharedHost.isConnected)return
     captainSheet=openCaptainShare(client,owner,active,'lineup',text,()=>{captainSheet=undefined;done()})
    }}:undefined,
    request:change=>hubRequest(client,owner,()=>active()&&sharedHost.isConnected,room,change),
    openImport:captain&&canImportTeamSeason(room)?done=>{
     const current=()=>active()&&sharedHost.isConnected&&canImportTeamSeason(room)
     if(!current()||busy||importView?.isOpen()||reminderView?.isOpen())return
     importView=openCaptainImport(client,owner,room,current,(published,dateId,plan,start)=>{
      importView=null
      if(!current())return
      if(published)changed=true
      if(plan){void load(plan);return}
      done(published,dateId,start)
     })
    }:undefined,
    editPlan:plan=>{void load(plan)},
    invites:seasonLaunch(client,owner,()=>active()&&sharedHost.isConnected,room,()=>{changed=true},schedule),
    singles:replies?.savedLineup?.courts.filter(c=>c.format==='singles').length,
   })
  if(sharedHost&&schedule){jumpToGap=undefined;seasonStart=undefined}
  const seasonHost=dialog.querySelector<HTMLElement>('[data-season-host]')
  if(seasonHost&&season&&schedule){
   mountSeason(seasonHost,season,schedule.nextMatch,localZone,active,match=>{
    if(!active()||busy||!schedule||schedule.nextMatch||needsRecheck)return
    selectedDraft=match;draft={...match};editingDirty=false;notice='Review before sharing with your team.'
    render();focus('[name="opponent"]')
   },async matches=>{
    await seasonRequest(client,owner,()=>active()&&seasonHost.isConnected,room,{kind:'publish',matches})
    changed=true
    const panel=sharedHost?.querySelector('details')
    if(panel)panel.open=false
   })
  }
  dialog.querySelector<HTMLButtonElement>('[data-match-edit]')?.addEventListener('click',()=>{
   selectedDraft=null
   notice='';readinessReturn=null;editingDirty=false;draft=schedule?.nextMatch??blankMatch();render();focus('[name="opponent"]')
  })
  dialog.querySelector<HTMLButtonElement>('[data-match-cancel]')?.addEventListener('click',()=>{
   selectedDraft=null
   const target=removing?'[data-match-remove]':'[data-match-edit]'
   draft=null;removing=false;editingDirty=false;notice='';render();focus(readinessReturn?`[data-readiness-action="${readinessReturn}"]`:target);readinessReturn=null
  })
  dialog.querySelector<HTMLButtonElement>('[data-match-remove]')?.addEventListener('click',()=>{
   removing=true;notice='';render();focus('[data-match-remove-confirm]')
  })
  dialog.querySelector<HTMLButtonElement>('[data-match-remove-confirm]')?.addEventListener('click',()=>{
   if(schedule?.revision)void save({expected:schedule.revision,revision:crypto.randomUUID(),nextMatch:null})
  })
  const form=dialog.querySelector<HTMLFormElement>('[data-match-form]')
  form?.addEventListener('input',()=>{editingDirty=true})
  form?.querySelector('[data-weekly-slot]')?.addEventListener('click',()=>{
   if(!repeatSlot||busy||!active())return
   const status=dialog.querySelector<HTMLElement>('[role="status"]')!
   const slot={date:weeklyDate,time:repeatSlot.time,facility:repeatSlot.facility,timeZone:repeatSlot.timeZone}
   const fields=Object.entries(slot).map(([name,value])=>({name,value,input:form.querySelector<HTMLInputElement|HTMLSelectElement>('[name="'+name+'"]')!}))
   if(fields.some(({name,value,input})=>input.value&&input.value!==value&&(name!=='timeZone'||input.value!==draft?.timeZone))){
    status.textContent='Keep your changes or clear the date, time and venue to reuse the weekly slot.'
    return
   }
   for(const {input,value} of fields)input.value=value
   editingDirty=true
   status.textContent='Weekly slot filled in. Review the match before sharing.'
   form.querySelector<HTMLInputElement>('[name="opponent"]')?.focus()
  })
  form?.querySelectorAll<HTMLButtonElement>('[data-match-date-offset]').forEach(button=>{button.onclick=()=>{
   const zone=form.querySelector<HTMLSelectElement>('[name="timeZone"]')!.value
   const day=shiftCalendarDay(todayDateKey(new Date(),zone),Number(button.dataset.matchDateOffset))
   form.querySelector<HTMLInputElement>('[name="date"]')!.value=day
   editingDirty=true
   dialog.querySelector('[role="status"]')!.textContent=formatCalendarDay(day)
  }})
  form?.querySelector<HTMLButtonElement>('[data-reuse-match-time]')?.addEventListener('click',()=>{
   if(!reusableTime)return
   form.querySelector<HTMLInputElement>('[name="time"]')!.value=reusableTime
   editingDirty=true
   dialog.querySelector('[role="status"]')!.textContent='Last start time filled in.'
  })
  dialog.querySelector('[data-reuse-match-venue]')?.addEventListener('click',()=>{
   if(!form||!reusableVenue)return
   form.querySelector<HTMLInputElement>('[name="facility"]')!.value=reusableVenue.facility
   form.querySelector<HTMLSelectElement>('[name="timeZone"]')!.value=reusableVenue.timeZone
   editingDirty=true
   dialog.querySelector('[role="status"]')!.textContent='Last venue and time zone filled in.'
  })
  form?.addEventListener('submit',event=>{
   event.preventDefault()
   if(!schedule||busy)return
   const nextMatch=Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement))
   const change=readTeamNextMatchChange({revision:crypto.randomUUID(),expected:schedule.revision,nextMatch})
   if(change&&JSON.stringify(change.nextMatch)===JSON.stringify(schedule.nextMatch)){
    draft=null;editingDirty=false;readinessReturn=null;notice='Match details are already up to date.';render();focus('[role="status"]');return
   }
   if(change){void save(change);return}
   dialog.querySelector('[role="status"]')!.textContent='Check the opponent, date, time, and venue.'
   focus('[role="status"]')
  })
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()})
 document.addEventListener('visibilitychange',onVisibility)
 void load(seasonPlan)
 dialog.showModal()
 focus()
 return {isOpen:()=>!disposed,close,dispose,keepWhileHidden:true}
}
