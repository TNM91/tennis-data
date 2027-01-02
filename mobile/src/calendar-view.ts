import {openLevelUp} from './level-up-view'
import {openHitGamePlan} from './hit-game-plan'
import {workspaceCalendar} from './workspace-calendar'
import {captainReadinessPanel,bindCaptainReadiness} from './calendar-practice-readiness'
import {openCaptainPractices} from './captain-practices-view'
import {bindPracticeArrival,practiceArrivalPanel} from './practice-arrival'
import {playing,calendarCountdown,withCalendarAlerts,scheduleSummary,scheduleType,scheduleTypes} from './calendar-planner'
import {Clipboard} from '@capacitor/clipboard'
import {Share} from '@capacitor/share'
import {shareInvitation} from './team-contacts'
import type {SupabaseClient} from '@supabase/supabase-js'
import {html} from './match-details'
import {COMPETITION_DATES_UNAVAILABLE,calendarDraft,personalDraft,sameCalendarDraft,type CalendarDraft,type CalendarIntent,type NativeCalendar} from '../../lib/native-calendar-contract'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {bindPracticeChoices,practiceChoiceHtml} from './month-practice-view'
import type {PracticeChoices} from './month-practice'
import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {hittingPlanConfirmed,hittingPlanTimeZone} from '../../lib/hitting-plan'
import {CalendarRequestFault,calendarRequest,readCalendarItem,calendarWindow,shiftCalendarDay,shiftCalendarPeriod,localCalendarDate,calendarExport,calendarMatchExport,calendarMatchVenueHref,calendarTournamentEntry,calendarCoachAssignmentId,exportableCalendarOccurrences,isExportableHittingPlan,personalCalendarOccurrence,personalOccurrenceKey,isCurrentCalendarOccurrence,isPracticeInProgress,isScheduledCompetitionMatch,type CalendarOccurrence,type CalendarPractice} from './calendar-data'
import {loadCalendarSources} from './calendar-practices-data'
import {highlightDateDetails} from './lab-calendar'
import {createCalendarFinder} from './calendar-finder'
import {CALENDAR_WEEKLY_REP_CHANGED,notifyCalendarWeeklyRepChange,readCalendarWeeklyReps,saveCalendarWeeklyRep,type CalendarWeeklyRep,type CalendarWeeklyRepChange} from './calendar-weekly-reps'
import {openPlayerPractices} from './player-practices-view'
import {seasonChoices,seasonRequest} from './shared-season'
import {isTeamMatchChoice} from '../../lib/team-match-replies-contract'
import {nextMatchTime,openTeamNextMatch} from './team-next-match-view'
import {openTeamCourtCheckIn} from './team-court-check-in-view'
import {teamNextMatchRequest} from './team-room-data'
import {openCompetitions} from './competitions-view'
import {openTournaments} from './tournaments-view'
import {openTournamentEntry} from './tournament-entry-view'
import {exportCoachFile,cancelCoachFile} from './native-coach-files'
import {Browser} from './native-browser'
import {firstPartyBuild} from './build-scope'
import {calendarScorecardSeed,hittingPlanScorecardSeed,type CalendarScorecardSeed} from './personal-match-data'
import {clubBookingPhone,hittingPlanCourt,hittingPlanLocation,hittingPlanTitle,stLouisHittingClubs} from './explore-court-catalog'
import {openCourtDirections} from './explore-court-directions'
import {openPlayerChats} from './player-chats-view'
import {hitCalendarSlots,hitCalendarWarning,hitRescheduleOptions} from './chat-hit-calendar'
import {bindWeeklyTime,canSkipStart,nextWeeklyDate,weeklyTimeEditor,weeklyTimeLabel,weeklyTimeRows} from './calendar-availability'
import {isWeeklySkip,weeklySkip} from './calendar-skips'
import {chatHitWhen} from './chat-hit-times'
import {hitVenue,type CalendarChatHit} from '../../lib/chat-hit-contract'
import {practiceClub} from './group-practice-calendar'
import {groupPracticesWarning} from '../../lib/calendar-group-practices'
import {listedHittingClub} from '../../lib/hitting-clubs'
import {courtCancellationMessage,courtInviteMessage} from './court-invite-message'
import {hittingClubOptions} from './hitting-club-picker'
import {readSavedCourts} from './explore-saved-courts'
import {practiceCourtFromLocation,practiceCourtLocation,practiceCourtLabelLimit} from './practice-court'
import {openPracticeCompletion} from './practice-completion-view'
import {matchTargetLimit,readScorecardPractice,calendarPracticeFocusVersion} from '../../lib/level-up/scorecard-practice'
import websiteUi from '../generated/website-ui.json'

// Date-only labels are the same for every viewer's timezone. Reuse one
// formatter across the date grid, its accessible labels and the agenda.
const dayLabels=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const label=(day:string)=>dayLabels.format(new Date(day+'T12:00:00Z'))
const weekDates=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
function previousMatchSchedule(before:Pick<CalendarOccurrence,'date'|'time'>&{location?:string},after:CalendarOccurrence){
 const beforeTime=before.time.slice(0,5),afterTime=after.time.slice(0,5)
 return [
  before.date!==after.date?label(before.date):'',
  beforeTime!==afterTime?formatCaptainPracticeTimeRange(beforeTime)||'Time not set':'',
  before.location!==undefined&&before.location!==after.location?before.location||'Venue not set':'',
 ].filter(Boolean).join(' · ')
}
const repeatNames:Record<string,string>={'':'Does not repeat','FREQ=DAILY':'Every day','FREQ=WEEKLY':'Every week','FREQ=MONTHLY':'Every month on this day'}
const practiceTargetError=`Enter a single-line practice target of ${matchTargetLimit} characters or fewer.`
const calendarSources=Object.keys(scheduleTypes) as (keyof typeof scheduleTypes)[]
const calendarFilters={all:'All types',personal:'Personal','hitting-plans':'Hitting plans',competition:'Competitions','needs-reply':'Needs reply',coach:'Coach',team:firstPartyBuild?'Team matches':'Team practices',...(firstPartyBuild?{'practice-invites':'Practice invitations','group-practices':'Group practices'}:{})} as const
const calendarFilterOptions=Object.entries(calendarFilters).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')
type CalendarFilter=keyof typeof calendarFilters
const groupByDate=(events:CalendarOccurrence[])=>{
 const dates=new Map<string,CalendarOccurrence[]>()
 for(const event of events){
  const group=dates.get(event.date)
  if(group)group.push(event)
  else dates.set(event.date,[event])
 }
 return dates
}
const dateDots=(events:CalendarOccurrence[])=>calendarSources.filter(source=>events.some(event=>scheduleType(event)===source)).map(source=>`<i class="${source}" data-sport="${source}"></i>`).join('')
type Panel='agenda'|'linked-practice'|'editor'|'review'|'delete'|'respond'|'export'|'match-export'|'hit-share'|'recovery'|'leave'
type AgendaOpener={kind:'row'|'featured';key:string}|{kind:'new'|'export'|'weekly'}
type WeeklyReturn={series:string;date:string;checked:string[]}
type RefreshContext={message?:string;focusKey?:string;focusControl?:string;preferFeatured?:boolean;reviewReply?:CalendarOccurrence;weekly?:WeeklyReturn}
type MatchAvailability=NativeCalendar['competitions'][number]
type AvailabilityChoice=NonNullable<MatchAvailability['responseStatus']>
const savedReply=(match?:MatchAvailability):AvailabilityChoice=>match?.responseIsStale?'':match?.responseStatus??''
export type TournamentCalendarMatch=Pick<CalendarOccurrence,'id'|'date'|'time'>
export type CalendarStart='all'|'coach'|{practiceTitle:string;practiceChoices?:PracticeChoices;practiceSeed?:{date:string;time:string;location:string};weeklyRep?:CalendarWeeklyRep;practiceFocus?:CalendarDraft['practiceFocus'];editPracticeTarget?:boolean;practiceTargetSource?:{label:string;text:string};openDrill?:()=>void;onPracticeSaved?:(item:PlayerCalendarItem)=>void;onClose:(changed:boolean)=>void}
 |{practiceEventId:string;focusPractice?:boolean;expectedPracticeCardId?:string;onPracticeItem?:(item:PlayerCalendarItem)=>void;onPracticeClose:(changed:boolean,message:string,removed?:boolean)=>void}
 |{tournamentMatch:TournamentCalendarMatch;previousTournamentMatch?:TournamentCalendarMatch;onClose:(changed:boolean)=>void}
 |{event?:CalendarOccurrence;filter?:'coach'|'competition'|'needs-reply';followMovedMatch?:boolean;onClose:(changed:boolean)=>void}
