import {leagueSubCall,openLeagueSubs} from './league-subs-view'
import {operationsSend} from './native-operations-transport'
import {openSandboxEntries} from './sandbox-entries-view'
import {openScheduleAcknowledgement,type ScheduleRoundReturn} from './schedule-acknowledgement-view'
import {openWeatherDelay} from './weather-delay-view'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import type {SupabaseClient} from '@supabase/supabase-js'
import {publicCompetitionOwner,type CompetitionSnapshot,type CompetitionScope} from '../../lib/native-competitions-contract'
import type {OfficeDetail,OfficeResult} from '../../lib/native-league-office-contract'
import {loadCompetitions} from './competitions-data'
import {bindCompetitionSearch,competitionDirectoryHtml,competitionTotals,focusCompetitionSearchResults,leagueStatus as stateLabel} from './competition-directory'
import {competitionEntryActionHtml} from './competition-entry-action'
import {openTournaments} from './tournaments-view'
import {entryStatusLabel,openLeagueEntry} from './league-entry-view'
import {openLeagueDecisions} from './league-decisions-view'
import {openLeagueEntryContacts} from './league-entry-contacts-view'
import {leaguePrioritiesHtml,bindLeaguePriorities} from './league-priorities'
import {loadLeagueConfirmations,emptyLeagueConfirmationView,type LeagueConfirmationView} from './league-confirmations'
import {readLeaguePlayerConfirmation} from './tournament-player-confirmation'
import {scheduleChangesHtml} from './schedule-changes'
import {openScheduleRequests} from './schedule-requests-view'
import type {ScheduleAcknowledgement} from '../../lib/native-schedule-acknowledgement'
import type {RoundAcknowledgements} from '../../lib/native-schedule-acknowledgement'
import {leagueRoundReadinessHtml} from './league-round-readiness'
import {openLeagueSchedule} from './league-schedule-view'
import {openLeagueScores} from './league-score-view'
import {leagueAttentionHtml,leagueScoreReminderHtml,remindLeagueCaptains,showLeagueReminderCooldown,bindLeagueAttentionFilter,leagueAttentionReturnTarget,type LeagueAttentionFilter} from './league-attention-view'
import {bindLeagueMatchFinder,emptyLeagueFinder,emptyLeagueMatchFilters,filterLeagueFixtures,leagueFixtureDay,leagueFixtureHtml,leagueMatchViewHtml,leagueResultHtml,type LeagueMatchFilters} from './league-match-finder'
import {competitionScheduleReturnButton,bindCompetitionScheduleJumps,competitionScheduleClock,competitionScheduleJumpButton,focusCalendarCompetitionMatch,focusCompetitionMatch} from './competition-match-card'
import {html} from './match-details'
import {bindLeagueListFinder,emptyLeagueListFinder,emptyLeagueListFilters,leagueParticipantsViewHtml,leagueStandingsViewHtml,type LeagueListFilters} from './league-list-finder'
import {bindLeaguePlayerActions,openLeaguePlayerEvidence,restoreLeaguePlayerFocus} from './league-player-evidence'
import {bindLeagueTeamActions,openLeagueTeamEvidence,restoreLeagueTeamFocus} from './league-team-evidence'
import {restoreLeagueEvidenceFocus as restoreListFocus} from './league-evidence-dialog'
import {firstPartyBuild} from './build-scope'
import {courtAccountId} from '../../lib/native-court-result-contract'
import {openCaptainCourtScores} from './captain-court-view'
import {localCalendarDate} from './calendar-data'
import type {CalendarScorecardSeed} from './personal-match-data'
import {openLevelUp} from './level-up-view'
import './match-day.css'
import {competitionEmptyHtml,competitionLoadNoticeHtml} from './competition-feedback'
type View='home'|'fixtures'|'results'|'standings'|'participants'
type ReturnPosition={scroll:number}&({target:'league'|'league-entry'|'match-day'|'attention-scorecard'|'confirmation'|'schedule-requests';id:string}|{target:'registration'|'entry-requests'|'entry-contacts'|'score-queue'}|{target:'round-readiness';round:ScheduleRoundReturn})
export function competitionCardsHtml(snapshot:CompetitionSnapshot){
 return snapshot.leagues.length?'<div class="competition-cards">'+snapshot.leagues.map((l,i)=>{
  const related=snapshot.scope==='mine'?snapshot.connections.filter(c=>c.leagueId===l.id):[]
  const canViewEntry=related.some(c=>c.kind!=='organizer')
  const connections=related.map(c=>c.kind==='organizer'?'<li>Season you created</li>':`<li>
   <span>${c.kind==='team'?'Team entry':'Player entry'}</span>
   <span class="competition-entry-status" data-entry-status="${html(c.status)}">${c.status==='pending'?'Awaiting approval':entryStatusLabel(c.status)}</span>
  </li>`).join('')
  const name=html(l.name)
  return `<article class="competition-card">
   <div class="competition-card-meta"><span>${l.format==='team'?'Team league':'Player league'}</span><span class="competition-state" data-state="${html(l.status)}">${html(stateLabel(l.status))}</span></div>
   <h3>${name}</h3><p class="competition-card-detail">${html([l.season,l.flight,l.location].filter(Boolean).join(' · ')||'Season details pending')}</p>
   ${connections?`<ul class="competition-entry-list" aria-label="Your league connections" role="list">${connections}</ul>`:''}
   <div class="competition-card-actions">
    <button type="button" class="secondary" data-competition-league="${i}">Open league<span class="sr-only"> ${name}</span><span class="app-tool-arrow" aria-hidden="true">›</span></button>
    ${canViewEntry?`<button type="button" class="secondary" data-competition-league-entry="${i}">View entry<span class="sr-only"> for ${name}</span><span class="app-tool-arrow" aria-hidden="true">›</span></button>`:''}
   </div>
  </article>`
 }).join('')+'</div>':competitionEmptyHtml({icon:'leagues',heading:'h3',title:snapshot.scope==='mine'?'No connected public leagues yet':'No public leagues found',detail:snapshot.scope==='mine'?(firstPartyBuild?'Your submitted entries and published seasons you organize will appear here.':'Your submitted entries and leagues matched to your linked player will appear here. Browse leagues to see public seasons.'):'Public TiQ league seasons will appear here when published. Search by name or refresh to check again.',actions:snapshot.scope==='mine'?'<button type="button" class="secondary" data-competition-discover>Browse leagues</button>':''})
}
export function competitionSeasonHtml(d:OfficeDetail,view:View,today?:string,filters:LeagueMatchFilters=emptyLeagueMatchFilters(),listFilters:LeagueListFilters=emptyLeagueListFilters()){
 if(view==='home'){
  const localToday=today||competitionScheduleClock(d.league.timeZone).day
  const upcoming=filterLeagueFixtures(d.fixtures,emptyLeagueMatchFilters())
   .filter(f=>leagueFixtureDay(f)>=localToday&&!['cancelled','completed','postponed'].includes(f.status)).slice(0,2)
  return competitionTotals('Loaded season records',[
   [d.participants.length+(d.moreParticipants?'+':''),d.league.format==='team'?'Teams':'Players','participants','roster'],
   [d.fixtures.length+(d.moreFixtures?'+':''),'Dates','fixtures','schedule'],
   [d.results.length+(d.moreResults?'+':''),'Results','results','results']
  ])+'<h3 tabindex="-1">Coming up</h3>'+(upcoming.length?upcoming.map(f=>leagueFixtureHtml(f,'preview')).join(''):competitionEmptyHtml({icon:'calendar',title:'No upcoming dates here.',detail:'Check Schedule for past or postponed matches.'}))+(d.moreFixtures?'<p class="rating-context">This is a limited schedule sample. Open Schedule to review the loaded dates.</p>':'')+'<p class="rating-context">Times use '+html(d.league.timeZone)+'. Proposals and cancellations keep their recorded status.</p>'
 }
 if(view==='fixtures'||view==='results')return leagueMatchViewHtml(d,view,filters,view==='results')
 if(view==='participants')return leagueParticipantsViewHtml(d,listFilters,false)
 return leagueStandingsViewHtml(d,listFilters)
}
export function openCompetitions(client:SupabaseClient,owner:string,current:()=>boolean,initial:CompetitionScope='mine',onChats?:()=>void,send?:ScenarioSend,trigger?:HTMLElement,initialLeague='',calendarEntry?:{matchId?:string;fromUpdates?:true},initialQuery='',openPersonal?:(seed:CalendarScorecardSeed)=>void,subLink?:{token?:string}){
 const previous=trigger||(document.activeElement instanceof HTMLElement?document.activeElement:null),dialog=document.createElement('dialog')
 dialog.className='captain-lineup-dialog competitions-dialog';dialog.setAttribute('aria-label','Competitions')
 const fromFinder=!!initialLeague&&trigger?.dataset.openEvent===initialLeague
 const guest=firstPartyBuild&&owner===publicCompetitionOwner
 let disposed=false,version=0,busy=false,scope=initial,query=initialQuery,selected=/^[a-zA-Z0-9_-]{1,80}$/.test(initialLeague)?initialLeague:'',view:View=calendarEntry?'fixtures':'home',snapshot:CompetitionSnapshot|null=null,notice=''
 let calendarMatchId=calendarEntry?.matchId
 let previewMatchId=calendarEntry?.matchId||'',previewCache:{version:number;id:string;data:ScheduleAcknowledgement}|null=null
 let filters=emptyLeagueFinder(),lists=emptyLeagueListFinder()
 let showFullSchedule=false
 let priorityMatchReturn:{id:string;scroll:number}|null=null
 let scheduleMatchReturn:{id:string;view:'home'|'results';scroll:number;resultId?:string;scoresOpen?:boolean}|null=null
 let attentionFilter:LeagueAttentionFilter='all'
 let attentionQuery=''
 let confirmations:RoundAcknowledgements|null=null,confirmationView:LeagueConfirmationView=emptyLeagueConfirmationView()
 let leagueListScroll:number|null=null
 let teamEvidence:ReturnType<typeof openLeagueTeamEvidence>|null=null
 let entry:ReturnType<typeof openLeagueEntry>|null=null
 let decisions:ReturnType<typeof openLeagueDecisions>|null=null
 let entryContacts:ReturnType<typeof openLeagueEntryContacts>|null=null
 let acknowledgement:ReturnType<typeof openScheduleAcknowledgement>|null=null
 let subs:ReturnType<typeof openLeagueSubs>|null=null
 let subCards:Promise<Awaited<ReturnType<typeof leagueSubCall>>>|undefined,subLeague=''
 let scheduleRequests:ReturnType<typeof openScheduleRequests>|null=null
 let delay:ReturnType<typeof openWeatherDelay>|null=null
 let samples:ReturnType<typeof openSandboxEntries>|null=null
 let scheduler:ReturnType<typeof openLeagueSchedule>|null=null
 let scores:ReturnType<typeof openLeagueScores>|null=null
 let official:HTMLDialogElement|null=null
 let resultPractice:ReturnType<typeof openLevelUp>|null=null
 let tournaments:ReturnType<typeof openTournaments>|null=null
 let courtDesk:ReturnType<typeof openCaptainCourtScores>|null=null
 const active=()=>!disposed&&current()
 const childToolOpen=()=>!!official||[samples,scores,scheduler,acknowledgement,subs,scheduleRequests,delay,teamEvidence,entry,decisions,entryContacts,tournaments,courtDesk].some(tool=>tool?.isOpen())
 const scoreActionsActive=()=>active()&&!busy&&!childToolOpen()
 const dispose=()=>{if(disposed)return;disposed=true;version++;subs?.dispose();subs=null;scheduleRequests?.dispose();scheduleRequests=null;entryContacts?.dispose();entryContacts=null;samples?.dispose();samples=null;acknowledgement?.dispose();acknowledgement=null;delay?.dispose();delay=null;resultPractice?.dispose();resultPractice=null;official?.remove();official=null;scores?.dispose();scores=null;scheduler?.dispose();scheduler=null;courtDesk?.dispose();courtDesk=null;teamEvidence?.dispose();teamEvidence=null;tournaments?.dispose();tournaments=null;entry?.dispose();entry=null;decisions?.dispose();decisions=null;snapshot=null;dialog.remove();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const focus=()=>((selected?dialog.querySelector<HTMLElement>('[data-competition-content] h3'):null)??dialog.querySelector<HTMLElement>('h2'))?.focus({preventScroll:true})
 function returnToPriorities(){
  if(!scoreActionsActive()||!priorityMatchReturn)return
  const returning=priorityMatchReturn
  priorityMatchReturn=null;showFullSchedule=false;view='home';render()
  restoreListFocus(dialog,dialog.querySelector('[data-league-confirmation-match="'+CSS.escape(returning.id)+'"] [data-competition-schedule-jump]')??dialog.querySelector('[data-league-confirmations-heading]'),returning.scroll)
 }
 function returnToScheduleSource(){
  if(!active()||childToolOpen()||!scheduleMatchReturn)return false
  const returning=scheduleMatchReturn
  if(busy){version++;busy=false;snapshot=null;confirmations=null;previewCache=null;notice='Refresh to load the current league details.'}
  scheduleMatchReturn=null;showFullSchedule=false;previewMatchId='';calendarMatchId=undefined;view=returning.view;render()
  const result=returning.resultId?dialog.querySelector<HTMLElement>('[data-league-result-id="'+CSS.escape(returning.resultId)+'"]'):dialog
  const courts=result?.querySelector('details');if(courts&&returning.scoresOpen!==undefined)courts.open=returning.scoresOpen
  const resultHeading=returning.resultId?result?.querySelector<HTMLElement>('.competition-opponents'):null
  if(resultHeading)resultHeading.tabIndex=-1
  const heading=dialog.querySelector<HTMLElement>('[data-competition-content] h3')??dialog.querySelector<HTMLElement>(notice?'[data-competition-notice]':'h2')
  const target=(result&&competitionScheduleJumpButton(result,returning.id))??resultHeading??heading
  restoreListFocus(dialog,target,returning.scroll)
  return true
 }
 function focusScheduleSource(){
  if(!scoreActionsActive()||!scheduleMatchReturn||view!=='fixtures')return false
  const returning=scheduleMatchReturn,label=returning.view==='results'?'Back to results':'Back to overview'
  dialog.querySelectorAll('[data-league-match-missing],[data-league-source-return]').forEach(element=>element.remove())
  const back=()=>{if(scheduleMatchReturn===returning)returnToScheduleSource()}
  if(focusCompetitionMatch(dialog,returning.id,back,label))return true
  const host=dialog.querySelector('[data-competition-content]');if(!host)return false
  const notice=document.createElement('p');notice.tabIndex=-1;notice.setAttribute('role','status');notice.dataset.leagueMatchMissing='';notice.textContent='This match is no longer in the published schedule.'
  const button=competitionScheduleReturnButton(label,back);button.dataset.leagueSourceReturn=''
  host.prepend(notice,button);notice.focus({preventScroll:true});notice.scrollIntoView({block:'nearest'})
  return true
 }
 const back=()=>{
  if(!active()){dispose();return true}
  if(samples?.isOpen())return samples.back()
  if(subs?.isOpen())return subs.back()
  if(scheduleRequests?.isOpen())return scheduleRequests.back()
  if(acknowledgement?.isOpen())return acknowledgement.back()
  if(delay?.isOpen())return delay.back()
  if(resultPractice?.isOpen()){resultPractice.back();return true}
  if(official){official.close();return true}
  if(scores?.isOpen())return scores.back()
  if(scheduler?.isOpen())return scheduler.back()
  if(courtDesk?.isOpen())return courtDesk.back()
  if(teamEvidence?.isOpen())return teamEvidence.back()
  if(tournaments?.isOpen())return tournaments.back()
  if(entry?.isOpen())return entry.back()
  if(decisions?.isOpen())return decisions.back()
  if(entryContacts?.isOpen())return entryContacts.back()
  if(priorityMatchReturn&&view==='fixtures'){returnToPriorities();return true}
  if(scheduleMatchReturn&&view==='fixtures')return returnToScheduleSource()
  if(calendarEntry||fromFinder){dispose();return true}
  if(selected){
   const returning:ReturnPosition|undefined=leagueListScroll===null?undefined:{target:'league',id:selected,scroll:leagueListScroll}
   selected='';view='home';leagueListScroll=null;showFullSchedule=false;priorityMatchReturn=null;scheduleMatchReturn=null;previewMatchId='';previewCache=null;attentionFilter='all';attentionQuery='';confirmations=null;confirmationView=emptyLeagueConfirmationView()
   void load(returning)
  }else dispose()
  return true
 }
 const showEntry=(id:string,returning:ReturnPosition)=>{
  if(guest||!active()||busy||entry?.isOpen())return
  entry=openLeagueEntry(client,owner,active,id,()=>{entry=null;if(active())void load(returning)},send,returning.target==='league-entry'?'entries':'league')
 }
 const showOfficial=(result:OfficeResult,trigger:HTMLButtonElement)=>{
  if(!active()||busy||official)return
  const sheet=document.createElement('dialog')
  official=sheet
  sheet.className='captain-lineup-dialog competitions-dialog league-entry-dialog league-official-result'
  sheet.setAttribute('aria-labelledby','league-official-title')
  sheet.innerHTML='<header class="competition-header"><button type="button" class="secondary">Back to schedule</button></header>'+
   '<div class="entry-hero"><h2 id="league-official-title" tabindex="-1" autofocus>Official result</h2></div>'+
   leagueResultHtml(result,snapshot?.detail?.league.format==='team','',undefined,true)+
   (firstPartyBuild&&!guest?'<section class="league-post-match-practice" aria-label="Post-match practice"><h3>Take one focus to practice</h3><p>Choose the format you played, then pick a focus from your own match. Your practice log stays separate from the official result.</p><div><button type="button" class="secondary" data-result-practice="singles">Plan singles practice</button>'+
    (snapshot?.detail?.league.format==='team'?'<button type="button" class="secondary" data-result-practice="doubles">Plan doubles practice</button>':'')+'</div></section>':'')
  sheet.querySelector('button')!.onclick=()=>sheet.close()
  sheet.querySelectorAll<HTMLButtonElement>('[data-result-practice]').forEach(button=>{button.onclick=()=>{
   if(!active()||resultPractice?.isOpen()||official!==sheet)return
   button.focus({preventScroll:true})
   resultPractice=openLevelUp(client,owner,()=>active()&&official===sheet,
    {view:'scorecard',matchDate:result.date,doubles:button.dataset.resultPractice==='doubles'})
  }})
  sheet.onclose=()=>{resultPractice?.dispose();resultPractice=null;sheet.remove();if(official===sheet)official=null;if(active())trigger.focus({preventScroll:true})}
  document.body.append(sheet);sheet.showModal()
 }
 const showSubs=(button?:HTMLElement,match?:string,token?:string)=>{
  if(!firstPartyBuild||guest||!active()||subs?.isOpen())return
  subs=openLeagueSubs(client,owner,active,send??operationsSend,{league:selected||undefined,match,trigger:button,token},changed=>{
   subs=null;subCards=undefined
   if(active()&&changed)void load()
  })
 }
 const render=(roundEntry?:ScheduleRoundReturn)=>{
  let pendingRound=roundEntry
  if(!active())return
  const d=snapshot?.detail
  const noMatches=Boolean(query)&&snapshot?.leagues.length===0
  const compactDetail=!!selected&&view!=='home'
  const scoreDemo=firstPartyBuild&&snapshot?.scoreReviewDemo===true
  const entryAvailable=!guest&&!!d&&!scoreDemo
  const canReviewEntries=firstPartyBuild&&!guest&&snapshot?.canReviewEntries===true
  const leagueSubs=firstPartyBuild&&!guest&&d?.league.format==='individual'&&!d.league.testMode&&d.league.status==='active'
  const subButton='<button type="button" class="secondary competition-entry-open" data-league-subs>League subs →</button>'
  const canSchedule=firstPartyBuild&&!guest&&snapshot?.canScheduleMatches===true
  const canPostpone=firstPartyBuild&&!guest&&snapshot?.canPostponeMatches===true
  const canOpenScores=firstPartyBuild&&!guest&&snapshot?.canOpenLeagueScores===true
  const canReviewScores=canOpenScores&&(canReviewEntries||scoreDemo)
  const matchDay=firstPartyBuild?snapshot?.matchDay:undefined
  const pendingReviews=matchDay?.pendingReviews
  const approved=snapshot?.approvedScores
  const detailsUnderReview=snapshot?.detailsUnderReview===true
  const scheduleDetail=d&&detailsUnderReview?{...d,fixtures:snapshot?.publishedSchedule??[]}:d
  if(scheduleMatchReturn&&view==='fixtures'&&scheduleDetail)showFullSchedule=!filterLeagueFixtures(scheduleDetail.fixtures,filters.fixtures).some(fixture=>fixture.id===scheduleMatchReturn!.id)
  const attention=canReviewScores?snapshot?.attention:undefined
  const attentionFixtures=new Map((attention?scheduleDetail?.fixtures??[]:[]).map(fixture=>[fixture.id,fixture]))
  const scheduleAvailable=canSchedule||!!snapshot?.publishedSchedule?.length
  const tabs:View[]=detailsUnderReview
   ? ['home',...(scheduleAvailable?['fixtures' as const]:[]),...(approved||canReviewScores?['results' as const]:[]),...(approved?['standings' as const]:[])]
   : ['home','fixtures','results',...(d?.league.format==='team'||d?.playerStandings?['standings' as const]:[]),'participants']
  const fromLabel=calendarEntry?.fromUpdates?'Back to updates':'Back to calendar'
  const matchFilters=view==='fixtures'||view==='results'?filters[view]:undefined
  const displayedFilters=view==='fixtures'&&showFullSchedule?emptyLeagueMatchFilters():matchFilters
  const toolbar=`<header class="competition-header${compactDetail?' competition-header-compact':''}">
   <button type="button" class="secondary" data-competition-back>${calendarEntry?fromLabel:fromFinder?'← Search results':selected?'← Competitions':'Close'}</button>
   ${entryAvailable&&compactDetail?competitionEntryActionHtml('league',true):''}
   <button type="button" class="secondary" data-competition-refresh ${busy?'disabled':''}>Refresh</button>
  </header>`
  dialog.innerHTML=toolbar+
   (selected?d?(compactDetail?'<div class="competition-league-context"><h2 tabindex="-1">'+html(d.league.name)+'</h2><p>'+html([d.league.season,d.league.flight,stateLabel(d.league.status)].filter(Boolean).join(' · '))+'</p></div>':'<div class="competition-hero season-heading"><small>'+html(d.league.format==='team'?'TiQ team league':'TiQ player league')+'</small><h2 tabindex="-1">'+html(d.league.name)+'</h2><p>'+html([d.league.season,d.league.flight,stateLabel(d.league.status)].filter(Boolean).join(' · '))+'</p><p>'+html(d.league.location||'Location to be confirmed')+'</p></div>')+
   (tabs.length>1?'<nav class="competition-tabs" aria-label="League views">'+tabs.map(v=>'<button type="button" class="secondary" data-competition-view="'+v+'" aria-pressed="'+(v===view)+'">'+({home:'Overview',fixtures:'Schedule',results:'Results',standings:'Standings',participants:d.league.format==='team'?'Teams':'Players'})[v]+'</button>').join('')+'</nav>':'')+
   (scoreDemo&&view==='home'?'<p class="entry-note">Private TestFlight practice league. Submit from Schedule, then review the scorecard on this same account.</p>':'')+
   (d.league.testMode?'<p class="entry-note">Private test · Only you can open this league.</p>'+(!d.participants.length&&canReviewEntries&&!busy?'<button type="button" class="secondary" data-competition-samples>Load sample participants</button>':''):'')+
   (!entryAvailable||compactDetail?'':competitionEntryActionHtml('league'))+
   (leagueSubs&&view==='home'?subButton:'')+
   (canReviewEntries?'<button type="button" class="secondary competition-entry-open" data-competition-decisions>Review entry requests</button>':'')+
   (canReviewEntries?'<button type="button" class="secondary competition-entry-open" data-competition-entry-contacts>Review entry contacts</button>':'')+
   (canSchedule&&view==='fixtures'?'<div class="league-scheduler-actions"><button type="button" data-competition-schedule-add>Schedule match</button><button type="button" class="secondary" data-competition-schedule-manage>Manage schedule</button><button type="button" class="secondary" data-competition-delay>Weather delay</button></div>':'')+
   (view==='home'&&scheduleDetail&&(canReviewScores||canSchedule||canReviewEntries)?leaguePrioritiesHtml(scheduleDetail,competitionScheduleClock(d.league.timeZone).day,{reviews:canReviewScores?pendingReviews:undefined,attention,canSchedule,canReviewEntries,entryReadiness:snapshot?.entryReadiness,canConfirm:canSchedule&&selected.startsWith('tiq-native-league-'),confirmations,confirmationView}):'')+
   (canReviewScores&&view==='home'&&pendingReviews!==undefined?'<section class="competition-match-day-review" aria-label="Score review"><div><h3>Score review</h3><p tabindex="-1" data-score-review-summary>'+
    (pendingReviews===0?'You’re caught up.':pendingReviews===1?'1 scorecard waiting for approval.':pendingReviews+' scorecards waiting for approval.')+
    '</p></div>'+(pendingReviews>0?'<button type="button" data-competition-score-queue>Review scores ('+pendingReviews+')</button>':'')+'</section>':'')+
   (attention&&view==='home'?leagueAttentionHtml(attention,attentionFixtures,d.league.timeZone,d.moreFixtures,canPostpone,attentionFilter,attentionQuery):'')+
   (canSchedule&&view==='home'&&scheduleDetail?leagueRoundReadinessHtml(scheduleDetail,competitionScheduleClock(d.league.timeZone).day):'')+
   (canReviewScores&&view==='results'?'<div class="league-scheduler-actions"><button type="button" data-competition-score-queue>Review scores</button></div>':'')+
   '<div data-competition-content>'+(
    detailsUnderReview&&view==='fixtures'&&scheduleAvailable&&scheduleDetail
     ? '<p class="entry-note">Showing matches published from the app while other league updates are under review.</p>'+competitionSeasonHtml(scheduleDetail,view,undefined,displayedFilters)
     : detailsUnderReview&&approved&&(view==='results'||view==='standings')
     ? '<p class="entry-note">Showing approved app scores while other league updates are under review.</p>'+
       competitionSeasonHtml({...d,...approved,standingsAvailable:true},view,undefined,displayedFilters,view==='standings'?lists.standings:undefined)
     : detailsUnderReview?'<p class="entry-note">League updates are under review. Check back for the roster, schedule and results.</p>'
     : competitionSeasonHtml(d,view,undefined,displayedFilters,view==='participants'||view==='standings'?lists[view]:undefined))+'</div>'+
   (onChats?'<button type="button" class="secondary competition-chat" data-competition-chats>Open your team chats →</button>':''):'<h2 tabindex="-1">League</h2>':
   competitionDirectoryHtml('league',query,busy,{count:snapshot?.leagues.length,resetLabel:scope==='mine'?'Show all entries':undefined,controls:guest?'':`<div class="competition-switch" role="group" aria-label="Competition list">
    <button type="button" class="secondary" data-competition-scope="mine" aria-pressed="${scope==='mine'}" ${busy?'disabled':''}>Your entries</button>
    <button type="button" class="secondary" data-competition-scope="discover" aria-pressed="${scope==='discover'}" ${busy?'disabled':''}>Browse leagues</button>
   </div>`})+
   (firstPartyBuild&&!guest&&scope==='mine'?subButton:'')+
   (snapshot?(noMatches?'':competitionCardsHtml(snapshot))+(snapshot.moreLeagues?'<p class="rating-context">Showing up to 20 recently updated leagues. Search a league name to narrow the list.</p>':'')+(snapshot.moreConnections?'<p class="rating-context">Your connected-entry sample is limited; some older entries may be missing.</p>':''):'')+
   (scope==='mine'?'<details class="competition-list-help"><summary>Which leagues appear here?</summary><p>'+(
    firstPartyBuild?'Public seasons you created and your submitted entries.':'Public seasons you created, your submitted entries and entries matched to your linked player. Private organizer seasons remain in League Office.'
   )+'</p></details>':'<p class="rating-context">Discover public TiQ team and player leagues.'+(firstPartyBuild?'':' Imported USTA league summaries remain in Explore → Leagues.')+'</p>')+
   (guest?'':'<button type="button" class="secondary competition-entry-open" data-competition-tournaments>Browse tournaments →</button>')
  )+competitionLoadNoticeHtml('league',notice,busy)+(snapshot?'<p class="competition-checked">Checked '+html(new Date(snapshot.checkedAt).toLocaleString())+' · refresh for changes.</p>':'')
  dialog.querySelector<HTMLElement>('[data-league-subs]')?.addEventListener('click',e=>showSubs(e.currentTarget as HTMLElement))
  if(leagueSubs&&view==='fixtures'&&!busy){
   const cards=Array.from(dialog.querySelectorAll<HTMLElement>('[data-competition-schedule-match]'))
   if(subLeague!==selected){subCards=undefined;subLeague=selected}
   if(cards.length){
    const query=subCards??=leagueSubCall(client,owner,active,send??operationsSend,{action:'inbox',league:selected})
    void query.then(data=>{
     if(!active()||subCards!==query)return
     for(const card of cards){
      const id=card.dataset.competitionScheduleMatch
      if(!card.isConnected||!id)continue
      const slot=data.slots?.find(s=>s.match===id)
      if(!slot)continue
      const button=document.createElement('button')
      button.type='button';button.className='secondary';button.dataset.leagueSubMatch=id
      const pending=data.requests?.some(r=>r.place.match===id&&(r.state==='invited'||r.state==='review'))
      button.textContent=pending?'View sub request':slot.manager?'Manage subs':'Find a sub'
      button.onclick=()=>showSubs(button,id)
      card.append(button)
     }
    }).catch(()=>{if(subCards===query)subCards=undefined})
   }
  }
  const tournamentLink=dialog.querySelector<HTMLButtonElement>('[data-competition-tournaments]')
  if(tournamentLink)tournamentLink.onclick=()=>{if(tournaments?.isOpen())return;tournaments=openTournaments(client,owner,active,()=>{tournaments=null},send,tournamentLink)}
  dialog.querySelector('[data-competition-back]')?.addEventListener('click',back)
  dialog.querySelectorAll<HTMLButtonElement>('[data-competition-refresh],[data-competition-retry]').forEach(button=>button.addEventListener('click',()=>{if(scoreActionsActive()&&button.isConnected&&dialog.contains(button)&&!button.disabled)void load(pendingRound?{target:'round-readiness',round:pendingRound,scroll:0}:undefined)}))
  dialog.querySelector<HTMLButtonElement>('[data-competition-samples]')?.addEventListener('click',event=>{
   const button=event.currentTarget as HTMLButtonElement,resource=snapshot?.detail?.league.id
   if(!scoreActionsActive()||!resource||!snapshot?.detail?.league.testMode||!button.isConnected||!dialog.contains(button))return
   samples=openSandboxEntries(client,owner,'league',resource,()=>active()&&selected===resource,button,refresh=>{
    samples=null
    if(active()&&selected===resource&&refresh)void load()
   },send)
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-competition-scope]').forEach(b=>{b.onclick=()=>{scope=b.dataset.competitionScope as CompetitionScope;void load()}})
  dialog.querySelector('[data-competition-discover]')?.addEventListener('click',()=>{scope='discover';void load()})
  bindCompetitionSearch(dialog,value=>{query=value;void load(undefined,true)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-competition-league]').forEach(b=>{b.onclick=()=>{
   const league=snapshot?.leagues[Number(b.dataset.competitionLeague)]
   if(!league)return
   leagueListScroll=dialog.scrollTop
   selected=league.id;view='home';scheduleMatchReturn=null;previewMatchId='';previewCache=null;filters=emptyLeagueFinder();lists=emptyLeagueListFinder();attentionFilter='all';attentionQuery='';confirmations=null;confirmationView=emptyLeagueConfirmationView()
   dialog.scrollTop=0
   void load()
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-competition-view],[data-total-view]').forEach(b=>{b.onclick=()=>{
   showFullSchedule=false;priorityMatchReturn=null;scheduleMatchReturn=null;previewMatchId=''
   view=(b.dataset.competitionView??b.dataset.totalView) as View
   render();focus()
  }})
  const openSchedule=(button:HTMLButtonElement,id='',manage=false,postpone=false,round?:ScheduleRoundReturn,priority?:ReturnPosition)=>{
   if((!canSchedule&&!(id&&canPostpone))||!active()||busy||!selected||scheduler?.isOpen()||scheduleRequests?.isOpen())return
   const leagueId=selected,openedVersion=version
   scheduler=openLeagueSchedule(client,owner,active,selected,(saved,refresh)=>{
    scheduler=null
    if(!active()||selected!==leagueId||version!==openedVersion)return
    if(priority){
     if(saved||refresh)void load(priority)
     else if(priority.target==='schedule-requests'&&button.isConnected)button.click()
     else restoreListFocus(dialog,button,priority.scroll)
    }else if(round){
     if(saved||refresh){view='home';void load({target:'round-readiness',round,scroll:0})}
     else openAcknowledgement(button,round.resource,round)
    }else if(saved){view='fixtures';if(!priorityMatchReturn&&!scheduleMatchReturn)filters.fixtures=emptyLeagueMatchFilters();showFullSchedule=true;calendarMatchId=saved;void load()}
    else if(refresh)void load()
    else button.focus({preventScroll:true})
   },send,id,manage,postpone,{returnLabel:priority?'Back to priorities':round?'Back to round':undefined})
  }
  dialog.querySelector<HTMLButtonElement>('[data-competition-schedule-add]')?.addEventListener('click',event=>openSchedule(event.currentTarget as HTMLButtonElement))
  dialog.querySelector<HTMLButtonElement>('[data-competition-schedule-manage]')?.addEventListener('click',event=>openSchedule(event.currentTarget as HTMLButtonElement,'',true))
  dialog.querySelectorAll<HTMLButtonElement>('[data-readiness-schedule]').forEach(button=>{button.onclick=()=>openSchedule(button,button.dataset.readinessSchedule!,false)})
  dialog.querySelector<HTMLButtonElement>('[data-competition-delay]')?.addEventListener('click',click=>{if(!canSchedule||busy||delay?.isOpen()||!selected)return;delay=openWeatherDelay(client,owner,'league',selected,active,send??operationsSend,click.currentTarget as HTMLButtonElement,changed=>{delay=null;if(active()&&changed)void load()})})
  const openAcknowledgement=(button:HTMLButtonElement,resource:string,position?:ScheduleRoundReturn,priority?:ReturnPosition)=>{
   if(!scoreActionsActive()||!button.isConnected||!dialog.contains(button)||button.disabled)return
   const round=position??(pendingRound?.resource===resource?pendingRound:undefined)
   pendingRound=undefined
   const leagueId=selected,openedVersion=version,valid=()=>active()&&selected===leagueId&&version===openedVersion
   const summaryReturn:ReturnPosition|undefined=priority??(view==='home'?{target:'confirmation',id:resource,scroll:dialog.scrollTop}:priorityMatchReturn?{target:'match-day',id:priorityMatchReturn.id,scroll:dialog.scrollTop}:undefined)
   let scheduling=false
   acknowledgement=openScheduleAcknowledgement(client,owner,'league',resource,valid,send??operationsSend,button,(id,returning)=>{
    scheduling=true
    acknowledgement=null
    if(valid()&&canSchedule)openSchedule(button,id,false,false,returning,priority)
   },{returnLabel:priority?'Back to priorities':'Back to league',roundReturn:round,onClose:()=>{queueMicrotask(()=>{
    if(!valid()||scheduling)return
    acknowledgement=null
    if(summaryReturn)void load(summaryReturn)
   })}})
  }
  dialog.querySelector<HTMLButtonElement>('[data-competition-round-ack]')?.addEventListener('click',click=>openAcknowledgement(click.currentTarget as HTMLButtonElement,'round:'+selected))
  dialog.querySelector<HTMLButtonElement>('[data-league-priority="schedule-requests"]')?.addEventListener('click',event=>{
   const button=event.currentTarget as HTMLButtonElement
   if(!scoreActionsActive()||!canSchedule||!selected.startsWith('tiq-native-league-')||!button.isConnected||!dialog.contains(button)||button.disabled)return
   const leagueId=selected,openedVersion=version,valid=()=>active()&&selected===leagueId&&version===openedVersion
   scheduleRequests=openScheduleRequests(client,owner,'league',selected,valid,send??operationsSend,button,{queue:true,returnLabel:'Back to priorities',onClose:()=>{scheduleRequests=null},onSchedule:match=>{
    scheduleRequests=null;if(valid())openSchedule(button,match,false,false,undefined,{target:'schedule-requests',id:match,scroll:dialog.scrollTop})
   }})
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-league-confirmation]').forEach(button=>{button.onclick=()=>{
   const id=button.dataset.leagueConfirmation
   if(id&&confirmations?.round.some(match=>match.resource===id))openAcknowledgement(button,id,undefined,{target:'confirmation',id,scroll:dialog.scrollTop})
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-league-confirmation-schedule]').forEach(button=>{button.onclick=()=>{
   const id=button.dataset.leagueConfirmationSchedule
   if(scoreActionsActive()&&button.isConnected&&dialog.contains(button)&&!button.disabled&&id&&confirmations?.round.some(match=>match.resource===id))openSchedule(button,id,false,false,undefined,{target:'confirmation',id,scroll:dialog.scrollTop})
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-league-confirmation-filter]').forEach(button=>{button.onclick=()=>{
   const next=button.dataset.leagueConfirmationFilter
   if(!scoreActionsActive()||!button.isConnected||!dialog.contains(button)||button.disabled||next!=='all'&&next!=='attention')return
   const scroll=dialog.scrollTop;confirmationView={filter:next,limit:5};render()
   restoreListFocus(dialog,dialog.querySelector('[data-league-confirmation-filter="'+next+'"]'),scroll)
  }})
  dialog.querySelector<HTMLButtonElement>('[data-league-confirmation-more]')?.addEventListener('click',event=>{
   const button=event.currentTarget as HTMLButtonElement
   if(!scoreActionsActive()||!button.isConnected||!dialog.contains(button)||button.disabled)return
   const scroll=dialog.scrollTop;confirmationView.limit+=5;render()
   restoreListFocus(dialog,dialog.querySelector('[data-league-confirmation-more]')??dialog.querySelector('[data-league-confirmations-heading]'),scroll)
  })
  if(!guest&&selected.startsWith('tiq-native-league-')&&(canOpenScores||canSchedule)&&view==='fixtures')dialog.querySelectorAll<HTMLElement>('[data-competition-schedule-match]').forEach(card=>{const id=card.dataset.competitionScheduleMatch;if(!id)return;const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Schedule confirmations';button.dataset.scheduleAcknowledgement=id;button.onclick=()=>openAcknowledgement(button,id);card.append(button)})
  const openScore=(button:HTMLButtonElement,id='',fromAttention=false)=>{
   if(!canOpenScores||!scoreActionsActive()||!selected||!button.isConnected||!dialog.contains(button)||button.disabled||button.closest('[hidden]'))return
   const scroll=dialog.scrollTop,leagueId=selected,openedVersion=version
   const currentScores=()=>active()&&selected===leagueId&&version===openedVersion
   scores=openLeagueScores(client,owner,currentScores,selected,id,(_approved,changed,destination)=>{
    scores=null
    if(!currentScores())return
    if(destination==='standings'){view='standings';void load()}
    else if(changed)void load(id?{target:fromAttention?'attention-scorecard':'match-day',id,scroll}:{target:'score-queue',scroll})
    else restoreListFocus(dialog,fromAttention?leagueAttentionReturnTarget(dialog,id):button,scroll)
   },send,fromAttention?'Back to follow-ups':id?'Back to match':'Back to league',true)
  }
  dialog.querySelector<HTMLButtonElement>('[data-competition-score-queue]')?.addEventListener('click',event=>openScore(event.currentTarget as HTMLButtonElement))
  bindLeaguePriorities(dialog,scoreActionsActive)
  if(attention && d){
   bindLeagueAttentionFilter(dialog,scoreActionsActive,(filter,query)=>{attentionFilter=filter;attentionQuery=query})
   const rows=new Map(attention.map(row=>[row.id,row]))
   if(view==='fixtures')dialog.querySelectorAll<HTMLElement>('[data-competition-schedule-match]').forEach(card=>{
    const id=card.dataset.competitionScheduleMatch??'', row=rows.get(id), fixture=attentionFixtures.get(id)
    if(row&&fixture)card.insertAdjacentHTML('beforeend',leagueScoreReminderHtml(row,fixture,d.league.timeZone))
   })
   dialog.querySelectorAll<HTMLButtonElement>('[data-attention-scorecard]').forEach(button=>{
    button.onclick=()=>openScore(button,button.dataset.attentionScorecard!,true)
   })
   const leagueId=selected, currentVersion=version
   const currentReminder=()=>active()&&version===currentVersion&&selected===leagueId
   dialog.querySelectorAll<HTMLButtonElement>('[data-competition-score-remind]').forEach(button=>{
    const row=rows.get(button.dataset.competitionScoreRemind??'')
    if(row)button.onclick=()=>{if(!scoreActionsActive())return;void remindLeagueCaptains(client,owner,currentReminder,leagueId,row,button,d.league.timeZone,
     nextReminderAt=>{
      row.nextReminderAt=nextReminderAt
      if(!button.isConnected&&currentReminder()){
       const shown=dialog.querySelector<HTMLButtonElement>('[data-competition-score-remind="'+CSS.escape(row.id)+'"]')
       if(shown)showLeagueReminderCooldown(shown,nextReminderAt,d.league.timeZone)
      }
     },send)}
   })
  }
  if(matchDay&&view==='fixtures'){
   const actions=new Map(matchDay.matches.map(m=>[m.id,m]))
   const results=new Map((approved?.results??d?.results??[]).map(result=>[result.id,result]))
   const labels={enter:'Enter scores',fix:'Fix scorecard',pending:'View submitted score',review:'Review scorecard',result:'View official result'}
   dialog.querySelectorAll<HTMLElement>('[data-competition-schedule-match]').forEach(card=>{
    const action=actions.get(card.dataset.competitionScheduleMatch??'')
    if(!action)return
    const button=document.createElement('button')
    button.type='button';button.className='secondary';button.textContent=labels[action.action]
    button.dataset.competitionMatchDay=action.id
    button.dataset.matchDayAction=action.action
    if(action.action==='pending')button.classList.add('competition-match-day-pending')
    button.onclick=()=>{
     if(action.action==='result'){const result=results.get(action.resultId);if(result)showOfficial(result,button)}
     else openScore(button,action.id)
    }
    card.append(button)
   })
  }else if(canOpenScores&&scheduleDetail&&view==='fixtures'){
   const clock=competitionScheduleClock(scheduleDetail.league.timeZone)
   const eligible=new Set(scheduleDetail.fixtures.filter(match=>courtAccountId(match.id)&&['confirmed','coordinator_set','completed'].includes(match.status)&&
    (match.date<clock.day||match.date===clock.day&&(!match.time||match.time.slice(0,5)<=clock.time))).map(match=>match.id))
   dialog.querySelectorAll<HTMLElement>('[data-competition-schedule-match]').forEach(card=>{
    const id=card.dataset.competitionScheduleMatch
    if(!id||!eligible.has(id))return
    const button=document.createElement('button')
    button.type='button';button.className='secondary';button.textContent='League scorecard'
    button.onclick=()=>openScore(button,id)
    card.append(button)
   })
  }
  if((canSchedule||canPostpone)&&scheduleDetail&&view==='fixtures'){
   const clock=competitionScheduleClock(scheduleDetail.league.timeZone)
   const fixtures=new Map(scheduleDetail.fixtures.filter(f=>courtAccountId(f.id)).map(f=>[f.id,f]))
   const missing=new Set(attention?.filter(row=>row.revision===null).map(row=>row.id))
   const scoresStarted=new Set(matchDay?.matches.filter(row=>['review','pending','fix','result'].includes(row.action)).map(row=>row.id))
   dialog.querySelectorAll<HTMLElement>('[data-competition-schedule-match]').forEach(card=>{
    const fixture=fixtures.get(card.dataset.competitionScheduleMatch??'')
    if(!fixture)return
    const scheduled=['confirmed','coordinator_set'].includes(fixture.status)
    const upcoming=scheduled&&(fixture.date>clock.day||fixture.date===clock.day&&fixture.time.slice(0,5)>clock.time)
    if(fixture.status==='postponed'&&canPostpone||upcoming&&canSchedule){
     const button=document.createElement('button')
     button.type='button';button.className='secondary';button.textContent='Reschedule'
     button.onclick=()=>openSchedule(button,fixture.id)
     card.append(button)
    }
    if(canPostpone&&scheduled&&!scoresStarted.has(fixture.id)&&(fixture.date>=clock.day||missing.has(fixture.id))){
     const button=document.createElement('button')
     button.type='button';button.className='secondary';button.textContent='Postpone match'
     button.dataset.competitionPostpone=fixture.id
     card.append(button)
    }
   })
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-competition-postpone]').forEach(button=>{
   button.onclick=()=>openSchedule(button,button.dataset.competitionPostpone!,false,true)
  })
  if(d)bindCompetitionScheduleJumps(dialog,(id,trigger)=>{
   if(!scoreActionsActive()||(view!=='home'&&view!=='results')||!dialog.contains(trigger)||trigger.disabled||!(scheduleDetail?.fixtures??d.fixtures).some(fixture=>fixture.id===id))return
   const source=view,sourceScroll=dialog.scrollTop
   previewMatchId=id
   const sourceResult=trigger.closest<HTMLElement>('[data-league-result-id]')
   const resultId=sourceResult?.dataset.leagueResultId
   const scoresOpen=sourceResult?.querySelector('details')?.open
   showFullSchedule=!filterLeagueFixtures(scheduleDetail?.fixtures??d.fixtures,filters.fixtures).some(fixture=>fixture.id===id)
   if(source==='home'&&trigger.closest('[data-league-confirmation-match]')){
    scheduleMatchReturn=null
    priorityMatchReturn={id,scroll:sourceScroll};view='fixtures';render();return
   }
   scheduleMatchReturn={id,view:source,scroll:sourceScroll,resultId,scoresOpen}
   view='fixtures';render()
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-competition-league-entry]').forEach(b=>{b.onclick=()=>{
   const league=snapshot?.leagues[Number(b.dataset.competitionLeagueEntry)]
   if(scope==='mine'&&league)showEntry(league.id,{target:'league-entry',id:league.id,scroll:dialog.scrollTop})
  }})
  dialog.querySelector('[data-competition-entry]')?.addEventListener('click',()=>{
   if(selected)showEntry(selected,{target:'registration',scroll:dialog.scrollTop})
  })
  dialog.querySelector<HTMLButtonElement>('[data-competition-decisions]')?.addEventListener('click',event=>{
   const button=event.currentTarget as HTMLButtonElement
   if(!canReviewEntries||!scoreActionsActive()||!selected||!button.isConnected||!dialog.contains(button))return
   const scroll=dialog.scrollTop
   decisions=openLeagueDecisions(client,owner,active,selected,()=>{
    decisions=null
    if(active())void load({target:'entry-requests',scroll})
   },send,'← League')
  })
  dialog.querySelector<HTMLButtonElement>('[data-competition-entry-contacts]')?.addEventListener('click',event=>{
   const button=event.currentTarget as HTMLButtonElement
   if(!canReviewEntries||!scoreActionsActive()||!snapshot?.detail||!button.isConnected||!dialog.contains(button))return
   const scroll=dialog.scrollTop
   entryContacts=openLeagueEntryContacts(client,owner,active,scope,snapshot,()=>{
    entryContacts=null
    if(active())void load({target:'entry-contacts',scroll})
   },send)
  })
  if(d)bindLeagueTeamActions(dialog,d,()=>active()&&!busy,team=>{
   if(teamEvidence?.isOpen())return;const scroll=dialog.scrollTop,id=d.league.id,chosenScope=scope,chosenQuery=query
   teamEvidence=openLeagueTeamEvidence(d,team,active,async valid=>{try{const result=await loadCompetitions(client,owner,()=>active()&&valid(),chosenScope,chosenQuery,id,send);if(!valid()||!result.detail)throw Error('League changed');snapshot=result;notice='';return result.detail}catch(error){if(valid()){snapshot=null;notice='Couldn’t refresh this league. Refresh to try again.'}throw error}},()=>{teamEvidence=null;if(active()){render();restoreLeagueTeamFocus(dialog,team,scroll)}},team.source==='standings'?'← Standings':'← Teams')
  })
  if(d)bindLeaguePlayerActions(dialog,d,()=>active()&&!busy,name=>{
   if(teamEvidence?.isOpen())return;const scroll=dialog.scrollTop,id=d.league.id,chosenScope=scope,chosenQuery=query
   teamEvidence=openLeaguePlayerEvidence(d,name,active,async valid=>{try{const result=await loadCompetitions(client,owner,()=>active()&&valid(),chosenScope,chosenQuery,id,send);if(!valid()||!result.detail)throw Error('League changed');snapshot=result;notice='';return result.detail}catch(error){if(valid()){snapshot=null;notice='Couldn’t refresh this league. Refresh to try again.'}throw error}},()=>{teamEvidence=null;if(active()){render();restoreLeaguePlayerFocus(dialog,name,scroll)}},'← Players')
  })
  if(firstPartyBuild&&!guest&&!scoreDemo&&d?.league.format==='team'&&view==='fixtures'){
   const today=localCalendarDate()
   const matchDayIds=new Set(matchDay?.matches.map(match=>match.id))
   const fixtures=new Map(d.fixtures.filter(f=>!matchDayIds.has(f.id)&&courtAccountId(f.id)&&f.date<=today&&['confirmed','coordinator_set','completed'].includes(f.status)).map(f=>[f.id,f]))
   dialog.querySelectorAll<HTMLElement>('[data-competition-schedule-match]').forEach(card=>{
    const fixture=fixtures.get(card.dataset.competitionScheduleMatch||'')
    if(!fixture)return
    const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Open court scores'
    button.onclick=()=>{
     if(!active()||busy||courtDesk?.isOpen())return
     courtDesk=openCaptainCourtScores(client,owner,active,button,{league:d.league.id,fixture:fixture.id},openPersonal?seed=>{dispose();openPersonal(seed)}:undefined)
    }
    card.append(button)
   })
  }
  bindLeagueListFinder(dialog,()=>active()&&!busy,next=>{if(view!=='participants'&&view!=='standings')return;lists[view]=next;render();dialog.querySelector<HTMLElement>('[data-league-list-summary]')?.focus()})
  bindLeagueMatchFinder(dialog,()=>active()&&!busy,next=>{
   if(view!=='fixtures'&&view!=='results')return
   showFullSchedule=false;scheduleMatchReturn=null
   filters[view]=next
   render();dialog.querySelector<HTMLElement>('[data-league-filter-summary]')?.focus()
  })
  if(priorityMatchReturn&&view==='fixtures'){
   const returning=priorityMatchReturn
   if(!focusCompetitionMatch(dialog,returning.id,returnToPriorities,'Back to priorities')){
    const back=competitionScheduleReturnButton('Back to priorities',returnToPriorities)
    dialog.querySelector('[data-competition-content]')?.prepend(back)
   }
  }
  if(scheduleMatchReturn&&view==='fixtures')focusScheduleSource()
  if(view==='fixtures'&&previewMatchId&&selected.startsWith('tiq-native-league-')&&!guest&&(canSchedule||canOpenScores||calendarEntry)&&!busy){
   const id=previewMatchId,card=dialog.querySelector<HTMLElement>('[data-competition-schedule-match="'+CSS.escape(id)+'"]'),fixture=scheduleDetail?.fixtures.find(match=>match.id===id)
   if(card&&fixture){
    const holder=document.createElement('div');holder.dataset.leagueScheduleChanges='';card.querySelector('.competition-opponents')?.after(holder)
    const openedVersion=version,valid=()=>scoreActionsActive()&&version===openedVersion&&view==='fixtures'&&previewMatchId===id&&holder.isConnected&&dialog.contains(holder)
    const present=(item:ScheduleAcknowledgement)=>{
     if(!valid())return
     if(item.title!==fixture.a+' vs '+fixture.b||item.snapshot.date!==fixture.date||item.snapshot.time!==fixture.time.slice(0,5)||item.snapshot.facility!==fixture.facility||item.snapshot.status!==fixture.status||item.snapshot.zone!==d?.league.timeZone){holder.innerHTML='<p class="rating-context" role="status">The schedule changed. Refresh the league to see the current details.</p>';return}
     holder.innerHTML=item.acknowledged?'':scheduleChangesHtml(item.changes,true)
    }
    if(previewCache?.version===version&&previewCache.id===id)present(previewCache.data)
    else void readLeaguePlayerConfirmation(client,owner,valid,id,send??operationsSend).then(item=>{if(valid()){previewCache={version:openedVersion,id,data:item};present(item)}}).catch(()=>{if(valid())holder.innerHTML='<p class="rating-context">Schedule change details could not be checked. Open Schedule confirmations to retry.</p>'})
   }
  }
  dialog.querySelector('[data-competition-chats]')?.addEventListener('click',()=>{dispose();onChats?.()})
 }
 const load=async(returning?:ReturnPosition,fromSearch=false)=>{
  subCards=undefined
  if(!active())return
  const attempt=++version,valid=()=>active()&&version===attempt;busy=true;snapshot=null;confirmations=null;previewCache=null;notice='Loading your competition records…';render()
  try{
   const result=await loadCompetitions(client,owner,valid,scope,query,selected,send)
   if(valid()){
    snapshot=result;notice=''
    if(firstPartyBuild&&!guest&&result.canScheduleMatches===true&&result.detail?.league.id===selected&&selected.startsWith('tiq-native-league-')&&returning?.target!=='round-readiness'){
     try{const round=await loadLeagueConfirmations(client,owner,selected,valid,send??operationsSend);if(valid())confirmations=round}catch{/* Keep the league usable when the independent confirmation check fails. */}
     if(valid())await scenarioOwner(client,owner,valid)
    }
   }
  }
  catch{if(valid()){snapshot=null;confirmations=null;notice='Couldn’t load these competitions. Refresh to try again.'}}
  finally{if(active()&&version===attempt){
   const returningRound=returning?.target==='round-readiness'?returning.round:undefined
   busy=false;render(returningRound)
   const index=returning&&'id' in returning?snapshot?.leagues.findIndex(league=>league.id===returning.id)??-1:-1
   const leagueOpener=index>=0?dialog.querySelector<HTMLElement>('[data-competition-league="'+index+'"]'):null
   const opener=returningRound?dialog.querySelector<HTMLButtonElement>('[data-competition-round-ack]'):
    returning?.target==='confirmation'?(returning.id.startsWith('round:')?dialog.querySelector<HTMLElement>('[data-competition-round-ack]'):dialog.querySelector<HTMLElement>('[data-league-confirmation="'+CSS.escape(returning.id)+'"]'))??dialog.querySelector<HTMLElement>('[data-league-confirmations-heading]'):
    returning?.target==='attention-scorecard'?leagueAttentionReturnTarget(dialog,returning.id):
    returning?.target==='match-day'?dialog.querySelector<HTMLElement>('[data-competition-match-day="'+CSS.escape(returning.id)+'"]')??dialog.querySelector<HTMLElement>('[data-competition-schedule-match="'+CSS.escape(returning.id)+'"]'):
    returning?.target==='score-queue'?dialog.querySelector<HTMLElement>('[data-competition-score-queue]')??dialog.querySelector<HTMLElement>('[data-score-review-summary]'):
    returning?.target==='schedule-requests'?dialog.querySelector<HTMLElement>('[data-league-priority="schedule-requests"]'):
    returning?.target==='entry-requests'?dialog.querySelector<HTMLElement>('[data-competition-decisions]'):
    returning?.target==='entry-contacts'?dialog.querySelector<HTMLElement>('[data-competition-entry-contacts]'):
    returning?.target==='registration'?dialog.querySelector<HTMLElement>('[data-competition-entry]'):
    returning?.target==='league-entry'?dialog.querySelector<HTMLElement>('[data-competition-league-entry="'+index+'"]')||leagueOpener:leagueOpener
   if(notice)dialog.querySelector<HTMLElement>('[data-competition-notice]')?.focus()
   else if(returningRound&&opener instanceof HTMLButtonElement)opener.click()
   else if(returning?.target==='schedule-requests'&&opener instanceof HTMLButtonElement)opener.click()
   else if(opener&&returning){if(opener.matches('[data-competition-schedule-match]'))opener.tabIndex=-1;restoreListFocus(dialog,opener,returning.scroll)}
   else if(scheduleMatchReturn&&view==='fixtures')focusScheduleSource()
   else if(calendarMatchId&&view==='fixtures'){
    if(calendarEntry?.fromUpdates){
     if(!focusCompetitionMatch(dialog,calendarMatchId,back,'Back to updates')){
      const notice=document.createElement('p')
      notice.className='rating-context';notice.tabIndex=-1;notice.textContent='This match is no longer in the published schedule.'
      dialog.querySelector('[data-competition-content]')?.prepend(notice);notice.focus()
     }
    }else if(calendarEntry)focusCalendarCompetitionMatch(dialog,calendarMatchId,dialog.querySelector('[data-competition-content] h3'),back)
    else{
     const card=dialog.querySelector<HTMLElement>(`[data-competition-schedule-match="${CSS.escape(calendarMatchId)}"]`)
     const heading=card?.querySelector<HTMLElement>('.competition-opponents')
     if(heading){heading.tabIndex=-1;heading.focus();card?.scrollIntoView({block:'start'})}
     else focus()
    }
    calendarMatchId=undefined
   }
   else{
    if(returning)dialog.scrollTop=0
    if(!fromSearch||!focusCompetitionSearchResults(dialog))focus()
   }
  }}
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);dialog.showModal();void load()
 if(subLink)showSubs(undefined,undefined,subLink.token)
 return {dispose,isOpen:()=>!disposed,back}
}
