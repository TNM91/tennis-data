import {openSchoolWorkspace} from './school-workspace'
import {ageScreen,privateHome,readFamily,openFamily,showPrivateCoachNotice} from './family-access'
import {familyAlertCount,forgetWorkspaces,loadWorkspaces,refreshWorkspaces,watchWorkspaces,workspaceState} from './workspaces'
import {switchHeader,workspaceMenu} from './workspace-menu'
import type {AgeChoice,FamilyState} from '../../lib/family-contract'
import {mountDailyFocus,readTakeaway,todayTraining} from './daily-focus'
import {openCalendar,type CalendarStart} from './calendar-view'
import {bindDrillSchedule} from './drill-schedule'
import {openCoachLessons} from './coach-lesson-view'
import {openUpdates} from './updates-view'
import {openCaptainPlanReview} from './captain-plan-review'
import {openLeagueScores} from './league-score-view'
import {openLeagueEntry} from './league-entry-view'
import {createUpdatesCounter} from './updates-counter'
import {createChatUnreadCounter,paintChatsBadge,combinedChatUnread} from './chat-unread'
import {createChatReceiptRefresh} from './chat-receipt-refresh'
import {publishCoachMessageCounts} from './coach-message-catchup'
import {createAppLinkHandoff,appLinkTitle,invitePurpose,readAppLink,type AppLink} from './app-links'
import {openSharedMatch} from './shared-match-view'
import {openScheduleAcknowledgement} from './schedule-acknowledgement-view'
import {openTeamInvite} from './team-invite-view'
import {openPlayerChats,refreshOpenPlayerChatHit} from './player-chats-view'
import {playerSetupHtml} from './player-setup'
import {openCoachResources} from './coach-resources-view'
import {openCoachMessages} from './coach-messages-view'
import {openCoachVideo} from './coach-video-view'
import {openCompetitions} from './competitions-view'
import {openTournaments} from './tournaments-view'
import {openTournamentEntry} from './tournament-entry-view'
import {openMyTournamentEntries} from './my-tournament-entries'
import {openCoachWorkspace} from './coach-workspace-view'
import {openCoachConnection} from './coach-connection-view'
import {openNativeTactics} from './coach-tactics-view'
import {navigationHtml,currentTab,appHubContent,homeShortcutsHtml,bindAppDestinations,type AppScreen,type AppHub,type AppDestination} from './app-navigation'
import {mountCompeteTeams,type CompeteTeamDestination} from './compete-teams'
import {bindCompeteFinder} from './compete-finder'
import './chats-discovery.css'
import './tab-discovery.css'
import './lab-and-tools.css'
import {storePurchases} from './store-memberships'
import {showEmailAuth} from './email-auth'
import {openAccountSettings} from './account-settings'
import {openingPreferences,resolveOpeningScreen,type OpeningTab} from './opening-screen'
import {createNativeSignOut} from './native-sign-out'
import {mountBiometricSignIn} from './biometric-sign-in'
import {showGuestExplore} from './guest-explore'
import {welcomeHtml,signInHtml} from './welcome-view'
import {loadTeamRoom,type TeamChatDestination} from './team-room-data'
import {openCoverReply} from './practice-cover'
import {openCaptainPractices} from './captain-practices-view'
import {openPlayerPractices} from './player-practices-view'
import {nativeActionIcon} from './native-action-icons'
import {focusLabDestination,focusSection} from './section-focus'
import websiteUi from '../generated/website-ui.json'
import {mountLabRecentForm} from './lab-recent-form'
import {firstWeek} from './first-week'
import {mountFirstWeek} from './first-week-view'
import {mountSetupTrophyCase} from './setup-trophy-case'
import {mountStarterTiq} from './starter-tiq-view'
import {openTiqAccountHistory} from './tiq-account-view'
import {openGrowthPlan} from './tiq-growth-view'
import {pressurePrefix,type DevelopmentWeek} from './tiq-development'
import {mountGrowthHome} from './tiq-growth-home'
import {openCoachAssessments} from './coach-assessments-view'
import {openPlayerProgress} from './player-progress-view'
import {mountPersonalMatchLog,type PersonalMatchFormSession} from './personal-match-view'
import type {CalendarScorecardSeed} from './personal-match-data'
import {labLevelPathHtml} from './lab-level-path'
import {loadOlderResults} from './recent-results-history'
import {mountLabRatingTrends} from './lab-rating-trends'
import {firstPartyBuild} from './build-scope'
import {openLeagueOffice} from './league-office-view'
import {openLeagueDraft} from './league-draft-view'
import {openTournamentDraft} from './tournament-draft'
import {createCalendarHighlights} from './lab-calendar'
import {CALENDAR_WEEKLY_REP_CHANGED,type CalendarWeeklyRepChange} from './calendar-weekly-reps'
import {localCalendarDate,personalCalendarOccurrence,type CalendarPractice,type CalendarOccurrence} from './calendar-data'
import {scheduledPracticeContext} from './scheduled-practice-context'
import {openCourtInvite} from './explore-court-invite'
import {createCoachNextAssignment} from './coach-next-assignment'
import {createCoachActivityHandoff} from './coach-activity-handoff'
import type {LabGoal} from '../../lib/my-lab-goal-sync'
import {openLabGoals,goalReadinessHtml} from './lab-goals-view'
import {accountGoalScope} from './lab-goals-data'
import {loadTrainingHistory,type TrainingSession} from './level-up-data'
import {labTrainingOverview} from './lab-training-overview'
import {showExplore as showPlayerDetail} from './explore'
import {openLevelUp,type MatchFormRow} from './level-up-view'
import {createTeamNavigationGuard} from './navigation-warning'
import {showStudioShortcut,preferCoachLane} from './coach-shortcut'
import {labQuickActions,labIdentityHtml,labActionsHtml,labFirstScorecardHtml,labScoreboardHtml,labTrainingActionsHtml,showLabWarmupReceipt} from './lab-home'
import {createNativePush} from './native-push'
import {recapReminders,mountRecapReminder} from './recap-reminder'
import {attachGuardianPhone} from './guardian-phone'
import {createCoachAlerts} from './coach-alerts'
import {createCoachAlertHandoff} from './coach-alert-handoff'
import { showTeamRoom,type TeamResultsReturn } from './team-room-view'
import { openTeamNextMatch } from './team-next-match-view'
import { openTeamCourtCheckIn } from './team-court-check-in-view'
import {createTeamScoreDraftSession,type TeamScoreDraftSession} from './team-score-drafts'
import { showComparison } from './comparison-view'
import { showFollowing } from './follows-view'
import { showPlayerRatings } from './player-ratings-view'
import { createClient, type Session } from '@supabase/supabase-js'
import { Capacitor,CapacitorHttp } from '@capacitor/core'
import { App } from '@capacitor/app'
import { supabaseUrl, supabaseKey } from '../../lib/supabase-public-config'
import { getNativeAuthStorage } from '../../lib/native-auth-storage'
import { loadRecentResults, type RecentMatchRow } from './recent-results'
import { showRecentResults } from './results-view'
import { connectPlayer, findPlayers, showPlayerConnection, type PlayerLink } from './player-connection'
import { createMatchDetails, html as escape } from './match-details'
import {showExplore,type ExploreSearchState,type ExploreVisit} from './explore-directory'
import type {ExploreLayout} from './explore-nearby'
import { accountLinksHtml, bindAccountLinks, showPasswordRecovery } from './account-actions'

const client = createClient(supabaseUrl, supabaseKey, { auth: {
  storage: getNativeAuthStorage(), persistSession: true, autoRefreshToken: true,
  detectSessionInUrl: false,
} })
const app = document.querySelector<HTMLElement>('#app')!
const navigation = document.createElement('nav')
navigation.className = 'app-navigation'
navigation.setAttribute('aria-label','Main navigation')
navigation.hidden = true
navigation.innerHTML = navigationHtml()
app.after(navigation)
const accountEntry=document.createElement('button')
accountEntry.type='button';accountEntry.className='secondary native-account-entry';accountEntry.hidden=true;accountEntry.textContent='Account';accountEntry.setAttribute('aria-label','Account settings')
const updatesEntry=document.createElement('button')
updatesEntry.type='button';updatesEntry.className='secondary native-updates-entry';updatesEntry.setAttribute('aria-label','Updates');updatesEntry.innerHTML='<span aria-hidden="true">'+websiteUi.icons.alerts+'</span><span class="updates-header-badge" aria-hidden="true" hidden></span>'
accountEntry.innerHTML='<span aria-hidden="true">'+nativeActionIcon('settings')+'</span>'
const calendarEntry=document.createElement('button')
calendarEntry.type='button'
calendarEntry.className='secondary native-calendar-entry'
calendarEntry.setAttribute('aria-label','Open calendar')
calendarEntry.setAttribute('aria-haspopup','dialog')
calendarEntry.innerHTML='<span aria-hidden="true"><svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="20" height="18" rx="4"/><path d="M8 3v4m10-4v4M3 10h20"/></svg><b></b></span>'
function updateCalendarDate(){
 calendarEntry.querySelector('b')!.textContent=String(new Date().getDate())
}
function scheduleDateChange(){
 updateCalendarDate()
 const tomorrow=new Date()
 tomorrow.setHours(24,0,0,0)
 window.setTimeout(scheduleDateChange,Math.max(1000,tomorrow.getTime()-Date.now()))
}
scheduleDateChange()
document.addEventListener('visibilitychange',updateCalendarDate)
window.addEventListener('focus',updateCalendarDate)
calendarEntry.onclick=()=>launchCalendar(calendarEntry)
const headerActions=document.createElement('div');headerActions.className='native-header-actions';headerActions.hidden=true;headerActions.append(calendarEntry,updatesEntry,accountEntry)
document.querySelector('.app-header')!.append(headerActions)
updatesEntry.onclick=()=>launchUpdates(updatesEntry)
accountEntry.onclick=()=>launchAccount(accountEntry)
function launchAccount(trigger:HTMLButtonElement){
 if(!session||!trigger.isConnected||accountSettings?.isOpen()||competitions?.isOpen()||tournaments?.isOpen()||connection?.isSaving())return
 const owner=session.user.id,visit=revision
 const scoreDrafts=teamScoreDrafts
 accountSettings=openAccountSettings(client,owner,()=>visit===revision&&owner===session?.user.id,()=>signOut(owner),trigger,
  firstPartyBuild?()=>{accountSettings?.dispose();accountSettings=null;guardNavigation(()=>{void lab('trophies')})}:undefined,
  scoreDrafts?.owner===owner?()=>scoreDrafts.clear():undefined,
  nativePush.supportsCoachAlerts()?host=>nativePush.mount(host):undefined)
}
let labRatingTrends:ReturnType<typeof mountLabRatingTrends>|null=null
let dataImports:ReturnType<typeof import('./data-imports-view').openDataImports>|null=null
let competitions:ReturnType<typeof openCompetitions>|null=null
let tournaments:ReturnType<typeof openTournaments>|null=null
let coachWorkspace:ReturnType<typeof openCoachWorkspace>|ReturnType<typeof openCoachConnection>|ReturnType<typeof openNativeTactics>|ReturnType<typeof openCoachLessons>|ReturnType<typeof openCoachResources>|ReturnType<typeof openCoachMessages>|ReturnType<typeof openCoachVideo>|ReturnType<typeof openCoachAssessments>|ReturnType<typeof openPlayerProgress>|null=null
let hub:AppHub|null=null
let leagueOffice:ReturnType<typeof openLeagueOffice>|ReturnType<typeof openLeagueDraft>|null=null
let goals:ReturnType<typeof openLabGoals>|null=null
let training:ReturnType<typeof openLevelUp>|null=null
let teamRoom:ReturnType<typeof showTeamRoom>|null=null
let comparison:ReturnType<typeof showComparison>|null=null
let following:ReturnType<typeof showFollowing>|null=null
let explore: ReturnType<typeof showExplore> | ReturnType<typeof showPlayerDetail> | null = null
let emailAuth:ReturnType<typeof showEmailAuth>|null=null
let accountSettings:ReturnType<typeof openAccountSettings>|null=null
let guest:ReturnType<typeof showGuestExplore>|null=null
let storageUnavailable=false
let session: Session | null = null
let personalMatchForm:PersonalMatchFormSession={}
let personalMatchLog:ReturnType<typeof mountPersonalMatchLog>|undefined
let tiqAssessment:ReturnType<typeof mountStarterTiq>|undefined
let teamScoreDrafts:TeamScoreDraftSession|undefined
let linkedLabOwner:string|undefined
let exploreSearch:ExploreSearchState|undefined
let exploreLayout:ExploreLayout={}
let guestExploreResume:{visit:ExploreVisit;owner?:string}|undefined
const calendarHighlights=createCalendarHighlights(client,()=>session?.user.id)
window.addEventListener(CALENDAR_WEEKLY_REP_CHANGED,event=>{
 const change=(event as CustomEvent<CalendarWeeklyRepChange>).detail
 if(change&&change.owner===session?.user.id)calendarHighlights.refreshPractice(change.calendarChanged)
})
const coachNextAssignment=createCoachNextAssignment(client,()=>session?.user.id)
let revision = 0
// Reuse only the currently mounted Lab. A new visit or account invalidates it.
let mountedLab:{version:number;owner:string;opened:number;away:boolean}|undefined
let recentTraining:{owner:string;loaded:number;summary:ReturnType<typeof todayTraining>}|undefined
let refreshLabTraining:((change?:'goal')=>void)|undefined
let closeFirstWeek:(()=>void)|undefined
window.addEventListener('tenaceiq-weekly-goal-changed',()=>refreshLabTraining?.('goal'))
window.addEventListener('tenaceiq-training-saved',()=>{
 if(session)firstWeek.reach(session.user.id,'player','practice')
 recentTraining=undefined
 refreshLabTraining?.()
})
let labTeamReturnVersion:number|undefined
// Passive refreshes must keep inline scorecard work mounted; account changes still clear it.
const hasOpenLabEdit=()=>labTeamReturnVersion===revision||Boolean(app.querySelector('.starter-tiq-form, [data-personal-editor] > *'))
let profileOpen=false
let connection: ReturnType<typeof showPlayerConnection> | null = null
let details: ReturnType<typeof createMatchDetails> | null = null
let recovery: ReturnType<typeof showPasswordRecovery> | null = null
let biometricLogin:ReturnType<typeof mountBiometricSignIn>|null=null
let sharedMatch:ReturnType<typeof openSharedMatch>|null=null
let sharedSchedule:ReturnType<typeof openScheduleAcknowledgement>|null=null
let teamInvite:ReturnType<typeof openTeamInvite>|null=null
let playerChats:ReturnType<typeof openPlayerChats>|null=null
let labTeamMatch:ReturnType<typeof openTeamNextMatch>|ReturnType<typeof openTeamCourtCheckIn>|null=null
let updates:ReturnType<typeof openUpdates>|null=null
let agenda:ReturnType<typeof openCalendar>|null=null
let courtInvite:ReturnType<typeof openCourtInvite>|null=null
let authReady=false
let privacyOwner:Session|null=null
let privacyVisit=0
let closeFamily:(()=>void)|undefined
const brand=document.querySelector<HTMLElement>('.app-header-brand')
function enterSpace(owner:string,trigger:HTMLElement,scope:string|{schedule:true}='',showAlerts=false){
 const valid=()=>owner===(session??privacyOwner)?.user.id
 if(!valid()||document.querySelector('dialog[open]'))return
 closeFamily=openFamily(client,owner,valid,trigger,scope,undefined,undefined,showAlerts)
}
function chooseSpace(owner:string,button:HTMLButtonElement){
 if(document.querySelector('dialog[open]')||connection?.isSaving())return
 closeFamily=workspaceMenu(owner,button,{
  select:scope=>{if(scope)enterSpace(owner,button,scope)},
  links:()=>enterSpace(owner,button),
  demo:typeof TIQ_SCHOOLS_DEMO!=='undefined'&&TIQ_SCHOOLS_DEMO&&session?()=>openSchoolWorkspace(button):undefined
 })
}
function syncWorkspaceEntries(){
 const owner=(session??privacyOwner)?.user.id??''
 const {visible,pending,lessons,prefs}=workspaceState(owner)
 firstWeek.refresh()
 const updates=visible.filter(s=>familyAlertCount(s)&&!prefs.quiet.includes(s.id))
 if(brand)switchHeader(brand,owner,button=>chooseSpace(owner,button))
 const privateLinks=app.querySelector<HTMLElement>('[data-private-links]')
 if(privateLinks){
  privateLinks.hidden=!(visible.length||pending)
  privateLinks.innerHTML=privateLinks.hidden?'':'<button type="button" data-family>'+(lessons?'Coaching · Family links':'Schools · Family links')+'</button>'
  if(app.querySelector('[data-coach-notice]'))showPrivateCoachNotice(app,false)
 }
 const host=app.querySelector<HTMLElement>('[data-space-entry]')
 if(!host)return
 host.replaceChildren()
 host.hidden=!(visible.length||pending)
 if(host.hidden)return
 const button=document.createElement('button')
 button.type='button';button.className='secondary';button.dataset.schoolShortcut=''
 button.innerHTML=updates.length?(pending||updates.some(s=>s.calendarCount)?'Family updates':'Coach feedback')+' <span></span>':lessons?'Family coaching <span></span>':'School tennis <span></span>'
 const total=updates.reduce((count,s)=>count+familyAlertCount(s),0)
 button.querySelector('span')!.textContent=pending?'Review family links'+(total?' · '+total+' new':'')+' ›':
  total?total+' new · Review ›':visible.length===1?visible[0].school+' ›':'Choose team ›'
 button.onclick=()=>{
  if(pending)enterSpace(owner,button)
  else if(updates.length===1)enterSpace(owner,button,updates[0].id)
  else if(updates.length)chooseSpace(owner,button)
  else if(visible.length===1)enterSpace(owner,button,visible[0].id)
  else chooseSpace(owner,button)
 }
 host.append(button)
}
watchWorkspaces(syncWorkspaceEntries)
let openingOwner:string|null=null
const incoming=document.createElement('aside');incoming.className='app-link-handoff';incoming.hidden=true;incoming.setAttribute('aria-label','Shared link');app.before(incoming)
const appLinks=createAppLinkHandoff((link,cold)=>{
 incoming.hidden=!link||!!privacyOwner
 if(!link){incoming.replaceChildren();return}
 if(privacyOwner&&app.dataset.state==='private'&&app.querySelector('[data-private-links]')){
  appLinks.clear()
  if(link.kind==='coach-invite')showPrivateCoachNotice(app)
  return
 }
 incoming.innerHTML='<p role="status"><strong>'+appLinkTitle(link)+'</strong><span>'+(session?'Ready to open in TenAceIQ.':'Sign in to continue to your shared link.')+'</span></p><button type="button" data-link-open>'+(session?'Open link':'Sign in')+'</button><button type="button" class="secondary" data-link-dismiss aria-label="Dismiss shared link">×</button>'
 const purpose=invitePurpose(link)
 incoming.toggleAttribute('data-invite',!!purpose)
 if(purpose){
  incoming.querySelector('p span')!.textContent=(session?'Continue to ':'Sign in or join free to ')+purpose+'.'
  if(link.kind==='player-chat'&&link.practice)incoming.querySelector('strong')!.textContent='Practice invitation'
 }
 incoming.querySelector('[data-link-dismiss]')!.addEventListener('click',()=>appLinks.clear())
 incoming.querySelector('[data-link-open]')!.addEventListener('click',()=>{
  if(session){resumeAppLink();return}
  const heading=app.querySelector<HTMLElement>('.welcome-account h1')
  if(heading)heading.focus()
  else login('account')
 })
 if(cold&&authReady&&session&&app.dataset.state==='ready'&&!hasOpenLabEdit()&&!document.querySelector('dialog[open]')&&!connection&&!details?.isOpen())resumeAppLink()
})
function launchTeamInvite(initialLink='',trigger?:HTMLButtonElement){
 if(!session||teamInvite?.isOpen())return
 const owner=session.user.id,visit=revision
 const active=()=>visit===revision&&owner===session?.user.id
 trigger?.focus({preventScroll:true})
 teamInvite=openTeamInvite(client,owner,active,scope=>{teamInvite=null;openTeamRoom(scope)},needsRefresh=>{
  teamInvite=null
  if(!active())return
  if(needsRefresh||!trigger){openTeamRoom();return}
  if(trigger.isConnected)trigger.focus({preventScroll:true})
 },initialLink)
}
document.addEventListener('tenaceiq:open-shared-link',event=>{
 const e=event as CustomEvent<{href?:unknown}>
 if(typeof e.detail?.href!=='string'||!session)return
 if(appLinks.receive(e.detail.href)){event.preventDefault();resumeAppLink()}
})
function openLinkedSchedule(link:Extract<AppLink,{kind:'schedule-confirmation'}>,owner:string){
 if(session?.user.id!==owner)return
 const visit=revision,current=()=>visit===revision&&owner===session?.user.id
 const focused=document.activeElement
 const trigger=focused instanceof HTMLElement&&app.contains(focused)?focused:app.querySelector<HTMLElement>('h1,h2')||app
 if(trigger.tabIndex<0)trigger.tabIndex=-1
 sharedSchedule=openScheduleAcknowledgement(client,owner,link.source,link.resource,current,o=>CapacitorHttp.request(o),trigger)
}
function resumeAppLink(){
 const pending=appLinks.peek()
 if(!session||!pending)return
 if(!connection?.isSaving()&&pending.kind==='player-chat'&&pending.hit&&refreshOpenPlayerChatHit(session.user.id,pending.id,pending.hit)){
  appLinks.take(session.user.id);return
 }
 if(connection?.isSaving()||document.querySelector('dialog[open]')){
  incoming.querySelector('p span')!.textContent='Close your current form to open this link.';return
 }
 const owner=session.user.id
 if(pending.kind==='schedule-confirmation'){
  const link=appLinks.take(owner)
  if(link?.kind==='schedule-confirmation')openLinkedSchedule(link,owner)
  return
 }
 guardNavigation(()=>{
  if(session?.user.id!==owner)return
  const link=appLinks.take(owner);if(!link)return
  if(link.kind==='schedule-confirmation'){openLinkedSchedule(link,owner);return}
  if(link.kind==='chat'){openTeamRoom(link.scope);return}
  showHub(link.kind==='league'||link.kind==='league-subs'||link.kind==='tournament'?'compete':'more')
  const visit=revision,current=()=>visit===revision&&owner===session?.user.id
  if(link.kind==='coach-invite')coachWorkspace=openCoachConnection(client,owner,current,undefined,undefined,link.href)
  else if(link.kind==='team-invite')launchTeamInvite(link.href)
  else if(link.kind==='player-invite'||link.kind==='player-chat'){
   playerChats=openPlayerChats(client,owner,current,()=>{playerChats=null;if(current())openTeamRoom()},
    link.kind==='player-invite'?{token:link.token,closeToSource:true}:{room:link.id,hit:link.hit,practice:link.practice,exhibition:link.exhibition,closeToSource:!!(link.hit||link.practice||link.exhibition)})
  }
  else if(link.kind==='league-subs')competitions=openCompetitions(client,owner,current,'mine',undefined,undefined,undefined,'',undefined,'',undefined,link)
  else if(link.kind==='league')competitions=openCompetitions(client,owner,current,'discover',()=>openTeamRoom(),undefined,undefined,link.id)
  else if(link.kind==='tournament')tournaments=openTournaments(client,owner,current,()=>{tournaments=null},undefined,undefined,'Close',link.id)
  else sharedMatch=openSharedMatch(client,owner,current,link.id)
 })
}