type OpenCalendarPractice=(practice:CalendarPractice,button:HTMLButtonElement,current:()=>boolean,review:boolean,event:CalendarOccurrence,onClose?:()=>void)=>{isOpen:()=>boolean;dispose:()=>void;back:()=>void}
type OpenCalendarCoach=(assignmentId:string,button:HTMLButtonElement,current:()=>boolean,onReturn:()=>void)=>ReturnType<OpenCalendarPractice>
export function openCalendar(client:SupabaseClient,owner:string,current:()=>boolean,trigger?:HTMLElement,initial:CalendarStart='all',openPractice?:OpenCalendarPractice,openScorecard?:(seed:CalendarScorecardSeed)=>void,openCoachAssignment?:OpenCalendarCoach,openTeamChat?:(scope:import('./team-room-data').TeamScope)=>void){
 const practice=typeof initial==='object'&&'practiceTitle' in initial?initial:null
 const linkedPractice=typeof initial==='object'&&'practiceEventId' in initial?initial:null
 const tournamentShortcut=typeof initial==='object'&&'tournamentMatch' in initial
 let initialTournamentMatch=tournamentShortcut?initial.tournamentMatch:undefined
 const highlight=typeof initial==='object'&&!('practiceTitle' in initial)&&!('practiceEventId' in initial)&&!tournamentShortcut?initial:undefined
 const replyShortcut=highlight?.filter==='needs-reply'?highlight.event:undefined
 let initialEvent=replyShortcut?undefined:highlight?.event
 let changed=false
 const dialog=document.createElement('dialog');dialog.className='native-calendar-screen';dialog.setAttribute('aria-label','Your calendar')
 let agendaOnly=false
 let disposed=false,busy=false,calendar:NativeCalendar|null=null,notice='',mode:'week'|'month'=tournamentShortcut||highlight?.filter==='competition'?'month':'week',anchor=initialTournamentMatch?.date??highlight?.event?.date??localCalendarDate(),day='',shown=100,panel:Panel=linkedPractice?'linked-practice':'agenda',returnPanel:Panel='agenda'
 let practiceLookupFailed=false
 let failedRefresh:RefreshContext|null=null
 let reuseDatesUntil=0
 let filter:CalendarFilter=tournamentShortcut?'competition':typeof initial==='string'?initial:highlight?.filter??'all'
 let practiceView:ReturnType<typeof openPlayerPractices>|ReturnType<typeof openCaptainPractices>|null=null
 let teamMatchView:ReturnType<typeof openTeamNextMatch>|ReturnType<typeof openTeamCourtCheckIn>|null=null
 let competitionView:ReturnType<typeof openCompetitions>|null=null
 let practiceDrillView:ReturnType<OpenCalendarPractice>|null=null
 let completionView:ReturnType<typeof openPracticeCompletion>|null=null,practiceNeedsRefresh=false
 let coachAssignmentView:ReturnType<OpenCalendarCoach>|null=null
 let courtDirections:ReturnType<typeof openCourtDirections>|undefined
 let hitConversation:ReturnType<typeof openPlayerChats>|undefined
 const pendingHitChanges=new Set<string>()
 let draft:CalendarDraft|null=null,baseline='',selected:CalendarOccurrence|null=null,pending:CalendarIntent|null=null,zone='America/Chicago'
 let matchExportZone=''
 let manualHitCopy=false
 let earlierSchedule=''
 let reply:AvailabilityChoice=''
 let weeklyId=''
 let pendingSkip:WeeklyReturn|undefined
 let draftStart:CalendarDraft|null=null
 let discardDestination:'agenda'|'close'='close'
 let schedulingRep=false
 let scheduledPracticeId=''
 let linkedPracticeRemoved=false
 let practiceClubSelection:string|undefined
 const alertKey='calendar-export-lead:v1:'+owner
 let preferredLead=''
 try{preferredLead=localStorage.getItem(alertKey)||''}catch{/* Use calendar defaults. */}
 let weeklyReps=readCalendarWeeklyReps(owner)
 const isPersonalPractice=(event:CalendarOccurrence)=>event.source==='personal'&&event.kind==='practice'&&!event.recurring
 const canOpenPractice=(event:CalendarOccurrence)=>isPersonalPractice(event)&&(event.id===scheduledPracticeId||Boolean(openPractice&&(event.practiceFocus||weeklyReps.has(event.id))))
 const repDone=(id:string)=>weeklyReps.get(id)?.progress?.completed===true
 const practiceAction=(done:boolean)=>done?'View saved rep':'Open practice drill'
 const practiceStatus=(id:string)=>`<span class="cal-rep-status" data-cal-rep-status="${html(id)}"${repDone(id)?'':' hidden'}><span aria-hidden="true">✓</span><span>Rep done</span></span>`
 const practiceButton=(event:CalendarOccurrence,titleId:string)=>{
  const done=repDone(event.id)
  const completed=event.practiceCompletion?.state==='completed'
  return `<button type="button" class="secondary cal-open-rep" data-cal-open-rep="${html(event.key)}" ${completed?'':`data-cal-rep-id="${html(event.id)}"`} ${done?'data-rep-done':''} aria-describedby="${titleId}"><span data-cal-rep-label>${completed?'View saved session':practiceAction(done)}</span><span aria-hidden="true">›</span></button>`
 }
 const completionBadge=(event:CalendarOccurrence)=>event.practiceCompletion?`<span class="cal-practice-completion" data-state="${event.practiceCompletion.state}">${event.practiceCompletion.state==='completed'?'Completed':event.practiceCompletion.state==='changed'?'Earlier completion saved':'Completion unavailable'}</span>`:''
 let agendaOpener:AgendaOpener|null=null
 let query='',agendaScroll=0,finderSource:NativeCalendar|null=null,finder:ReturnType<typeof createCalendarFinder>|null=null
 const active=()=>!disposed&&current()
 const schoolDates=workspaceCalendar(client,owner,active,dialog)
 const range=()=>calendarWindow(anchor,mode)
 const findEvents=(search:string)=>{
  if(calendar!==finderSource){finderSource=calendar;finder=calendar?createCalendarFinder(calendar):null}
  return finder?.find(search)??[]
 }
 let summarySource:NativeCalendar|null=null,summary=scheduleSummary([])
 const fullSummary=()=>{
  if(summarySource!==calendar){summarySource=calendar;summary=scheduleSummary(findEvents(''),{reviewReplies:firstPartyBuild})}
  return summary
 }
 const needsMatchReply=(event:CalendarOccurrence,now:Date)=>Boolean(calendar&&event.matchNeedsReply&&isCurrentCalendarOccurrence(event,calendar,now))
 const matchingEvents=()=>{
  const events=findEvents(query)
  if(filter==='needs-reply'){
   const now=new Date()
   return events.filter(event=>needsMatchReply(event,now))
  }
  if(filter==='practice-invites')return events.filter(e=>e.source==='team'&&e.kind==='practice')
  if(filter==='group-practices')return events.filter(event=>event.groupPractice)
  if(firstPartyBuild&&filter==='team')return events.filter(e=>e.source==='team'&&e.kind==='match')
  if(filter==='hitting-plans')return events.filter(event=>event.hittingPlan||event.chatHit)
  return filter==='all'?events:events.filter(event=>event.source===filter)
 }
 const visible=(events=matchingEvents())=>day?events.filter(event=>event.date===day):events
 const selectedMatch=()=>selected?.source==='competition'?calendar?.competitions.find(match=>match.id===selected?.id):undefined
 const selectedPersonal=()=>selected?.source==='personal'?calendar?.personal.find(item=>item.id===selected?.id):undefined
 const selectedSeason=()=>selected?.key.startsWith('season-match:')?calendar?.seasonMatches?.find(item=>item.revision===selected?.id):undefined
 const selectedTeamMatch=()=>selected?.source==='team'&&selected.kind==='match'?calendar?.teamMatches?.find(match=>match.roomId===selected?.id):undefined
 const scheduledMatch=()=>{
  const match=selectedMatch()
  return match&&isScheduledCompetitionMatch(match)?match:null
 }
 const exportableHit=()=>isExportableHittingPlan(selected)?selected:null
 const hitMessage=()=>{
  const court=selected&&hittingPlanCourt(selected)
  if(!selected||!court)return
  if(panel==='delete'){
   const text=courtCancellationMessage(court,selected)
   if(text)return {body:text,address:'',text}
   return
  }
  const {body,directions,start}=courtInviteMessage(court,selected)
  if(start)return {body,address:court.destination,text:`${body}\n${court.destination}\n\n${directions}`}
 }
 const exportableMatch=()=>selected?.time&&(scheduledMatch()||exportableHit())?selected:null
 const venueHref=()=>{
  const team=selectedSeason()??selectedTeamMatch()
  if(team)return calendarMatchVenueHref({location:team.match.facility})
  const match=scheduledMatch()
  return match&&match.date>=localCalendarDate()?calendarMatchVenueHref(match):''
 }
 const exportZone=()=>panel==='match-export'?exportableHit()?.timeZone??matchExportZone:filter==='hitting-plans'?hittingPlanTimeZone:zone
 const exportEvents=()=>{
  if(panel!=='match-export')return exportableCalendarOccurrences(visible())
  const event=exportableMatch()
  return event?[event]:[]
 }
 const replyChanged=(match:MatchAvailability)=>Boolean(reply)&&reply!==savedReply(match)
 const hasReplyChanges=()=>{
  const match=selectedMatch()
  return Boolean(match&&replyChanged(match))
 }
 const canConfirmReply=(match:MatchAvailability)=>!busy&&!pending&&match.status!=='Completed'&&replyChanged(match)
 const focus=()=>{
  const step=schedulingRep||linkedPractice||draft?.hittingPlan||draft?.id===weeklyId?dialog.querySelector<HTMLElement>('.cal-body h2[tabindex]'):null
  const heading=step??dialog.querySelector<HTMLElement>('h2, h1')
  const body=step?.closest('.cal-body')
  if(body&&(panel==='review'&&draft?.practiceFocus||draft?.id===weeklyId))body.scrollTop=0
  heading?.focus({preventScroll:true})
 }
 const dispose=()=>{
  if(disposed)return
  disposed=true
  window.clearInterval(agendaClock)
  schoolDates.dispose()
  document.removeEventListener('visibilitychange',resumeCalendar)
  window.removeEventListener(CALENDAR_WEEKLY_REP_CHANGED,updatePracticeStatus)
  practiceView?.dispose()
  practiceView=null
  teamMatchView?.dispose()
  teamMatchView=null
  competitionView?.dispose()
  competitionView=null
  practiceDrillView?.dispose()
  practiceDrillView=null
  completionView?.dispose();completionView=null
  coachAssignmentView?.dispose()
  coachAssignmentView=null
  courtDirections?.dispose()
  hitConversation?.dispose()
  void cancelCoachFile(owner).catch(()=>{})
  calendar=null;finder=null;finderSource=null;query='';draft=null;draftStart=null;pending=null;initialEvent=undefined;initialTournamentMatch=undefined;practiceClubSelection=undefined
  dialog.close()
  dialog.remove()
  if(!current())return
  if(!practice&&trigger?.isConnected)trigger.focus({preventScroll:true})
  if(linkedPractice)linkedPractice.onPracticeClose(changed,notice,linkedPracticeRemoved)
  else if(typeof initial==='object'&&!('practiceEventId' in initial))initial.onClose(changed)
 }
 const dirty=()=>!!draft&&panel!=='agenda'||Boolean(pending)||hasReplyChanges()||Boolean(practiceView?.isOpen())
 const confirmDiscard=(destination:'agenda'|'close')=>{
  discardDestination=destination
  returnPanel=panel
  panel='leave'
  render()
  dialog.querySelector<HTMLElement>('.cal-panel h2')?.focus()
 }
 const cancelEditor=()=>{
  if(linkedPractice||schedulingRep||!calendar){back();return}
  if(draft&&draftStart&&sameCalendarDraft(draft,draftStart)){
   if(selected?.hittingPlan||selected?.practiceFocus){draft=null;draftStart=null;openEvent(selected)}
   else returnAgenda()
  }
  else confirmDiscard('agenda')
 }
 const keepChange=()=>{
  panel=returnPanel
  render()
  if(panel==='respond'&&selectedMatch())dialog.querySelector<HTMLSelectElement>('[data-cal-reply]')?.focus()
  else if(discardDestination==='agenda')dialog.querySelector<HTMLElement>('.cal-form h2')?.focus()
  else if(schedulingRep||linkedPractice)focus()
 }
 const returnFromDetails=()=>{
  if(hasReplyChanges())confirmDiscard('agenda')
  else returnAgenda()
 }
 const returnToMatch=(control='[data-cal-match-export-review]')=>{
  panel='respond';notice='';render()
  dialog.querySelector<HTMLElement>(control)?.focus()
 }
 const returnToHit=()=>returnToMatch('[data-cal-hit-share-review]')
 const keepHit=()=>returnToMatch('[data-cal-hit-cancel-review]')
 const back=()=>{
  if(completionView?.isOpen()){completionView.back();return true}
  if(courtDirections?.isOpen()){courtDirections.dispose();return true}
  if(hitConversation?.isOpen())return hitConversation.close()
  if(practiceDrillView?.isOpen()){practiceDrillView.back();return true}
  if(coachAssignmentView?.isOpen()){coachAssignmentView.back();return true}
  if(practiceView?.isOpen()){practiceView.back();return true}
  if(teamMatchView?.isOpen()){teamMatchView.close();return true}
  if(competitionView?.isOpen())return competitionView.back()
  if(busy&&(panel==='linked-practice'||initialTournamentMatch||initialEvent&&highlight?.followMovedMatch)){dispose();return true}
  if(busy){notice='Finishing this calendar check…';status();return true}
  if(panel==='leave'){keepChange();return true}
  if(panel==='match-export'){returnToMatch();return true}
  if(panel==='hit-share'){returnToHit();return true}
  if(linkedPractice&&(panel==='linked-practice'||panel==='editor'&&draft&&draftStart&&sameCalendarDraft(draft,draftStart))){dispose();return true}
  if(pending||panel==='editor'||panel==='review'||hasReplyChanges()){confirmDiscard('close');return true}
  if(panel==='delete'&&selected?.hittingPlan){keepHit();return true}
  if(linkedPractice&&panel==='delete'){panel='editor';render();focus();return true}
  if(tournamentShortcut){dispose();return true}
  if(panel!=='agenda'){returnAgenda();return true}
  dispose();return true
 }
 const status=()=>{const p=dialog.querySelector<HTMLElement>('[data-cal-status]');if(p)p.textContent=notice}
 const focusFromEvent=(focusKey:string)=>({
  focusKey,
  preferFeatured:agendaOpener?.kind==='featured'&&agendaOpener.key===focusKey,
 })
 const finishAgendaRead=({focusKey,focusControl,preferFeatured,reviewReply,message,weekly}:RefreshContext)=>{
  busy=false
  if(calendar&&initialTournamentMatch){
   const requested=initialTournamentMatch
   if(calendar.warnings.includes(COMPETITION_DATES_UNAVAILABLE))notice='Tournament dates couldn’t load. Refresh to check this match.'
   else{
    initialTournamentMatch=undefined
    const match=calendar.competitions.find(item=>item.id===requested.id&&item.kind==='tournament'&&item.eventType==='match')
    const event=match&&(isScheduledCompetitionMatch(match)||match.status==='Completed')?findEvents('').find(item=>item.key==='competition:'+match.id):undefined
    if(event){
     const earlier=tournamentShortcut&&initial.previousTournamentMatch?.id===requested.id?initial.previousTournamentMatch:requested
     const previous=previousMatchSchedule(earlier,event)
     changed=changed||Boolean(previous)||match?.status==='Completed'
     rememberAgenda({kind:'row',key:event.key})
     openEvent(event,previous)
     return
    }
    changed=true
    notice='This match moved or is no longer on your calendar. Return to My Event for the latest draw.'
   }
  }
  if(!changed&&calendar&&replyShortcut&&replyShortcut.date>=calendar.range.from&&replyShortcut.date<=calendar.range.to){
   const currentReply=findEvents('').find(item=>item.key===replyShortcut.key)
   changed=!currentReply||!needsMatchReply(currentReply,new Date())
  }
  const target=reviewReply??initialEvent
  if(calendar&&target){
   initialEvent=undefined
   const competitionMatch=target.source==='competition'?calendar.competitions.find(item=>item.id===target.id&&item.eventType==='match'):undefined
   const closedReply=reviewReply&&competitionMatch?.status==='Completed'
   const events=reviewReply||target.groupPractice?findEvents(''):visible()
   const event=events.find(item=>item.key===target.key&&(competitionMatch||target.groupPractice||!reviewReply&&item.date===target.date))
   if(event&&(closedReply||event.source==='coach'||event.hittingPlan||event.practiceFocus||isCurrentCalendarOccurrence(event,calendar,new Date()))){
    changed=changed||event.date!==target.date||event.title!==target.title||event.time!==target.time||event.endTime!==target.endTime||
     event.location!==target.location||event.readiness!==target.readiness
    if(day&&(reviewReply||target.groupPractice))day=event.date
    if(!reviewReply)rememberAgenda({kind:'row',key:event.key})
    const moved=event.groupPractice&&target.groupPractice&&(event.groupPractice.startsAt!==target.groupPractice.startsAt||event.location!==target.location)
    openEvent(event,competitionMatch&&!closedReply?previousMatchSchedule(target,event):'',moved?'Practice changed. Check the new time and court.':event.hittingPlan||event.practiceFocus||reviewReply&&!closedReply?message:undefined)
    return
   }
   changed=true
   notice=target.groupPractice&&calendar.warnings.includes(groupPracticesWarning)?groupPracticesWarning:target.source==='team'&&calendar.practicesUnavailable
    ?'This practice couldn’t be checked. Refresh to try again.'
    :notice&&notice!==message?notice:'This event moved or is no longer available. Review your latest dates below.'
  }
  render()
  if(weekly&&calendar){
   const planner=dialog.querySelector<HTMLDetailsElement>('.cal-planner')
   if(planner){
    planner.open=true
    let checked=false
    for(const box of planner.querySelectorAll<HTMLInputElement>('[data-cal-slot]')){
     box.checked=weekly.checked.includes(box.dataset.calSlot!)
     if(box.checked)checked=true
    }
    const share=planner.querySelector<HTMLButtonElement>('[data-cal-send-slots]')
    if(share)share.disabled=!checked
    const target=Array.from(planner.querySelectorAll<HTMLButtonElement>('[data-weekly-date]')).find(b=>
     b.dataset.weeklySeries===weekly.series&&b.dataset.weeklyDate===weekly.date)
    const control=target??planner.querySelector<HTMLElement>('[data-cal-weekly]')
    control?.focus({preventScroll:true});control?.scrollIntoView({block:'nearest'})
    return
   }
  }
  if(focusKey&&focusAgendaEvent(focusKey,preferFeatured))return
  const control=focusControl?dialog.querySelector<HTMLElement>(failedRefresh?'[data-cal-refresh]':focusControl):null
  if(control)control.focus({preventScroll:focusControl!=='[data-cal-filter]'||Boolean(failedRefresh)})
  else focus()
 }
 const followMovedMatch=async(target:CalendarOccurrence,value:NativeCalendar)=>{
  const today=localCalendarDate()
  const nearby={from:calendarWindow(today,'week').from,to:calendarWindow(shiftCalendarDay(today,14),'week').to}
  notice='Checking nearby weeks for this match…';status()
  const schedule=value.range.from<=nearby.from&&value.range.to>=nearby.to
   ?value
   :await loadCalendarSources(client,owner,active,nearby)
  if(!active())return value
  if(schedule.warnings.includes(COMPETITION_DATES_UNAVAILABLE))throw Error(COMPETITION_DATES_UNAVAILABLE)
  const match=schedule.competitions.find(item=>item.id===target.id&&item.eventType==='match'&&item.status!=='Completed'&&item.date>=today)
  if(!match){
   notice='This event moved or is no longer available. Check another week or switch to Month to see more dates.'
   return value
  }
  mode='week'
  anchor=match.date
  notice=''
  const week=range()
  const inWeek=({date}:{date:string})=>date>=week.from&&date<=week.to
  return {...schedule,range:week,competitions:schedule.competitions.filter(inWeek),
   coach:schedule.coach.filter(inWeek),practices:schedule.practices?.filter(inWeek),chatHits:schedule.chatHits?.filter(inWeek),
   personal:schedule.personal.filter(item=>item.date<=week.to&&(item.date>=week.from||item.recurrenceRule)),
  }
 }
 const refresh=async(context:RefreshContext={},refreshSchools=true)=>{
  if(!active())return
  reuseDatesUntil=0
  if(refreshSchools)void schoolDates.refresh()
  const {message='',reviewReply}=context
  const calendarPracticeSnapshot=calendar?.practices&&calendar.range.from===range().from&&calendar.range.to===range().to?JSON.stringify(calendar.practices):undefined
  const previousGroups=calendar?.groupPractices&&calendar.range.from===range().from&&calendar.range.to===range().to?calendar.groupPractices:undefined
  busy=true;failedRefresh=null;notice=message||'Loading your tennis dates…'
  if(!context.weekly||!calendar){calendar=null;render()}
  const expected=range()
  try{
   let value=await loadCalendarSources(client,owner,active,expected)
   if(!active())return
   notice=message
   const target=reviewReply??initialEvent
   if((reviewReply||highlight?.followMovedMatch)&&target?.source==='competition'&&!value.competitions.some(item=>item.id===target.id)){
    try{value=await followMovedMatch(target,value)}
    catch{notice='Couldn’t check other weeks. Browse more dates in Week or Month.'}
    if(!active())return
   }
   if(calendarPracticeSnapshot!==undefined&&calendarPracticeSnapshot!==JSON.stringify(value.practices))changed=true
   if(previousGroups&&value.groupPractices&&JSON.stringify(previousGroups)!==JSON.stringify(value.groupPractices)){
    changed=true
    if(!notice&&context.focusKey?.startsWith('group-practice-')){
     const current=value.groupPractices.find(p=>'group-practice-'+p.id===context.focusKey)
     const previous=previousGroups.find(p=>p.id===current?.id)
     if(!current)notice='This practice is no longer on your calendar for these dates.'
     else if(previous&&(previous.startsAt!==current.startsAt||previous.court!==current.court))notice='Practice updated. Check the latest time and court.'
    }
   }
   calendar=value;shown=100;panel='agenda'
   if(!document.hidden&&!value.warnings.length)reuseDatesUntil=Date.now()+60_000
  }
  catch{if(active()){calendar=null;failedRefresh=context;notice=(message?message+' ':'')+'Your calendar couldn’t load. Check your connection and retry.'}}
  finally{if(active())finishAgendaRead(context)}
 }
 // Today/Week and Month/Agenda can be different views of the same dates.
 // Only reuse the open dialog's successful read. Refresh and writes always
 // follow the normal read path, as do date changes and incomplete results.
 const changeView=(focusControl:string)=>{
  const expected=range()
  if(calendar&&calendar.range.from===expected.from&&calendar.range.to===expected.to&&
   Date.now()<reuseDatesUntil&&!pending&&!notice&&!failedRefresh&&!initialEvent&&!initialTournamentMatch){
   shown=100
   render()
   dialog.querySelector<HTMLElement>(focusControl)?.focus({preventScroll:true})
  }else void refresh({focusControl})
 }
 const unlinkPractice=(id:string)=>{
  if(id===scheduledPracticeId)scheduledPracticeId=''
  if(weeklyReps.delete(id))saveCalendarWeeklyRep(owner,id,null)
 }
 const missingLinkedPractice=(id:string)=>{
  linkedPracticeRemoved=true
  unlinkPractice(id)
  changed=true;pending=null;draft=null;draftStart=null;selected=null;baseline='';panel='linked-practice'
  notice=linkedPractice?.focusPractice?'This scheduled practice is no longer available.':'This practice is no longer linked to this rep.'
 }
 const readLinkedPractice=async()=>{
  if(!linkedPractice||busy||!active())return
  const id=linkedPractice.practiceEventId
  busy=true;practiceLookupFailed=false;notice='Checking your saved practice…';render();focus()
  try{
   const result=await calendarRequest(client,owner,active,{item:id})
   if(!active())return
   if(linkedPractice.expectedPracticeCardId&&result.practiceFocusVersion!==calendarPracticeFocusVersion)throw Error()
   const saved=readCalendarItem(result.item)
   if(saved&&saved.id!==id)throw Error()
   if(!saved||saved.kind!=='practice'||saved.recurrenceRule||linkedPractice.expectedPracticeCardId&&saved.practiceFocus?.cardId!==linkedPractice.expectedPracticeCardId){missingLinkedPractice(id);return}
   linkedPractice.onPracticeItem?.(saved)
   selected=personalCalendarOccurrence(saved)
   busy=false;setDraft(personalDraft(saved),saved.updatedAt);focus()
  }catch{
   if(active()){practiceLookupFailed=true;notice='Couldn’t check this practice. Try again.'}
  }finally{
   if(active()&&busy){busy=false;render();focus()}
  }
 }
 const confirmed=async(context:RefreshContext,{saved,loaded}:{saved?:PlayerCalendarItem|null;loaded?:NativeCalendar}={})=>{
  changed=true
  if(pendingSkip){
   const weekly=pendingSkip
   pendingSkip=undefined;pending=null;panel='agenda'
   await refresh({...context,weekly,focusControl:'[data-cal-refresh]'},false)
   return
  }
  if(schedulingRep&&practice?.practiceFocus&&saved?.practiceFocus){
   practice.onPracticeSaved?.(saved)
   notifyCalendarWeeklyRepChange(owner,true)
   dispose();return
  }
  if(typeof initial==='string'&&(saved?.practiceFocus||pending?.action==='delete'&&selected?.practiceFocus))notifyCalendarWeeklyRepChange(owner,true)
  if(schedulingRep&&saved&&practice?.openDrill){
   scheduledPracticeId=saved.id
   if(practice.weeklyRep){
    weeklyReps.set(saved.id,practice.weeklyRep)
    saveCalendarWeeklyRep(owner,saved.id,practice.weeklyRep)
   }
  }
  const unlinkedId=pending?.action==='delete'?pending.id:saved&&(saved.kind!=='practice'||saved.recurrenceRule)?saved.id:''
  if(unlinkedId)unlinkPractice(unlinkedId)
  if(linkedPractice){if(pending?.action==='delete')linkedPracticeRemoved=true;else if(saved)linkedPractice.onPracticeItem?.(saved);notice=context.message??'';dispose();return}
  pending=null
  weeklyId=''
  draft=null
  draftStart=null
  baseline=''
  selected=null
  schedulingRep=false
  panel='agenda'
  if(saved){
   anchor=saved.date
   day=''
   const hit=hittingPlanCourt(saved)
   if(filter!=='hitting-plans'||!hit)filter='all'
   query=''
   if(hit||saved.practiceFocus)initialEvent=personalCalendarOccurrence(saved)
  }
  if(loaded){
   calendar=loaded
   failedRefresh=null
   notice=context.message??''
   shown=100
   finishAgendaRead(context)
  }else{
   await refresh(saved?{...context,focusKey:personalOccurrenceKey(saved.id,saved.date)}:context)
  }
 }
 const availabilityContext=(intent:Extract<CalendarIntent,{action:'respond'}>,warning=''):RefreshContext=>{
  const message=warning||(intent.response==='available'?'Saved your “I can play” reply.':'Saved your “I can’t play” reply.')
  return {message,...focusFromEvent('competition:'+intent.eventId),focusControl:filter==='needs-reply'?'[data-cal-filter]':'[data-cal-refresh]'}
 }
 const hitRemoved={message:'Hitting plan removed.',focusControl:'[data-cal-filter]'}
 const perform=async(intent:CalendarIntent)=>{
  if(!active()||busy||pending)return
  busy=true;reuseDatesUntil=0;pending=intent;notice='Saving your calendar change…'
  if(pendingSkip){
   const body=dialog.querySelector<HTMLElement>('.cal-body')!
   body.inert=true
   body.setAttribute('aria-busy','true')
  }else render()
  try{
   const result=await calendarRequest(client,owner,active,{},intent);if(!active())return
   if(intent.action==='respond'){
    if(result.eventId!==intent.eventId||result.response!==intent.response||typeof result.updatedAt!=='string')throw Error()
    await confirmed(availabilityContext(intent,typeof result.warning==='string'?result.warning:''))
   }
   else{
    const saved=readCalendarItem(result.item)
    if(intent.action==='delete'?saved!==null:!saved||!sameCalendarDraft(personalDraft(saved),intent.item))throw Error()
    if(pendingSkip){
     const when=label(pendingSkip.date)
     await confirmed({message:(saved?'Skipped ':'Removed the skip for ')+when+'. Other weeks are unchanged.'})
     return
    }
    if(intent.action==='delete'&&selected?.hittingPlan){await confirmed(hitRemoved);return}
    const message=intent.action==='delete'?'Personal event deleted.':saved?.id===weeklyId?'Weekly time saved. Quick Play will check your calendar before suggesting it.':saved?.hittingPlan
     ?hittingPlanConfirmed(saved)?'Hitting plan confirmed.':'Hitting plan saved.':'Personal event saved.'
    await confirmed({message},{saved})
   }
  }catch(error){
   if(!active())return
   if(error instanceof CalendarRequestFault&&error.status===409&&intent.action==='respond'&&selected&&selectedMatch()?.eventType==='match'){
    const reviewReply=selected
    pending=null;selected=null;reply='';changed=true;panel='agenda'
    await refresh({reviewReply,message:'The match or a saved reply changed. Review the latest details before confirming.',focusControl:'[data-cal-refresh]'})
    return
   }
   panel='recovery';notice='We couldn’t confirm the result. Check the saved entry before trying again.'
  }
  finally{if(active()&&busy){busy=false;render();focus()}}
 }
 const recover=async()=>{
  if(!pending||busy||!active())return
  const intent=pending;busy=true;notice='Checking the saved result…';render()
  try{
   if(intent.action==='respond'){
    const reviewReply=selectedMatch()?.eventType==='match'?selected??undefined:undefined
    let value=await loadCalendarSources(client,owner,active,range())
    if(!active())return
    if(reviewReply&&!value.competitions.some(item=>item.id===intent.eventId)){
     value=await followMovedMatch(reviewReply,value)
     if(!active())return
    }else if(value.warnings.includes(COMPETITION_DATES_UNAVAILABLE))throw Error(COMPETITION_DATES_UNAVAILABLE)
    const e=value.competitions.find(e=>e.id===intent.eventId)
    if(e&&e.responseStatus===intent.response&&!e.responseIsStale&&Object.entries(intent.snapshot).every(([k,v])=>e[k as keyof typeof intent.snapshot]===v)){
     await confirmed(availabilityContext(intent),{loaded:value})
     return
    }
    calendar=value;pending=null;panel='agenda';selected=null;reply=''
    if(reviewReply){
     changed=true
     const message='Review the latest match and your saved reply.'
     if(e)notice=message
     finishAgendaRead({reviewReply,message})
     return
    }
    notice='The current reply differs or this date moved. Open the date to review its latest schedule.'
   }else{
    const id=intent.action==='delete'?intent.id:intent.item.id,result=await calendarRequest(client,owner,active,{item:id}),saved=readCalendarItem(result.item);if(!active())return
    if(pendingSkip){
     // Never turn a lost response into another create or an edit of the weekly series.
     const matched=intent.action==='delete'?!saved:saved&&sameCalendarDraft(personalDraft(saved),intent.item)
     await confirmed({message:matched?'Calendar change confirmed.':'Your calendar changed. Check the date again.'})
     return
    }
    const removingHit=intent.action==='delete'&&Boolean(selected?.hittingPlan)
    if((linkedPractice||removingHit)&&saved&&saved.id!==id)throw Error()
    if(intent.action==='delete'&&!saved||intent.action!=='delete'&&saved&&sameCalendarDraft(personalDraft(saved),intent.item)){
     await confirmed(removingHit?hitRemoved:{message:intent.action==='delete'?'Deletion confirmed.':'Your personal event is saved.'},{saved})
     return
    }
    pending=null
    if(removingHit&&saved){
     changed=changed||saved.updatedAt!==intent.expectedUpdatedAt
     const latest=personalCalendarOccurrence(saved)
     selected=null;panel='agenda';initialEvent=latest;anchor=saved.date;day='';query=''
     if(!latest.hittingPlan&&filter==='hitting-plans')filter='all'
     await refresh({message:'The plan is still saved. Review the latest details before removing it.',focusKey:latest.key})
     return
    }
   if(linkedPractice&&(!saved||saved.kind!=='practice'||saved.recurrenceRule)){missingLinkedPractice(id);return}
   if(linkedPractice&&saved)selected=personalCalendarOccurrence(saved)
    practiceClubSelection=undefined
    if(saved){draft=personalDraft(saved);draftStart=draft;baseline=saved.updatedAt;schedulingRep=false;panel='editor';notice='The saved entry differs. Review this latest version before making a change.'}
    else if(intent.action!=='delete'){draft=intent.action==='update'?{...intent.item,id:'player-calendar-'+crypto.randomUUID()}:intent.item;baseline='';panel='editor';notice=intent.action==='update'?'That event is no longer saved. Review a new personal copy.':'No saved entry was found. Review this event before saving it.'}
    else{panel='agenda';notice='Refresh to check your calendar.'}
   }
  }catch{if(active())notice='The saved result is still unavailable. Keep this screen open and check again when connected.'}
  finally{if(active()&&busy){busy=false;render();focus()}}
 }
 const setDraft=(item?:CalendarDraft,stamp='',practiceTitle='')=>{
  practiceClubSelection=undefined
  const choices=practice?.practiceChoices
  draft=item||{id:'player-calendar-'+crypto.randomUUID(),title:practiceTitle.trim().slice(0,160).trim(),date:choices?choices.slots[0]?.date??'':practice?.practiceSeed?.date||day||anchor,time:choices?.slots[0]?.time??practice?.practiceSeed?.time??'',location:practice?.practiceSeed?.location??'',kind:'practice',recurrenceRule:'',availabilityStatus:'',venueDirectoryId:'',venuePreferenceId:'',
   ...(practice?.practiceFocus?{practiceFocus:practice.practiceFocus}:{})}
  draftStart=draft
  baseline=stamp;schedulingRep=Boolean(practiceTitle);panel='editor';notice='';render()
  if(schedulingRep||draft.id===weeklyId)focus()
  else dialog.querySelector<HTMLInputElement>('[name="title"]')?.focus()
 }
 const field=(name:string,title:string,value:string,type='text',max=160)=>`<label>${title}<input name="${name}" type="${type}" value="${html(value)}" ${type==='date'?'min="1900-01-01" max="2199-12-31"':''} ${type==='text'?'maxlength="'+max+'"':''}></label>`
 const practiceDirections=(event:CalendarDraft|CalendarOccurrence)=>event.practiceFocus&&practiceCourtFromLocation(event.location)
  ?'<button type="button" class="secondary" data-cal-practice-directions>Directions</button>':''
 const practiceCourtFields=(item:CalendarDraft)=>{
  const current=practiceCourtFromLocation(item.location)
  const club=listedHittingClub(practiceClubSelection??current?.club.id)
  return `<div class="cal-practice-club">
   <label class="cal-type"><span>Tennis club (optional)</span><select name="practiceClub" aria-describedby="cal-practice-address"><option value=""${club?'':' selected'}>Other location</option>${hittingClubOptions(readSavedCourts(owner),club?.id??'')}</select></label>
   <p id="cal-practice-address">${html(club?.destination??'Choose a club, or enter your location below.')}</p>
   ${club?field('practiceCourt','Court (optional)',current?.club.id===club.id?current.label:'','text',practiceCourtLabelLimit):field('location','Location (optional)',item.location)}
   ${club?practiceDirections(item):''}
   <p class="cal-practice-booking">Saving a practice does not reserve a court.</p>
  </div>`
 }
 const timingAlert=(event:CalendarOccurrence)=>{
  if(!firstPartyBuild||panel!=='respond'||!calendar||!isCurrentCalendarOccurrence(event,calendar,new Date()))return
  const {replyWarnings,warnings}=fullSummary()
  return event.chatHit?warnings.get(event.key):replyWarnings.get(event.key)
 }
 const moveOptions=(event:CalendarOccurrence,hit:CalendarChatHit)=>
  !calendar||calendar.warnings.length||calendar.practicesUnavailable||pendingHitChanges.has(hit.id)?[]:
   hitRescheduleOptions(findEvents(''),calendar.range,hit,event.key)
 const changeHit=(event:CalendarOccurrence,other:CalendarOccurrence)=>{
  const hit=event.chatHit??other.chatHit
  if(!calendar||!hit||hit.status!=='accepted'||Date.parse(hit.startsAt)<=Date.now()||!listedHittingClub(hit.clubId))return ''
  if(pendingHitChanges.has(hit.id))return `<button type="button" class="secondary" data-cal-move-hit aria-haspopup="dialog">Review change in chat</button>`
  const movePicks=moveOptions(event,hit)
  return `<details class="cal-move-hit">
   <summary>Suggest a new time to ${html(hit.partner)}</summary>
   <small>Review in chat. Your time stays the same until your partner accepts.</small>
   ${movePicks.map(p=>`<button type="button" class="secondary" data-cal-move-hit="${p.start.toISOString()}" aria-haspopup="dialog">${html(chatHitWhen({startsAt:p.start.toISOString()}))}</button>`).join('')}
   <button type="button" class="secondary" data-cal-move-hit aria-haspopup="dialog">${movePicks.length?'Pick another time':'Choose a time in chat'}</button>
  </details>`
 }
 const details=(event:CalendarOccurrence|CalendarDraft,missingTime:string,showVenueSearch=false,venueTime='')=>{
  const alert='key' in event?timingAlert(event):undefined
  const other=alert?.other
  const otherClub=other?.chatHit&&listedHittingClub(other.chatHit.clubId)
  const time=venueTime||formatCaptainPracticeTimeRange(event.time.slice(0,5),'endTime' in event?event.endTime?.slice(0,5):undefined)
  const club='chatHit' in event&&event.chatHit?listedHittingClub(event.chatHit.clubId):hittingPlanCourt(event)
  return `<div class="cal-event-summary">
   <h3>${html(event.title)}</h3>
   ${!club&&'detail' in event&&event.detail&&!('groupPractice' in event&&event.groupPractice)?`<p>${html(event.detail)}</p>`:''}
   <dl>
    <div><dt>Date</dt><dd><time datetime="${html(event.date)}">${html(label(event.date))}</time></dd></div>
    <div><dt>Time</dt><dd>${html(time?(club?time+' CT':time):missingTime)}</dd></div>
    <div><dt>Location</dt><dd>${club&&'chatHit' in event&&event.chatHit?`<strong>${html(hitVenue(club.name,event.chatHit))}</strong><br>`:''}${html(club?.destination??(event.location||'Location not set'))}</dd></div>
   </dl>
   ${alert&&other&&'key' in event?`<aside class="cal-reply-timing" aria-label="${event.chatHit?'Timing alert':'Before you reply'}">
    <strong>${html(alert.label)}</strong>
    <span>${html(other.title)}</span>
    <small>${html(highlightDateDetails(otherClub?{...other,location:otherClub.name}:other,new Date()))}</small>
    <small>Only you see this reminder.</small>
    ${changeHit(event,other)}
   </aside>`:''}
   ${showVenueSearch?`<button type="button" class="secondary cal-venue-link" data-cal-venue>${'source' in event&&event.source==='team'?'Find in Apple Maps':'Find venue in Apple Maps'} <span aria-hidden="true">↗</span></button><p class="cal-venue-status" role="status"></p>`:''}
  </div>`
 }
 const callClub=(phone:ReturnType<typeof clubBookingPhone>)=>phone?`<a class="cal-hitting-call" href="${html(phone.href)}" aria-labelledby="cal-club-call" aria-describedby="cal-club-phone"><span id="cal-club-call">Call club</span><small id="cal-club-phone">${html(phone.label)}</small></a>`:''
 const availabilityControls=(match:MatchAvailability,readiness:string)=>{
  if(match.status==='Completed')return '<p>Availability replies are closed.</p>'
  const tone=match.responseIsStale?'changed':savedReply(match)==='available'?'available':'neutral'
  const replyStatus=match.responseIsStale?(earlierSchedule?'Reply again for the updated schedule.':'The schedule changed. Review this date before replying.'):readiness
  const statusLine=`<p class="cal-event-readiness" data-tone="${tone}">${html(replyStatus)}</p>`
  const instructions=savedReply(match)?'Choose a different reply if your plans change.':'Choose a reply for the date, time and location shown.'
  return statusLine+`<label>Your reply<select data-cal-reply aria-describedby="cal-reply-help" ${busy?'disabled':''}>
   <option value="" disabled ${reply===''?'selected':''}>Choose your reply</option>
   <option value="available" ${reply==='available'?'selected':''}>I can play</option>
   <option value="unavailable" ${reply==='unavailable'?'selected':''}>I can’t play</option>
  </select></label><p id="cal-reply-help">${instructions}</p>
  <button type="button" data-cal-respond ${canConfirmReply(match)?'':'disabled'}>Confirm availability reply</button>`
 }
 const competitionDatesUnavailable=()=>(filter==='competition'||filter==='needs-reply')&&calendar?.warnings.includes(COMPETITION_DATES_UNAVAILABLE)
 const agendaCount=(list=visible())=>{
  if(!calendar)return busy?'Loading…':'Unavailable'
  if(filter==='group-practices'&&calendar.warnings.includes(groupPracticesWarning))return 'Unavailable'
  if(competitionDatesUnavailable()||(firstPartyBuild?filter==='practice-invites':filter==='team')&&calendar.practicesUnavailable)return 'Unavailable'
  if(filter==='needs-reply')return `${list.length} ${list.length===1?'match needs':'matches need'} a reply`
  if(filter==='hitting-plans')return `${list.length} ${list.length===1?'plan':'plans'}`
  return list.length+' '+(query.trim()?'matching ':'')+(list.length===1?'date':'dates')
 }
 const featuredClub=(event:CalendarOccurrence)=>event.groupPractice?practiceClub(event.location):event.chatHit?listedHittingClub(event.chatHit.clubId)
  :event.hittingPlan?hittingPlanConfirmed(event)&&hittingPlanCourt(event)
  :event.practiceFocus||event.teamStatus==='confirmed'&&event.kind==='practice'&&event.readiness.startsWith('In')
   ?practiceCourtFromLocation(event.location)?.club:undefined
 const agendaHighlight=(list:CalendarOccurrence[],now=new Date())=>{
  const today=localCalendarDate(now)
  const snapshot=calendar
  const event=snapshot?list.find(event=>isCurrentCalendarOccurrence(event,snapshot,now)):undefined
  let eyebrow='Play. Plan. Improve.'
  if(event)eyebrow=isPracticeInProgress(event,now)?'Scheduled now':event.date===today?'Today':'Next in this view'
  const top=`<div class="cal-hero-top"><small class="stat-eyebrow">${eyebrow}</small><span aria-hidden="true">${websiteUi.icons.leagues}</span></div>`
  if(!event)return top+'<h2>Your tennis calendar</h2><p>Personal plans and shared dates.</p>'
  const hit=event.hittingPlan||event.chatHit
  const start=event.time.slice(0,5)
  const time=hit?formatCaptainPracticeTimeRange(start)+' CT':start?formatCaptainPracticeTimeRange(start,event.groupPractice?undefined:event.endTime?.slice(0,5)):''
  const dateAndTime=[event.date===today?'':label(event.date),time].filter(Boolean).join(' · ')
  const replyStatus=event.matchNeedsReply||event.hittingPlan||event.chatHit||event.groupPractice||firstPartyBuild&&event.source==='team'&&event.kind==='practice'?`<p id="cal-highlight-reply"${event.matchNeedsReply?' data-cal-reply-needed':''}>${event.groupPractice?'Group practice · ':''}${html(event.readiness)}</p>`:''
  const invite=firstPartyBuild&&event.source==='team'&&event.kind==='practice'
  const details=`<button type="button" class="secondary" data-cal-open-event="${html(event.key)}" aria-describedby="cal-highlight-title${replyStatus?' cal-highlight-reply':''}">${event.groupPractice?'View practice':invite?'Review RSVP':'Open event'}</button>`
  const scheduled=Boolean(openPractice&&canOpenPractice(event))
  const actions=scheduled?`<div class="cal-featured-practice">${practiceButton(event,'cal-highlight-title')}${details}</div>`:details
  const maps=featuredClub(event)?`<button type="button" class="secondary" data-featured-map="${html(event.key)}" aria-haspopup="dialog">Directions</button>`:''
  const countdown=calendarCountdown(event,now)
  const {conflicts,replyWarnings}=fullSummary()
  const clash=conflicts.has(event.key)?'Schedule overlap':replyWarnings.get(event.key)?.label
  const timing=countdown||clash?`<div class="cal-start-strip">${countdown?'<strong>'+countdown+'</strong>':''}${clash?'<span>'+html(clash)+'</span>':''}</div>`:''
  const heading=timing?`<div class="cal-hero-top"><small class="stat-eyebrow">${eyebrow}</small>${timing}</div>`:top
  return heading+`<h2 id="cal-highlight-title">${html(event.title)}</h2>${dateAndTime?'<p>'+html(dateAndTime)+'</p>':''}${event.location?'<p>'+html(event.location)+'</p>':''}${replyStatus}${scheduled?practiceStatus(event.id):''}${actions}${maps}`
 }
 const agendaRows=(list=visible())=>{
  if(!calendar)return '<p>'+(!busy?'Your dates are unavailable. Retry to check the calendar.':'Loading dates…')+'</p>'
  if(competitionDatesUnavailable())return '<div class="cal-empty"><h3>Competition dates are unavailable.</h3><p>Refresh to check your league and tournament dates.</p></div>'
  if(!list.length&&filter==='needs-reply'&&!query.trim())return '<div class="cal-empty"><h3>No matches need a reply here.</h3><p>Check another date or switch to All types to see more of your calendar.</p></div>'
  if(!list.length&&filter==='group-practices'&&!query.trim())return calendar.warnings.includes(groupPracticesWarning)
    ?'<div class="cal-empty"><h3>Group practices unavailable</h3><p>Refresh to check your sign-ups.</p></div>'
    :'<div class="cal-empty"><h3>No group practices here</h3><p>Join a practice in a group chat to see it on your calendar.</p></div>'
  if(!list.length&&filter==='competition'&&!query.trim())return '<div class="cal-empty"><h3>No competition dates here.</h3><p>Check another week or month for your league and tournament dates.</p></div>'
  if(!list.length&&filter==='hitting-plans'&&!query.trim())return `<div class="cal-empty"><h3>No hitting plans here.</h3><p>Check another date or plan a hit from ${firstPartyBuild?'a direct chat or Tennis clubs in Explore':'Tennis clubs in Explore'}.</p></div>`
  if(!list.length)return (firstPartyBuild?filter==='practice-invites':filter==='team')&&calendar.practicesUnavailable?'<div class="cal-empty"><h3>Team practices are unavailable.</h3><p>Refresh to check your current invitations.</p></div>':query.trim()?'<div class="cal-empty"><h3>No matching dates loaded.</h3><p>Try another name or venue, clear search, or choose another week or month.</p></div>':'<div class="cal-empty"><h3>No dates in this view.</h3><p>Try all dates, another type or add a personal plan.</p></div>'
  const {warnings,replyWarnings}=fullSummary()
  let last=''
  const now=new Date()
  return list.slice(0,shown).map(e=>{
   const heading=e.date!==last?'<h3 class="cal-date">'+html(label(e.date))+'</h3>':''
   last=e.date
   const hit=e.hittingPlan||e.chatHit
   const time=e.time?formatCaptainPracticeTimeRange(e.time.slice(0,5)):e.source==='team'?'TBD':'All day'
   const type=e.groupPractice?'Group practice':hit?'Hitting plan':e.practiceFocus?'Practice':e.source==='competition'?e.kind:e.source==='coach'?'Coach':e.source==='team'?(e.kind==='match'?'Team match':'Team practice · '+(calendar?.practices?.find(p=>p.id===e.id)?.scope.teamName||'')):'Personal'
   const readiness=(e.readiness?`<span${needsMatchReply(e,now)?' data-cal-reply-needed':''}>${html(e.readiness)}</span>`:'')+completionBadge(e)
   const scheduled=canOpenPractice(e)
   const titleId='cal-scheduled-rep-'+html(e.id)
   const proposed=replyWarnings.get(e.key)
   const warning=warnings.get(e.key)??(proposed&&calendar&&isCurrentCalendarOccurrence(e,calendar,now)?proposed:undefined)
   const description=warning?html([warning.kind==='travel'?'Check travel':'',warning.label,warning.other.title].filter(Boolean).join(' \u00b7 ')):''
   const row=`<button type="button" class="cal-event ${e.source==='chat'?'personal':e.source}" data-sport="${scheduleType(e)}" data-cal-event="${html(e.key)}"${description?` aria-description="${description}"`:''}><span class="cal-event-time"${hit?' data-cal-hit-time':''}>${html(time)}${hit?' <small>CT</small>':''}</span><span class="cal-event-copy"><small>${html(type)}${e.recurring?' · Repeats':''}</small><strong${scheduled?` id="${titleId}"`:''}>${html(e.title)}</strong>${e.location?'<span>'+html(e.location)+'</span>':''}${readiness}${description?`<span class="cal-clash" aria-hidden="true">${description}</span>`:''}${scheduled?practiceStatus(e.id):''}</span><span aria-hidden="true">›</span></button>`
   return heading+(scheduled?`<div class="cal-scheduled-rep">${row}${practiceButton(e,titleId)}</div>`:row)
  }).join('')+(list.length>shown?'<button class="secondary" data-cal-more>Show more dates</button>':'')
 }
 const dateLabel=(date:string,count:number)=>{
  const formatted=label(date)
  if(!calendar)return formatted+(busy?', loading events':', events unavailable')
  if(competitionDatesUnavailable())return formatted+', competition dates unavailable'
  if((firstPartyBuild?filter==='practice-invites':filter==='team')&&calendar.practicesUnavailable)return formatted+', team practices unavailable'
  const matching=query.trim()||filter!=='all'?'matching ':''
  const loaded=filter==='all'&&calendar.practicesUnavailable?' loaded':''
  return `${formatted}, ${count} ${matching}${count===1?'event':'events'}${loaded}`
 }
 const planningTools=(dates:string[],today:string)=>{
  if(!calendar)return ''
  const events=findEvents('')
  const full=groupByDate(events)
  const suggestions=calendar.warnings.length?[]:dates.filter(d=>d>today&&!(full.get(d)||[]).length).slice(0,3)
  const available=calendar.personal.filter(p=>p.kind==='availability'&&p.availabilityStatus==='available')
  const timing=available.length?hitCalendarSlots(events):[]
  const currentTime=new Date().toTimeString().slice(0,5)
  const notes=events.filter(e=>e.source==='personal'&&e.availabilityStatus==='available'&&
   (e.date>today||e.date===today&&(!e.time||e.time.slice(0,5)>=currentTime))&&
   (!e.time||!hitCalendarWarning(timing,Date.parse(e.date+'T'+e.time))))
  return `<details class="cal-planner"><summary>Plan a session${firstPartyBuild?'<small>Weekly availability</small>':''}</summary>
   ${firstPartyBuild?`<div class="cal-regular">
    <h3>Your weekly times</h3>
    <p>Quick Play and rematches use these private times. Skipping a time won’t cancel a plan.</p>
    ${weeklyTimeRows(calendar.personal,events,dates)}
    <button type="button" class="secondary" data-cal-weekly>＋ Set weekly time</button>
   </div>`:''}
   ${suggestions.length?`<h3>Light days</h3><p>No dates on your loaded schedule. Check with teammates before booking.</p>
    <div class="cal-options">${suggestions.map(d=>`<button type="button" class="secondary" data-cal-suggest="${d}">${html(new Date(d+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}</button>`).join('')}</div>`:''}
   <h3>Share when you can play</h3>
   <p>Share just the dates and times you check. Review your schedule first.</p>
   ${notes.map(e=>`<label><input type="checkbox" data-cal-slot="${html(e.key+'T'+e.time)}" value="${html([label(e.date),e.time].filter(Boolean).join(' · '))}">${html([label(e.date),e.time].filter(Boolean).join(' · '))}</label>`).join('')}
   <div class="cal-options"><button type="button" class="secondary" data-cal-available>Add availability</button>
   ${notes.length?'<button type="button" data-cal-send-slots disabled>Share selected</button>':''}</div>
   <button class="secondary" data-cal-weather>Check forecast at weather.gov ↗</button>
   <p role="status" data-plan-status></p>
  </details>`
 }
 const planSummary=(events:CalendarOccurrence[])=>{
  if(!calendar)return ''
  const {play,days}=day||query.trim()||filter!=='all'?scheduleSummary(visible(events)):fullSummary()
  const overlapping=visible(events).filter(e=>fullSummary().conflicts.has(e.key)).length
  const list=visible(events)
  const replies=list.filter(e=>needsMatchReply(e,new Date())||
   (e.source==='team'&&e.kind==='practice'&&isCurrentCalendarOccurrence(e,calendar!,new Date())&&
    calendar?.practices?.some(p=>p.id===e.id&&!p.organizer&&['confirmed','proposed'].includes(p.status)&&['maybe','unanswered'].includes(p.response))))
  const clash=list.find(e=>fullSummary().conflicts.has(e.key))
  const shortcuts=[replies.length?`<button type="button" data-plan-open="${html(replies[0].key)}">${replies.length} awaiting your reply · Review ›</button>`:'',
   clash?`<button type="button" data-plan-open="${html(clash.key)}">Review overlap · ${html(clash.title)} ›</button>`:''].join('')
  const types=new Set(events.map(scheduleType))
  const counts=new Map<string,number>()
  for(const event of list.filter(playing)){
   const key=scheduleType(event)
   counts.set(key,(counts.get(key)??0)+1)
  }
  const legend=Object.entries(scheduleTypes).filter(([type])=>types.has(type as keyof typeof scheduleTypes))
   .map(([type,name])=>`<span data-sport="${type}">${name}${counts.has(type)?' <b>'+counts.get(type)+'</b>':''}</span>`).join('')
  return `<div class="cal-legend">${legend}</div>${play?`<p class="cal-load">${mode==='week'&&!day&&!query.trim()&&filter==='all'?'Week · ':''}${play} ${play===1?'session':'sessions'} · ${days} ${days===1?'day':'days'} of play${overlapping?`<strong>${overlapping} overlapping</strong>`:''}</p>`:''}${shortcuts?'<div class="cal-plan-actions">'+shortcuts+'</div>':''}`
 }
 const draftWarning=()=>{
  if(!draft||!calendar||!draft.time||['availability','reminder'].includes(draft.kind))return ''
  if(draft.date<calendar.range.from||draft.date>calendar.range.to)return '<p>Outside the loaded dates. Check for conflicts after saving.</p>'
  const candidate:CalendarOccurrence={...draft,key:'new',source:'personal',detail:'',recurring:false,readiness:''}
  const others=findEvents('').filter(e=>e.source!=='personal'||e.id!==candidate.id)
  return scheduleSummary([...others,candidate]).conflicts.has(candidate.key)?'<p class="cal-clash">Another event overlaps this start. Keep editing to choose a different time.</p>':''
 }
 const agenda=()=>{
  const window=range(),events=matchingEvents(),byDate=groupByDate(events),dates:string[]=[]
  for(let d=window.from;d<=window.to;d=shiftCalendarDay(d,1))dates.push(d)
  const lead=mode==='month'?(new Date(window.from+'T12:00:00Z').getUTCDay()+6)%7:0
  const now=new Date()
  const list=visible(events),local=localCalendarDate(now)
  const fullPeriod=mode==='month'?new Date(window.from+'T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'}):label(window.from)+' – '+label(window.to)
  const period=mode==='week'&&weekDates.formatRange?weekDates.formatRange(new Date(window.from),new Date(window.to)):fullPeriod
  const days=agendaOnly?'':dates.map(date=>{
   const matches=byDate.get(date)??[]
   return `<button data-cal-day="${date}" aria-label="${html(dateLabel(date,matches.length))}" aria-pressed="${day===date}" ${date===local?'aria-current="date"':''} ${busy?'disabled':''}><span>${Number(date.slice(8))}</span><span class="cal-dots" aria-hidden="true">${dateDots(matches)}</span></button>`
  }).join('')
  return ` <div class="cal-switch" role="group" aria-label="Calendar view">
   <button data-cal-today aria-pressed="${day===local&&!agendaOnly}" ${busy?'disabled':''}>Today</button>
   ${(['week','month','agenda'] as const).map(m=>'<button data-cal-mode="'+m+'" aria-pressed="'+(agendaOnly?m==='agenda':mode===m&&day!==local)+'" '+(busy?'disabled':'')+'>'+m[0].toUpperCase()+m.slice(1)+'</button>').join('')}
  </div>
  <div class="cal-page">
   <div class="cal-period"><button class="secondary" data-cal-step="-1" aria-label="Previous ${mode}" ${busy?'disabled':''}>‹</button><h3 aria-label="${html(fullPeriod)}">${html(period)}</h3><button class="secondary" data-cal-step="1" aria-label="Next ${mode}" ${busy?'disabled':''}>›</button></div>
   ${agendaOnly?'':`<div class="cal-grid" aria-label="Choose a date">${['M','T','W','T','F','S','S'].map(d=>'<span class="cal-weekday" aria-hidden="true">'+d+'</span>').join('')}${'<span></span>'.repeat(lead)}${days}</div>`}
   <div data-cal-plan>${planSummary(events)}</div>
  </div>
  ${agendaOnly?'':`<section class="cal-hero"><div data-cal-highlight>${agendaHighlight(list,now)}</div></section>`}
  ${filter==='all'?`<section data-ws-dates data-from="${day||window.from}" data-to="${day||window.to}" hidden></section>`:''}
  ${planningTools(dates,local)}
  <div class="cal-toolbar cal-filter-toolbar"><button class="secondary" data-cal-all aria-pressed="${!day}" ${busy?'disabled':''}>All dates</button><label class="cal-type"><span>Show</span><select data-cal-filter ${busy?'disabled':''}>${calendarFilterOptions}</select></label></div><div class="cal-search"><label for="cal-search">Find a date</label><div class="cal-search-field"><input id="cal-search" data-cal-query type="search" maxlength="160" autocomplete="off" placeholder="Match, practice, lesson or venue" aria-describedby="cal-search-help" value="${html(query)}" ${busy?'disabled':''}><button type="button" class="secondary" data-cal-clear aria-label="Clear calendar search" ${query?'':'hidden'} ${busy?'disabled':''}>Clear</button></div><p class="cal-search-help" id="cal-search-help">Search names, opponents and venues in this ${mode}.</p></div>${calendar?.warnings.map(w=>'<p class="cal-warning" role="alert">'+html(w)+'</p>').join('')||''}<div class="cal-agenda-title"><h2 tabindex="-1">${day?html(label(day)):'Your agenda'}</h2><span data-cal-count role="status" aria-live="polite" aria-atomic="true">${agendaCount(list)}</span></div><div data-cal-results>${agendaRows(list)}</div><p class="cal-footnote">Competition dates come from your approved entries. ${firstPartyBuild?'':'Team practices appear when you’re invited and have current team access. '}Personal availability notes don’t send an RSVP.</p>`
 }
 const hitMessageActions=(text:string,canceling=false)=>`
  ${manualHitCopy?`<label class="cal-hit-message">${canceling?'Cancellation message':'Plan message'}<textarea readonly rows="${canceling?3:5}" data-cal-hit-message>${html(text)}</textarea></label>`:''}
  <div class="cal-hitting-actions"><button type="button"${canceling?' class="secondary"':''} data-cal-hit-send ${busy?'disabled':''}>${canceling?'Share cancellation':'Share message'}</button>
  <button type="button" class="secondary" data-cal-hit-copy ${busy?'disabled':''}>Copy message</button></div>`
 const content=()=>{
  if(panel==='agenda')return agenda()
  if(panel==='leave'&&returnPanel==='respond'&&selected?.source==='competition'&&!pending)return `<section class="cal-panel"><h2 tabindex="-1">Leave this availability reply?</h2><p>Your unsaved choice will be discarded.</p><button data-cal-stay>Keep reply</button><button class="secondary" data-cal-discard>${discardDestination==='agenda'?'Discard reply':'Discard and close'}</button></section>`
  if(panel==='leave'&&discardDestination==='agenda')return '<section class="cal-panel"><h2 tabindex="-1">Discard changes?</h2><p>Your changes to this personal event will be discarded.</p><button data-cal-stay>Keep editing</button><button class="secondary" data-cal-discard>Discard changes</button></section>'
  if(panel==='leave')return `<section class="cal-panel"><h2 tabindex="-1">Leave this calendar change?</h2><p>${pending?'The saved result is still unconfirmed. Your calendar will need a fresh check when you return.':'Your unsaved changes will be discarded.'}</p><button data-cal-stay>Keep reviewing</button><button class="secondary" data-cal-discard>Discard and close</button></section>`
  if(panel==='recovery')return '<section class="cal-panel"><h2 tabindex="-1">Check the saved result</h2><p>The connection ended before we could confirm your change. Check your saved calendar before trying again.</p><button data-cal-recover '+(busy?'disabled':'')+'>Check saved entry</button></section>'
  if(panel==='linked-practice')return `<section class="cal-panel"><h2 tabindex="-1">Saved practice</h2>${practiceLookupFailed?'<button type="button" data-cal-practice-retry>Retry practice lookup</button>':''}</section>`
  if(draft?.id===weeklyId){
   if(panel==='editor')return weeklyTimeEditor(draft)
   if(panel==='review')return `<section class="cal-panel cal-event-panel">
    <h2 tabindex="-1">Review weekly time</h2>
    <div class="cal-event-summary"><h3>${html(weeklyTimeLabel(draft))}</h3>
    <p>From ${html(label(draft.date))} · Local time</p></div>
    <p>Only you can see this. Nothing is booked or sent to a partner.</p>
    <button data-cal-save ${busy?'disabled':''}>Save weekly time</button>
    <button class="secondary" data-cal-edit ${busy?'disabled':''}>Keep editing</button>
   </section>`
  }
  if(panel==='editor'&&draft)return `<form class="cal-form"${draft.hittingPlan?' data-cal-hitting-plan':draft.practiceFocus?' data-cal-practice-focus':''}>
   <h2 tabindex="-1">${draft.hittingPlan?'Edit hitting plan':schedulingRep?'Schedule practice':linkedPractice||draft.practiceFocus?'Edit practice date':baseline?'Edit personal event':'Add personal event'}</h2>
   ${practice?.practiceChoices?practiceChoiceHtml(practice.practiceChoices):''}
   ${field('title','Title',draft.title)}
   <div class="cal-form-pair">${field('date','Date',draft.date,'date')}${field('time',draft.hittingPlan?'Central time':schedulingRep&&!draft.practiceFocus?'Time':'Time (optional)',draft.time,'time')}</div>
   ${draft.hittingPlan?`<label class="cal-type"><span>Tennis club</span><select name="club" required aria-describedby="cal-hit-address">${hittingClubOptions(readSavedCourts(owner),draft.hittingPlan.clubId)}</select></label>
    <p id="cal-hit-address" aria-live="polite">${html(hittingPlanCourt(draft)?.destination??draft.location)}</p>
    <p>Changing the club, date or time returns the plan to Proposed.</p>`:draft.practiceFocus?`${practiceCourtFields(draft)}${practice?.editPracticeTarget?`<label class="cal-practice-target-field">Practice target${practice.practiceChoices?`<textarea name="practiceTarget" rows="3" maxlength="${matchTargetLimit}" aria-describedby="cal-practice-target-help">${html(draft.practiceFocus.target)}</textarea>`:`<input name="practiceTarget" type="text" maxlength="${matchTargetLimit}" value="${html(draft.practiceFocus.target)}" aria-describedby="cal-practice-target-help">`}</label><p id="cal-practice-target-help">${practice.practiceChoices?`Private practice · Up to ${matchTargetLimit} characters.`:`Choose a single-line court target of ${matchTargetLimit} characters or fewer. Saving a private practice leaves your coach assignment open.`}</p>${practice.practiceTargetSource?.text?`<details class="cal-practice-target-source"><summary>${html(practice.practiceTargetSource.label)}</summary><p>${html(practice.practiceTargetSource.text)}</p></details>`:''}`:`<p><strong>Practice target</strong><br>${html(draft.practiceFocus.target)}</p>`}`:schedulingRep?'<p>Save a private practice on your calendar. Leave the time blank for an all-day entry.</p>':`
    ${field('location','Location (optional)',draft.location)}
    <label>Type<select name="kind">${['practice','match','lesson','reminder','availability'].map(k=>'<option value="'+k+'" '+(draft!.kind===k?'selected':'')+'>'+k[0].toUpperCase()+k.slice(1)+'</option>').join('')}</select></label>
    <label>Repeat<select name="recurrenceRule">${Object.entries(repeatNames).map(([k,v])=>'<option value="'+k+'" '+(draft!.recurrenceRule===k?'selected':'')+'>'+v+'</option>').join('')}</select></label>
    <label data-cal-availability ${draft.kind==='availability'?'':'hidden'}>Personal availability<select name="availabilityStatus"><option value="available" ${draft.availabilityStatus==='available'?'selected':''}>Available</option><option value="unavailable" ${draft.availabilityStatus==='unavailable'?'selected':''}>Unavailable</option></select></label>
    <p>${draft.recurrenceRule?'Edits apply to the whole repeating series. Monthly dates skip months without that day.':'Leave time empty for an all-day entry.'} Personal events don’t book a court, send a team message or reply to a competition.</p>`}
   <button type="submit">${draft.hittingPlan?'Review plan':schedulingRep||draft.practiceFocus?'Review practice':'Review event'}</button>
   ${baseline&&selected&&!draft.hittingPlan?'<button type="button" class="secondary" data-cal-delete-review>'+(selected.recurring?'Delete repeating series':'Delete event')+'</button>':''}
   <button type="button" class="secondary" data-cal-cancel>Cancel</button>
  </form>`
  if(panel==='review'&&draft?.hittingPlan){
   const confirmed=hittingPlanConfirmed(draft)
   return `<section class="cal-panel cal-event-panel"><div class="cal-hitting-heading"><h2 tabindex="-1">Review hitting plan</h2>
    <p class="cal-event-readiness" data-tone="${confirmed?'available':'changed'}">${confirmed?'Confirmed':'Proposed'}</p></div>
    ${details(draft,'Time to be confirmed')}
    <button type="button" data-cal-save ${busy?'disabled':''}>${baseline?'Save changes':'Save plan'}</button>
    <button type="button" class="secondary" data-cal-edit ${busy?'disabled':''}>Keep editing</button></section>`
  }
  if(panel==='review'&&draft)return `<section class="cal-panel cal-event-panel"${draft.practiceFocus?' data-cal-practice-focus':''}><h2 tabindex="-1">${schedulingRep||draft.practiceFocus?'Review practice':'Review personal event'}</h2>${details(draft,'All day')}${draftWarning()}${practiceDirections(draft)}${draft.practiceFocus?`<p><strong>Practice target</strong><br>${html(draft.practiceFocus.target)}</p>`:`<p>${html(draft.kind)} · ${html(repeatNames[draft.recurrenceRule])}</p>`}${draft.kind==='availability'?'<p>Personal note: '+html(draft.availabilityStatus)+'. No competition reply is sent.</p>':''}${draft.recurrenceRule?'<p>This saves the whole repeating series.</p>':''}<button data-cal-save ${busy?'disabled':''}>${schedulingRep?'Save private practice':baseline?'Save changes':'Save personal event'}</button><button class="secondary" data-cal-edit ${busy?'disabled':''}>Keep editing</button></section>`
  if(panel==='delete'&&selected?.hittingPlan){
   const message=hitMessage()
   return `<section class="cal-panel cal-event-panel"><h2 tabindex="-1">Cancel hitting plan?</h2>
    ${message?`<div class="cal-event-summary"><h3>Cancellation message</h3><p>${html(message.body)}</p></div>
    ${hitMessageActions(message.text,true)}`:details(selected,'Time to be confirmed')}
    <p>Remove the plan from TenAceIQ, then update any copy in your phone calendar.</p>
    <button type="button" class="secondary cal-hit-remove" data-cal-remove-hit ${busy?'disabled':''}>Remove from TenAceIQ</button>
    <button type="button" class="secondary" data-cal-keep-hit ${busy?'disabled':''}>Keep plan</button></section>`
  }
  if(panel==='delete'&&selected)return `<section class="cal-panel cal-event-panel"><h2 tabindex="-1">Delete ${selected.recurring?'repeating series':'personal event'}?</h2>${details(selected,'All day')}<p>${selected.recurring?'Every occurrence from this personal series will be removed.':'This removes this personal event from your saved calendar.'}</p><button data-cal-delete ${busy?'disabled':''}>Delete ${selected.recurring?'whole series':'event'}</button><button class="secondary" data-cal-agenda ${busy?'disabled':''}>Keep event</button></section>`
  if(panel==='respond'&&selected?.source==='team'){
   const team=selectedTeamMatch()
   const future=selectedSeason()
   if(future)return `<section class="cal-panel cal-event-panel"><h2 tabindex="-1">Season match</h2>
    ${details(selected,'Time to be confirmed',Boolean(venueHref()),nextMatchTime(future.match))}
    <p>Your availability · ${html(selected.readiness)}</p>${busy?'':seasonChoices(future.choice)}
    ${openTeamChat?'<button type="button" class="secondary" data-cal-team-chat>Team chat</button>':''}
    <button type="button" class="secondary" data-cal-agenda ${busy?'disabled':''}>Back to calendar</button></section>`
   if(team)return `<section class="cal-panel cal-event-panel"><h2 tabindex="-1">Team match</h2>${details(selected,'Time to be confirmed',Boolean(venueHref()),nextMatchTime(team.match))}<button type="button" data-cal-team-match ${busy?'disabled':''}>Open match & availability</button><button type="button" class="secondary" data-cal-lineup ${busy?'disabled':''}>View lineup &amp; court</button>${openTeamChat?'<button type="button" class="secondary" data-cal-team-chat>Team chat</button>':''}<button class="secondary" data-cal-agenda ${busy?'disabled':''}>Back to calendar</button></section>`
   const closed=selected.teamStatus==='cancelled'||selected.teamStatus==='completed'
   const teamPractice=calendar?.practices?.find(row=>row.id===selected?.id)
   const captain=!busy&&firstPartyBuild?captainReadinessPanel(teamPractice):''
   const checkIn=busy?'':practiceArrivalPanel(teamPractice)
   return `<section class="cal-panel cal-event-panel"><h2 tabindex="-1">Team practice</h2>${details(selected,'Time to be confirmed')}<p class="cal-event-readiness">${html(selected.readiness)}</p>${captain}${checkIn||(closed?'<p>See the saved practice details and your reply.</p>':'<p>Open the practice to check the latest details and your place, then review your RSVP.</p>')}<button data-cal-practice ${busy?'disabled':''}>${closed?'View practice':'Open practice & RSVP'}</button><button class="secondary" data-cal-agenda ${busy?'disabled':''}>Back to calendar</button></section>`
  }
  if(panel==='respond'&&selected?.groupPractice){
   const club=practiceClub(selected.location)
   return `<section class="cal-panel cal-event-panel cal-group-practice">
    <div class="cal-hitting-heading"><h2 tabindex="-1">Group practice</h2>
     <p class="cal-event-readiness" data-tone="available">Confirmed</p></div>
    ${details(selected,'Time to be confirmed')}
    <p>Shown in your local time. Changes to the time or court update here automatically.</p>
    <button type="button" data-cal-group-practice>Open practice in chat</button>
    ${club?'<button type="button" class="secondary" data-cal-court-directions aria-haspopup="dialog">Directions</button>':''}
    <button type="button" class="secondary" data-cal-agenda>Back to calendar</button>
   </section>`
  }
  if(panel==='respond'&&selected?.chatHit){
   const scorecard=openScorecard&&hittingPlanScorecardSeed(selected)
   const club=listedHittingClub(selected.chatHit.clubId)
   const upcoming=Date.parse(selected.chatHit.startsAt)>Date.now()
   return `<section class="cal-panel cal-event-panel"><div class="cal-hitting-heading"><h2 tabindex="-1">Hitting plan</h2>
    <p class="cal-event-readiness" data-tone="available">Confirmed</p></div>
    ${details(selected,'Time to be confirmed')}
    ${scorecard?'<button type="button" data-cal-scorecard>Log score</button>':''}
    ${upcoming?'<p class="cal-practice-booking">Reserve the court separately.</p>':''}
    <div class="cal-hitting-actions"><button type="button"${scorecard?' class="secondary"':''} data-cal-court-directions aria-haspopup="dialog">Directions</button>
    ${upcoming&&club?callClub(clubBookingPhone(club)):''}</div>
    ${upcoming?'<button type="button" class="secondary" data-cal-game-plan aria-haspopup="dialog">My game plan</button>':''}
    <button type="button" class="secondary" data-cal-hit-chat>Open chat</button>
    <button type="button" class="secondary" data-cal-agenda>Back to calendar</button></section>`
  }
  if(panel==='respond'&&selected?.hittingPlan){
   const confirmed=hittingPlanConfirmed(selected)
   const venue=hittingPlanCourt(selected)
   const phone=venue&&clubBookingPhone(venue)
   const scorecard=openScorecard&&hittingPlanScorecardSeed(selected)?'<button type="button" data-cal-scorecard>Open scorecard in My Lab</button>':''
   return `<section class="cal-panel cal-event-panel"><div class="cal-hitting-heading"><h2 tabindex="-1">Hitting plan</h2>
    <p class="cal-event-readiness" data-tone="${confirmed?'available':'changed'}">${html(selected.readiness)}</p></div>
    ${details(selected,'Time to be confirmed')}
    ${confirmed?'':`<p>Confirm once you’ve agreed on the time and checked court availability.</p><button type="button" data-cal-confirm-hit ${busy?'disabled':''}>Confirm plan</button>`}
    ${scorecard}<div class="cal-hitting-actions"><button type="button"${confirmed&&!scorecard?'':' class="secondary"'} data-cal-court-directions aria-haspopup="dialog">Directions</button>
    ${callClub(phone)}</div>
    <div class="cal-hitting-actions">${hitMessage()?'<button type="button" class="secondary" data-cal-hit-share-review>Share plan</button>':''}
    <button type="button" class="secondary" data-cal-edit-hit>Edit plan</button></div>
    ${exportableHit()?'<button type="button" class="secondary" data-cal-match-export-review>Export to calendar</button>':''}
    <div class="cal-hitting-actions"><button type="button" class="secondary" data-cal-agenda>Back to calendar</button>
    <button type="button" class="secondary" data-cal-hit-cancel-review>Cancel plan</button></div></section>`
  }
  if(panel==='hit-share'){
   const message=hitMessage()
   if(!message)return ''
   return `<section class="cal-panel cal-event-panel"><h2 tabindex="-1">Share hitting plan</h2>
    <div class="cal-event-summary"><h3>Message preview</h3><p>${html(message.body)}</p>
    <p>${html(message.address)}</p><p>Includes Apple Maps and Google Maps directions.</p></div>
    ${hitMessageActions(message.text)}
    <button type="button" class="secondary" data-cal-hit-back ${busy?'disabled':''}>Back to hitting plan</button></section>`
  }
  if(panel==='respond'&&selected?.practiceFocus){
   return `<section class="cal-panel cal-event-panel" data-cal-practice-focus><h2 tabindex="-1">Scheduled practice</h2>${details({...selected,detail:''},'All day')}${practiceDirections(selected)}
    ${completionBadge(selected)}
    <p><strong>Practice target</strong><br>${html(selected.practiceFocus.target)}</p>
    ${openPractice&&selected.practiceCompletion?.state!=='completed'?'<button type="button" data-cal-start-practice>Open practice drill</button>':''}
    ${firstPartyBuild?`<button type="button" class="secondary" data-cal-completion>${selected.practiceCompletion?.state==='completed'?'View saved session':'Review completion'}</button>`:''}
    <button type="button" class="secondary" data-cal-edit-personal>Edit practice date</button>
    <button type="button" class="secondary" data-cal-agenda>Back to calendar</button></section>`
  }
  if(panel==='respond'&&selected){
   const match=selectedMatch()
   const eventButton=!tournamentShortcut&&calendarTournamentEntry(match)?'<button type="button" class="secondary" data-cal-my-event>Open My Event</button>':''
   const competitionButton=match?.publishedView&&!(tournamentShortcut&&match.kind==='tournament')?`<button type="button" class="secondary" data-cal-competition>${match.kind==='league'?'View league schedule':'View tournament draw'}</button>`:''
   const scorecardButton=openScorecard&&calendarScorecardSeed(match)?'<button type="button" class="secondary" data-cal-scorecard>Open scorecard in My Lab</button>':''
   const exportButton=exportableMatch()?'<button type="button" class="secondary" data-cal-match-export-review>Export this match</button>':''
   const update=earlierSchedule?`<p id="cal-match-update" class="cal-event-readiness" data-tone="changed"><strong>Match schedule updated</strong><br>Previously ${html(earlierSchedule)}</p>`:''
   const description=[notice?'cal-status':'',update?'cal-match-update':''].filter(Boolean).join(' ')
   const heading=match?.status==='Completed'?'Match details':selected.source==='competition'?'Your availability':'Shared Coach date'
   const coachAction=openCoachAssignment&&calendarCoachAssignmentId(selected)?'<button type="button" class="secondary cal-open-coach" data-cal-coach-assignment>Open coach assignment</button>':''
   return `<section class="cal-panel cal-event-panel"><h2 tabindex="-1"${description?` aria-describedby="${description}"`:''}>${heading}</h2>${update}${details(selected,'Time to be confirmed',Boolean(venueHref()))}${match?availabilityControls(match,selected.readiness):coachAction?'<p>Open the assignment for your coach’s plan and check-in.</p>':'<p>Shared Coach dates are managed with your coach. Open Coach & training to review your plan.</p>'}${coachAction}${eventButton}${competitionButton}${scorecardButton}${exportButton}<button class="secondary" data-cal-agenda ${busy?'disabled':''}>Back to calendar</button></section>`
  }
  if(panel==='export'||panel==='match-export'){
   const single=panel==='match-export',list=exportEvents(),selectedZone=exportZone()
   const hit=single&&exportableHit()
   const onlyHits=!single&&filter==='hitting-plans'
   const onlyGroups=!single&&list.length>0&&list.every(event=>event.groupPractice)
   const includesGroups=list.some(event=>event.groupPractice)
   const includesHits=list.some(event=>event.hittingPlan||event.chatHit)
   const omittedHits=single?0:visible().filter(event=>event.hittingPlan&&!hittingPlanConfirmed(event)).length
   const venueTimeNote=firstPartyBuild
    ?`${includesHits?'Hitting plans and team matches':'Team matches'} use their venue time zone. Choose a zone for your other dates.`
    :includesHits?'Hitting plans use their club’s time zone. Choose a zone for your other dates.':'Choose the zone where these events take place.'
   const zones=[...new Set(['America/Chicago',Intl.DateTimeFormat().resolvedOptions().timeZone,'America/New_York','America/Denver','America/Los_Angeles','Pacific/Honolulu','America/Anchorage'])]
   return `<section class="cal-panel${single?' cal-event-panel':''}"><h2 tabindex="-1">${hit?'Export this hit':single?'Export this match':'Export these dates'}</h2>
    ${single&&selected?details(selected,'Time to be confirmed'):`<p>${list.length} ${list.length===1?'date':'dates'} · ${day?html(label(day)):html(label(range().from)+' – '+label(range().to))} · ${calendarFilters[filter]}</p>${query.trim()?'<p>Search: '+html(query)+'</p>':''}`}
    ${hit||onlyHits||onlyGroups?'':`<label${single?' class="cal-type"':''}><span>${single?'Venue time zone':includesHits||includesGroups?'Time zone for other dates':'Times are in'}</span><select data-cal-zone ${busy?'disabled':''}>
     ${single?'<option value="" disabled>Choose a time zone</option>':''}
     ${zones.map(z=>`<option value="${html(z)}" ${z===selectedZone?'selected':''}>${html(z.replaceAll('_',' '))}</option>`).join('')}
    </select></label>`}
    ${onlyGroups?'<p>Each practice keeps its scheduled start and reserves 90 minutes. The file leaves out group names. Export again after a change.</p>':hit?'<p>The file reserves 90 minutes for this hit. Export it again after a schedule change.</p>':single?'<p>The file reserves 90 minutes for this match. Later schedule changes won’t sync.</p>':onlyHits?'<p>Each confirmed hit exports as a 90-minute event in its club’s time zone. Export again after a schedule change.</p>':`<p>${includesGroups?'Group practices keep their scheduled start and leave out group names. ':''}${venueTimeNote} Practices use their recorded end time when available. Other timed events use 90-minute slots; Coach lessons use 60 minutes. Dates without a time export as all day.</p><p>${firstPartyBuild?'':'Cancelled team practices and invalid time ranges are excluded. '}This is a one-time calendar file for the dates, type and search shown. Repeating entries export only occurrences in this view. Later changes won’t sync.</p>`}
    ${omittedHits?`<p>Confirm ${omittedHits===1?'the proposed hit to include it':`the ${omittedHits} proposed hits to include them`} in a future export.</p>`:''}
    ${!single&&calendar?.warnings.length?'<p class="cal-warning">Some sources are unavailable. This file includes only the dates that loaded.</p>':''}
    ${list.some(e=>e.time)?'<label>Reminder for timed events<select data-cal-alert><option value="">Use calendar defaults</option><option value="15">15 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option></select></label><p>Your calendar app controls imported alerts. This device remembers your last export choice.</p>':''}
    <button data-cal-export ${busy||!list.length||!selectedZone?'disabled':''}>Share calendar file</button>
    <button class="secondary" ${single?'data-cal-match-back':'data-cal-agenda'} ${busy?'disabled':''}>${hit?'Back to hitting plan':single?'Back to match':'Back to calendar'}</button>
   </section>`
  }
  return ''
 }
 const paintAgenda=()=>{
  if(!active()||panel!=='agenda')return
  schoolDates.paint()
  const events=matchingEvents(),list=visible(events),byDate=groupByDate(events)
  dialog.querySelectorAll<HTMLButtonElement>('[data-cal-day]').forEach(button=>{
   const date=button.dataset.calDay!,matches=byDate.get(date)??[]
   const name=dateLabel(date,matches.length),dots=button.querySelector('.cal-dots')!
   if(button.getAttribute('aria-label')!==name)button.setAttribute('aria-label',name)
   const markup=dateDots(matches)
   if(dots.innerHTML!==markup)dots.innerHTML=markup
  })
  const rows=dialog.querySelector<HTMLElement>('[data-cal-results]'),count=dialog.querySelector<HTMLElement>('[data-cal-count]'),clear=dialog.querySelector<HTMLButtonElement>('[data-cal-clear]'),exportButton=dialog.querySelector<HTMLButtonElement>('[data-cal-export-review]')
  const highlight=dialog.querySelector<HTMLElement>('[data-cal-highlight]')
  const plan=dialog.querySelector('[data-cal-plan]')
  if(plan)plan.innerHTML=planSummary(events)
  if(highlight)highlight.innerHTML=agendaHighlight(list)
  if(rows)rows.innerHTML=agendaRows(list)
  if(count)count.textContent=agendaCount(list)
  if(clear)clear.hidden=!query
  if(exportButton)exportButton.disabled=busy||!calendar||!exportableCalendarOccurrences(list).length
 }
 const selectAgendaDay=(date:string)=>{
  day=date;shown=100
  dialog.querySelector('[data-cal-today]')?.setAttribute('aria-pressed',String(day===localCalendarDate()))
  dialog.querySelector('[data-cal-mode="'+mode+'"]')?.setAttribute('aria-pressed',String(!agendaOnly&&day!==localCalendarDate()))
  dialog.querySelectorAll<HTMLButtonElement>('[data-cal-day],[data-cal-all]').forEach(button=>{
   button.setAttribute('aria-pressed',String((button.dataset.calDay??'')===day))
  })
  const heading=dialog.querySelector('.cal-agenda-title h2')
  if(heading)heading.textContent=day?label(day):'Your agenda'
  paintAgenda()
 }
 const focusAgendaEvent=(key:string,preferFeatured=false)=>{
  if(preferFeatured){
   const button=dialog.querySelector<HTMLButtonElement>('[data-cal-open-event]')
   if(button?.dataset.calOpenEvent===key){
    button.focus({preventScroll:true})
    button.scrollIntoView({block:'nearest'})
    return true
   }
  }
  const position=visible().findIndex(event=>event.key===key)
  if(position<0)return false
  if(position>=shown){shown=Math.ceil((position+1)/100)*100;paintAgenda()}
  const row=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-cal-event]')).find(button=>button.dataset.calEvent===key)
  if(!row)return false
  row.focus({preventScroll:true})
  const target=row.closest('.cal-scheduled-rep')??row
  target.scrollIntoView({block:'nearest'})
  return true
 }
 const rememberAgenda=(opener:AgendaOpener)=>{
  agendaOpener=opener
  agendaScroll=dialog.querySelector('.cal-body')?.scrollTop||0
 }
 const openEvent=(event:CalendarOccurrence,previous='',message='')=>{
  if(!calendar)return
  if(event.source==='personal'&&!event.hittingPlan&&!event.practiceFocus){
   const saved=calendar.personal.find(item=>item.id===event.id)
   if(!saved)return
   draft=personalDraft(saved)
   draftStart=draft
   baseline=saved.updatedAt
   panel='editor'
  }else{
   reply=savedReply(calendar.competitions.find(item=>item.id===event.id))
   panel='respond'
  }
  selected=event
  earlierSchedule=previous
  notice=message
  render()
  dialog.querySelector<HTMLElement>('.cal-body h2')?.focus()
 }
 const openAgendaEvent=(key:string,kind:'row'|'featured')=>{
  const event=visible().find(item=>item.key===key)
  if(!event)return
  rememberAgenda({kind,key})
  openEvent(event)
 }
 const showCompletion=(button:HTMLButtonElement,event:CalendarOccurrence)=>{
  if(completionView?.isOpen()||!active())return
  completionView=openPracticeCompletion(client,owner,active,event.id,button,updated=>{completionView=null;if(updated&&active())void refresh({reviewReply:event,focusControl:'[data-cal-completion]'})})
 }
 const openPracticeDrill=(button:HTMLButtonElement,event?:CalendarOccurrence)=>{
  if(practiceDrillView?.isOpen())return
  const saved=event??visible().find(e=>e.key===button.dataset.calOpenRep)
  if(!saved||!canOpenPractice(saved))return
  if(saved.practiceCompletion?.state==='completed'){showCompletion(button,saved);return}
  if(saved.id===scheduledPracticeId&&practice?.openDrill){dispose();if(current())practice.openDrill();return}
  const drill=saved.practiceFocus??weeklyReps.get(saved.id)
  if(drill&&openPractice)practiceDrillView=openPractice(drill,button,()=>active()&&button.isConnected,repDone(saved.id),saved,()=>{practiceDrillView=null;if(practiceNeedsRefresh&&active()){practiceNeedsRefresh=false;void refresh({reviewReply:saved,focusControl:'[data-cal-completion]'})}})
 }
 const updatePracticeStatus=(event:Event)=>{
  const change=(event as CustomEvent<CalendarWeeklyRepChange>).detail
  if(!change||change.owner!==owner||!active())return
  if(change.calendarChanged){if(practiceDrillView?.isOpen())practiceNeedsRefresh=true;return}
  weeklyReps=readCalendarWeeklyReps(owner)
  // Keep the launch button mounted while the saved week is open above Calendar.
  dialog.querySelectorAll<HTMLElement>('[data-cal-rep-status]').forEach(badge=>{
   badge.hidden=!repDone(badge.dataset.calRepStatus!)
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-cal-rep-id]').forEach(button=>{
   const done=repDone(button.dataset.calRepId!)
   button.toggleAttribute('data-rep-done',done)
   button.querySelector<HTMLElement>('[data-cal-rep-label]')!.textContent=practiceAction(done)
  })
 }
 const bindAgenda=()=>{
  const input=dialog.querySelector<HTMLInputElement>('[data-cal-query]'),rows=dialog.querySelector<HTMLElement>('[data-cal-results]'),clear=dialog.querySelector<HTMLButtonElement>('[data-cal-clear]')
  if(!input||!rows)return
  const plan=dialog.querySelector<HTMLElement>('[data-cal-plan]')
  if(plan)plan.onclick=event=>{
   if(!active()||busy||panel!=='agenda')return
   const key=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-plan-open]')?.dataset.planOpen:null
   if(key)openAgendaEvent(key,'row')
  }
  const highlight=dialog.querySelector<HTMLElement>('[data-cal-highlight]')
  if(highlight)highlight.onclick=event=>{
   if(!active()||busy||panel!=='agenda')return
   const map=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-featured-map]'):null
   if(map){
    const item=visible().find(e=>e.key===map.dataset.featuredMap)
    const club=item&&featuredClub(item)
    if(club&&!courtDirections?.isOpen())courtDirections=openCourtDirections(club,map,active)
    return
   }
   const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-cal-open-event],[data-cal-open-rep]'):null
   if(button?.dataset.calOpenRep)openPracticeDrill(button)
   else if(button?.dataset.calOpenEvent)openAgendaEvent(button.dataset.calOpenEvent,'featured')
  }
  const reset=()=>{if(!active()||busy||panel!=='agenda'||!input.isConnected)return;query='';input.value='';shown=100;paintAgenda();input.focus({preventScroll:true})}
  input.oninput=()=>{if(!active()||busy||panel!=='agenda'||!input.isConnected)return;query=input.value.slice(0,160);if(input.value!==query)input.value=query;shown=100;paintAgenda()}
  input.onkeydown=event=>{if(event.key==='Escape'&&input.value){event.preventDefault();event.stopPropagation();reset()}}
  if(clear)clear.onclick=reset
  rows.onclick=event=>{
   if(!active()||busy||panel!=='agenda')return
   const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('[data-cal-event],[data-cal-more],[data-cal-open-rep]'):null
   if(!button||!rows.contains(button))return
   if(button.dataset.calOpenRep){openPracticeDrill(button);return}
   if(button.hasAttribute('data-cal-more')){const first=visible()[shown];if(first)focusAgendaEvent(first.key);return}
   if(button.dataset.calEvent)openAgendaEvent(button.dataset.calEvent,'row')
  }
 }
 const returnAgenda=()=>{
  weeklyId=''
  draft=null;draftStart=null;baseline='';selected=null;panel='agenda';notice='';render()
  const body=dialog.querySelector('.cal-body');if(body)body.scrollTop=agendaScroll
  const origin=agendaOpener
  if(origin?.kind==='weekly'){
   const planner=dialog.querySelector<HTMLDetailsElement>('.cal-planner')
   if(planner){planner.open=true;planner.querySelector<HTMLElement>('[data-cal-weekly]')?.focus();return}
  }
  if((origin?.kind==='featured'||origin?.kind==='row')&&focusAgendaEvent(origin.key,origin.kind==='featured'))return
  const footerOpener=origin?.kind==='new'?'[data-cal-new]':origin?.kind==='export'?'[data-cal-export-review]':null
  const opener=footerOpener?dialog.querySelector<HTMLButtonElement>(footerOpener):null
  ;(opener||dialog.querySelector<HTMLInputElement>('[data-cal-query]'))?.focus({preventScroll:true})
 }
 const render=()=>{
  if(!active())return
  const scroll=dialog.querySelector('.cal-body')?.scrollTop||0
  dialog.innerHTML=`<header class="cal-heading"><div><small class="stat-eyebrow">Your tennis</small><h1 tabindex="-1">Calendar</h1></div><button class="secondary" data-cal-close${tournamentShortcut?' aria-label="Back to My Event"':''}>${tournamentShortcut?'My Event':'Close'}</button></header><div class="cal-body"><p id="cal-status" data-cal-status role="${failedRefresh||pending?'alert':'status'}">${html(notice)}</p>${content()}</div>${panel==='agenda'?'<footer class="cal-actions"><button data-cal-new '+(busy||!calendar?'disabled':'')+'>＋ Add event</button><button class="secondary" data-cal-export-review '+(busy||!exportableCalendarOccurrences(visible()).length?'disabled':'')+'>Export</button><button class="secondary" data-cal-refresh '+(busy?'disabled':'')+'>'+ (failedRefresh?'Retry':'Refresh')+'</button></footer>':''}`
  schoolDates.paint()
  dialog.querySelector('.cal-body')!.scrollTop=scroll
  const on=(selector:string,fn:(button:HTMLButtonElement)=>void)=>dialog.querySelectorAll<HTMLButtonElement>(selector).forEach(button=>button.onclick=()=>{if(active()&&!busy)fn(button)})
  dialog.querySelector('[data-cal-close]')!.addEventListener('click',()=>{
   // A practice opened from a highlight already has a separate Back to calendar action.
   if(highlight?.event&&panel==='respond'&&selected?.id===highlight.event.id&&!busy&&!dirty()&&dialog.querySelector('[data-cal-practice]'))dispose()
   else back()
  })
  on('[data-cal-cancel]',cancelEditor)
  on('[data-cal-stay]',keepChange)
  on('[data-cal-discard]',()=>{if(discardDestination==='agenda')returnAgenda();else dispose()})
  on('[data-cal-refresh]',()=>void refresh(failedRefresh??{focusControl:'[data-cal-refresh]'}));on('[data-cal-new]',()=>{rememberAgenda({kind:'new'});setDraft()});on('[data-cal-recover]',()=>void recover())
  on('[data-cal-practice-retry]',()=>void readLinkedPractice())
  on('[data-cal-today]',()=>{agendaOnly=false;mode='week';anchor=localCalendarDate();day=anchor;changeView('[data-cal-today]')})
  on('[data-cal-mode]',b=>{
   const compact=b.dataset.calMode==='agenda'
   const next=compact?'month':b.dataset.calMode as typeof mode
   if(next===mode&&agendaOnly===compact&&!day)return
   const nextAnchor=day||anchor
   try{calendarWindow(nextAnchor,next)}catch{return}
   anchor=nextAnchor
   if(compact||day===localCalendarDate()||mode===next)day=''
   mode=next;agendaOnly=compact
   changeView(`[data-cal-mode="${b.dataset.calMode}"]`)
  })
  const page=dialog.querySelector<HTMLElement>('.cal-page')
  if(page){
   let touch:Touch|undefined
   page.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:undefined}
   page.ontouchcancel=()=>{touch=undefined}
   page.ontouchend=e=>{
    const start=touch,end=e.changedTouches[0];touch=undefined
    if(!start||!end||busy||!page.isConnected||start.identifier!==end.identifier)return
    const dx=end.clientX-start.clientX
    if(Math.abs(dx)>55&&Math.abs(dx)>2*Math.abs(end.clientY-start.clientY)){
     if(e.cancelable)e.preventDefault()
     page.querySelector<HTMLButtonElement>('[data-cal-step="'+(dx<0?1:-1)+'"]')?.click()
    }
   }
  }
  on('[data-cal-step]',b=>{
   const direction=Number(b.dataset.calStep),next=shiftCalendarPeriod(anchor,mode,direction)
   try{calendarWindow(next,mode)}catch{return}
   anchor=next;day='';void refresh({focusControl:`[data-cal-step="${direction}"]`})
  })
  on('[data-cal-day]',b=>{const date=b.dataset.calDay!;selectAgendaDay(day===date?'':date)})
  on('[data-cal-all]',()=>selectAgendaDay(''))
  const select=dialog.querySelector<HTMLSelectElement>('[data-cal-filter]');if(select){select.value=filter;select.onchange=()=>{filter=select.value as CalendarFilter;shown=100;paintAgenda()}}
  bindAgenda()
  const lead=dialog.querySelector<HTMLSelectElement>('[data-cal-alert]')
  if(lead&&['15','30','60'].includes(preferredLead))lead.value=preferredLead
  const arrival=dialog.querySelector<HTMLElement>('.practice-arrival')
  const practiceDate=calendar?.practices?.find(row=>row.id===selected?.id)
  const captainPanel=dialog.querySelector<HTMLElement>('.cal-captain-ready')
  if(captainPanel&&practiceDate)bindCaptainReadiness(captainPanel,practiceDate,client,owner,active,reload=>{
   if(practiceView?.isOpen())return
   practiceView=openCaptainPractices(client,owner,practiceDate.scope,active,'Back to calendar',undefined,practiceDate.id,reload)
  })
  if(arrival&&practiceDate)bindPracticeArrival(arrival,practiceDate,client,owner,active,(cardId,onClose)=>{practiceDrillView=openLevelUp(client,owner,active,'catalog',{cardId,identitySlug:'',onClose})})
  const showPractice=(reviewOut:boolean)=>{
   const p=calendar?.practices?.find(p=>p.id===selected?.id);if(!p||practiceView?.isOpen())return
   const context=focusFromEvent('team-practice:'+p.id)
   practiceView=openPlayerPractices(client,owner,p.scope,active,(restore,replyAttempted)=>{practiceView=null;if(!active()||!restore)return;changed=changed||replyAttempted;selected=null;panel='agenda';void refresh(context)},'','Back to calendar',p.id,reviewOut)
  }
  on('[data-cal-practice]',()=>showPractice(false))
  on('[data-review-out]',()=>showPractice(true))
  on('[data-season-choice]',async button=>{
   const future=selectedSeason(),choice=button.dataset.seasonChoice
   if(!future||busy||!selected||!isTeamMatchChoice(choice))return
   const context=focusFromEvent(selected.key)
   busy=true;notice='Saving availability…';render()
   let message='Availability saved.'
   try{
    await seasonRequest(client,owner,active,{...future.scope,id:future.roomId,manualFixture:true},{kind:'reply',id:future.revision,choice})
   }catch{message='Could not confirm availability. Check the latest team schedule.'}
   if(!active())return
   panel='agenda';selected=null;busy=false
   await refresh({...context,message})
  })
  on('[data-cal-team-chat]',()=>{
   const team=selectedSeason()??selectedTeamMatch()
   if(team&&openTeamChat){dispose();openTeamChat(team.scope)}
  })
  on('[data-cal-weekly]',()=>{
   rememberAgenda({kind:'weekly'})
   const now=new Date()
   const weekday=day&&day>=localCalendarDate(now)?new Date(day+'T12:00:00').getDay():now.getDay()
   const time=weekday===0||weekday===6?'09:00':'17:30'
   weeklyId='player-calendar-'+crypto.randomUUID()
   setDraft({id:weeklyId,title:'Available to play',date:nextWeeklyDate(weekday,time,now),time,location:'',kind:'availability',
    recurrenceRule:'FREQ=WEEKLY',availabilityStatus:'available',venueDirectoryId:'',venuePreferenceId:''})
  })
  on('[data-weekly-date]',button=>{
   if(!firstPartyBuild||!calendar||pending||!button.isConnected)return
   const {weeklyDate:date,weeklySeries:series,weeklyUndo:undo}=button.dataset
   const item=calendar.personal.find(p=>p.id===series)
   if(!item||!date||date<calendar.range.from||date>calendar.range.to)return
   const weekly={date,series:item.id,checked:Array.from(dialog.querySelectorAll<HTMLInputElement>('[data-cal-slot]:checked'),b=>b.dataset.calSlot!)}
   if(!canSkipStart(item,date)){
    void refresh({weekly,message:'This start has passed. Choose another date.'},false);return
   }
   const skip=calendar.personal.find(p=>(!undo||p.id===undo)&&isWeeklySkip(p)&&p.date===date&&p.time===item.time)
   if(undo!==skip?.id)return
   pendingSkip=weekly
   button.textContent=skip?'Restoring…':'Skipping…'
   void perform(skip?{action:'delete',id:skip.id,expectedUpdatedAt:skip.updatedAt}:
    {action:'create',item:weeklySkip(date,item.time),expectedUpdatedAt:''})
  })
  on('[data-weekly-edit]',button=>{
   const item=calendar?.personal.find(p=>p.id===button.dataset.weeklyEdit&&p.kind==='availability')
   if(!item)return
   rememberAgenda({kind:'weekly'})
   weeklyId=''
   openEvent(personalCalendarOccurrence(item))
  })
  on('[data-cal-suggest],[data-cal-available]',b=>{
   rememberAgenda({kind:'new'})
   const available=b.hasAttribute('data-cal-available')
   setDraft({id:'player-calendar-'+crypto.randomUUID(),title:available?'Available to play':'',date:b.dataset.calSuggest||day||localCalendarDate(),time:'',location:'',kind:available?'availability':'practice',recurrenceRule:'',availabilityStatus:available?'available':'',venueDirectoryId:'',venuePreferenceId:''})
  })
  const planStatus=(message:string)=>{
   const el=dialog.querySelector('[data-plan-status]')
   if(active()&&el)el.textContent=message
  }
  on('[data-cal-weather]',async()=>{
   try{await Browser.open({url:'https://www.weather.gov/'})}
   catch{planStatus('Couldn’t open the forecast. Try weather.gov in your browser.')}
  })
  const slots=()=>Array.from(dialog.querySelectorAll<HTMLInputElement>('[data-cal-slot]:checked'),el=>el.value)
  const sendSlots=dialog.querySelector<HTMLButtonElement>('[data-cal-send-slots]')
  if(sendSlots)dialog.querySelectorAll<HTMLInputElement>('[data-cal-slot]').forEach(el=>el.onchange=()=>{sendSlots.disabled=!slots().length})
  on('[data-cal-send-slots]',async b=>{
   const selected=slots()
   if(!selected.length)return
   b.disabled=true
   try{await shareInvitation('availability',{title:'Tennis availability',text:['I can play:',...selected].join('\n')})}
   catch{planStatus('Availability wasn’t shared. Try again.')}
   finally{if(b.isConnected)b.disabled=!slots().length}
  })
  on('[data-cal-team-match],[data-cal-lineup]',button=>{
   const team=selectedTeamMatch()
   if(!team||teamMatchView?.isOpen())return
   const room={...team.scope,id:team.roomId,manualFixture:true}
   const finish=(updated:boolean)=>{
    teamMatchView=null
    if(!active())return
    if(updated){
     const context=focusFromEvent('team-match:'+team.roomId)
     panel='agenda';selected=null;void refresh(context)
    }else if(button.isConnected)button.focus({preventScroll:true})
   }
   teamMatchView=openTeamNextMatch(client,owner,room,active,(updated,_message,_kind,day)=>{
    if(!active())return
    if(!day){finish(updated);return}
    teamMatchView=openTeamCourtCheckIn(client,owner,room,active,()=>finish(true),undefined,day,
     openScorecard?{openScorecard:seed=>{dispose();if(current())openScorecard(seed)}}:undefined)
   },()=>false,{daySource:pending||hasReplyChanges()?undefined:'Calendar',calendarSchedule:{revision:team.revision,nextMatch:team.match},focusSection:button.hasAttribute('data-cal-lineup')?'publication':'availability'})
  })
  on('[data-cal-agenda]',()=>{if(linkedPractice&&panel==='delete')back();else returnFromDetails()})
  on('[data-cal-my-event]',button=>{
   const entry=calendarTournamentEntry(selectedMatch())
   if(!entry||tournamentShortcut||competitionView?.isOpen())return
   competitionView=openTournamentEntry(client,owner,active,entry.parent,entry.division,()=>{competitionView=null},undefined,button,{
    allowCalendar:false,backLabel:'Back to calendar',existingEntry:true,
   })
  })
  on('[data-cal-competition]',button=>{
   const match=selectedMatch(),target=match?.publishedView
   if(!match||!target||competitionView?.isOpen())return
   const prefix=`${match.kind}:${match.competitionId}:`
   const matchId=match.eventType==='match'&&match.id.startsWith(prefix)?match.id.slice(prefix.length):undefined
   competitionView=match.kind==='league'
    ?openCompetitions(client,owner,active,'discover',undefined,undefined,button,target.id,{matchId})
    :openTournaments(client,owner,active,()=>{competitionView=null},undefined,button,'Back to calendar',target.id,{divisionId:target.divisionId,matchId})
  })
  on('[data-cal-scorecard]',()=>{
   const seed=hittingPlanScorecardSeed(selected)??calendarScorecardSeed(selectedMatch())
   if(!seed||!openScorecard)return
   if(pending||hasReplyChanges()){notice='Save or clear your availability reply before opening the scorecard.';status();return}
   dispose()
   if(current())openScorecard(seed)
  })
  on('[data-cal-coach-assignment]',button=>{
   if(!active()||busy||!selected||!openCoachAssignment||coachAssignmentView?.isOpen())return
   const assignmentId=calendarCoachAssignmentId(selected),event=selected
   if(!assignmentId)return
   coachAssignmentView=openCoachAssignment(assignmentId,button,()=>active()&&button.isConnected,()=>{
    coachAssignmentView=null
    if(!active())return
    initialEvent=event
    void refresh().then(()=>{
     if(active())dialog.querySelector<HTMLButtonElement>('[data-cal-coach-assignment]')?.focus({preventScroll:true})
    })
   })
  })
  on('[data-cal-court-directions]',button=>{
   const court=selected?.groupPractice?practiceClub(selected.location):selected?.chatHit?listedHittingClub(selected.chatHit.clubId):selected&&hittingPlanCourt(selected)
   if(court&&!courtDirections?.isOpen())courtDirections=openCourtDirections(court,button,active)
  })
  on('[data-cal-practice-directions]',button=>{
   const item=panel==='editor'||panel==='review'?draft:panel==='respond'?selected:null
   const court=item?.practiceFocus&&practiceCourtFromLocation(item.location)?.club
   if(court&&!courtDirections?.isOpen())courtDirections=openCourtDirections(court,button,active)
  })
  on('[data-cal-game-plan]',button=>{
   const hit=selected?.chatHit
   if(!busy&&hit?.status==='accepted'&&!practiceDrillView?.isOpen()){
    practiceDrillView=openHitGamePlan(client,owner,hit,button,()=>active()&&selected?.chatHit?.id===hit.id)
   }
  })
  on('[data-cal-move-hit]',button=>{
   const event=selected,alert=event&&timingAlert(event)
   if(!event||!alert||pending||hitConversation?.isOpen())return
   const hit=event.chatHit??alert.other.chatHit
   if(!hit||hit.status!=='accepted')return
   const movePicks=moveOptions(event,hit)
   const reschedule={
    originalStart:hit.startsAt,clubId:hit.clubId,reviewOnly:pendingHitChanges.has(hit.id),
    picks:movePicks,pick:movePicks.find(p=>p.start.toISOString()===button.dataset.calMoveHit),
    replyKey:event.key,
    onPending:(waiting:boolean)=>{if(waiting)pendingHitChanges.add(hit.id);else pendingHitChanges.delete(hit.id)},
   }
   hitConversation=openPlayerChats(client,owner,active,()=>{
    hitConversation=undefined
    if(!active())return
    if(hasReplyChanges()){
     render()
     dialog.querySelector<HTMLElement>('[data-cal-reply]')?.focus()
     return
    }
    selected=null;panel='agenda'
    if(event.source!=='competition')initialEvent=event
    void refresh({reviewReply:event.source==='competition'?event:undefined,focusControl:'[data-cal-refresh]'},false)
   },{room:hit.room,hit:hit.id,reschedule,closeToSource:true})
  })
  on('[data-cal-hit-chat],[data-cal-group-practice]',()=>{
   const chat=selected?.groupPractice??selected?.chatHit
   if(!selected||!chat||hitConversation?.isOpen())return
   const context=focusFromEvent(selected.key)
   hitConversation=openPlayerChats(client,owner,active,()=>{
    hitConversation=undefined
    if(active())void refresh(context)
   },{room:chat.room,practice:selected.groupPractice?.id,closeToSource:true})
  })
  on('[data-cal-hit-share-review]',()=>{
   if(!hitMessage())return
   panel='hit-share';manualHitCopy=false;notice='';render()
   dialog.querySelector<HTMLElement>('.cal-body h2')?.focus()
  })
  on('[data-cal-hit-back]',returnToHit)
  on('[data-cal-hit-cancel-review]',()=>{
   if(!selectedPersonal()?.hittingPlan)return
   panel='delete';manualHitCopy=false;notice='';render()
   dialog.querySelector<HTMLElement>('.cal-body h2')?.focus()
  })
  on('[data-cal-keep-hit]',keepHit)
  on('[data-cal-remove-hit]',()=>{
   const plan=selectedPersonal()
   if(plan?.hittingPlan)void perform({action:'delete',id:plan.id,expectedUpdatedAt:plan.updatedAt})
  })
  on('[data-cal-hit-send],[data-cal-hit-copy]',async button=>{
   const message=hitMessage()
   if(!message)return
   const copy=button.hasAttribute('data-cal-hit-copy')
   const canceling=panel==='delete'
   busy=true;manualHitCopy=false;notice='';render()
   try{
    if(copy)await Clipboard.write({string:message.text})
    else if(canceling)await Share.share({title:'Tennis cancellation',text:message.text,dialogTitle:'Share cancellation'})
    else await shareInvitation('play',{title:'Tennis hitting plan',text:message.text,dialogTitle:'Share hitting plan'})
    notice=copy?(canceling?'Cancellation copied.':'Plan copied.'):'Share sheet closed.'
   }catch(error){
    manualHitCopy=copy
    if(copy)notice=canceling?'Select and copy the cancellation below.':'Select and copy the plan message below.'
    else if(!(error instanceof Error&&(error.name==='AbortError'||error.message==='Share canceled')))notice='Couldn’t open sharing. You can copy the message instead.'
   }finally{
    busy=false
    if(active()){
     render()
     const messageBox=dialog.querySelector<HTMLTextAreaElement>('[data-cal-hit-message]')
     if(messageBox){messageBox.focus();messageBox.select()}
     else dialog.querySelector<HTMLElement>(copy?'[data-cal-hit-copy]':'[data-cal-hit-send]')?.focus({preventScroll:true})
    }
   }
  })
  on('[data-cal-edit-hit],[data-cal-edit-personal]',()=>{
   const plan=selectedPersonal()
   if(plan)setDraft(personalDraft(plan),plan.updatedAt)
  })
  on('[data-cal-start-practice]',button=>{if(selected?.practiceFocus)openPracticeDrill(button,selected)})
  on('[data-cal-completion]',button=>{if(selected?.practiceFocus)showCompletion(button,selected)})
  on('[data-cal-confirm-hit]',()=>{
   const plan=selectedPersonal()
   if(!plan?.hittingPlan||hittingPlanConfirmed(plan))return
   const item={...personalDraft(plan),hittingPlan:{clubId:plan.hittingPlan.clubId,confirmedFor:`${plan.date}T${plan.time}`}}
   void perform({action:'update',item,expectedUpdatedAt:plan.updatedAt})
  })
  const form=dialog.querySelector<HTMLFormElement>('form')
  if(form&&draft){
   const titleField=form.querySelector<HTMLInputElement>('[name="title"]')!
   const address=form.querySelector<HTMLElement>('#cal-hit-address')
   const editable=()=>active()&&!busy&&!pending&&panel==='editor'&&form.isConnected
   const sync=()=>{
    if(!editable())return
    const current=draft!,data=new FormData(form)
    const date=String(data.get('date')||''),time=String(data.get('time')||'')
    const kind=String(data.get('kind')??current.kind) as CalendarDraft['kind']
    const recurrenceRule=String(data.get('recurrenceRule')??current.recurrenceRule) as CalendarDraft['recurrenceRule']
    const availabilityStatus=kind==='availability'?String(data.get('availabilityStatus')||'available') as CalendarDraft['availabilityStatus']:''
    const clubId=data.get('club'),club=clubId?stLouisHittingClubs.find(club=>club.id===clubId):undefined
    const previousPracticeClub=practiceClubSelection??practiceCourtFromLocation(current.location)?.club.id??''
    const practiceClub=current.practiceFocus?listedHittingClub(String(data.get('practiceClub')||'')):undefined
    const courtLabel=previousPracticeClub===practiceClub?.id?String(data.get('practiceCourt')||''):''
    const location=club?hittingPlanLocation(club):practiceClub?practiceCourtLocation(practiceClub,courtLabel):String(data.get('location')??current.location)
    if(current.practiceFocus)practiceClubSelection=practiceClub?.id??''
    let hittingPlan=current.hittingPlan
    if(club){
     const previous=hittingPlanCourt(current)
     if(previous&&previous.id!==club.id&&titleField.value===hittingPlanTitle(previous))titleField.value=hittingPlanTitle(club)
     const saved=draftStart?.id===current.id?draftStart:current
     hittingPlan=saved.hittingPlan?.clubId===club.id&&saved.date===date&&saved.time===time
      ?saved.hittingPlan:{clubId:club.id}
     if(address&&address.textContent!==club.destination)address.textContent=club.destination
    }
    draft={...current,title:titleField.value,date,time,location,kind,recurrenceRule,availabilityStatus,
     ...(current.practiceFocus&&practice?.editPracticeTarget?{practiceFocus:{...current.practiceFocus,target:String(data.get('practiceTarget')??current.practiceFocus.target)}}:{}),
     ...(hittingPlan?{hittingPlan}:{}),...(location!==current.location?{venueDirectoryId:'',venuePreferenceId:''}:{})}
    const availability=form.querySelector<HTMLElement>('[data-cal-availability]')
    if(availability)availability.hidden=kind!=='availability'
   }
   if(practice?.practiceChoices)bindPracticeChoices(form,practice.practiceChoices,editable,sync)
   if(draft.id===weeklyId)bindWeeklyTime(form,editable)
   form.oninput=e=>{
    if(!(e.target instanceof HTMLSelectElement&&e.target.name==='practiceClub'))sync()
    if(practice?.editPracticeTarget&&draft?.practiceFocus&&notice===practiceTargetError&&(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)&&e.target.name==='practiceTarget'){
     try{readScorecardPractice(draft.practiceFocus);notice='';status();e.target.closest('label')?.scrollIntoView({block:'nearest'})}catch{/* Keep the error until this target is valid. */}
    }
   }
   form.onchange=e=>{
    if(!editable())return
    const choosingClub=e.target instanceof HTMLSelectElement&&e.target.name==='practiceClub'
    const scroll=dialog.querySelector('.cal-body')?.scrollTop??0
    sync()
    if(choosingClub){render();const body=dialog.querySelector('.cal-body');if(body)body.scrollTop=scroll;dialog.querySelector<HTMLSelectElement>('[name="practiceClub"]')?.focus({preventScroll:true})}
   }
   form.onsubmit=e=>{
    e.preventDefault();if(!editable())return;sync()
    if(draft?.id===weeklyId){
     const target=draft
     const slot=new Date(target.date+'T'+target.time)
     if(!target.time||slot.toTimeString().slice(0,5)!==target.time){
      notice='Choose a valid local start time.';status();return
     }
     if(calendar?.personal.some(p=>p.kind==='availability'&&p.availabilityStatus==='available'&&
       p.recurrenceRule==='FREQ=WEEKLY'&&p.time.slice(0,5)===target.time&&new Date(p.date+'T12:00:00').getDay()===slot.getDay())){
      notice='You already saved this weekly time.';status();return
     }
    }
    if(practice?.editPracticeTarget&&draft?.practiceFocus){
     try{readScorecardPractice(draft.practiceFocus)}
     catch{notice=practiceTargetError;status();const target=form.querySelector<HTMLInputElement|HTMLTextAreaElement>('[name="practiceTarget"]');target?.closest('label')?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true});return}
    }
    try{draft=calendarDraft(draft);panel='review';notice='';render();focus()}
    catch(error){notice=error instanceof Error?error.message:'Review this event.';status()}
   }
  }
  on('[data-cal-edit]',()=>{panel='editor';render();if(schedulingRep||linkedPractice||draft?.hittingPlan||draft?.id===weeklyId)focus()});on('[data-cal-delete-review]',()=>{panel='delete';render();focus()})
  on('[data-cal-save]',()=>{if(draft)void perform({action:baseline?'update':'create',item:draft,expectedUpdatedAt:baseline})})
  on('[data-cal-delete]',()=>{if(selected)void perform({action:'delete',id:selected.id,expectedUpdatedAt:baseline})})
  const replySelect=dialog.querySelector<HTMLSelectElement>('[data-cal-reply]')
  const confirmReply=dialog.querySelector<HTMLButtonElement>('[data-cal-respond]')
  const match=selectedMatch()
  if(replySelect&&confirmReply&&match)replySelect.onchange=()=>{
   if(!active()||busy||pending||!replySelect.isConnected)return
   const choice=replySelect.value
   reply=choice==='available'||choice==='unavailable'?choice:''
   confirmReply.disabled=!canConfirmReply(match)
  }
  on('[data-cal-respond]',button=>{
   if(panel!=='respond'||!button.isConnected||!match||!reply||!canConfirmReply(match))return
   const {id,title,date,time,location,responseUpdatedAt}=match
   void perform({action:'respond',eventId:id,response:reply,snapshot:{title,date,time,location},expectedResponseUpdatedAt:responseUpdatedAt||'',requestId:crypto.randomUUID()})
  })
  on('[data-cal-export-review]',()=>{rememberAgenda({kind:'export'});panel='export';notice='';render();focus()})
  on('[data-cal-venue]',async button=>{
   const url=venueHref()
   if(!url||button.disabled)return
   const message=dialog.querySelector<HTMLElement>('.cal-venue-status')!
   const future=selectedSeason()
   const team=future??selectedTeamMatch()
   const matchButton=team&&dialog.querySelector<HTMLButtonElement>('[data-cal-team-match]')
   const stillOpen=()=>active()&&button.isConnected
   let checkingVenue=Boolean(team)
   button.disabled=true
   if(matchButton)matchButton.disabled=true
   try{
    if(team){
     message.textContent='Checking the latest venue…'
     const room={...team.scope,id:team.roomId,manualFixture:true}
     const latest=future?{revision:future.revision,nextMatch:(await seasonRequest(client,owner,stillOpen,room,{kind:'list'})).find(m=>m.id===future.revision)?.match}
      :await teamNextMatchRequest(client,owner,stillOpen,room)
     if(!stillOpen())return
     if(latest.revision!==team.revision||latest.nextMatch?.facility!==team.match.facility){
      const context=focusFromEvent(future?'season-match:'+future.revision:'team-match:'+team.roomId)
      panel='agenda';selected=null
      await refresh({...context,message:'The team schedule changed. Open the match to check the latest venue.'})
      return
     }
    }
    checkingVenue=false
    message.textContent=''
    await Browser.open({url})
   }catch{
    if(stillOpen())message.textContent=checkingVenue?'Couldn’t check the latest venue. Try again.':'Couldn’t open Apple Maps. Try again.'
   }finally{
    if(stillOpen()){
     button.disabled=false
     if(matchButton)matchButton.disabled=false
    }
   }
  })
  on('[data-cal-match-export-review]',()=>{
   if(!exportableMatch())return
   matchExportZone='';panel='match-export';notice='';render()
   dialog.querySelector<HTMLElement>('.cal-body h2')?.focus()
  })
  on('[data-cal-match-back]',()=>returnToMatch())
  const zoneSelect=dialog.querySelector<HTMLSelectElement>('[data-cal-zone]')
  const exportButton=dialog.querySelector<HTMLButtonElement>('[data-cal-export]')
  if(zoneSelect&&exportButton){
   zoneSelect.value=exportZone()
   zoneSelect.onchange=()=>{
    if(panel==='match-export')matchExportZone=zoneSelect.value
    else zone=zoneSelect.value
    exportButton.disabled=!exportZone()||!exportEvents().length
   }
  }
  on('[data-cal-export]',()=>{
   const events=exportEvents(),timeZone=exportZone()
   if(!events.length||!timeZone)return
   const single=panel==='match-export'
   const minutes=dialog.querySelector<HTMLSelectElement>('[data-cal-alert]')?.value||''
   const filename=single?(exportableHit()?'TenAceIQ-hit.ics':'TenAceIQ-match.ics'):`TenAceIQ-${range().from}-${range().to}.ics`
   busy=true;notice='Preparing calendar file…';render()
   void (async()=>{
    try{
     const ics=single?calendarMatchExport(events[0],timeZone):calendarExport(events,timeZone)
     if(!ics){notice='This match time is invalid in that time zone. Check the venue time zone and match details.';return}
     const blob=new Blob([withCalendarAlerts(ics,minutes)],{type:'text/calendar'})
     await exportCoachFile(owner,active,blob,filename)
     if(active()&&events.some(e=>e.time)){
      preferredLead=minutes
      try{if(minutes)localStorage.setItem(alertKey,minutes);else localStorage.removeItem(alertKey)}catch{/* Current session only. */}
     }
     if(active())notice='Calendar file prepared. Add it to your preferred calendar to finish.'
    }catch{if(active())notice='Calendar export wasn’t completed. You can try sharing again.'}
    finally{if(active()){busy=false;render()}}
   })()
  })
 }
 // Keep search, scroll position and keyboard focus intact during clock updates.
 const tickAgenda=()=>{
  if(document.hidden||!active()||panel!=='agenda'||busy||!calendar)return
  const card=dialog.querySelector<HTMLElement>('[data-cal-highlight]')
  if(!card||card.contains(document.activeElement))return
  const updated=document.createElement('div')
  updated.innerHTML=agendaHighlight(visible())
  if(updated.innerHTML!==card.innerHTML)card.replaceChildren(...Array.from(updated.childNodes))
 }
 const agendaClock=window.setInterval(tickAgenda,30000)
 let hiddenAt:number|undefined
 const resumeCalendar=()=>{
  if(document.hidden){hiddenAt=Date.now();reuseDatesUntil=0;return}
  const stale=hiddenAt!==undefined&&Date.now()-hiddenAt>=60000
  hiddenAt=undefined
  if(!stale||!active()||busy||!calendar?.groupPractices?.length||dirty()||hitConversation?.isOpen()||
    courtDirections?.isOpen()||practiceDrillView?.isOpen()||dialog.querySelector('.cal-planner[open],input:focus,select:focus')||
    Array.from(document.querySelectorAll('dialog[open]')).at(-1)!==dialog){tickAgenda();return}
  if(panel==='respond'&&selected?.groupPractice){
   // Keep only the lookup target until we have confirmed the court is current.
   initialEvent=selected
   selected=null
   panel='agenda'
  }else if(panel!=='agenda')return
  // workspaceCalendar already rechecks access on every visibility change.
  void refresh({},false)
 }
 document.addEventListener('visibilitychange',resumeCalendar)
 window.addEventListener(CALENDAR_WEEKLY_REP_CHANGED,updatePracticeStatus)
 dialog.addEventListener('cancel',e=>{e.preventDefault();back()});document.body.append(dialog);dialog.showModal()
 if(practice)setDraft(undefined,'',practice.practiceTitle)
 else if(linkedPractice)void readLinkedPractice()
 else void refresh()
 return {dispose,isOpen:()=>!disposed&&dialog.open,back,hasDraft:dirty}
}