if (Capacitor.getPlatform() === 'android') {
  void App.addListener('backButton', () => {
    const picker=document.querySelector<HTMLDialogElement>('dialog.ws-menu[open]')
    if(picker){picker.querySelector<HTMLButtonElement>('[data-ws-close]')?.click();return}
    const familySheet=document.querySelector<HTMLDialogElement>('dialog.family-sheet[open]')
    if(familySheet){(familySheet.querySelector<HTMLButtonElement>('[data-links]')??familySheet.querySelector<HTMLButtonElement>('[data-close]'))?.click();return}
    if(labTeamMatch?.isOpen()){labTeamMatch.close();return}
    if(updates?.isOpen()){updates.back();return}
    if(playerChats?.isOpen()){playerChats.close();return}
    if(agenda?.isOpen()){agenda.back();return}
    if(courtInvite?.isOpen()){courtInvite.dispose();courtInvite=null;return}
    if(sharedSchedule?.isOpen()){sharedSchedule.back();return}
    if(sharedMatch?.isOpen()){sharedMatch.dispose();sharedMatch=null;return}
  if(teamInvite?.isOpen()){teamInvite.dispose();teamInvite=null;return}
  if(accountSettings?.isOpen()){accountSettings.back()}
    else if(emailAuth){login('account')}
    else if(guest){guest.back()}
    else if(dataImports?.isOpen()){dataImports.back()}
    else if(competitions?.isOpen()){competitions.back()}
    else if(tournaments?.isOpen()){tournaments.back()}
    else if(coachWorkspace?.isOpen()){coachWorkspace.back()}
    else if(leagueOffice?.isOpen()){leagueOffice.back()}
    else if(goals?.isOpen()){goals.back()}
    else if(training?.isOpen()){training.back()}
    else if(labRatingTrends?.isScorecardOpen()){labRatingTrends.back()}
    else if(teamRoom){if(!teamRoom.back())guardNavigation(()=>{void lab()})}
    else if(comparison){if(!comparison.back())void lab()}
    else if(following){if(!following.back())void lab()}
    else if (explore) { if (!explore.back()) void lab() }
    else if (connection) { if (!connection.isSaving()) void lab() }
    else if (recovery) login('account')
    else if (app.dataset.state==='sign-in') app.querySelector<HTMLButtonElement>('#welcome-back')?.click()
    else if (details?.isOpen()) history.back()
    else if(hub==='more'&&app.querySelector('#more-editor:not([hidden])'))app.querySelector<HTMLButtonElement>('[data-cancel-shortcuts]')?.click()
    else if(hub==='coach'){
      const back=app.querySelector<HTMLButtonElement>('[data-coach-back]')
      if(back)back.click();else showHub('more')
    }
    else if(hub)void lab()
    else void App.minimizeApp()
  })
}

function login(entry:'welcome'|'account'='welcome',message='',email='') {
  if(entry==='welcome')guestExploreResume=undefined
  agenda?.dispose();agenda=null
  courtInvite?.dispose();courtInvite=null
  labTeamMatch?.dispose();labTeamMatch=null
  updates?.dispose();updates=null
  sharedMatch?.dispose();sharedMatch=null;sharedSchedule?.dispose();sharedSchedule=null;teamInvite?.dispose();teamInvite=null
  biometricLogin?.dispose();biometricLogin=null
  const visit=++revision
  emailAuth?.dispose();emailAuth=null
  accountSettings?.dispose();accountSettings=null
  guest?.dispose();guest=null
  document.body.dataset.screen='welcome'
  labRatingTrends?.dispose();labRatingTrends=null
  dataImports?.dispose();dataImports=null
  competitions?.dispose();competitions=null
  tournaments?.dispose();tournaments=null;coachWorkspace?.dispose();coachWorkspace=null;hub=null
  leagueOffice?.dispose();leagueOffice=null
  goals?.dispose();goals=null
  training?.dispose();training=null
  document.querySelector<HTMLDialogElement>('[data-team-navigation-warning]')?.close()
  teamRoom?.dispose();teamRoom=null
  comparison?.dispose();comparison=null
  following?.dispose();following=null
  explore?.dispose()
  explore = null
  navigation.hidden = true
  accountEntry.hidden=true
  headerActions.hidden=true
  connection?.dispose()
  connection = null
  recovery?.dispose()
  recovery = null
  details?.dispose()
  details = null
  app.dataset.state=entry==='account'?'sign-in':'signed-out'
  app.innerHTML=entry==='account'?signInHtml(storageUnavailable,message,email):welcomeHtml(storageUnavailable)
  const invite=app.querySelector<HTMLFormElement>('.welcome-invite form')
  if(invite){
    const field=invite.querySelector('input')!,error=invite.querySelector<HTMLElement>('[role=alert]')!
    const disclosure=invite.closest('details')!
    disclosure.ontoggle=()=>{if(!disclosure.open){field.value='';error.textContent=''}}
    invite.onsubmit=e=>{
      e.preventDefault()
      if(session||privacyOwner||!invite.isConnected)return
      const value=field.value.trim(),link=readAppLink(value)
      field.value=''
      if(!link||!invitePurpose(link)||!appLinks.receive(value)){
        error.textContent='Paste the full TenAceIQ invitation link from your message.'
        field.focus()
        return
      }
      login('account')
    }
  }
  if(typeof TIQ_SCHOOLS_BETA!=='undefined'&&TIQ_SCHOOLS_BETA){
    const schools=app.querySelector<HTMLButtonElement>('#welcome-schools')
    if(schools)schools.onclick=()=>{
      if(!session&&visit===revision&&schools.isConnected)openSchoolWorkspace(schools,true)
    }
  }
  const biometricHost=app.querySelector<HTMLElement>('.biometric-login')
  if(biometricHost)biometricLogin=mountBiometricSignIn(biometricHost,client,()=>visit===revision&&!session)
  app.querySelector('#browse-public')?.addEventListener('click',openGuest)
  app.querySelector('#welcome-signin')?.addEventListener('click',()=>login('account'))
  app.querySelector('#welcome-back')?.addEventListener('click',()=>login())
  bindAccountLinks(app)
  window.scrollTo(0,0)
  const feedback=message?app.querySelector<HTMLElement>('.welcome-account form [role=alert]'):null
  if(feedback)feedback.focus()
  else app.querySelector<HTMLElement>('h1')!.focus({preventScroll:true})
  const emailEntry=app.querySelector<HTMLButtonElement>('#email-sign-in')
  if(emailEntry)emailEntry.onclick=()=>{
    if(session||privacyOwner)return
    biometricLogin?.dispose()
    const visit=++revision
    emailAuth?.dispose()
    const current=()=>visit===revision&&!session&&!privacyOwner
    const back=()=>login('account')
    const stopped=()=>{
      app.innerHTML=`<div class="family-home"><header class="family-title"><h1 tabindex="-1">Account help</h1><p>We can’t start an account here. Ask a parent or guardian for help. If you made a mistake, contact support.</p></header><button type="button" class="secondary">Back to sign in</button>${accountLinksHtml}</div>`
      app.querySelector('button')!.onclick=back
      bindAccountLinks(app)
      app.querySelector('h1')!.focus()
    }
    // No email, phone number or birth date is sent for a stopped signup.
    try{if(localStorage.getItem('tiq-signup-paused')){stopped();return}}catch{stopped();return}
    ageScreen(app,age=>{
      if(!current())return
      if(age==='under13'){
        appLinks.clear()
        try{localStorage.setItem('tiq-signup-paused','1')}catch{/* still stop */}
        stopped();return
      }
      emailAuth=showEmailAuth(app,client,current,back,{age})
    },back)
  }
  const forgot=app.querySelector<HTMLButtonElement>('#forgot-password')
  if(forgot)forgot.onclick = () => {
    biometricLogin?.dispose()
    recovery = showPasswordRecovery(app, client, () => login('account'))
  }
  const signInForm=app.querySelector<HTMLFormElement>('.welcome-account form')
  if(signInForm)signInForm.onsubmit = async event => {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    if(visit!==revision||session||!form.isConnected)return
    const button = form.querySelector('button')!
    if(button.disabled)return
    biometricLogin?.dispose()
    const fields = new FormData(form)
    const address=String(fields.get('email')).trim()
    for(const control of app.querySelectorAll<HTMLButtonElement>('#welcome-back,#email-sign-in,#forgot-password,[data-biometric-signin]'))control.disabled=true
    button.disabled = true
    button.textContent = 'Signing in…'
    try {
      const { error } = await client.auth.signInWithPassword({email:address,password:String(fields.get('password'))})
      if (error&&visit===revision&&!session&&form.isConnected) login('account','Could not sign in. Check your email, password, and connection.',address)
    } catch { if(visit===revision&&!session&&form.isConnected)login('account','Could not sign in. Check your connection and try again.',address) }
  }
}

function openGuest() {
  biometricLogin?.dispose();biometricLogin=null
  if(session)return
  guestExploreResume=undefined
  recovery?.dispose();recovery=null
  emailAuth?.dispose();emailAuth=null
  guest?.dispose();guest=null
  const visit=++revision
  navigation.hidden=true
  document.body.dataset.screen='explore'
  app.dataset.state='public-explore'
  window.scrollTo(0,0)
  guest=showGuestExplore(app,()=>!session&&visit===revision,location=>{
    guestExploreResume={visit:location}
    login('account')
  },()=>login())
}

function selectNavigation(screen:AppScreen,activeTab=currentTab(screen),keepPosition=false) {
  calendarHighlights.stopTeamClock()
  // Reset before changing the screen styles. Scrolling afterward forces the
  // outgoing content to lay out under the incoming tab's styles.
  if(!keepPosition&&(window.scrollY||window.scrollX))window.scrollTo(0,0)
  app.toggleAttribute('data-lab-restoring',keepPosition)
  closeFirstWeek?.();closeFirstWeek=undefined
  agenda?.dispose();agenda=null
  courtInvite?.dispose();courtInvite=null
  labTeamMatch?.dispose();labTeamMatch=null
  updates?.dispose();updates=null
  sharedMatch?.dispose();sharedMatch=null;sharedSchedule?.dispose();sharedSchedule=null;teamInvite?.dispose();teamInvite=null
  labRatingTrends?.dispose();labRatingTrends=null
  dataImports?.dispose();dataImports=null
  competitions?.dispose();competitions=null
  tournaments?.dispose();tournaments=null;coachWorkspace?.dispose();coachWorkspace=null
  leagueOffice?.dispose();leagueOffice=null
  hub=screen==='compete'||screen==='more'||screen==='coach'?screen:null
  navigation.hidden = false
  accountEntry.hidden=false
  headerActions.hidden=false
  document.body.dataset.screen=screen
  // Only these screens display the atmospheric layer. Keep the two full-size
  // PNGs out of the launch path, even in WebViews that ignore lazy loading.
  if(screen==='coach'||screen==='following'||screen==='matchup'){
    const selector=screen==='coach'?'.app-brand-watermark[data-art]':'.app-atmosphere img[data-art]'
    document.querySelectorAll<HTMLImageElement>(selector).forEach(image=>{
      image.src=image.dataset.art!
      delete image.dataset.art
    })
  }
  if(session)void openingPreferences(session.user.id).remember(activeTab as 'lab'|'teams'|'explore'|'compete'|'more').catch(()=>{})
  navigation.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
    if (button.dataset.screen === activeTab) button.setAttribute('aria-current','page')
    else button.removeAttribute('aria-current')
  })
}
function launchCompetitions(scope:'mine'|'discover'='mine',trigger?:HTMLElement,query?:string,id?:string){
 if(!session||competitions?.isOpen()||accountSettings?.isOpen())return
 const owner=session.user.id,visit=revision
 const current=()=>visit===revision&&owner===session?.user.id
 competitions=openCompetitions(client,owner,current,scope,()=>navigation.querySelector<HTMLButtonElement>('[data-screen="teams"]')?.click(),undefined,trigger,id,undefined,query,
  firstPartyBuild?scorecard=>guardNavigation(()=>{if(current())void lab({scorecard})}):undefined)
}
function launchTournaments(trigger:HTMLElement,id?:string,entries=false,desk=false){
 if(!session||tournaments?.isOpen()||competitions?.isOpen()||accountSettings?.isOpen())return
 if(desk&&!firstPartyBuild)return
 const owner=session.user.id,visit=revision,current=()=>visit===revision&&owner===session?.user.id
 const onClose=()=>{tournaments=null}
 tournaments=desk
  ?openTournamentDraft(client,owner,current,onClose,trigger,undefined,published=>launchTournaments(trigger,published),hub==='more'?'Back to More':'Back to Compete')
  :entries
  ?openMyTournamentEntries(client,owner,current,onClose,trigger)
  :openTournaments(client,owner,current,onClose,undefined,trigger,'Close',id)
}
function openScheduledPractice(owner:string,current:()=>boolean,button:HTMLElement,practice:CalendarPractice,options?:{startNow?:boolean;reviewRep?:boolean;fromCalendar?:boolean;event?:CalendarOccurrence;onClose?:()=>void}){
 button.focus({preventScroll:true})
 if(!('cardId' in practice))return openLevelUp(client,owner,current,{view:'weeks',calendarRep:practice,reviewRep:options?.reviewRep,fromCalendar:options?.fromCalendar})
 const scheduled=scheduledPracticeContext(options?.event,practice)
 return openLevelUp(client,owner,current,{view:'scheduled-focus',focus:practice,scheduled,startNow:options?.startNow,fromCalendar:options?.fromCalendar,onClose:options?.onClose,
  editDate:scheduled&&!options?.fromCalendar?()=>{
   if(!current()||agenda?.isOpen()||document.querySelector('dialog[open]'))return
   agenda=openPlayerCalendar(owner,current,button,{practiceEventId:scheduled.eventId,focusPractice:true,onPracticeClose:changed=>{
    if(changed)calendarHighlights.refreshPractice(true)
   }})
  }:undefined,
 })
}
function openScorecardPractice(owner:string,current:()=>boolean,matchDate:string|null,doubles:boolean,outcome:'won'|'lost',results?:MatchFormRow[],takeaway?:string|null){
 if(!current()||training?.isOpen()||document.querySelector('dialog[open]'))return
 training=openLevelUp(client,owner,current,{view:'scorecard',matchDate,doubles,outcome,results,takeaway})
 return training
}
function openPlayerCalendar(owner:string,current:()=>boolean,trigger:HTMLElement,initial?:CalendarStart){
 const start=typeof initial==='object'?initial:{
  ...(initial==='coach'?{filter:'coach' as const}:{}),
  onClose:(changed:boolean)=>{if(changed)calendarHighlights.refreshPractice(true)},
 }
 return openCalendar(client,owner,current,trigger,start,(practice,button,active,reviewRep,event,onClose)=>openScheduledPractice(owner,active,button,practice,{reviewRep,fromCalendar:true,event,onClose}),
  firstPartyBuild?scorecard=>guardNavigation(()=>{if(current())void lab({scorecard})}):undefined,
  (assignmentId,button,active,onReturn)=>{
   button.focus({preventScroll:true})
   return openLevelUp(client,owner,active,{view:'coach',assignmentId,onClose:work=>{
    coachNextAssignment.update(owner,work)
    onReturn()
   }})
  },scope=>guardNavigation(()=>{if(current())openTeamRoom(scope)}))
}
function launchCalendar(trigger:HTMLElement,initial:CalendarStart='all'){
 if(!session||agenda?.isOpen()||connection?.isSaving()||document.querySelector('dialog[open]'))return
 const owner=session.user.id,visit=revision
 agenda=openPlayerCalendar(owner,()=>visit===revision&&owner===session?.user.id,trigger,initial)
}
function openScorecardInvite(owner:string,source:{hitId?:string;clubId?:string},trigger:HTMLButtonElement,current:()=>boolean){
 if(!current()||document.querySelector('dialog[open]'))return
 const {hitId,clubId}=source
 if(hitId){
  playerChats=openPlayerChats(client,owner,current,()=>{
   playerChats=null
   if(current())trigger.focus({preventScroll:true})
  },{rematch:hitId,closeToSource:true})
  return
 }
 if(!clubId)return
 const changed=()=>calendarHighlights.refreshPractice(true)
 courtInvite=openCourtInvite(trigger,current,owner,clubId,undefined,{client,changed,open:saved=>{
  if(!current())return
  courtInvite?.dispose();courtInvite=null
  launchCalendar(trigger,{event:personalCalendarOccurrence(saved),onClose:updated=>{if(updated)changed()}})
 }})
}
function launchUpdates(trigger:HTMLElement){
 if(!session||updates?.isOpen()||connection?.isSaving()||document.querySelector('dialog[open]'))return
 const owner=session.user.id,visit=revision,current=()=>visit===revision&&owner===session?.user.id
 const leave=()=>{updates?.dispose();updates=null}
 updates=openUpdates(client,owner,current,()=>updatesCounter.refresh(),(action,button,active,completeReview)=>{
  if(action.kind==='league-schedule'){
   return openCompetitions(client,owner,active,'discover',undefined,undefined,button,action.leagueId,{matchId:action.matchId,fromUpdates:true})
  }
  if(action.kind==='league-score'){
   return openLeagueScores(client,owner,active,action.leagueId,action.matchId,()=>button.focus({preventScroll:true}),undefined,'Back to updates')
  }
  if(action.kind==='league-entry'){
   return openLeagueEntry(client,owner,active,action.leagueId,()=>button.focus({preventScroll:true}),undefined,{receiptId:action.receiptId})
  }
  if(action.kind==='tournament-schedule'){
   return openTournamentEntry(client,owner,active,action.parent,action.division,()=>{},undefined,button,
    {backLabel:'Back to updates',receiptId:action.receiptId,matchId:action.matchId})
  }
  if(action.kind==='practice-cover')return openCoverReply(client,owner,active,action.eventId,action.offerId,action.captain)
  if(action.kind==='captain-practice'){
   button.focus({preventScroll:true})
   return openCaptainPractices(client,owner,action.scope,active,'Back to updates',undefined,action.eventId)
  }
  if(action.kind==='practice-reminder'){
   button.focus({preventScroll:true})
   return openPlayerPractices(client,owner,action.scope,active,(_restore,replyAttempted)=>{if(replyAttempted&&current())calendarHighlights.refreshPractice(true)},'','Back to updates',action.eventId)
  }
  if(action.kind==='captain-review'){
   button.focus({preventScroll:true})
   const room={...action.scope,id:action.roomId,manualFixture:true,canScheduleMatch:false,scheduleLinked:false}
   const view=openCaptainPlanReview({client,owner,room,current:active,revision:action.revision,lineup:action.lineup,
    fromUpdate:{stamp:action.stamp},finish:(_,reviewed)=>{
     if(reviewed)completeReview()
     else button.focus({preventScroll:true})
    }})
   return {...view,back:view.close}
  }
  if(action.kind==='backup-plan'){
   button.focus({preventScroll:true})
   const room={...action.scope,id:action.roomId,manualFixture:true,canScheduleMatch:false,scheduleLinked:false}
   const view=openTeamNextMatch(client,owner,room,active,()=>button.focus({preventScroll:true}),()=>false,
    {remindedRevision:action.revision,backupStamp:action.stamp})
   return {...view,back:view.close}
  }
  if(action.kind==='match-reminder'){
   button.focus({preventScroll:true})
   const room={...action.scope,id:action.roomId,manualFixture:true,canScheduleMatch:false,scheduleLinked:false}
   const view=openTeamNextMatch(client,owner,room,active,()=>button.focus({preventScroll:true}),()=>false,
    action.seasonLineup?{seasonStart:'lineups',seasonLineupId:action.revision}:
    {focusSection:action.lineupVersion?'publication':'availability',seasonReminder:action.season,shortageId:action.shortage?action.revision:undefined,remindedRevision:action.shortage?undefined:action.revision,
     remindedLineupVersion:action.lineupVersion})
   return {...view,back:view.close}
  }
  if(action.kind==='court-check-in'){
   const room={...action.scope,id:action.roomId,manualFixture:true,canScheduleMatch:false,scheduleLinked:false}
   return openTeamCourtCheckIn(client,owner,room,active,()=>button.focus({preventScroll:true}),teamScoreDrafts,action.target,matchRecapDestination(active))
  }
  if(action.kind==='coach-activity'){
   button.focus({preventScroll:true})
   const activity=action.activity
   if(activity.kind==='checkin')return openCoachWorkspace(client,owner,active,undefined,button,{student:activity.student,assignment:activity.assignment})
   return openLevelUp(client,owner,active,{view:'coach',...(activity.kind==='feedback'?{feedbackId:activity.assignment}:{assignmentId:activity.assignment}),onClose:work=>coachNextAssignment.update(owner,work)})
  }
  if(action.kind==='coach-message')return openCoachMessages(client,owner,active,button,undefined,action.student,undefined,()=>{void chatUnread.refresh()})
  if(action.kind==='coach-plan'){
   button.focus({preventScroll:true})
   return openLevelUp(client,owner,active,{view:'weeks',planId:action.planId})
  }
  if(action.kind==='tournament-entry'){
   return openTournamentEntry(client,owner,active,action.parent,action.division,()=>{},undefined,button,
    {backLabel:'Back to updates',receiptId:action.receiptId})
  }
  if(action.kind==='tool'){
   if(action.destination==='calendar')return openPlayerCalendar(owner,active,button)
   if(action.destination==='training-inbox')return openLevelUp(client,owner,active,'inbox')
   if(action.destination==='tournament-entries')return openMyTournamentEntries(client,owner,active,()=>{},button,'Updates')
   leave();guardNavigation(()=>{if(!current())return;if(action.destination==='lab')void lab();else showHub('coach')});return null
  }
  const link=action.link
  if(link.kind==='chat'){leave();guardNavigation(()=>{if(current())openTeamRoom(link.scope)});return null}
  if(link.kind==='coach-invite')return openCoachConnection(client,owner,active,button,undefined,link.href)
  if(link.kind==='team-invite')return openTeamInvite(client,owner,active,scope=>{leave();guardNavigation(()=>{if(current())openTeamRoom(scope)})},()=>{},link.href)
  if(link.kind==='player-invite'||link.kind==='player-chat')return openPlayerChats(client,owner,active,()=>button.focus(),
   link.kind==='player-invite'?{token:link.token,closeToSource:true}:{room:link.id,hit:link.hit,exhibition:link.exhibition,
     practice:link.practice,closeToSource:!!(link.hit||link.exhibition||link.practice)})
  if(link.kind==='league-subs')return openCompetitions(client,owner,active,'mine',undefined,undefined,button,'',undefined,'',undefined,link)
  if(link.kind==='league')return openCompetitions(client,owner,active,'discover',()=>{leave();guardNavigation(()=>{if(current())openTeamRoom()})},undefined,button,link.id)
  if(link.kind==='tournament')return openTournaments(client,owner,active,()=>{},undefined,button,'Back to updates',link.id)
  if(link.kind==='schedule-confirmation')return openScheduleAcknowledgement(client,owner,link.source,link.resource,active,o=>CapacitorHttp.request(o),button)
  return openSharedMatch(client,owner,active,link.id,button)
 },trigger)
}
const guardTeamNavigation=createTeamNavigationGuard(()=>Boolean(teamRoom?.hasDraft()),()=>revision)
function guardNavigation(action:()=>void){
 const leave=()=>guardTeamNavigation(action)
 const leaveScorecard=()=>{if(personalMatchLog?.isActive())personalMatchLog.requestLeave(leave);else leave()}
 if(tiqAssessment?.isEditing())tiqAssessment.requestLeave(leaveScorecard);else leaveScorecard()
}
function matchRecapDestination(active:()=>boolean){
 return {openScorecard:(scorecard:CalendarScorecardSeed)=>guardNavigation(()=>{
  if(!active()||connection?.isSaving())return
  calendarHighlights.clear()
  void lab({scorecard})
 })}
}
navigation.querySelector<HTMLButtonElement>('[data-screen="lab"]')!.onclick = () => {
 if(connection?.isSaving())return
 const reuse=canRefreshLab()&&isFreshLab()
 guardNavigation(()=>{
  if(reuse&&isFreshLab()){
   window.scrollTo(0,0)
   app.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})
  }else void lab()
 })
}
navigation.querySelector<HTMLButtonElement>('[data-screen="explore"]')!.onclick = () => openExplore()
function openExplore(resume?:ExploreVisit) {
  if (!session || connection?.isSaving() || explore&&!profileOpen) return
  guardNavigation(()=>{
    if(!session)return
    emailAuth?.dispose();emailAuth=null
    explore?.dispose();explore=null;profileOpen=false
    teamRoom?.dispose();teamRoom=null
    comparison?.dispose();comparison=null
    following?.dispose();following=null
    connection?.dispose(); connection = null
    recovery?.dispose(); recovery = null
    details?.dispose(); details = null
    const userId = session.user.id
    const version = ++revision
    selectNavigation('explore')
    const current=()=>version===revision&&userId===session?.user.id
    explore = showExplore(app,client,current,{
      search:exploreSearch,
      resume,
      onLeave:state=>{exploreSearch=state},
      onCompetitions:(trigger,query,id)=>launchCompetitions('discover',trigger,query,id),
      nearby:firstPartyBuild?{owner:userId,layout:exploreLayout,onTournaments:launchTournaments,
       onPlayers:trigger=>{
        if(!current()||connection?.isSaving()||playerChats?.isOpen()||document.querySelector('dialog[open]'))return
        playerChats=openPlayerChats(client,userId,current,()=>{
          playerChats=null
          if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})
        },{openHitCalendar:event=>{
          if(current())launchCalendar(trigger,{event,onClose:changed=>{if(changed)calendarHighlights.clear()}})
        }})
       },
       calendar:{
        changed:calendarHighlights.clear,
        open:(trigger,event)=>launchCalendar(trigger,{event,onClose:changed=>{if(changed)calendarHighlights.clear()}}),
      }}:undefined,
    })
  })
}

function openFollowing(){
  if(firstPartyBuild || !session || connection?.isSaving() || following)return
  guardNavigation(()=>{
    if(!session)return
    teamRoom?.dispose();teamRoom=null
    comparison?.dispose();comparison=null
    explore?.dispose();explore=null;connection?.dispose();connection=null;details?.dispose();details=null
    const userId=session.user.id,version=++revision
    selectNavigation('following')
    following=showFollowing(app,client,()=>version===revision && userId===session?.user.id)
  })
}

function openMatchup(){
  if(firstPartyBuild || !session || connection?.isSaving() || comparison)return
  guardNavigation(()=>{
    if(!session)return
    teamRoom?.dispose();teamRoom=null
    following?.dispose();following=null;explore?.dispose();explore=null;connection?.dispose();connection=null;details?.dispose();details=null
    const userId=session.user.id,version=++revision
    selectNavigation('matchup')
    comparison=showComparison(app,client,()=>version===revision && userId===session?.user.id)
  })
}

function openTeamRoom(initialScope?:TeamChatDestination,fromCompete?:CompeteTeamDestination&{browseFirst?:boolean},returnTo?:TeamResultsReturn,startAsCaptain=false){
  const resume=()=>openTeamRoom(initialScope,fromCompete,returnTo,startAsCaptain)
  if(tiqAssessment?.isEditing()){tiqAssessment.requestLeave(resume);return}
  if(personalMatchLog?.isActive()){personalMatchLog.requestLeave(resume);return}
  if(coachWorkspace?.isOpen()){coachWorkspace.requestLeave(()=>{coachWorkspace=null;resume()});return}
  if(comparison?.isNotebookOpen()){comparison.back();return}
  if(goals?.isOpen()){goals.back();return}
  if(!session || connection?.isSaving())return
  if(teamRoom && !initialScope && navigation.querySelector('[data-screen="teams"][aria-current="page"]')){teamRoom.openInbox();return}
  if(teamRoom?.hasDraft() && !window.confirm('Open this team alert? Your unfinished message will be discarded.'))return
  teamRoom?.dispose();teamRoom=null
  comparison?.dispose();comparison=null;following?.dispose();following=null;explore?.dispose();explore=null;connection?.dispose();connection=null;details?.dispose();details=null
  const userId=session.user.id,version=++revision
  selectNavigation('teams',fromCompete?'compete':'teams')
  const current=()=>version===revision&&userId===session?.user.id
  teamRoom=showTeamRoom(app,client,userId,current,initialScope,{unread:chatUnread.snapshot,refresh:chatUnread.refresh,onVisit:chatUnread.onVisit,mountNotifications:host=>nativePush.mount(host)},fromCompete?{
   view:fromCompete.action,
   back:()=>{if(current())showHub('compete',{returnTeam:fromCompete,browseFirst:fromCompete.browseFirst})},
  }:undefined,teamScoreDrafts?{
   drafts:teamScoreDrafts,
   onScheduleChanged:calendarHighlights.clear,
   returnTo,
   openScorecard:(scorecard,source)=>guardNavigation(()=>{
    if(!current())return
    void lab({scorecard,backToTeamResults:()=>openTeamRoom(source.scope,fromCompete,source)})
   }),
  }:undefined,startAsCaptain,event=>{
   if(current())launchCalendar(calendarEntry,{event,onClose:changed=>{if(changed)calendarHighlights.refreshPractice(true)}})
  },launchAccount)
  // showTeamRoom starts the first-party badge read alongside the inbox or room.
  if(!firstPartyBuild)void chatUnread.onVisit()
}

navigation.querySelector<HTMLButtonElement>('[data-screen="teams"]')!.onclick=()=>openTeamRoom()
let tabVisit:{owner:string;version:number;at:number}|undefined
function openHubTab(tab:'compete'|'more'){
 if(connection?.isSaving())return
 guardNavigation(()=>{
  if(!session)return
  const visit=tabVisit
  const panel=hub===tab?app.querySelector<HTMLElement>('.app-tools-hub'):null
  if(panel?.dataset.hub===tab&&visit?.version===revision&&visit.owner===session.user.id&&
    !document.querySelector('dialog[open]')){
   // A second tap must not discard a shortcut draft or restart a slow read.
   if(tab==='more'&&panel.querySelector('#more-editor:not([hidden])'))return
   const reuse=tab==='more'||performance.now()-visit.at<2500||panel.querySelector('.compete-teams-loading')
   if(reuse&&
     !panel.querySelector('[role=alert]:not(:empty),[aria-expanded=true],details[open],[data-compete-team-retry],[data-retry]')){
    const input=panel.querySelector<HTMLInputElement>('input[type=search]')
    if(input&&(input.value||panel.querySelector('#compete-results:not([hidden])'))){
     input.value=''
     input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    window.scrollTo(0,0)
    panel.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})
    return
   }
  }
  showHub(tab)
 })
}
navigation.querySelector<HTMLButtonElement>('[data-screen="compete"]')!.onclick=()=>openHubTab('compete')
navigation.querySelector<HTMLButtonElement>('[data-screen="more"]')!.onclick=()=>openHubTab('more')
async function launchDataImports(owner: string, current: () => boolean) {
 // Keep the condition at the import so the first-party build can omit the module entirely.
 if (typeof TIQ_FIRST_PARTY_BUILD === 'undefined' || !TIQ_FIRST_PARTY_BUILD) {
  const canOpen = () => current() && !dataImports?.isOpen() && !leagueOffice?.isOpen() && !training?.isOpen() && !goals?.isOpen()
  if (!canOpen()) return
  const {openDataImports} = await import('./data-imports-view')
  if (canOpen()) dataImports = openDataImports(client,owner,current)
 }
}
function openDestination(destination:AppDestination,trigger:HTMLButtonElement){
 if(typeof TIQ_SCHOOLS_PILOT!=='undefined'&&TIQ_SCHOOLS_PILOT&&destination==='schools'){
  if(typeof TIQ_SCHOOLS_DEMO!=='undefined'&&TIQ_SCHOOLS_DEMO&&session&&trigger.isConnected&&!connection?.isSaving()){
   guardNavigation(()=>openSchoolWorkspace(trigger))
   return
  }
  if(session&&trigger.isConnected&&!connection?.isSaving()&&location.origin==='http://127.0.0.1:4779')
   guardNavigation(()=>location.replace('http://127.0.0.1:4789/'))
  return
 }
 if(destination==='updates'){launchUpdates(trigger);return}
 if(destination==='calendar'||destination==='coach-dates'){launchCalendar(trigger,destination==='coach-dates'?'coach':'all');return}
 if(!session||!trigger.isConnected||connection?.isSaving())return
 if(destination==='compete'&&trigger.hasAttribute('data-browse-first')){
  guardNavigation(()=>showHub('compete',{browseFirst:true}));return
 }
 if(destination==='leagues'||destination==='browse-leagues'){launchCompetitions(destination==='browse-leagues'?'discover':'mine',trigger);return}
 if(destination==='tournaments'||destination==='tournament-entries'||destination==='tournament-desk'){
  launchTournaments(trigger,undefined,destination==='tournament-entries',destination==='tournament-desk')
  return
 }
 if(destination==='following'){openFollowing();return}
 if(destination==='matchup'){openMatchup();return}
 if(destination==='coach'){guardNavigation(()=>showHub('coach',{fromLab:Boolean(trigger.closest('.lab-shortcuts'))}));return}
 const owner=session.user.id,visit=revision,current=()=>visit===revision&&owner===session?.user.id
 if(destination==='coach-workspace'){if(!coachWorkspace?.isOpen())coachWorkspace=openCoachWorkspace(client,owner,current,undefined,trigger,undefined,()=>{if(current())launchAccount(trigger)});return}
 if(destination==='coach-connection'){if(!coachWorkspace?.isOpen())coachWorkspace=openCoachConnection(client,owner,current,trigger);return}
 if(destination==='coach-lessons'){if(!coachWorkspace?.isOpen())coachWorkspace=openCoachLessons(client,owner,current,trigger);return}
 if(destination==='coach-calendar'||destination==='coach-weeks'||destination==='coach-proof'){if(!coachWorkspace?.isOpen())coachWorkspace=openCoachResources(client,owner,current,destination==='coach-calendar'?'calendar':destination==='coach-weeks'?'weeks':'proof',trigger);return}
 if(destination==='coach-video'){if(!coachWorkspace?.isOpen())coachWorkspace=openCoachVideo(client,owner,current,trigger);return}
 if(destination==='coach-messages'){if(!coachWorkspace?.isOpen())coachWorkspace=openCoachMessages(client,owner,current,trigger,undefined,undefined,undefined,()=>{void chatUnread.refresh()});return}
 if(destination==='coach-tactics'){if(!coachWorkspace?.isOpen())coachWorkspace=openNativeTactics(client,owner,current,trigger,undefined,openCoachHref);return}
 if(destination==='league-office'){if(!firstPartyBuild&&!leagueOffice?.isOpen())leagueOffice=openLeagueOffice(client,owner,current);return}
 if(destination==='league-draft'){
  if(firstPartyBuild&&!leagueOffice?.isOpen())leagueOffice=openLeagueDraft(client,owner,current,trigger,id=>launchCompetitions('discover',trigger,undefined,id))
  return
 }
 if(destination==='imports'){void launchDataImports(owner,current);return}
 if(destination==='account'){launchAccount(trigger);return}
 if(destination==='training'||destination==='training-inbox'||destination==='training-progress'){
  if(!training?.isOpen()){
   trigger.focus({preventScroll:true})
   const starterCard=destination==='training'?trigger.dataset.trainingCard:undefined
   training=openLevelUp(client,owner,current,destination==='training-inbox'?'inbox':destination==='training-progress'?'progress':'catalog',
     starterCard?{cardId:starterCard,identitySlug:'',starterWarmup:{onFinish:(title,seconds)=>showLabWarmupReceipt(trigger,title,seconds)}}:undefined)
  }
  return
 }

 navigation.querySelector<HTMLButtonElement>('[data-screen="'+destination+'"]')?.click()
}
function openCoachHref(href:string){
 let url:URL;try{url=new URL(href,'https://www.tenaceiq.com')}catch{return false}
 if(url.origin!=='https://www.tenaceiq.com')return false
 const destination:AppDestination|null=url.pathname==='/coach'?'coach':url.pathname==='/video-review'?'coach-video':url.pathname.startsWith('/tactics')?'coach-tactics':/^\/player-development\/[^/]+\/coach-planner$/.test(url.pathname)?'coach-lessons':url.pathname==='/messages'?'coach-messages':url.pathname.startsWith('/level-up/')?'training':null
 if(!destination||!session)return false
 const open=()=>{
  coachWorkspace?.dispose();coachWorkspace=null;showHub('coach');if(destination==='coach')return
  const button=app.querySelector<HTMLButtonElement>('[data-app-destination="'+destination+'"]');if(!button)return
  const hiddenLane=button.closest<HTMLElement>('[data-coach-lane][hidden]')
  if(hiddenLane)app.querySelector<HTMLButtonElement>(`[aria-controls="${hiddenLane.id}"]`)?.click()
  openDestination(destination,button)
 }
 if(coachWorkspace?.isOpen())coachWorkspace.requestLeave(open);else open()
 return true
}
document.addEventListener('tenaceiq:navigate',event=>{const e=event as CustomEvent<{href?:unknown}>;if(typeof e.detail?.href==='string'&&openCoachHref(e.detail.href))event.preventDefault()})
function showHub(next:AppHub,{fromLab=false,returnTeam,browseFirst=false,role}:{fromLab?:boolean;returnTeam?:CompeteTeamDestination;browseFirst?:boolean;role?:'coach'|'organizer'}={}){
 if(!session)return
 playerChats?.dispose();playerChats=null
 accountSettings?.dispose();accountSettings=null
 emailAuth?.dispose();emailAuth=null;goals?.dispose();goals=null;training?.dispose();training=null
 teamRoom?.dispose();teamRoom=null;comparison?.dispose();comparison=null;following?.dispose();following=null
 explore?.dispose();explore=null;profileOpen=false;connection?.dispose();connection=null
 recovery?.dispose();recovery=null;details?.dispose();details=null
 ++revision;selectNavigation(next,fromLab?'lab':undefined);app.dataset.state='ready'
 app.replaceChildren(appHubContent(next,{fromLab,browseFirst,role:role??(next==='coach'&&preferCoachLane(session.user.id)?'coach':undefined),
  notifications:next==='more'&&nativePush.supportsCoachAlerts(),platform:next==='more'?Capacitor.getPlatform():undefined}))
 const back=app.querySelector<HTMLButtonElement>('[data-coach-back]')
 if(back)back.onclick=()=>{void lab('coach')}
 const owner=session.user.id,visit=revision,current=()=>visit===revision&&owner===session?.user.id
 // Only ordinary tab visits are reusable, including a saved opening tab.
 // A tap from organizer mode or a return to a specific team opens the default view.
 tabVisit=!role&&!fromLab&&!returnTeam&&!browseFirst?{owner,version:visit,at:performance.now()}:undefined
 const nextMatch=app.querySelector<HTMLElement>('[data-compete-next-match]')
 let refreshCompeteCalendar:((changed:boolean)=>void)|undefined
 if(nextMatch){
  if(firstPartyBuild)bindCompeteFinder(app,client,owner,current,(kind,id,trigger)=>{
   if(kind==='league')launchCompetitions('discover',trigger,undefined,id)
   else launchTournaments(trigger,id)
  })
  const replies=app.querySelector<HTMLButtonElement>('[data-compete-replies]')!
  const tournament=app.querySelector<HTMLButtonElement>('[data-compete-my-event]')!
  refreshCompeteCalendar=calendarHighlights.mount(nextMatch,owner,current,true,
   (button,event,onClose)=>launchCalendar(button,{event,onClose,followMovedMatch:true}),'match',
   {
    replies:{button:replies,open:(button,event,onClose)=>launchCalendar(button,{event,filter:'needs-reply',onClose})},
    tournament:firstPartyBuild?undefined:{button:tournament,open:(button,entry,onClose)=>{
     if(!current()||document.querySelector('dialog[open]'))return
     tournaments=openTournamentEntry(client,owner,current,entry.parent,entry.division,changed=>{
      tournaments=null
      if(current())onClose(changed)
     },undefined,button,{backLabel:'Back to Compete',existingEntry:true})
    }},
   })
 }
 const nextAssignment=app.querySelector<HTMLElement>('[data-coach-next-assignment]')
 const latestFeedback=app.querySelector<HTMLElement>('[data-coach-latest-feedback]')
 if(nextAssignment&&latestFeedback){
  const lessonDates=app.querySelector<HTMLButtonElement>('[data-app-destination="coach-dates"]')!
  const openLesson=calendarHighlights.mountLesson(lessonDates,owner,current,
   (button,event,onClose)=>launchCalendar(button,{event,filter:'coach',onClose}))
  const refresh=coachNextAssignment.mount(nextAssignment,latestFeedback,owner,current,openCoachInbox)
  function openCoachInbox(trigger:HTMLButtonElement,id?:string,kind:'assignment'|'feedback'='assignment'){
   if(!current()||!trigger.isConnected||connection?.isSaving()||document.querySelector('dialog[open]'))return
   trigger.focus({preventScroll:true})
   training=openLevelUp(client,owner,current,{view:'coach',...(kind==='feedback'?{feedbackId:id}:{assignmentId:id}),onClose:refresh})
  }
  bindAppDestinations(app,(destination,trigger)=>{
   if(destination==='training-inbox')openCoachInbox(trigger)
   else if(destination==='coach-dates')openLesson()
   else openDestination(destination,trigger)
  })
 }else bindAppDestinations(app,(destination,trigger)=>{
  if(destination==='competition-calendar'&&refreshCompeteCalendar){
   launchCalendar(trigger,{filter:'competition',onClose:refreshCompeteCalendar})
  }else openDestination(destination,trigger)
 },owner)
 const heading=app.querySelector<HTMLElement>('h1')
 if(returnTeam)heading?.focus({preventScroll:true})
 const teams=app.querySelector<HTMLElement>('[data-compete-teams]')
 if(teams)mountCompeteTeams(teams,client,owner,current,destination=>{
  if(current()&&!document.querySelector('dialog[open]'))openTeamRoom(destination.team,{...destination,browseFirst})
 },trigger=>launchTeamInvite('',trigger),returnTeam)
 if(!returnTeam)heading?.focus({preventScroll:true})
}
const coachIncoming=document.createElement('aside');coachIncoming.hidden=true;app.before(coachIncoming)
const coachHandoff=createCoachAlertHandoff(coachIncoming,client,()=>session?.user.id||null,()=>revision,()=>Boolean(hasOpenLabEdit()||connection?.isSaving()||document.querySelector('dialog[open]')),guardNavigation,(student,owner)=>{if(session?.user.id!==owner)return;showHub('coach');const visit=revision;coachWorkspace=openCoachMessages(client,owner,()=>visit===revision&&owner===session?.user.id,undefined,undefined,student,undefined,()=>{void chatUnread.refresh()})},undefined,undefined,()=>authReady&&app.dataset.state==='ready'&&document.visibilityState==='visible')
const activityIncoming=document.createElement('aside');activityIncoming.hidden=true;app.before(activityIncoming)
const activityHandoff=createCoachActivityHandoff(activityIncoming,client,()=>session?.user.id||null,()=>revision,()=>Boolean(hasOpenLabEdit()||connection?.isSaving()||document.querySelector('dialog[open]')),guardNavigation,(activity,owner)=>{
 if(session?.user.id!==owner)return
 showHub('coach');const visit=revision,current=()=>visit===revision&&owner===session?.user.id
 if(activity.kind==='checkin')coachWorkspace=openCoachWorkspace(client,owner,current,undefined,undefined,{student:activity.student,assignment:activity.assignment})
 else training=openLevelUp(client,owner,current,{view:'coach',...(activity.kind==='feedback'?{feedbackId:activity.assignment}:{assignmentId:activity.assignment}),onClose:work=>coachNextAssignment.update(owner,work)})
 void updatesCounter.refresh()
},undefined,undefined,()=>authReady&&app.dataset.state==='ready'&&document.visibilityState==='visible',(action,owner)=>{
 if(session?.user.id!==owner)return
 const visit=revision,current=()=>visit===revision&&owner===session?.user.id
 const room={...action.scope,id:action.roomId,manualFixture:true,canScheduleMatch:false,scheduleLinked:false}
 labTeamMatch=openTeamCourtCheckIn(client,owner,room,current,()=>{
  labTeamMatch=null
  if(current())launchUpdates(updatesEntry)
 },teamScoreDrafts,action.target,matchRecapDestination(current))
 void updatesCounter.refresh()
})
const recapIncoming=document.createElement('aside')
recapIncoming.hidden=true
recapIncoming.className='app-link-handoff'
recapIncoming.setAttribute('aria-label','Sunday recap reminder')
app.before(recapIncoming)
function resumeSunday(){
 const owner=recapReminders?.pendingOwner()
 if(!owner||session?.user.id!==owner){recapIncoming.hidden=true;return}
 if(!authReady||document.hidden)return
 if(hasOpenLabEdit()||connection?.isSaving()||document.querySelector('dialog[open]')||appLinks.peek()){
  recapIncoming.hidden=false
  recapIncoming.innerHTML='<p>Finish what you’re doing, then review your week.</p><button type="button">Open recap</button><button type="button">Dismiss</button>'
  const [open,dismiss]=recapIncoming.querySelectorAll('button')
  open.onclick=resumeSunday
  dismiss.onclick=()=>{recapIncoming.hidden=true;recapReminders?.consume()}
  return
 }
 guardNavigation(()=>{
  if(recapReminders?.pendingOwner()!==owner||session?.user.id!==owner)return
  recapIncoming.hidden=true
  recapReminders.consume()
  const visit=revision
  training=openLevelUp(client,owner,()=>session?.user.id===owner&&revision===visit,'week-ahead')
 })
}
if(recapReminders){
 void recapReminders.listen(resumeSunday).catch(()=>{})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&recapIncoming.hidden)resumeSunday()})
}
const coachAlerts=createCoachAlerts(client,()=>nativePush.isEnabled())
const chatReceipts=createChatReceiptRefresh(async owner=>{if(session?.user.id===owner)await chatUnread.refresh()})
const nativePush=createNativePush(client,scope=>openTeamRoom(scope),{
 onGuardianOpen:(key,owner)=>void openGuardianAlert(key,owner),
 onGuardianReceive:(key,owner)=>void receiveFamilyUpdate(key,owner),
 onCoachOpen:(id,owner)=>coachHandoff.receive(id,owner),
 onCoachActivityOpen:(id,owner)=>activityHandoff.receive(id,owner),
 onScoreOpen:(id,owner)=>activityHandoff.receive(id,owner,true),
 onHitOpen:(href,owner)=>{if(session?.user.id===owner&&appLinks.receive(href))resumeAppLink()},
 onReceive:owner=>{if(firstPartyBuild){if(session?.user.id===owner)void updatesCounter.refresh()}else chatReceipts.receive(owner)},
 mountCoachAlerts:host=>{
  const coach=document.createElement('div')
  host.append(coach)
  const owner=session?.user.id
  if(owner)mountRecapReminder(host,owner,()=>session?.user.id===owner)
  return coachAlerts.mount(coach)
 },
})
if(nativePush.guardianDevice)attachGuardianPhone(client,nativePush.guardianDevice)
let guardianPrompt:HTMLElement|undefined
let guardianVisit=0
let familyRefresh:ReturnType<typeof setTimeout>|undefined
function receiveFamilyUpdate(key:string,owner:string){
 if(session?.user.id!==owner||document.hidden||!nativePush.guardianDevice)return
 const current=session
 void nativePush.guardianDevice(owner,'open',key).then(result=>{
  if(session!==current||!result?.enabled||document.hidden||
     !workspaceState(owner).visible.some(s=>s.id===result.scope&&s.role==='guardian'))return
  document.dispatchEvent(new CustomEvent('family-update',{detail:{owner,scope:result.scope}}))
  clearTimeout(familyRefresh)
  familyRefresh=setTimeout(async()=>{
   if(current!==session||document.hidden)return
   const state=await readFamily(current).catch(()=>null)
   if(current!==session||!state)return
   if(state.band==='adult')refreshWorkspaces(owner,state)
   else enterPrivacyCheck(current)
  },500)
 }).catch(()=>{})
}
async function openGuardianAlert(key:string,owner:string):Promise<void>{
 if(!nativePush.guardianDevice||session?.user.id!==owner)return
 const turn=++guardianVisit
 guardianPrompt?.remove()
 let scope:string|undefined
 try{scope=(await nativePush.guardianDevice(owner,'open',key))?.scope}catch{}
 if(session?.user.id!==owner||turn!==guardianVisit)return
 const linked=scope&&workspaceState(owner).visible.some(s=>s.id===scope&&s.role==='guardian')
 if(linked&&!appLinks.peek()&&!connection?.isSaving()&&!hasOpenLabEdit()&&!document.querySelector('dialog[open]')){
  enterSpace(owner,brand?.parentElement??app,scope,true)
  return
 }
 // Keep work in progress intact. Retry resolves the route again before opening.
 if(appLinks.peek())return
 const banner=document.createElement('aside')
 banner.className='app-link-handoff'
 banner.innerHTML='<p role="status"><strong>TenAceIQ update</strong><span>'+
  (linked?'Finish your current task to open this update.':'Couldn’t open this update. Check your connection and family links.')+
  '</span></p><button type="button" data-link-open>'+(linked?'Open':'Retry')+
  '</button><button type="button" class="secondary" data-link-dismiss aria-label="Dismiss update">×</button>'
 banner.querySelector('[data-link-open]')!.addEventListener('click',()=>void openGuardianAlert(key,owner))
 banner.querySelector('[data-link-dismiss]')!.addEventListener('click',()=>banner.remove())
 guardianPrompt=banner
 app.before(banner)
}
const chatUnread=createChatUnreadCounter(client,value=>{publishCoachMessageCounts(value);nativePush.syncBadge(value);paintChatsBadge(navigation.querySelector<HTMLElement>('[data-screen="teams"]')!,combinedChatUnread(value),value?.coach?.available===false);teamRoom?.refreshUnread()})
const updatesCounter=createUpdatesCounter(client,count=>{
 updatesEntry.setAttribute('aria-label',count===null?'Updates':'Updates, '+count+' unread')
 const badge=updatesEntry.querySelector<HTMLElement>('.updates-header-badge')!;badge.hidden=count===null||count===0;badge.textContent=count===null?'':count>99?'99+':String(count)
})
const nativePurchases=storePurchases(client)
const signOut=createNativeSignOut(client,async owner=>{
 await nativePush.beforeSignOut(owner)
 if(teamScoreDrafts?.owner===owner)await teamScoreDrafts.clear()
},()=>session?.user.id||null)
function setNativeSession(next:typeof session){if(next){biometricLogin?.dispose();biometricLogin=null}chatReceipts.setOwner(next?.user.id||null);nativePush.setSession(next);if(nativePush.supportsCoachAlerts())coachAlerts.setOwner(next?.user.id||null);coachHandoff.syncOwner();activityHandoff.syncOwner();nativePurchases.setOwner(next?.user.id||null);updatesCounter.setOwner(next?.user.id||null);chatUnread.setOwner(next?.user.id||null)}

function focusLabCoachShortcut(shortcuts:HTMLElement,...sectionsAbove:HTMLElement[]){
  const shortcut=shortcuts.querySelector<HTMLButtonElement>('[data-app-destination="coach"]')
  if(shortcut)focusLabDestination(shortcut,shortcut,'center',...sectionsAbove)
}

async function lab(entry?:'coach'|'trophies'|PlayerLink|{scorecard:CalendarScorecardSeed;backToTeamResults?:()=>void},restoreY?:number) {
  personalMatchLog=undefined
  tiqAssessment=undefined
  agenda?.dispose();agenda=null
  labTeamMatch?.dispose();labTeamMatch=null
  updates?.dispose();updates=null
  sharedMatch?.dispose();sharedMatch=null;sharedSchedule?.dispose();sharedSchedule=null;teamInvite?.dispose();teamInvite=null;playerChats?.dispose();playerChats=null
  emailAuth?.dispose();emailAuth=null
  accountSettings?.dispose();accountSettings=null
  goals?.dispose();goals=null
  training?.dispose();training=null
  document.querySelector<HTMLDialogElement>('[data-team-navigation-warning]')?.close()
  teamRoom?.dispose();teamRoom=null
  comparison?.dispose();comparison=null
  following?.dispose();following=null
  explore?.dispose()
  explore = null
  connection?.dispose()
  connection = null
  const current = session
  if (!current) return login()
  selectNavigation('lab','lab',restoreY!==undefined)
  recovery?.dispose()
  recovery = null
  details?.dispose();details=null
  const version = ++revision
  const link=typeof entry==='object'&&'profile' in entry?entry:undefined
  const scorecardEntry=typeof entry==='object'&&'scorecard' in entry?entry:undefined
  const scorecard=scorecardEntry?.scorecard
  labTeamReturnVersion=scorecardEntry?.backToTeamResults?version:undefined
  if(!firstPartyBuild&&!link?.profile){
    app.dataset.state = 'loading'
    app.innerHTML = linkedLabOwner===current.user.id
      ?labScoreboardHtml(null)
      :'<header class="tab-hero tab-hero-court"><small class="stat-eyebrow">Your game</small><h1>My Lab</h1><p role="status">Loading your player profile…</p></header>'
  }
  const { data, error } = firstPartyBuild
    ? {data:null,error:null}
    : link?.profile ? {data:link.profile,error:null}
    : await client.from('profiles').select('linked_player_id,linked_player_name,linked_team_name,linked_league_name')
      .eq('id', current.user.id).abortSignal(AbortSignal.timeout(12000)).maybeSingle()
  if (version !== revision || current.user.id !== session?.user.id) return
  app.dataset.state = error ? 'unavailable' : 'ready'
  const playerId=typeof data?.linked_player_id==='string'?data.linked_player_id:''
  if(!error)linkedLabOwner=playerId?current.user.id:undefined
  const hasIdentity=firstPartyBuild||Boolean(playerId&&data?.linked_player_name)
  const goalScope=firstPartyBuild?accountGoalScope(current.user.id):playerId?{owner:current.user.id,player:playerId}:null
  const justConnected=hasIdentity&&link?.id===playerId
  const tools=error?'':labActionsHtml()+
    (firstPartyBuild?'':'<section><h2>Uploads & imports</h2><p>Check saved scorecards, schedules and roster imports.</p><button type="button" class="secondary" data-open-imports>Open uploads & imports</button></section>'+
    '<section><h2>League Office</h2><p>Review your owned league seasons, schedules and results.</p><button type="button" class="secondary" data-league-office>Open League Office</button></section>')
  const controls=`<button id="refresh">${error?'Try again':'Refresh profile'}</button><button class="secondary" id="logout">Log out</button><p role="alert" id="notice"></p>`
  const identity=error
    ? `<header class="tab-hero tab-hero-court"><h1 tabindex="-1">My Lab</h1><p role="alert">${link?'Your player record was connected. Try again to load My Lab.':'Can’t load your profile. Check your connection, then try again.'}</p></header>`
    : `${firstPartyBuild||playerId&&data?labScoreboardHtml(data,justConnected):''}<div id="lab-identity">${hasIdentity?labIdentityHtml(data):playerSetupHtml()}</div>`
  const trainingContent=!error&&hasIdentity?labTrainingActionsHtml()+
    '<section id="lab-goal-context"><h2>Training notes</h2><div id="goal-context-copy"><p>Bring your saved goals and notes into this week’s tennis.</p></div><button type="button" data-lab-goals>Open goals and notes</button></section>':''
  const matches=!firstPartyBuild&&!error&&playerId?`<section id="recent-results" aria-labelledby="results-title">
    <div class="lab-recent-heading">
      <h2 id="results-title" tabindex="-1">Recent matches</h2>
      <button type="button" class="secondary" data-lab-scorecard-return hidden><span aria-hidden="true">↑</span> Back to scoreboard</button>
    </div>
    <div id="results-content" aria-live="polite"></div>
  </section>`:''
  const workspace=firstPartyBuild&&entry!=='coach'?'<div data-space-entry hidden></div>':''
  app.innerHTML=workspace+identity+trainingContent+(!firstPartyBuild&&!error&&!playerId
    ?`<details class="lab-setup-utilities"><summary>More My Lab tools</summary>${tools}${controls}</details>`
    :tools+matches+controls)

  syncWorkspaceEntries()
  const labHeading=app.querySelector<HTMLElement>('h1')
  if(labHeading){
    labHeading.tabIndex=-1
    // Focus while only the heading and shell need layout, before mounting cards.
    if(restoreY===undefined&&(entry!=='coach'||!(firstPartyBuild||playerId)))labHeading.focus({preventScroll:true})
  }
  let selectedLabGoal:LabGoal|undefined
  const bindLabActions=()=>{
  const invite=app.querySelector<HTMLButtonElement>('[data-setup-team]')
  if(invite)invite.onclick=()=>launchTeamInvite('',invite)
  bindAppDestinations(app,openDestination)
  app.querySelectorAll<HTMLButtonElement>('[data-lab-goals]').forEach(button=>{button.onclick=()=>{
    if(goals?.isOpen()||training?.isOpen()||!goalScope)return
    const active=()=>version===revision&&current.user.id===session?.user.id,heroTrigger=Boolean(button.closest('#lab-identity'))
    goals=openLabGoals(client,goalScope,active,goal=>{
      const host=app.querySelector<HTMLElement>('#goal-context-copy');if(!active()||!host)return;selectedLabGoal=goal
      host.innerHTML='<h3>'+escape(goal.goal)+'</h3><p>'+escape(goal.improveNext||goal.progressUpdate||'Review your notes before the next match or practice.')+'</p>'+goalReadinessHtml(goal)
    },()=>{if(!active()||!selectedLabGoal)return;const host=app.querySelector<HTMLElement>('#lab-identity');if(host){host.innerHTML=labIdentityHtml(data,undefined,selectedLabGoal);bindLabActions();if(heroTrigger)host.querySelector<HTMLElement>('[data-lab-goals]')?.focus({preventScroll:true})}})
  }})
  app.querySelectorAll<HTMLButtonElement>('[data-lab-screen]').forEach(b=>{b.onclick=()=>{if(b.dataset.labScreen==='competitions'){launchCompetitions('mine',b);return}if(b.dataset.labScreen==='following'){openFollowing();return}if(b.dataset.labScreen==='matchup'){openMatchup();return}navigation.querySelector<HTMLButtonElement>(`[data-screen="${b.dataset.labScreen}"]`)?.click()}})
  app.querySelectorAll<HTMLButtonElement>('[data-training]').forEach(button=>{button.onclick=()=>{
   if(training?.isOpen())return
   const action=button.dataset.training
   const initial=action==='weeks'?{view:'weeks'} as const:action==='inbox'||action==='progress'?action:'catalog'
   button.focus({preventScroll:true})
   training=openLevelUp(client,current.user.id,()=>version===revision&&current.user.id===session?.user.id,initial,action==='next'?{cardId:button.dataset.trainingCard||'',identitySlug:button.dataset.trainingDirection||''}:undefined)
  }})
  app.querySelectorAll<HTMLButtonElement>('[data-lab-profile]').forEach(button=>{button.onclick=()=>{if(!data?.linked_player_id||!data.linked_player_name)return;details?.dispose();details=null;const profileVersion=++revision;selectNavigation('explore');profileOpen=true;explore=showPlayerDetail(app,client,()=>profileVersion===revision&&current.user.id===session?.user.id,{player:{id:data.linked_player_id,name:data.linked_player_name,location:null,flight:null},back:()=>{void lab()},backLabel:'Back to My Lab'})}})
  app.querySelectorAll<HTMLButtonElement>('[data-connect-player],#connect-player').forEach(connectButton=>{connectButton.onclick = () => {
    details?.dispose()
    details = null
    labRatingTrends?.dispose();labRatingTrends=null
    const connectionVersion = ++revision
    const isCurrent = () => connectionVersion === revision && current.user.id === session?.user.id
    connection = showPlayerConnection(app, {
      search: term => findPlayers(client, term),
      connect: playerId => connectPlayer(client, playerId, current.user.id, isCurrent),
      onConnected: link => { void lab(link) },
      teamInvite:hasIdentity?undefined:trigger=>launchTeamInvite('',trigger),
      openStarterAction:hasIdentity?undefined:openDestination,
    }, () => { void lab() }, isCurrent)
  }})
  }
  app.querySelector('[data-open-imports]')?.addEventListener('click',()=>{void launchDataImports(current.user.id,()=>version===revision&&current.user.id===session?.user.id)})
  if(!firstPartyBuild)app.querySelector('[data-league-office]')?.addEventListener('click',()=>{if(leagueOffice?.isOpen()||training?.isOpen()||goals?.isOpen())return;leagueOffice=openLeagueOffice(client,current.user.id,()=>version===revision&&current.user.id===session?.user.id)})
  bindLabActions()
  refreshLabTraining=undefined
  let dailyFocus:ReturnType<typeof mountDailyFocus>|undefined
  const coachAssignment=(button:HTMLButtonElement,id:string)=>{
    const active=()=>version===revision&&current.user.id===session?.user.id
    if(!active()||!button.isConnected||connection?.isSaving()||document.querySelector('dialog[open]'))return
    button.focus({preventScroll:true})
    training=openLevelUp(client,current.user.id,active,{view:'coach',assignmentId:id,
      onClose:work=>{if(active())coachNextAssignment.update(current.user.id,work)}})
  }
  const coachDraft=(button:HTMLButtonElement,id:string,name:string,draft:string)=>{
    const active=()=>version===revision&&current.user.id===session?.user.id
    if(!active()||!button.isConnected||document.querySelector('dialog[open]'))return
    coachWorkspace=openCoachMessages(client,current.user.id,active,button,undefined,id,undefined,()=>{void chatUnread.refresh()},{body:draft,coach:name})
  }
  const openMyWeek=(trigger:HTMLButtonElement,view:'recap'|'week-ahead'='recap')=>{
    const active=()=>version===revision&&current.user.id===session?.user.id
    if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
    trigger.focus({preventScroll:true})
    training=openLevelUp(client,current.user.id,active,{view,
      weeklyReport:tiqAssessment?()=>{if(active())tiqAssessment?.weeklyReport(trigger)}:undefined,
      posted:()=>personalMatchLog?.postedForWeek()??[],
      compose:(id,name,body)=>coachDraft(trigger,id,name,body),
      review:card=>personalMatchLog?.review(card,trigger)??false})
  }
  const calendar=document.createElement('div')
  if(!error){
    calendar.className='lab-up-next'
    const scoreboard=app.querySelector('.lab-scoreboard')
    if(scoreboard)scoreboard.after(calendar)
    else app.querySelector('#refresh')!.before(calendar)
    const active=()=>version===revision&&current.user.id===session?.user.id
    const today=firstPartyBuild&&scoreboard?document.createElement('div'):undefined
    if(today){
      today.className='lab-today'
      today.setAttribute('role','region')
      today.setAttribute('aria-labelledby','lab-today-title')
      today.innerHTML=`<div class="today-heading"><div><h2 id="lab-today-title" tabindex="-1">Your tennis today</h2>
        <span data-today-state role="status">Checking your calendar…</span></div>
        <button type="button" class="secondary" data-my-week aria-describedby="lab-week-progress">My week<small aria-hidden="true" data-week-progress hidden></small></button><span class="sr-only" id="lab-week-progress"></span></div>
        <button type="button" class="secondary" data-agenda-preview hidden></button>
        <details class="today-agenda" hidden><summary></summary><div></div></details>
        <details class="play-week" hidden><summary><span>Next 7 days</span><small></small></summary><div></div></details>`
      const recap=today.querySelector<HTMLButtonElement>('[data-my-week]')!
      recap.onclick=()=>openMyWeek(recap)
      const focus=document.createElement('section')
      focus.className='daily-focus'
      focus.hidden=true
      today.append(focus)
      dailyFocus=mountDailyFocus(focus,current.user.id,active,(button,cardId,quick)=>{
        if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
        button.focus({preventScroll:true})
        training=openLevelUp(client,current.user.id,active,'catalog',{cardId,identitySlug:'',pressure:quick?.pressure,practiceCue:quick?.cue,medalTarget:quick?.medalTarget,startNow:!!quick})
      },(button,weekAhead)=>{
        if(weekAhead)return openMyWeek(button,'week-ahead')
        if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
        button.focus({preventScroll:true})
        training=openLevelUp(client,current.user.id,active,'planner')
      },{client,compose:coachDraft,assignment:coachAssignment},button=>{
        if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
        button.focus({preventScroll:true})
        playerChats=openPlayerChats(client,current.user.id,active,()=>{
          playerChats=null
          if(active()&&button.isConnected)button.focus({preventScroll:true})
        },{closeToSource:true,planHit:true})
      },(trigger,prep)=>{if(active())tiqAssessment?.playerProfile(trigger,prep)},openMyWeek,
      (card,button,sessionId)=>personalMatchLog?.review(card,button,sessionId,true)??false)
      calendar.before(today)
      today.querySelector('.today-heading')!.after(calendar)
      let generation=0
      const owner=current.user.id
      refreshLabTraining=change=>{
        if(!active()||!focus.isConnected)return
        if(change==='goal'){dailyFocus?.refreshGoal();return}
        const request=++generation
        const valid=()=>active()&&focus.isConnected&&request===generation
        if(recentTraining?.owner===owner&&recentTraining.summary.today===localCalendarDate()&&Date.now()-recentTraining.loaded<120000){
          dailyFocus?.training(recentTraining.summary)
          return
        }
        personalMatchLog?.refreshPractice()
        void loadTrainingHistory(client,owner,valid).then(rows=>{
          if(!valid())return
          const now=new Date()
          const summary=todayTraining(owner,rows,now)
          recentTraining={owner,summary,loaded:now.getTime()}
          dailyFocus?.training(summary)
          personalMatchLog?.refreshPractice()
        }).catch(()=>{if(valid())dailyFocus?.training(undefined)})
      }
      refreshLabTraining()
    }
    if(firstPartyBuild){
      const challenge=document.createElement('section')
      challenge.hidden=true
      challenge.className='lab-coach-challenge'
      challenge.setAttribute('aria-label','Coach challenge')
      const labAgenda=today??calendar
      labAgenda.after(challenge)
      const owner=current.user.id
      coachNextAssignment.mountChallenge(challenge,owner,active,(button,assignmentId,challengeRevision)=>{
        if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
        button.focus({preventScroll:true})
        training=openLevelUp(client,owner,active,{view:'coach',assignmentId,challengeRevision,onClose:work=>coachNextAssignment.update(owner,work)})
      },(button,feedbackId)=>{
        if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
        button.focus({preventScroll:true})
        training=openLevelUp(client,owner,active,{view:'coach',feedbackId,onClose:work=>coachNextAssignment.update(owner,work)})
      },dailyFocus?.coachWork)
    }
    calendarHighlights.mount(calendar,current.user.id,active,Boolean(scoreboard),
      (button,event,onClose)=>launchCalendar(button,{event,onClose}),'up-next',{
       today,dailySchedule:dailyFocus?.schedule,
       team:firstPartyBuild?(button,team,action,onReturn)=>{
        if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
        if(button.disabled)return
        const room:import('./team-room-data').TeamMatchRoom={...team.scope,id:team.roomId,manualFixture:true,canScheduleMatch:false,scheduleLinked:false}
        const verifyCaptain=async(stillHere:()=>boolean)=>{
          const verified=(await loadTeamRoom(client,current.user.id,stillHere,team.scope)).room
          if(verified?.id===team.roomId)room.captainPlan=verified.captainPlan
          return verified?.id===team.roomId&&verified.manualFixture===true&&verified.canScheduleMatch===true
        }
        const done=(changed:boolean)=>{labTeamMatch=null;if(active()){button.focus({preventScroll:true});onReturn(changed)}}
        const openLineup=()=>{
          labTeamMatch=openTeamNextMatch(client,current.user.id,room,active,(changed,_message,_kind,day)=>{
           if(!active())return
           if(!day){done(changed);return}
           labTeamMatch=openTeamCourtCheckIn(client,current.user.id,room,active,()=>done(true),teamScoreDrafts,day,matchRecapDestination(active))
          },()=>false,{verifyCaptain,daySource:'My Lab',calendarSchedule:{revision:team.revision,nextMatch:team.match}})
        }
        if(action==='lineup')openLineup()
        else labTeamMatch=openTeamCourtCheckIn(client,current.user.id,room,active,revision=>done(revision!==team.revision),teamScoreDrafts,
          {fromLab:action,revision:team.revision,openLineup},matchRecapDestination(active))
       }:undefined,
       scorecard:firstPartyBuild&&!scorecard?seed=>guardNavigation(()=>{if(active())void lab({scorecard:seed})}):undefined,
       practice:(button,practice,event,startNow)=>{
        if(connection?.isSaving()||document.querySelector('dialog[open]'))return
        training=openScheduledPractice(current.user.id,active,button,practice,{event,startNow,onClose:()=>{if(active())calendarHighlights.refreshPractice(true)}})
       },
      })
  }
  if(!firstPartyBuild){
    const alerts=document.createElement('section');app.querySelector('#logout')!.before(alerts);nativePush.mount(alerts)
  }
  app.insertAdjacentHTML('beforeend', accountLinksHtml)
  bindAccountLinks(app)
  const overviewButton=app.querySelector<HTMLButtonElement>('#lab-training-refresh'),overviewStatus=app.querySelector<HTMLElement>('#lab-training-status'),identityHost=app.querySelector<HTMLElement>('#lab-identity')
  if(overviewButton&&overviewStatus&&identityHost)overviewButton.onclick=async()=>{
    if(overviewButton.disabled||version!==revision||current.user.id!==session?.user.id)return
    overviewButton.disabled=true;overviewStatus.textContent='Loading saved practice…'
    const active=()=>version===revision&&current.user.id===session?.user.id&&identityHost.isConnected
    try{
      const rows=await loadTrainingHistory(client,current.user.id,active)
      if(!active())return
      if(training?.isOpen()||goals?.isOpen()){overviewStatus.textContent='Close training or notes, then refresh saved practice.';return}
      identityHost.innerHTML=labIdentityHtml(data,labTrainingOverview(rows));bindLabActions()
      overviewButton.textContent='Refresh saved practice';overviewStatus.textContent='Saved practice loaded. Weekly progress uses your latest 40 sessions.'
      const repHeading=identityHost.querySelector<HTMLElement>('[data-native-part="postRepProof"] h2, [data-native-part="repContent"] h2')
      if(repHeading&&(document.activeElement===overviewButton||document.activeElement===document.body)){
        repHeading.tabIndex=-1;repHeading.focus({preventScroll:true});repHeading.scrollIntoView({block:'center'})
      }
    }catch{if(active())overviewStatus.textContent='Couldn’t load saved practice. Try again when connected.'}
    finally{if(active())overviewButton.disabled=false}
  }
  app.querySelector<HTMLButtonElement>('#refresh')!.onclick = () => guardNavigation(()=>{void lab(error?link:undefined)})
  app.querySelector<HTMLButtonElement>('#logout')!.onclick = async event => {
    const button=event.currentTarget as HTMLButtonElement;button.disabled=true
    try {await signOut(current.user.id)}
    catch {if(version!==revision||!button.isConnected)return;app.querySelector('#notice')!.textContent='Couldn’t log out. Check your connection and try again.';button.disabled=false}
  }
  if (!error&&(firstPartyBuild||playerId)) {
    const shortcuts=document.createElement('div');shortcuts.innerHTML=homeShortcutsHtml()
    if(firstPartyBuild){
      const labAgenda=calendar.closest<HTMLElement>('.lab-today')??calendar
      labAgenda.after(shortcuts)
      const scoreReviewShortcut = !entry ? document.createElement('div') : undefined
      if (scoreReviewShortcut) {
        scoreReviewShortcut.className = 'lab-up-next lab-score-review-shortcut'
        scoreReviewShortcut.hidden = true
        shortcuts.before(scoreReviewShortcut)
      }
      bindAppDestinations(shortcuts,openDestination)
      const matchLog = document.createElement('div')
      shortcuts.after(matchLog)
      const active = () => version===revision&&current.user.id===session?.user.id
      const starterTiq = document.createElement('div')
      shortcuts.before(starterTiq)
      const ratingJump=app.querySelector<HTMLButtonElement>('.lab-rating-jump')
      if(ratingJump)ratingJump.onclick=event=>{
        if(!active()||document.querySelector('dialog[open]'))return
        const title=starterTiq.querySelector<HTMLElement>('#starter-tiq-title')
        if(title)focusSection(title,event)
        title?.closest('section')?.scrollIntoView({block:'start'})
      }
      const practiceFocus=document.createElement('div');starterTiq.after(practiceFocus)
      const openPlan=(trigger:HTMLElement,planId?:string,practice?:TrainingSession|null,week?:DevelopmentWeek,season?:{skill?:import('../../lib/tiq-assessment-skills').TiqSkillId}):void=>{
        if(!active()||document.querySelector('dialog[open]'))return
        coachWorkspace=openGrowthPlan(client,current.user.id,active,trigger,{
          coachMessage:(button,id,coach,body)=>openCoachMessages(client,current.user.id,active,button,undefined,id,undefined,()=>{void chatUnread.refresh()},{body,coach}),
          planId,practice,week,season,matches:()=>starterAssessment.matchHistory(),updated:(snapshot,pendingId,pendingUnavailable)=>practicePlan.update(snapshot,pendingId,pendingUnavailable),
          restoreFocus:()=>{const target=trigger.isConnected?trigger:practiceFocus.querySelector<HTMLElement>('[data-plan-open]')??starterTiq.querySelector<HTMLElement>('[data-starter-plan]');target?.focus({preventScroll:true})},
          retake:()=>{if(active())starterTiq.querySelector<HTMLButtonElement>('[data-starter-edit]')?.click()},
          drill:(cardId,plan)=>{if(active())training=openLevelUp(client,current.user.id,active,'catalog',{cardId,identitySlug:'',pressure:plan.target.startsWith(pressurePrefix),returnTo:{
            label:'Back to plan',target:plan.target,onReturn:saved=>{if(active()){training=null;openPlan(trigger,plan.id,saved)}},
          }})},
        })
      }
      const practicePlan=mountGrowthHome(practiceFocus,client,current.user.id,active,(trigger,id)=>openPlan(trigger,id))
      const bindLabPractice=(panel:HTMLElement,drill:{id:string;title:string},target:string|(()=>string),partner=false)=>{
        const button=panel.querySelector<HTMLButtonElement>('[data-recap-book]')!
        const parent=panel.closest('dialog')
        const canPresent=()=>!connection?.isSaving()&&!agenda?.isOpen()&&document.querySelector('dialog[open]')===parent
        let busy=false
        bindDrillSchedule(client,current.user.id,{
          active:()=>active()&&button.isConnected&&(!parent||parent.open),blocked:()=>busy||!canPresent(),canPresent,
          busy:value=>{busy=value},calendar:value=>{agenda=value},
          invitePartner:partner&&firstPartyBuild?(trigger,practiceInvite)=>{
            const currentView=()=>active()&&trigger.isConnected&&!!parent?.open
            if(!currentView()||!canPresent()||playerChats?.isOpen())return
            playerChats=openPlayerChats(client,current.user.id,currentView,()=>{
              playerChats=null
              if(currentView())trigger.focus({preventScroll:true})
            },{compose:true,closeToSource:true,practiceInvite})
          }:undefined
        },panel,drill.id,drill.title,target,()=>calendarHighlights.refreshPractice(true))
      }
      const starterAssessment = mountStarterTiq(starterTiq,current.user.id,active,(cardId,trigger,pressure,practiceCue)=>{
        if(!active()||document.querySelector('dialog[open]'))return
        trigger.focus({preventScroll:true})
        training=openLevelUp(client,current.user.id,active,'catalog',{cardId,identitySlug:'',pressure,practiceCue})
      },()=>{
        const heading = matchLog.querySelector<HTMLElement>('#personal-matches-title')
        heading?.focus({preventScroll:true})
        heading?.closest('section')?.scrollIntoView({block:'start'})
      },(trigger,self)=>{
        if(!active()||document.querySelector('dialog[open]'))return
        coachWorkspace=openCoachAssessments(client,current.user.id,active,{trigger,self})
      },trigger=>{
        if(!active()||document.querySelector('dialog[open]'))return
        coachWorkspace=openPlayerProgress(client,current.user.id,active,trigger,()=>{
          if(active())starterTiq.querySelector<HTMLButtonElement>('[data-starter-edit]')?.click()
        },starterAssessment.matchHistory,()=>{
          if(active())starterTiq.querySelector<HTMLButtonElement>('[data-lab-page="week"]')?.click()
        })
      },{client,openPlan,practiceForMatch:dailyFocus?.practiceForMatch,upcoming:()=>dailyFocus?.upcoming()??[],focusChanged:dailyFocus?.refreshGamePlan,weekly:{
          existing:practicePlan.hasPlan,open:(trigger,week)=>openPlan(trigger,undefined,null,week),
          schedule:(panel,week)=>bindLabPractice(panel,week.skill.drill,week.block.target,week.players>1)
        },
        ratingChanged:(score,editing,focus,coaches)=>{
          queueMicrotask(()=>{if(active())firstWeek.refresh()})
          if(active()&&!editing)dailyFocus?.assessment(focus,coaches)
          if(!ratingJump||!active())return
          const label=editing?'Resume assessment':score===undefined?'Find my TiQ':'TiQ'
          const value=ratingJump.querySelector<HTMLElement>('[data-lab-rating]')!
          value.textContent=label
          if(!editing&&score!==undefined){
            const number=document.createElement('b')
            number.textContent=String(score)
            value.append(number,' / 10')
            ratingJump.setAttribute('aria-label',`TiQ ${score} out of 10, self-assessed. View your rating`)
          }else ratingJump.removeAttribute('aria-label')
          ratingJump.disabled=false
        },
        message:coachDraft,assignment:coachAssignment,
        review:(card,trigger,sessionId)=>personalMatchLog?.review(card,trigger,sessionId)??false,openHistory:(trigger,device,changed,closed)=>{
        coachWorkspace=openTiqAccountHistory(client,current.user.id,active,trigger,{device,changed,closed})
      }})
      tiqAssessment=starterAssessment
      let hasLoggedMatch=false
      personalMatchLog=mountPersonalMatchLog(matchLog,client,current.user.id,active,personalMatchForm,{
        seed:scorecard,backToTeamResults:scorecardEntry?.backToTeamResults,requestNavigation:guardNavigation,scoreReviewShortcut,
        onRecentScorecards:cards=>{
          hasLoggedMatch=cards.length>0
          if(active())firstWeek.refresh()
          starterAssessment.showRecentMatches(cards)
          if (active() && coachWorkspace && 'matchesUpdated' in coachWorkspace) coachWorkspace.matchesUpdated()
          syncMilestones()
        },onFocusScores:dailyFocus?.scores,skipDebrief:dailyFocus?.skipDebrief,
        practices:()=>recentTraining?.owner===current.user.id&&recentTraining.summary.today===localCalendarDate()?recentTraining.summary.practices:[],
        drillGoal:(id,format)=>recentTraining?.owner===current.user.id&&recentTraining.summary.today===localCalendarDate()
          ?recentTraining.summary.goals.get(format+'/'+id):undefined,
        openMyWeek,
        scheduleReviewDrill(panel,skill,pressure,target){
          bindLabPractice(panel,skill.drill,()=>(pressure()?pressurePrefix:'')+target())
        },
        openReviewDrill(cardId,goal,button,practiceCue){
          if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
          button.focus({preventScroll:true})
          training=openLevelUp(client,current.user.id,active,'catalog',{cardId,identitySlug:'',practiceCue,pressure:practiceCue?false:goal?.pressure,medalTarget:goal?.medalTarget})
        },
        openPractice:(match,currentMatch,results)=>openScorecardPractice(current.user.id,currentMatch,match.match_date,match.format==='doubles',match.outcome==='Won'?'won':'lost',results,readTakeaway(current.user.id,match.id)),
        openRematchInvite:(source,trigger,currentMatch)=>openScorecardInvite(current.user.id,source,trigger,currentMatch),
      })
      const trophies = document.createElement('div')
      matchLog.after(trophies)
      const syncMilestones=mountSetupTrophyCase(trophies,client,current.user.id,active,(action,button,drill)=>{
        if(drill){
          if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
          button.focus({preventScroll:true})
          training=openLevelUp(client,current.user.id,active,'catalog',{cardId:drill.cardId,identitySlug:'',pressure:drill.pressure,medalTarget:drill.medalTarget,onSaved:drill.onSaved})
        }else if(action==='chats')openTeamRoom()
        else if(action==='scorecard')matchLog.querySelector<HTMLButtonElement>('[data-log-match]')?.click()
        else openDestination(action,button)
      },entry==='trophies',(button,feedbackId)=>{
        if(!active()||connection?.isSaving()||document.querySelector('dialog[open]'))return
        button.focus({preventScroll:true})
        const owner=current.user.id
        training=openLevelUp(client,owner,active,{view:'coach',feedbackId,onClose:work=>coachNextAssignment.update(owner,work)})
      },starterAssessment.matchHistory,(button,skill)=>openPlan(button,undefined,null,undefined,{skill}))
      closeFirstWeek=mountFirstWeek(starterTiq,current.user.id,active,()=>!connection?.isSaving(),starterAssessment.recommendedTitle,(action,button)=>{
        const owner=current.user.id
        if(action==='contacts'){
          playerChats=openPlayerChats(client,owner,active,()=>{
            playerChats=null
            if(active()&&button.isConnected){
              button.focus({preventScroll:true})
              button.closest('.lab-first-week')?.scrollIntoView({block:'center'})
            }
          },{closeToSource:true,firstHit:firstWeek.current(owner)?.goal==='connect'})
        }else if(action==='log'){
          const add=matchLog.querySelector<HTMLButtonElement>('[data-log-match]')
          if(!hasLoggedMatch&&add&&!add.disabled)add.click()
          else matchLog.querySelector<HTMLElement>('#personal-matches-title')?.focus({preventScroll:true})
          matchLog.scrollIntoView({block:'start'})
        }else if(action==='card')syncMilestones.previewCard()
        else if(action==='assess'){
          starterTiq.querySelector<HTMLButtonElement>('[data-starter-edit]')?.click()
          starterTiq.querySelector('section')?.scrollIntoView({block:'start'})
        }else if(action==='drill'){
          if(starterAssessment.recommendedTitle())starterAssessment.startRecommended(button)
          else openDestination('training',button)
        }else if(action==='report')starterAssessment.weeklyReport(button)
        else if(action==='studio')guardNavigation(()=>showHub('coach',{role:'coach'}))
        else if(action==='captain')openTeamRoom(undefined,undefined,undefined,true)
        else if(action==='chats')openTeamRoom()
        else if(action==='events')guardNavigation(()=>showHub('compete',{role:'organizer'}))
        else if(action==='links'||action==='dashboard'){
          const {visible,pending,band}=workspaceState(owner)
          const links=visible.filter(s=>s.role==='guardian')
          if(band!=='adult'||(!pending&&!links.length))return
          if(action==='links'||pending)enterSpace(owner,button)
          else enterSpace(owner,button,links.length===1?links[0].id:{schedule:true})
        }else openDestination(action==='students'?'coach-workspace':action,button)
      },()=>hasLoggedMatch,labAgenda)
      const labHeader=app.querySelector('.lab-scoreboard')
      labHeader?.insertAdjacentHTML('beforeend',labQuickActions(showStudioShortcut(current.user.id)))
      labHeader?.querySelectorAll<HTMLButtonElement>('[data-lab-fast]').forEach(button=>button.onclick=event=>{
        if(!active()||document.querySelector('dialog[open]'))return
        const action=button.dataset.labFast
        if(action==='students'){openDestination('coach-workspace',button);return}
        if(action==='drills'){button.focus({preventScroll:true});openDestination('training',button);return}
        const target=action==='matches'?matchLog.querySelector<HTMLElement>('#personal-matches-title'):trophies.querySelector<HTMLElement>('.lab-trophy-case>summary')
        if(!target)return
        if(action==='trophies'&&!target.closest('details')?.open)target.click()
        focusSection(target,event)
        target.closest('section,details')?.scrollIntoView({block:'start'})
      })
      mountedLab={version,owner:current.user.id,opened:Date.now(),away:false}
      if(entry==='coach')focusLabCoachShortcut(shortcuts,labAgenda,starterTiq)
      else if(restoreY!==undefined){
        // Keep Chromium from anchoring to a placeholder during the first
        // paint, then let it anchor normally as later content arrives.
        window.scrollTo(0,restoreY)
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          if(active())app.removeAttribute('data-lab-restoring')
        }))
      }
      return
    }
    const active = () => version===revision && current.user.id===session?.user.id
    details = createMatchDetails(app, client, active, {openPractice: (match, currentMatch, outcome) =>
      openScorecardPractice(current.user.id,currentMatch,match.match_date,match.match_type?.trim().toLowerCase()==='doubles',outcome)})
    const content = app.querySelector<HTMLElement>('#results-content')!
    const ratingsSection=app.querySelector<HTMLElement>('.lab-scoreboard')!
    const recent=app.querySelector<HTMLElement>('#recent-results')!
    const recentHeading=recent.querySelector<HTMLElement>('#results-title')!
    const jump=ratingsSection.querySelector<HTMLButtonElement>('[data-lab-scorecard-jump]')
    const backToScoreboard=recent.querySelector<HTMLButtonElement>('[data-lab-scorecard-return]')!
    const revealScorecards=()=>{
      const list=content.querySelector<HTMLDetailsElement>('.recent-match-list')
      if(list)list.open=true
    }
    if(jump&&labHeading){
      jump.onclick=()=>{
        backToScoreboard.hidden=false
        revealScorecards()
        recentHeading.focus({preventScroll:true})
        recent.scrollIntoView({block:'start'})
      }
      backToScoreboard.onclick=()=>{
        backToScoreboard.hidden=true
        labHeading.focus({preventScroll:true})
        ratingsSection.scrollIntoView({block:'start'})
      }
    }
    app.querySelector('#lab-identity')!.before(recent)
    const trendSection=document.createElement('section')
    const formSection=document.createElement('div');formSection.className='lab-form-host'
    calendar.after(formSection,shortcuts,trendSection)
    if(entry==='coach')focusLabCoachShortcut(shortcuts,ratingsSection,calendar,formSection)
    labRatingTrends=mountLabRatingTrends(trendSection,client,playerId,()=>version===revision&&current.user.id===session?.user.id)
    bindLabActions()
    const pathSection=document.createElement('div');pathSection.className='lab-next-band';app.querySelector('#recent-results')!.after(pathSection)
    showPlayerRatings(ratingsSection.querySelector<HTMLElement>('[data-lab-ratings]')!,client,playerId,()=>version===revision && current.user.id===session?.user.id,true,{showcase:true,onReady:player=>{pathSection.innerHTML=labLevelPathHtml(player);bindLabActions()}})
    const refreshResults = async () => {
      content.dataset.state = 'loading'
      content.innerHTML = '<p role="status">Loading your latest matches…</p>'
      const result = await loadRecentResults(client, playerId, true)
      if (version !== revision || current.user.id !== session?.user.id || !content.isConnected) return
      if (result.error) {
        content.dataset.state = 'unavailable'
        content.innerHTML = '<p role="alert">Can’t load your matches. Check your connection and try again.</p><button class="secondary" id="retry-results">Retry matches</button>'
        content.querySelector<HTMLButtonElement>('#retry-results')!.onclick = () => { void refreshResults() }
        return
      }
      const rows = (result.data || []) as RecentMatchRow[]
      if (!rows.length) {
        const keepScorecardFocus=document.activeElement===recentHeading
        content.dataset.state = 'empty'
        recentHeading.textContent='Your first scorecard'
        content.innerHTML = labFirstScorecardHtml()
        ratingsSection.after(recent)
        if(keepScorecardFocus){recentHeading.focus({preventScroll:true});recent.scrollIntoView({block:'start'})}
        const jumpLabel=jump?.querySelector('span:first-child')
        if(jumpLabel)jumpLabel.textContent='First scorecard'
        bindAppDestinations(content,openDestination)
        return
      }
      mountLabRecentForm(formSection,rows,playerId,()=>version===revision&&current.user.id===session?.user.id,row=>details?.open(row,playerId))
      content.dataset.state = 'ready'
      showRecentResults(content, rows, playerId, row => details?.open(row, playerId),'your',true,{current:()=>version===revision&&current.user.id===session?.user.id,load:loaded=>loadOlderResults(client,playerId,loaded)})
      if(!backToScoreboard.hidden)revealScorecards()
    }
    void refreshResults()
  }
}

function openingStatus(message:string){
 const current=app.firstElementChild
 if(current?.classList.contains('app-opening-status')&&app.childNodes.length===1){
  if(current.textContent!==message)current.textContent=message
  return
 }
 const status=document.createElement('p')
 status.className='app-opening-status'
 status.setAttribute('role','status')
 status.textContent=message
 app.replaceChildren(status)
}
function clearAccountEntryViews(){
 mountedLab=undefined
 guardianVisit++
 guardianPrompt?.remove()
 guardianPrompt=undefined
 closeFamily?.();closeFamily=undefined
 personalMatchLog=undefined
 tiqAssessment=undefined
 agenda?.dispose();agenda=null;courtInvite?.dispose();courtInvite=null;labTeamMatch?.dispose();labTeamMatch=null;updates?.dispose();updates=null
 sharedMatch?.dispose();sharedMatch=null;sharedSchedule?.dispose();sharedSchedule=null;teamInvite?.dispose();teamInvite=null;playerChats?.dispose();playerChats=null
 accountSettings?.dispose();accountSettings=null;emailAuth?.dispose();emailAuth=null;biometricLogin?.dispose();biometricLogin=null
 labRatingTrends?.dispose();labRatingTrends=null;dataImports?.dispose();dataImports=null;competitions?.dispose();competitions=null
 tournaments?.dispose();tournaments=null;coachWorkspace?.dispose();coachWorkspace=null;leagueOffice?.dispose();leagueOffice=null
 goals?.dispose();goals=null;training?.dispose();training=null;teamRoom?.dispose();teamRoom=null;comparison?.dispose();comparison=null
 following?.dispose();following=null;explore?.dispose();explore=null;connection?.dispose();connection=null
 recovery?.dispose();recovery=null;details?.dispose();details=null;hub=null;profileOpen=false
 document.querySelector<HTMLDialogElement>('[data-team-navigation-warning]')?.close()
 document.querySelector<HTMLDialogElement>('[data-personal-navigation-warning]')?.close()
 navigation.hidden=true;headerActions.hidden=true;accountEntry.hidden=true
 document.body.dataset.screen='loading';app.dataset.state='loading'
 openingStatus(privacyOwner?'Checking privacy settings…':'Opening TenAceIQ…')
}
// A real auth session is kept separate from the unrestricted app session until
// an owner-specific decision arrives. Links and alerts cannot enter through a
// different navigation path while an account is pending or restricted.
function checkPrivacy(next:Session,preselection?:'teen'|'adult'){
 const owner=next.user.id
 const visit=++privacyVisit
 const current=()=>privacyOwner?.user.id===owner&&visit===privacyVisit
 const logout=createNativeSignOut(client,async()=>{},()=>privacyOwner?.user.id||null)
 const exit=()=>logout(owner).catch(()=>{if(current())alert('Couldn’t log out. Check your connection and try again.')})
 const settings=()=>{
  if(current()&&!accountSettings?.isOpen())accountSettings=openAccountSettings(client,owner,current,exit,
   app.querySelector<HTMLElement>('[data-settings]')??undefined,undefined,undefined,undefined,true)
 }
 const family=()=>{
  const trigger=app.querySelector<HTMLElement>('[data-review-family]:not([hidden]),[data-family]')
  if(trigger&&current())closeFamily=openFamily(client,owner,current,trigger)
 }
 const home=(band:FamilyState['band']|'offline')=>{
  if(!current())return
  const coachInvite=band==='teen'&&appLinks.peek()?.kind==='coach-invite'
  if(band!=='offline')appLinks.clear()
  app.dataset.state='private'
  privateHome(app,band,settings,()=>{if(privacyOwner)checkPrivacy(privacyOwner)},()=>void exit(),family,()=>current()?privacyOwner:null)
  syncWorkspaceEntries()
  if(coachInvite)showPrivateCoachNotice(app)
  else if(band==='teen')openPreferredSpace(owner)
 }
 const check=async(choice?:AgeChoice)=>{
  if(!current())return
  openingStatus('Checking privacy settings…')
  // Only the device's tab choice can overlap the privacy check. No member
  // content is requested until the adult session and its workspaces are ready.
  const opening=appLinks.peek()||choice==='teen'?undefined:
   resolveOpeningScreen(owner,()=>visit===privacyVisit).catch(()=>null)
  try{
   let data=await readFamily(privacyOwner??next,choice?{action:'declare',band:choice}:{action:'screen'})
   if(!current())return
   if(data.band==='unknown'&&preselection&&!choice){
    data=await readFamily(next,{action:'declare',band:preselection})
    if(!current())return
   }
   if(data.band==='adult'||data.band==='teen'){
    await loadWorkspaces(owner,data)
    if(!current())return
   }
   if(data.band==='adult'){
    const approved=privacyOwner??next
    privacyOwner=null
    applySession('SIGNED_IN',approved,{opening})
   }else if(data.band==='unknown'){
    ageScreen(app,band=>void check(band),()=>home('unknown'),true)
   }else home(data.band)
  }catch{home('offline')}
 }
 void check()
}

client.auth.onAuthStateChange((event,next)=>{
 if(!next){
  forgetWorkspaces()
  if(privacyOwner){++privacyVisit;privacyOwner=null;clearAccountEntryViews()}
  applySession(event,null);return
 }
 if(session?.user.id===next.user.id){
  applySession(event,next)
  // A privacy hold can be placed while the app is open. Recheck on token
  // rotation without interrupting an eligible member's draft or conversation.
  if(event==='TOKEN_REFRESHED')setTimeout(async()=>{
   if(session!==next)return
   const state=await readFamily(next).catch(()=>null)
   if(session!==next)return
   if(state?.band==='adult')refreshWorkspaces(next.user.id,state)
   else enterPrivacyCheck(next)
  },0)
  return
 }
 const preselection=emailAuth?.ageFor(next.user.email)
 const same=privacyOwner?.user.id===next.user.id
 if(same&&event==='TOKEN_REFRESHED'){
  privacyOwner=next
  if(workspaceState(next.user.id).band==='teen')setTimeout(async()=>{
   if(privacyOwner!==next)return
   const state=await readFamily(next).catch(()=>null)
   if(privacyOwner!==next)return
   if(state?.band==='teen')refreshWorkspaces(next.user.id,state)
   else enterPrivacyCheck(next)
  },0)
  return
 }
 enterPrivacyCheck(next,preselection)
})

function enterPrivacyCheck(next:Session,preselection?:'teen'|'adult'){
 // Bind the handoff before the age check so changing accounts discards it.
 appLinks.setOwner(next.user.id)
 forgetWorkspaces()
 if(session&&session.user.id!==next.user.id)void recapReminders?.setOwner(null)
 recapIncoming.hidden=true
 if(session){session=null;openingOwner=null;setNativeSession(null);guestExploreResume=undefined}
 privacyOwner=next
 authReady=false;incoming.hidden=true
 ++revision
 clearAccountEntryViews()
 document.body.dataset.screen='welcome'
 app.dataset.state='privacy'
 const turn=++privacyVisit
 setTimeout(()=>{if(turn===privacyVisit&&privacyOwner?.user.id===next.user.id)checkPrivacy(privacyOwner,preselection)},0)
}

function openPreferredSpace(owner:string){
 if(recapReminders?.pendingOwner()===owner)return
 const {prefs}=workspaceState(owner)
 const trigger=brand?.parentElement??app
 if(prefs.start&&!nativePush.hasPendingGuardian(owner)&&!appLinks.peek()&&!document.querySelector('dialog[open]'))enterSpace(owner,trigger,prefs.start)
}
function applySession(_event:string,next:Session|null,verified?:{opening?:Promise<OpeningTab|null>}){
 void recapReminders?.setOwner(next?.user.id??null)
  const ownerChanged=next?.user.id!==session?.user.id
 if(ownerChanged||!next)recapIncoming.hidden=true
  if(ownerChanged){
    calendarHighlights.stopTeamClock()
    closeFirstWeek?.();closeFirstWeek=undefined;firstWeek.forget()
    calendarHighlights.clear();coachNextAssignment.clear();recentTraining=undefined;refreshLabTraining=undefined;linkedLabOwner=undefined;exploreSearch=undefined
    exploreLayout={}
    personalMatchForm={}
    teamScoreDrafts=firstPartyBuild&&next?createTeamScoreDraftSession(next.user.id):undefined
    if(!session&&next&&_event==='SIGNED_IN'&&guestExploreResume)guestExploreResume.owner=next.user.id
    else guestExploreResume=undefined
  }
  const resumeLink=(!session&&Boolean(next))||_event==='INITIAL_SESSION'
  appLinks.setOwner(next?.user.id||null)
  // Keep the public visit and its sign-in handoff through late signed-out events.
  if(!next&&!session&&(guest||emailAuth||guestExploreResume)){setTimeout(()=>setNativeSession(null),0);return}
  if(next){guest?.dispose();guest=null}
  // A token rotation rechecks family access in the auth listener. Preserve
  // the already mounted Lab, its scroll position and its in-flight reads.
  if(firstPartyBuild&&next&&!ownerChanged&&_event==='TOKEN_REFRESHED'&&authReady&&app.dataset.state==='ready'){
    session=next
    setTimeout(()=>{if(session===next)setNativeSession(next)},0)
    return
  }
  if (next?.user.id === session?.user.id && (hasOpenLabEdit() || agenda?.isOpen() || courtInvite?.isOpen() || labTeamMatch?.isOpen() || updates?.isOpen() || sharedMatch?.isOpen() || teamInvite?.isOpen() || accountSettings?.isOpen() || details?.isOpen() || connection || explore || following || comparison || teamRoom || goals?.isOpen() || training?.isOpen() || competitions?.isOpen() || tournaments?.isOpen() || coachWorkspace?.isOpen() || hub || leagueOffice?.isOpen() || dataImports?.isOpen())) { session = next; setTimeout(()=>setNativeSession(next),0); return }
  session = next
  if(ownerChanged){openingOwner=null;clearAccountEntryViews()}
  const authRevision=++revision
  const openSession=()=>{
    if(next?.user.id!==session?.user.id||authRevision!==revision)return
    void (async()=>{
      const resume=guestExploreResume?.owner===next?.user.id?guestExploreResume?.visit:undefined
      guestExploreResume=undefined
      if(session){
        if(resume&&!appLinks.peek()){openingOwner=session.user.id;openExplore(resume)}
        else if(openingOwner!==session.user.id){
          const owner=session.user.id,current=()=>owner===session?.user.id&&authRevision===revision
          const destination=appLinks.peek()||recapReminders?.pendingOwner()===owner?'lab':await (verified?.opening??resolveOpeningScreen(owner,current).catch(()=>null))
          if(!current()||!destination)return
          openingOwner=owner
          // After the account and privacy checks, a direct invite needs no Lab requests.
          const pending=appLinks.peek()
          if(pending&&invitePurpose(pending)&&!document.querySelector('dialog[open]')){
            app.dataset.state='ready'
            resumeAppLink()
            if(appLinks.peek())await lab()
          }else if(pending||destination==='lab')await lab()
          else{app.dataset.state='ready';if(destination==='teams')openTeamRoom();else if(destination==='explore')openExplore();else showHub(destination)}
          if(session?.user.id===owner&&!resume&&!pending)openPreferredSpace(owner)
        }else await lab()
      }else login()
      if(next?.user.id===session?.user.id){setNativeSession(session);authReady=true;if(session&&(resume||resumeLink))resumeAppLink();coachHandoff.resume();activityHandoff.resume();resumeSunday()}
    })()
  }
  // Direct auth callbacks must leave the SDK lock before any more SDK calls.
  // The verified path already left it in enterPrivacyCheck and awaited family
  // and workspace checks. Recheck the revision before the next paint.
  if(verified)queueMicrotask(openSession)
  else setTimeout(openSession,0)
}
client.auth.getSession().catch(() => {
  storageUnavailable=true
  if(!session&&!guest)login()
})
// Reconnecting on court often coincides with waking the phone. Neither
// event should unmount the match or conversation that owns the current view.
function canRefreshLab(){
 return session&&authReady&&!hasOpenLabEdit()&&!agenda?.isOpen()&&!courtInvite?.isOpen()&&!labTeamMatch?.isOpen()&&
  !playerChats?.isOpen()&&!updates?.isOpen()&&!sharedMatch?.isOpen()&&!teamInvite?.isOpen()&&!accountSettings?.isOpen()&&
  !details?.isOpen()&&!labRatingTrends?.isScorecardOpen()&&!connection&&!explore&&!following&&!comparison&&!teamRoom&&
  !goals?.isOpen()&&!training?.isOpen()&&!competitions?.isOpen()&&!tournaments?.isOpen()&&!coachWorkspace?.isOpen()&&
  !hub&&!leagueOffice?.isOpen()&&!dataImports?.isOpen()
}
function isFreshLab(){
 if(!mountedLab||mountedLab.version!==revision||mountedLab.owner!==session?.user.id||
  app.dataset.state!=='ready'||document.body.dataset.screen!=='lab'||appLinks.peek()||!navigator.onLine)return false
 // Bound reuse from mount, so repeated quick switches cannot extend it.
 const now=Date.now(),age=now-mountedLab.opened
 return age>=0&&age<30_000&&Math.floor(now/60_000)===Math.floor(mountedLab.opened/60_000)&&
  !document.querySelector('dialog[open]')&&!app.querySelector('[role="alert"]:not(:empty),[data-retry]:not([hidden])')
}
// Coming back online and returning to the foreground can coincide. Recheck
// the owner and current screen at paint time so a new edit always wins.
let pendingLabFrame:number|undefined
function refreshVisibleLab(){
 if(pendingLabFrame!==undefined)return
 const visit=revision,owner=session?.user.id
 pendingLabFrame=requestAnimationFrame(()=>{
  pendingLabFrame=undefined
  if(visit!==revision||owner!==session?.user.id||document.hidden)return
  if(canRefreshLab())void lab(undefined,firstPartyBuild?window.scrollY:undefined).finally(()=>activityHandoff.resume())
  else activityHandoff.resume()
 })
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const quickReturn=mountedLab?.away&&isFreshLab()
    if(mountedLab)mountedLab.away=false
    if(session)void nativePurchases.recover(session.user.id).catch(()=>{})
    client.auth.startAutoRefresh()
    if(!quickReturn&&canRefreshLab())refreshVisibleLab()
    else activityHandoff.resume()
  }
  else {
    if(mountedLab)mountedLab.away=document.visibilityState==='hidden'&&navigator.onLine
    if(!updates?.hasChild()){updates?.dispose();updates=null}
    labRatingTrends?.dispose();labRatingTrends=null;client.auth.stopAutoRefresh()
  }
})
window.addEventListener('offline',()=>{mountedLab=undefined})
window.addEventListener('online', () => {
 // Keep the last schedule available offline. Never reuse it (or a failed
 // offline read) when reconnecting, including after a modal closes.
 calendarHighlights.expire()
 if(!document.hidden&&canRefreshLab())refreshVisibleLab()
})
