import {bindDrillSchedule} from './drill-schedule'
import {bindTabSearch} from './tab-search'
import {practiceGoals,goalChoices,recordPracticeGoal,goalCheckHtml} from './practice-goal'
import {medalReceipts} from './coach-medals'
import {coachMedals} from '../../lib/coach-medals'
import {weeklyChallenge,weeklyMedal} from './weekly-challenge'
import {confirmPlanRecipient} from './development-coach'
import {bindPlayerWeekRecap,isReportPick} from './player-week-recap'
import {rememberAdjustment} from './weekly-adjustment-review'
import type {WeekMatchSource} from './weekly-match-followup'
import {monthlyGoal,monthlyMedal,goalProgress} from './monthly-goal'
import {skillMonth} from './skill-month'
import {countedPractices} from './tiq-practice-progress'
import {practiceCelebration} from './practice-celebration'
import {medalHtml,rememberPracticeAwards,weeklyMilestoneHtml,type MedalTarget} from './practice-awards'
import {pressurePrefix} from './tiq-development'
import {practiceCardForTarget} from './weekly-drill-swap'
import {openPlayerChats} from './player-chats-view'
import type {PartnerLaunch} from './weekly-practice-invite'
import {loadWeekDates,weekTarget,exportPracticeAlarm,type WeekDates} from './week-dates'
import {suggestedWeekHtml,practiceWeekPlan,type Focus} from './suggested-week'
import {starterStorage,starterResult,starterQuestionGroups} from './starter-tiq'
import {loadTiqAccount} from './tiq-account-data'
import {bindDrillDemo} from './drill-demo'
import {bindDrillTargets,targetTrackerHtml} from './serve-targets'
import {openWeeklyCoachReply} from './weekly-coach-reply-view'
import {openCoachCheckIn} from './coach-check-in-view'
import {appendCoachPracticeEvidence,findCoachPracticeStats} from './coach-check-in'
import {getCoachAssignmentSummary,getPlayerAssignmentCheckIn} from '../../lib/coach-storage'
import {newWeeklyChange,completionWeeklyChange,saveWeeklyChange,checkWeeklyChange,findSavedWeeklyPlan,weeklyChangeMatches,WeeklyChangeError,type WeeklyChange} from './weekly-plan-actions'
import {Browser} from './native-browser'
import {trainingAssignmentQueue,SAVED_WEEK_LIST_LIMIT,loadTrainingPlans,loadTrainingWeek,loadTrainingCoachWork,loadAssignmentTactics,trainingCoachFeedback,type TrainingCoachWork} from './training-inbox-data'
import {openSharedTactics} from './shared-tactics-view'
import {trainingPlansHtml,trainingCoachWorkHtml,trainingCoachCueHtml,trainingPackRepHtml,trainingWeekRepHtml,trainingAssignmentRepHtml,trainingInboxLaunches,trainingWeekPracticeReceiptHtml,weeklyDrillKey,type SavedWeekPractice,type TrainingPackRep,type TrainingWeekRep,type TrainingAssignmentRep} from './training-inbox-view'
import {getWeeklyLevelUpPlanProgress,getWeeklyLevelUpPlanReps,type WeeklyLevelUpPlan} from '../../lib/level-up/weekly-plan'
import {calendarWeeklyRepKey,notifyCalendarWeeklyRepChange,readScheduledPracticeLinks,syncCalendarWeeklyRepProgress,type CalendarWeeklyRep} from './calendar-weekly-reps'
import {matchTargetLimit,readScorecardPractice,scorecardFocusOptions,calendarPracticeFocusVersion,type ScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {calendarRequest,localCalendarDate,shiftCalendarDay} from './calendar-data'
export type MatchFormRow={match_date:string;outcome:'Won'|'Lost'}
import {scheduledPracticeContextHtml,type ScheduledPracticeContext} from './scheduled-practice-context'
import {practiceCourtFromLocation} from './practice-court'
import {openCourtDirections} from './explore-court-directions'
import {openPracticeCompletion} from './practice-completion-view'
import {assignmentPracticeCalendar,packPracticeCalendar,assignmentPracticeReceipt,assignmentPracticeReceiptHtml,assignmentPracticeCompletionHtml,sameAssignmentPractice,type AssignmentPracticeCalendar,type AssignmentPracticeReceipt} from './assignment-practice-calendar'
import {firstPartyBuild} from './build-scope'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import {openCalendar} from './calendar-view'
import {loadTrainingChoices,saveTrainingChoices,chooseTrainingIdentity,emptyTrainingChoices,trainingPlanHtml,trainingIdentity} from './training-identity'
import type {SupabaseClient} from '@supabase/supabase-js'
import {LEVEL_UP_CARDS,LEVEL_UP_MODULES} from '../../lib/level-up/level-up-cards'
import type {LevelUpCard,LevelUpModule} from '../../lib/level-up/level-up-types'
import {MEMBERSHIP_TIERS} from '../../lib/product-story'
import {html} from './match-details'
import {matchDate} from './recent-results'
import {loadTrainingHistory,trainingAccess,saveTrainingSession,confirmsTrainingSave,type TrainingSession,type TrainingSave} from './level-up-data'
import {TrainingClock,trainingContexts,initialTrainingContext,trainingSelection,trainingTime,trainingProgress,freezeTrainingSave,trainingFormats,trainingSetupLabel,type TrainingFormat} from './level-up-model'
import {trainingContextLabel,cardTrainingContextHint} from '../../lib/level-up/training-context'
import {drillRoundTotals,newDrillPractice,selectedDrillVersion,drillSetupHtml,drillDoseSummaryHtml,drillResultsHtml,drillRoundFeedback,drillSessionNote,drillRoundShortcut,drillRestGuidance,DrillResultError,type DrillPractice} from './drill-playbook'
import {drillGuidePage,moveDrillGuide,drillCourtGuideHtml} from './drill-court'
import {drillCoachingHtml} from './drill-coaching'
import {RestCountdown,restCountdownHtml,paintRestCountdown,restTabHtml,restDurations} from './drill-rest'
import {bindDrillTrend,breakthroughHtml,practicePulseHtml,practiceRecommendationHtml,drillHistoryKey,selectDrillHistory,readDrillEvidence,drillHistoryControlsHtml,drillComparisonHtml} from './drill-progress'
const trainingCueHtml=(card:LevelUpCard,tip?:string)=>`<p class="training-drill-cue"><strong>${tip?'Your practice cue':'On-court cue'}</strong> ${html(tip||card.cue)}</p>`
const trainingClockText=(seconds:number)=>`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`
const trainingSafetyHtml=(card:LevelUpCard)=>card.safetyNote
 ?`<p class="training-safety"><strong>Safety</strong> ${html(card.safetyNote)}</p>`:''
function trainingDrillOverviewHtml(card:LevelUpCard,tip?:string){
 return `<div class="training-drill-overview">
  <small class="stat-eyebrow">${html(card.pack)}</small>
  <h2>${html(card.title)}</h2>
  <dl class="training-drill-facts">
   <div><dt>Time</dt><dd>${card.durationMinutes} min</dd></div>
   <div><dt>Intensity</dt><dd>${html(card.intensity)}</dd></div>
   <div><dt>Equipment</dt><dd>${html(card.equipment.filter(item=>item!=='none').map(item=>item.replaceAll('-',' ')).join(', ')||'None')}</dd></div>
  </dl>
  ${trainingCueHtml(card,tip)}
 </div>`
}
const trainingRoutineHtml=(card:LevelUpCard,practice:DrillPractice|null=null)=>`<div class="training-drill-routine">
 <h3>Your routine</h3><ol>${(selectedDrillVersion(card,practice)?.steps??card.routine).map(step=>`<li>${html(step)}</li>`).join('')}</ol>
 ${card.playbook?`<p><strong>Count</strong> · ${html(card.playbook.countRule)}</p>`:''}
 <p><strong>Track</strong> · ${html(card.proof)}</p>
</div>`
function trainingDrillNotesHtml(card:LevelUpCard){
 return `<h3>Tennis goal</h3><p>${html(card.tennisGoal)}</p><p>${html(card.useWhen)}</p><p>${html(card.reward)}</p>
  ${card.qualityChecks?.length?`<h3>Quality checks</h3><ul>${card.qualityChecks.map(check=>`<li>${html(check)}</li>`).join('')}</ul>`:''}
  ${card.commonMiss?`<p><strong>Watch for</strong> · ${html(card.commonMiss.miss)}<br><strong>Try</strong> · ${html(card.commonMiss.fix)}</p>`:''}
  ${card.proofAnchors?`<dl class="training-drill-proof"><dt>Low</dt><dd>${html(card.proofAnchors.low)}</dd><dt>Middle</dt><dd>${html(card.proofAnchors.mid)}</dd><dt>High</dt><dd>${html(card.proofAnchors.high)}</dd></dl>`:''}
  ${card.regression?`<p><strong>Make it easier</strong> · ${html(card.regression)}</p>`:''}
  ${card.progression?`<p><strong>Build on it</strong> · ${html(card.progression)}</p>`:''}`
}
export function trainingCardHtml(card:LevelUpCard,practice:DrillPractice|null=null){
 return trainingDrillOverviewHtml(card)+drillSetupHtml(card,practice??newDrillPractice(card))+trainingSafetyHtml(card)+trainingRoutineHtml(card,practice)+trainingDrillNotesHtml(card)
}
export function trainingModuleHtml(practiceModule:LevelUpModule,completed:ReadonlySet<string>=new Set()){
 const cards=practiceModule.cardIds.map(id=>LEVEL_UP_CARDS.find(card=>card.id===id))
 const saved=cards.filter(card=>card&&completed.has(card.id)).length
 const next=cards.findIndex(card=>card&&!completed.has(card.id))
 const complete=saved>0&&saved===cards.length
 return `<div class="training-module-overview">
  <small class="stat-eyebrow">${html(practiceModule.durationLabel)} · ${html(practiceModule.level)}</small>
  <h2>${html(practiceModule.title)}</h2><p>${html(practiceModule.subtitle)}</p>
  <div class="training-module-progress">
   <strong${complete?' tabindex="-1" data-module-complete':''}>${complete?'Block complete':`${saved} of ${cards.length} drills saved`}</strong>
   <progress aria-label="Drills saved this visit" value="${saved}" max="${Math.max(1,cards.length)}"></progress>
   <p>Block progress resets on close. Sessions stay in Training Progress.</p>
   ${complete?'<button type="button" class="secondary" data-progress>View training progress</button>':''}
  </div>
 </div>
 <h2 class="training-module-order">Drill order</h2>
 <ol class="training-module-steps" role="list">${cards.map((card,index)=>{
  const isNext=index===next
  const isSaved=Boolean(card&&completed.has(card.id))
  return `<li${isNext?' class="training-module-next"':''}>
   <span class="training-module-step-number" aria-hidden="true">${index+1}</span>
   <div class="training-module-step-copy">${card?`
    ${isNext||isSaved?`<small class="stat-eyebrow">${isNext?'Up next':'Saved this visit'}</small>`:''}
    <h3>${html(card.title)}</h3>
    <p>${card.durationMinutes} min · ${html(card.tennisGoal)}</p>
    <button type="button" class="secondary" data-card="${html(card.id)}" ${isNext?'data-module-next':''}>${isNext?'Preview next drill':isSaved?'Preview again':'Preview drill'}<span class="sr-only"> ${html(card.title)}</span></button>`:'<p>This training card is unavailable.</p>'}</div>
  </li>`
 }).join('')}</ol>
 <details class="training-inbox-fold" data-inbox-fold="module-notes-${html(practiceModule.id)}"><summary>Practice notes</summary>
  <p>${html(practiceModule.description)}</p>
  ${practiceModule.useWhen?`<p>${html(practiceModule.useWhen)}</p>`:''}
  ${practiceModule.sessionPlan?.length?`<h3>Your practice plan</h3><ol>${practiceModule.sessionPlan.map(step=>`<li>${html(step)}</li>`).join('')}</ol>`:''}
  <h3>What to notice</h3><p>${html(practiceModule.proof)}</p>
  ${practiceModule.successCriteria?`<p>${html(practiceModule.successCriteria)}</p>`:''}
 </details>`
}
const catalogSettings={home:'Home',driveway:'Driveway',garage:'Garage',court:'Court',wall:'Wall',gym:'Gym','match-day':'Match day'}
const catalogPageSize=24
const catalogCardsHtml=(cards:LevelUpCard[],limit:number)=>cards.length?`
 <ul class="training-catalog-list" role="list">${cards.slice(0,limit).map(card=>`<li>
  <button type="button" class="secondary training-catalog-card" data-card="${html(card.id)}" aria-labelledby="catalog-title-${html(card.id)}" aria-describedby="catalog-facts-${html(card.id)} catalog-goal-${html(card.id)}">
   <span class="training-catalog-card-title" id="catalog-title-${html(card.id)}"><span class="sr-only">Preview </span>${html(card.title)}</span>
   <span class="training-catalog-card-facts" id="catalog-facts-${html(card.id)}">
    <span class="training-catalog-time">${card.durationMinutes} min</span>
    <span class="training-catalog-setup">${html(trainingSetupLabel(card))}</span>
    ${card.playbook?'<span class="training-catalog-tracked">Round tracking</span>':''}
    <span class="training-catalog-intensity">${html(card.intensity)} intensity · ${html(card.pack)}</span>
   </span>
   <span class="training-catalog-goal" id="catalog-goal-${html(card.id)}">${html(card.tennisGoal)}</span>
   <span class="training-catalog-arrow" aria-hidden="true">›</span>
  </button>
 </li>`).join('')}</ul>
 ${cards.length>limit?'<button type="button" class="secondary" data-catalog-more>Show more drills</button>':''}`
 :'<div class="training-catalog-empty"><h2>No matching drills</h2><p>Try a different setup, search, setting or time limit. Clear filters to see all drills.</p></div>'
const trainingHistoryActionHtml=(card?:LevelUpCard,version?:DrillPractice['version'])=>`<button type="button" class="secondary training-history-action" data-progress-control="next-drill" ${card?`data-card="${html(card.id)}"${version?` data-history-version="${version}"`:''}`:'data-catalog'}>${card?'Practice this drill again':'Browse training cards'}</button>`
export function trainingHistoryHtml(rows:TrainingSession[],complete=true,featuredId=''){
 if(!rows.length)return `<div class="training-history-empty"><h2>Your practice starts here</h2><p>Save a completed drill to start your training history.</p>${trainingHistoryActionHtml()}</div>`
 const progress=trainingProgress(rows)
 const hours=Math.floor(progress.seconds/3600)
 const timedWork=hours?`${hours}h ${trainingTime(progress.seconds%3600)}`:trainingTime(progress.seconds)
 const lastCardId=rows[0].cardId||rows[0].focusId
 const lastCard=LEVEL_UP_CARDS.find(card=>card.id===lastCardId)
 const goals=practiceGoals(rows[0].playerUserId)
 const nextPractice=lastCard&&rows[0].id!==featuredId?practiceRecommendationHtml(rows,lastCard,goals.get(rows[0].id)):''
 return `<div class="training-history-overview">
  <dl aria-label="Practice totals">
   <div><dt>Saved sessions</dt><dd>${progress.count}</dd></div>
   <div><dt>Timed practice</dt><dd>${timedWork}</dd></div>
  </dl>
  ${!complete?'<p>Showing confirmed saves. Refresh account progress to load your other records.</p>':rows.length===80?'<p>Showing the latest 80 saved sessions.</p>':''}
 </div>
 <ol class="training-history-list" role="list">
  ${rows.map((row,index)=>`<li class="training-history-item${index===0?' training-history-latest':''}">
   <div class="training-history-meta">
    ${index===0?`<small class="stat-eyebrow">${complete?'Latest session':'Confirmed session'}</small>`:''}
    <time datetime="${html(row.completedAt)}">${html(new Date(row.completedAt).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}))}</time>
   </div>
   <h2>${html(row.drillTitle)}</h2>
   ${row.focusTitle!==row.drillTitle?`<p>${html(row.focusTitle)}</p>`:''}
   <dl class="training-history-results">
    <div><dt>Self-rated proof</dt><dd>${row.rating} / 5</dd></div>
    <div><dt>Time</dt><dd>${trainingTime(row.elapsedSeconds)}</dd></div>
   </dl>
   <p class="training-history-context">${html(trainingContextLabel(row.context))} · Felt ${html(row.feeling)}${row.sharedWithCoach?' · Shared with coach':''}</p>
   ${row.identitySlug?`<p class="training-history-context">${html(trainingIdentity(row.identitySlug)?.title||row.identitySlug)}</p>`:''}
   ${row.id!==featuredId&&row.playerUserId===rows[0].playerUserId&&goals.has(row.id)?`<p class="training-history-context">Personal target · ${goalChoices[goals.get(row.id)!]}</p>`:''}
   ${index===0?nextPractice:''}
   ${row.note?`<div class="training-history-note"><strong>Your note</strong><p class="training-note">${html(row.note)}</p></div>`:''}
   ${index===0&&!nextPractice&&row.id!==featuredId?trainingHistoryActionHtml(lastCard,lastCard?readDrillEvidence(lastCard,row)?.version:undefined):''}
  </li>`).join('')}
 </ol>`
}
const trainingNoteLimit = 700

type TrainingStart='catalog'|'progress'|'inbox'
 |{view:'weeks';planId?:string;calendarRep?:CalendarWeeklyRep;reviewRep?:boolean;fromCalendar?:boolean}
 |{view:'coach';assignmentId?:string;challengeRevision?:string;feedbackId?:string;onClose:(work:TrainingCoachWork|null)=>void}
 |{view:'scorecard';matchDate:string|null;doubles:boolean;outcome?:'won'|'lost';results?:MatchFormRow[];takeaway?:string|null}
 |{view:'scheduled-focus';startNow?:boolean;focus:ScorecardPractice;scheduled?:ScheduledPracticeContext;fromCalendar?:boolean;fromPartner?:import('./partner-next').PartnerContext;editDate?:()=>void;onClose?:()=>void}

type TrainingLaunch={startNow?:boolean;practiceCue?:string;medalTarget?:MedalTarget;cardId:string;identitySlug:string;pressure?:boolean;onSaved?:()=>void;onClose?:()=>void;starterWarmup?:{onFinish:(title:string,elapsedSeconds:number)=>void};
 returnTo?:{context?:'assessment';label:string;target:string;onReturn:(practice:TrainingSession|null)=>void}}

export function openLevelUp(client:SupabaseClient,owner:string,current:()=>boolean,initial:TrainingStart|'recap'|'planner'|'week-ahead'|({view:'recap'|'week-ahead'}&WeekMatchSource)='catalog',launch?:TrainingLaunch){
 const matchSource=typeof initial==='object'&&(initial.view==='recap'||initial.view==='week-ahead')?initial:undefined
 if(matchSource)initial=matchSource.view
 const weekAhead=initial==='week-ahead'
 let jumpToWeek=initial==='recap'||weekAhead
 const openPlanner=initial==='planner'
 if(initial==='recap'||initial==='planner'||initial==='week-ahead')initial='progress'
 const previous=document.activeElement instanceof HTMLElement?document.activeElement:null,dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog training-dialog';dialog.setAttribute('aria-label','Level Up training')
 const weeksStart=typeof initial==='object'&&initial.view==='weeks'?initial:undefined
 const calendarRepStart=weeksStart?.calendarRep
 let resumeCalendarRep=Boolean(calendarRepStart)
 let requestedPlanId=calendarRepStart?.planId??weeksStart?.planId
 const coachStart=typeof initial==='object'&&initial.view==='coach'?initial:undefined
 const scorecardStart=typeof initial==='object'&&initial.view==='scorecard'?initial:undefined
 const scheduledFocus=typeof initial==='object'&&initial.view==='scheduled-focus'?initial.focus:undefined
 const scheduledStart=typeof initial==='object'&&initial.view==='scheduled-focus'?initial:undefined
 let recapId='',reviewLatest=false
 let savedScheduledSessionId='',scheduledCompleted=false
 let scheduledContext=typeof initial==='object'&&initial.view==='scheduled-focus'?initial.scheduled:undefined
 const fromScheduledCalendar=typeof initial==='object'&&initial.view==='scheduled-focus'&&initial.fromCalendar===true
 let editScheduledDate=typeof initial==='object'&&initial.view==='scheduled-focus'?initial.editDate:undefined
 const scorecardLabel=scorecardStart?`${scorecardStart.doubles?'Doubles':'Singles'} match · ${matchDate(scorecardStart.matchDate)}`:''
 const matchFocusChoices=scorecardStart?scorecardFocusOptions.flatMap(option=>{
  if('doublesOnly' in option&&!scorecardStart.doubles)return []
  const card=LEVEL_UP_CARDS.find(item=>item.id===option.cardId)
  return card?[{...option,card}]:[]
 }):[]
 let matchPractice:ScorecardPractice|null=null
 let matchPracticeSaved=false
 let pendingChallenge=coachStart?.challengeRevision
 let requestedAssignmentId=coachStart?.assignmentId
 let requestedFeedbackId=coachStart?.feedbackId
 let feedbackHistoryReturn:{assignmentId:string;feedbackId:string|undefined}|null=null
 let focusRequestedFeedback=Boolean(requestedFeedbackId),coachPracticeCue=''
 let assignmentPracticeRep:TrainingAssignmentRep|null=null
 let assignmentCalendarDraft:AssignmentPracticeCalendar|null=null
 let assignmentCalendarKey=''
 const assignmentCalendarLinks=new Map<string,AssignmentPracticeReceipt>()
 let savedAssignmentPractice:{sourceKey:string;receipt:AssignmentPracticeReceipt;sessionId:string;sessionSummary:Pick<TrainingSession,'drillTitle'|'rating'|'elapsedSeconds'>;completed:boolean;nextPractice?:AssignmentPracticeReceipt}|null=null
 let packPracticeRep:TrainingPackRep|null=null
 let weekPracticeRep:TrainingWeekRep|null=null
 let disposed=false,version=0,historyVersion=0,phase:'match-focus'|'inbox'|'plan'|'catalog'|'modules'|'module'|'card'|'session'|'warmup'|'progress'=scorecardStart?'match-focus':typeof initial==='object'?'inbox':initial,practiceModule:LevelUpModule|null=null,selected:LevelUpCard|null=null,allowed:boolean|null=null,accessError=false,history:TrainingSession[]|null=null,historyError=false,historyComplete=false,historyBusy=false,accessBusy=false,saving=false,checking=false,confirming=false,notice='',instructionsOpen=false,sessionScroll=0,rating='',note='',context='alone',feeling='ready',payload:Readonly<TrainingSave>|null=null
 let query='',setting='',maxMinutes=Infinity,catalogLimit=catalogPageSize,catalogReturnCard=''
 let catalogFormat:TrainingFormat='',catalogTracked=false,filtersExpanded=false,catalogDetails=false
 let choices=(()=>{try{return loadTrainingChoices(owner,window.localStorage)}catch{return emptyTrainingChoices()}})(),choiceStored=true,cardFromPlan=false,cardFromProgress=false
 if(initial==='catalog'&&choices.active)phase='plan'
 let weekDates:WeekDates|undefined,weekDateNotice='',weekDateBusy=false
 let challenge:ReturnType<typeof weeklyChallenge>=null
 let weekOpen=false,weekLoading=false,suggestionNotice='',weekFocus:Focus|null=null,weekOrigin=''
 let repeatSetup:{id:string;version:string;context:string;cue?:string;adjustedFrom?:string}|undefined
 let plans:WeeklyLevelUpPlan[]|null=null,coachWork:TrainingCoachWork|null|undefined,plansBusy=false,coachBusy=false,plansError=false,coachError=false,inboxLoaded=false,cardFromInbox=false,sessionDirection=choices.active,sessionOrigin=''
 let inboxSection:'coach'|'weeks'=typeof initial==='object'&&initial.view==='weeks'?'weeks':'coach'
 let inboxReturnCard=''
 let savedWeekPractice:SavedWeekPractice|undefined
 const openInboxFolds=new Set<string>()
 if(initial==='catalog'&&launch){selected=LEVEL_UP_CARDS.find(c=>c.id===launch.cardId)||null;phase=selected?'card':'catalog';if(selected)sessionDirection=trainingIdentity(launch.identitySlug)?launch.identitySlug:choices.active}
 if(scheduledFocus){
  const scheduledCard=LEVEL_UP_CARDS.find(card=>card.id===scheduledFocus.cardId)
  selected=scheduledCard?practiceCardForTarget(scheduledCard,scheduledFocus.target):null
  phase=selected?'card':'catalog'
  if(selected)matchPractice={...scheduledFocus}
 }
 let replyEditor:ReturnType<typeof openWeeklyCoachReply>|null=null
 let coachEditor:ReturnType<typeof openCoachCheckIn>|null=null
 let tacticsViewer:ReturnType<typeof openSharedTactics>|null=null
 let practiceCalendar:ReturnType<typeof openCalendar>|null=null
 let partnerChat:ReturnType<typeof openPlayerChats>|null=null
 let practiceDirections:ReturnType<typeof openCourtDirections>|null=null
 let practiceCompletion:ReturnType<typeof openPracticeCompletion>|null=null
 let checkingPracticeCalendar=false
 let weekPending:WeeklyChange|null=null,weekBusy=false,weekAttempted=false,weekConflict=false,weekLeaving=false,weekNotice='',plansVersion=0,coachVersion=0
 let reviewingScheduledPractice=false
 let pausedInBackground=false
 let returnPractice:TrainingSession|null=null
 let drillPractice:DrillPractice|null=selected&&(launch?.pressure||scheduledFocus?.target.startsWith(pressurePrefix))?newDrillPractice(selected,'pressure'):null,sessionField='note'
 let savedDuringVisit=false
 let onCourt=false,courtPane:'instructions'|'rounds'|'rest'='instructions',courtPosition=0,sessionControl='',sessionBodyScroll=0
 let coachingOpen=false
 let coachWin:{id:string;medal:string;panel:HTMLElement}|null=null
 let win:HTMLElement|null=null
 let historyCardId=''
 const currentDrillPractice=()=>{if(!selected)return null;if(drillPractice?.cardId!==selected.id)drillPractice=newDrillPractice(selected);return drillPractice}
 let medalTarget=launch?.medalTarget
 const medalProgress=(card:LevelUpCard)=>{
  if(!medalTarget||medalTarget.cardId!==card.id)return ''
  const {medal,cue}=medalTarget
  if(medal.id!=='precision'&&medal.id!=='pressure')return cue
  const practice=currentDrillPractice()
  if(!practice)return ''
  if(medal.id==='pressure'&&practice.version!=='pressure')return 'Choose Pressure before starting to count toward this medal.'
  try{
   const {mode,rounds}=drillRoundTotals(card,practice)
   if(mode.reps!==10||mode.rounds<2)return 'Choose a drill version with two rounds of 10.'
   const minimum=medal.id==='precision'?8+medal.rank:7
   const hits=Math.min(2,rounds.filter(round=>round&&round.count>=minimum).length)
   return hits===2?'2 of 2 rounds on target. Save to check your medal.':hits+' of 2 rounds on target.'
  }catch{return 'Check your round scores.'}
 }
 const medalTargetHtml=(card:LevelUpCard)=>{
  if(!medalTarget||medalTarget.cardId!==card.id)return ''
  const {medal,cue}=medalTarget
  const status=medalProgress(card)
  return `<div class="training-medal-goal">${medalHtml({id:medal.id,tier:medal.next})}
   <div><strong>${html(medal.next+' '+medal.name)}</strong><span>${html(cue)}</span></div>
   ${status&&status!==cue?`<b role="status" data-medal-tally>${html(status)}</b>`:''}</div>`
 }
 const currentRoundShortcut=()=>selected&&phase==='session'?drillRoundShortcut(selected,currentDrillPractice()):null
 const currentRestGuidance=()=>selected?drillRestGuidance(selected,currentDrillPractice()):null
 const restoreSessionField=(scroll=false)=>{
  const control=sessionControl?Array.from(dialog.querySelectorAll<HTMLElement>('[data-session-control]')).find(el=>el.dataset.sessionControl===sessionControl&&el.getClientRects().length>0):null
  const field=Array.from(dialog.querySelectorAll<HTMLElement>('[data-proof] [name]')).find(el=>el.getAttribute('name')===sessionField&&el.getClientRects().length>0)
  const target=control??field??dialog.querySelector<HTMLElement>('[data-court-pane],[name=note]');target?.focus({preventScroll:true})
  if(scroll){target?.scrollIntoView({block:'center'});return}
  const body=onCourt?dialog.querySelector<HTMLElement>('[data-court-body]'):null
  if(target&&body?.contains(target)){
   const rect=target.getBoundingClientRect(),bounds=body.getBoundingClientRect()
   if(rect.top<bounds.top||rect.bottom>bounds.bottom)target.scrollIntoView({block:'nearest',inline:'nearest'})
  }
 }
 const completed=new Set<string>(),clock=new TrainingClock(),rest=new RestCountdown(),active=()=>!disposed&&current()
 const dispose=()=>{
  if(disposed)return
  partnerChat?.dispose();partnerChat=null
  disposed=true;replyEditor?.dispose();replyEditor=null;coachEditor?.dispose();coachEditor=null;tacticsViewer?.dispose();tacticsViewer=null;practiceCalendar?.dispose();practiceCalendar=null;practiceDirections?.dispose();practiceDirections=null
  practiceCompletion?.dispose();practiceCompletion=null;recapId='';savedScheduledSessionId='';savedAssignmentPractice=null
  version++;plansVersion++;coachVersion++;weekPending=null;clock.pause();rest.setDuration(60);payload=null;selected=null;drillPractice=null;sessionField='note';practiceModule=null;choices=emptyTrainingChoices();assignmentCalendarLinks.clear()
  onCourt=false;courtPane='instructions';courtPosition=0;sessionControl='';coachingOpen=false
  historyCardId='';scheduledContext=undefined;editScheduledDate=undefined
  requestedFeedbackId=undefined;feedbackHistoryReturn=null;openInboxFolds.clear()
  const lastCoachWork=coachWork
  plans=null;coachWork=null;sessionOrigin='';sessionDirection='';completed.clear();history=null;note='';savedWeekPractice=undefined;matchPractice=null;coachPracticeCue='';assignmentPracticeRep=null;assignmentCalendarDraft=null;assignmentCalendarKey='';packPracticeRep=null;weekPracticeRep=null;returnPractice=null;query='';setting='';maxMinutes=Infinity;catalogFormat='';catalogTracked=false;catalogReturnCard=''
  clearInterval(tick);document.removeEventListener('visibilitychange',visibility);dialog.remove()
  if(current()){
   if(previous?.isConnected)previous.focus({preventScroll:true})
   if(lastCoachWork!==undefined)coachStart?.onClose(lastCoachWork)
   launch?.onClose?.()
   if(savedDuringVisit){
    window.dispatchEvent(new Event('tenaceiq-training-saved'))
    launch?.onSaved?.()
   }
   scheduledStart?.onClose?.()
  }
 }
 const returnToLaunch=()=>{if(disposed)return;const practice=returnPractice;dispose();if(current())launch?.returnTo?.onReturn(practice)}
 const restoreSession=()=>{dialog.scrollTop=sessionScroll;const body=dialog.querySelector('[data-court-body]');if(body)body.scrollTop=sessionBodyScroll;restoreSessionField()}
 const requestClose=()=>{
  const review=dialog.querySelector<HTMLButtonElement>('.week-booking[open] [data-week-dismiss]')
  if(review){review.click();return}
  if(partnerChat?.isOpen()){partnerChat.back();return}
  if(practiceCompletion?.isOpen()){practiceCompletion.back();return}
  if(practiceDirections?.isOpen()){practiceDirections.dispose();return}
  if(tacticsViewer?.isOpen()){tacticsViewer.dispose();return}if(replyEditor?.isOpen()){replyEditor.back();return}if(coachEditor?.isOpen()){coachEditor.back();return}if(practiceCalendar?.isOpen()){practiceCalendar.back();return}if(weekBusy){weekNotice='Wait for this request to finish before closing.';render();return}if(weekPending&&weekAttempted){weekLeaving=true;render();return}if(saving||checking){notice='Wait for this request to finish before closing.';render();return}if(phase==='session'){sessionScroll=dialog.scrollTop;sessionBodyScroll=dialog.querySelector('[data-court-body]')?.scrollTop??0;clock.pause();rest.pause();confirming=true;render();dialog.querySelector<HTMLElement>('[data-keep]')?.focus();return}returnToLaunch()
 }
 const accessCopy=()=>allowed===true?'Self-guided training saves privately to your account.':allowed===false?`${MEMBERSHIP_TIERS.player_plus.name} access is required to save self-guided training. You can still read the cards and your account history.`:accessError?'Account access could not be checked.':'Checking your player access…'
 const invitePartner:PartnerLaunch|undefined=firstPartyBuild?(trigger,practiceInvite)=>{
  const present=()=>active()&&dialog.open&&phase==='progress'
  if(!present()||!dialog.contains(trigger)||partnerChat?.isOpen()||practiceCalendar?.isOpen()||weekDateBusy)return
  partnerChat=openPlayerChats(client,owner,present,()=>{
   partnerChat=null
   if(present())(trigger.isConnected?trigger:dialog.querySelector<HTMLElement>('[data-close]'))?.focus({preventScroll:true})
  },{compose:true,closeToSource:true,practiceInvite})
 }:undefined
 const bindRecapSchedule=(root:HTMLElement,id:string,title:string,target:string,refreshDates:()=>void,assignmentId?:string,pickDates?:import('./month-practice').PracticeDatePicker)=>
  bindDrillSchedule(client,owner,{
   active:()=>active()&&phase==='progress'&&dialog.contains(root),
   blocked:()=>weekDateBusy||!!practiceCalendar?.isOpen()||!!practiceCompletion?.isOpen(),
   busy:value=>{weekDateBusy=value},calendar:value=>{practiceCalendar=value},invitePartner
  },root,id,title,target,refreshDates,assignmentId,pickDates)
 const bindCards=(root:HTMLElement=dialog)=>root.querySelectorAll<HTMLButtonElement>('[data-card]').forEach(button=>{button.onclick=()=>{
  if(!active()||!button.isConnected||!dialog.contains(button))return
  const base=LEVEL_UP_CARDS.find(item=>item.id===button.dataset.card)
  if(!base)return
  const card=practiceCardForTarget(base,button.dataset.skillCue)
  if(matchPracticeSaved)recapId=''
  matchPractice=null;matchPracticeSaved=false;assignmentPracticeRep=null;assignmentCalendarDraft=null;assignmentCalendarKey='';packPracticeRep=null;weekPracticeRep=null
  weekOrigin=button.dataset.progressControl==='goal-drill'||button.dataset.progressControl==='pulse-drill'||button.dataset.progressControl?.startsWith('week-pick-')?button.dataset.progressControl:''
  selected=card;cardFromPlan=phase==='plan';cardFromInbox=false;cardFromProgress=phase==='progress'
  catalogReturnCard=phase==='catalog'?card.id:''
  repeatSetup=undefined
  if(cardFromProgress){
   practiceModule=null
   const version=button.dataset.historyVersion==='pressure'?'pressure':'control'
   drillPractice=newDrillPractice(card,version)
   const setting=trainingContexts(card).find(value=>value===button.dataset.repeatSetting)
   if(setting)repeatSetup={id:card.id,version,context:setting,cue:button.dataset.skillCue,adjustedFrom:button.dataset.adjustedFrom}
  }
  sessionDirection=choices.active;sessionOrigin='';phase='card';notice=weekOrigin==='week-pick-challenge'&&challenge?'Court Star · '+challenge.goal:'';render();focus()
 }})
 const focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus()
 const findInboxCard=(key:string)=>Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-inbox-card]'))
  .find(button=>button.dataset.inboxCard===key&&button.getClientRects().length>0)
 const openInboxDrill=(key:string)=>{
  if(!active())return false
  const launch=trainingInboxLaunches(plans??[],coachWork??null,requestedFeedbackId).find(item=>item.key===key)
  const card=launch&&LEVEL_UP_CARDS.find(item=>item.id===launch.cardId)
  if(!launch||!card)return false
  selected=card;inboxReturnCard=launch.key;practiceModule=null;cardFromPlan=false;cardFromInbox=true;cardFromProgress=false
  coachPracticeCue=launch.coachCue??''
  assignmentPracticeRep=launch.assignmentRep??null
  packPracticeRep=launch.packRep??null
  assignmentCalendarDraft=packPracticeRep?packPracticeCalendar(card.id,packPracticeRep,coachPracticeCue):assignmentPracticeCalendar(card.id,assignmentPracticeRep,coachPracticeCue)
  assignmentCalendarKey=launch.practiceSourceKey??''
  if(savedAssignmentPractice?.sourceKey!==assignmentCalendarKey)savedAssignmentPractice=null
  weekPracticeRep=launch.weekRep??null
  sessionDirection=trainingIdentity(launch.identitySlug)?launch.identitySlug:choices.active
  sessionOrigin=launch.label;phase='card';notice='This is private self-guided practice. Your plan and assignment status stay unchanged.';render();focus()
  return true
 }
 const focusSavedPracticeAction=(button:HTMLElement)=>{
  const receipt=button.closest<HTMLElement>('.training-assignment-practice-receipt')?.getBoundingClientRect()
  const bounds=dialog.getBoundingClientRect(),top=dialog.querySelector('.training-inbox-header')?.getBoundingClientRect().bottom??bounds.top
  if(receipt&&receipt.height<=bounds.bottom-top-24)dialog.scrollTop+=receipt.top-top-12
  else button.scrollIntoView({block:'center'})
  button.focus({preventScroll:true})
 }
 const focusInboxReturn=(practiceSaved=false,checkInReady=false,reviewPractice=false)=>{
  const button=inboxReturnCard?findInboxCard(inboxReturnCard):undefined
  inboxReturnCard=''
  coachPracticeCue=''
  assignmentPracticeRep=null;assignmentCalendarDraft=null;assignmentCalendarKey='';packPracticeRep=null
  weekPracticeRep=null
  const rep=practiceSaved?button?.closest('.training-week-rep-ready'):undefined
  const mark=rep?.querySelector<HTMLButtonElement>('[data-week-mark]')
  const checkIn=checkInReady?button?.closest('.training-assignment')?.querySelector<HTMLButtonElement>('[data-coach-checkin]'):undefined
  const target=(reviewPractice?dialog.querySelector<HTMLButtonElement>('[data-assignment-practice-completion]'):null)??mark??checkIn??button
  if(!target){focus();return}
  if(reviewPractice&&target.matches('[data-assignment-practice-completion]')){focusSavedPracticeAction(target);return}
  if(mark)rep?.scrollIntoView({block:'start'})
  target.scrollIntoView({block:reviewPractice?'center':'nearest'})
  target.focus({preventScroll:true})
 }
 const focusAssignmentCompletion=()=>{const button=dialog.querySelector<HTMLButtonElement>('[data-assignment-practice-completion]');if(button)focusSavedPracticeAction(button)}
 const weekFocusTarget=(id:string,markKey?:string,repId?:string)=>{
  const week=Array.from(dialog.querySelectorAll<HTMLElement>('[data-week-plan]')).find(section=>section.dataset.weekPlan===id)
  const target=markKey
   ?Array.from(week?.querySelectorAll<HTMLButtonElement>('[data-week-mark]')??[]).find(button=>button.dataset.weekMark===markKey)
   :repId?Array.from(week?.querySelectorAll<HTMLElement>('[data-week-rep]')??[]).find(heading=>heading.dataset.weekRep===repId)
   :week?.querySelector<HTMLElement>('.training-week-rep-next h3')??week?.querySelector<HTMLElement>('h2')
  return target?.getClientRects().length?target:undefined
 }
 const focusSavedWeek=(id:string,markKey?:string,repId?:string)=>{
  const target=weekFocusTarget(id,markKey,repId)
  if(!target){focus();return}
  target.scrollIntoView({block:'nearest'})
  target.focus({preventScroll:true})
 }
 const focusPracticeAction=(planId:string,repId:string)=>{
  const button=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-week-calendar],[data-week-schedule]')).find(button=>
   (button.dataset.weekCalendar??button.dataset.weekSchedule)===repId&&button.closest<HTMLElement>('[data-week-plan]')?.dataset.weekPlan===planId&&button.getClientRects().length>0)
  if(!button){focusSavedWeek(planId,undefined,repId);return}
  button.scrollIntoView({block:'nearest'});button.focus({preventScroll:true})
 }
 const trainingViews=()=>`<div class="match-filters training-views" role="group" aria-label="Training views"><button type="button" class="secondary" data-plan aria-pressed="${phase==='plan'}">Your direction</button><button type="button" class="secondary" data-catalog aria-pressed="${phase==='catalog'||phase==='card'}">Training cards</button><button type="button" class="secondary" data-modules aria-pressed="${phase==='modules'||phase==='module'}">Practice modules</button><button type="button" class="secondary" data-progress aria-pressed="${phase==='progress'}">Your progress</button></div>`
 const trainingAccessHtml=()=>`<p>${html(accessCopy())}</p>${accessError?`<button type="button" class="secondary" data-access ${accessBusy?'disabled':''}>Retry player access</button>`:''}`
 const planScreenHtml=()=>`<header class="training-inbox-header">
  <h1 tabindex="-1">Your training direction</h1><button type="button" class="secondary" data-close aria-label="Close Level Up">Close</button>
 </header>
 <p role="status" data-notice>${html(notice)}</p>
 ${trainingPlanHtml(choices,choiceStored,allowed===true)}
 <details class="training-inbox-fold" data-inbox-fold="direction-tools"><summary>More training tools</summary>
  ${trainingViews()}<button type="button" class="secondary" data-inbox>Weekly plans and coach work</button>
  <div data-direction-access>${trainingAccessHtml()}</div>
 </details>`
 const catalogScreenHtml=()=>`<header class="training-inbox-header">
  <h1 tabindex="-1">Training cards</h1><button type="button" class="secondary" data-close aria-label="Close Level Up">Close</button>
 </header>
 <div class="training-catalog-controls">
  <div><label for="training-drill-search">Find a drill</label>
   <div class="tool-query"><input id="training-drill-search" type="search" maxlength="80" data-search value="${html(query)}" placeholder="Serve, return…" enterkeyhint="done" autocomplete="off">
    <button type="button" class="secondary" data-clear-query aria-label="Clear drill search" hidden>Clear</button>
   </div></div>
  <details class="training-filters" ${filtersExpanded?'open':''}>
  <summary><span>Drill filters</span> <span data-filter-summary></span></summary>
  <div class="training-setup-filter" role="group" aria-label="Practice setup">
   <span>Practice setup</span><div class="training-setup-options">${trainingFormats.map(format=>`<button type="button" class="secondary" data-training-format="${format.id}" aria-pressed="${format.id===catalogFormat}">${format.label}</button>`).join('')}</div>
  </div>
  <button type="button" class="secondary training-tracked-filter" data-catalog-tracked aria-pressed="${catalogTracked}" aria-describedby="training-tracked-help">Round tracking</button>
  <p id="training-tracked-help">Find drills with setup, two versions and countable rounds.</p>
  <div class="training-catalog-filter-row">
   <label>Practice setting<select data-setting><option value="">Any setting</option>${Object.entries(catalogSettings).map(([key,label])=>`<option value="${key}" ${key===setting?'selected':''}>${label}</option>`).join('')}</select></label>
   <label>Time available<select data-catalog-time><option value="Infinity">Any length</option>${[5,8,10,15].map(minutes=>`<option value="${minutes}" ${minutes===maxMinutes?'selected':''}>Up to ${minutes} min</option>`).join('')}</select></label>
  </div>
  </details>
 </div>
 <details class="training-inbox-fold" data-inbox-fold="catalog-tools"><summary>More training tools</summary>
  ${trainingViews()}<button type="button" class="secondary" data-inbox>Weekly plans and coach work</button>
 </details>
 <div class="training-catalog-results-bar"><p role="status" tabindex="-1" data-catalog-count></p>
  <button type="button" class="secondary" data-catalog-detail aria-controls="training-drills" aria-pressed="${catalogDetails}">Details</button>
  <button type="button" class="secondary" data-catalog-clear hidden>Clear filters</button></div>
 <div data-cards id="training-drills" data-compact="${!catalogDetails}"></div>`
 const latestPractice=()=>{
  if(recapId||!historyComplete||historyError||historyBusy||!history)return
  const row=selectDrillHistory(history,historyCardId)[0]
  if(row?.playerUserId===owner&&LEVEL_UP_CARDS.some(card=>card.id===drillHistoryKey(row)))return row
 }
 const featuredPractice=()=>recapId?history?.find(row=>row.id===recapId&&row.playerUserId===owner):reviewLatest?latestPractice():undefined
 const recapToggleHtml=()=>{
  const row=latestPractice()
  if(!row)return ''
  const card=LEVEL_UP_CARDS.find(item=>item.id===drillHistoryKey(row))!
  const score=readDrillEvidence(card,row)
  const date=new Date(row.completedAt).toLocaleDateString('en-US',{month:'short',day:'numeric',...(new Date(row.completedAt).getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})
  return `<button type="button" class="secondary latest-practice-toggle" data-progress-control="latest-recap" aria-expanded="${reviewLatest}">
   <span><small>Latest recap · ${html(date)}</small><strong>${html(card.title)}</strong></span>
   ${score?`<b>${score.clean}/${score.attempts}</b>`:''}
   <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </button>`
 }
 const feedbackForSave=()=>{
  const saved=featuredPractice()
  if(!saved||saved.playerUserId!==owner||!history)return ''
  const card=LEVEL_UP_CARDS.find(item=>item.id===drillHistoryKey(saved))
  if(!card)return ''
  const goals=practiceGoals(owner)
  const choice=goals.get(saved.id)
  const next=practiceRecommendationHtml([saved,...history.filter(row=>row.id!==saved.id)],card,choice,true,firstPartyBuild,historyComplete&&!historyError&&!historyBusy)
  const cue=choice==='met'?'Repeat the target before adding pace. ':choice==='close'?'Keep the same target for one more round. ':choice==='retry'?'Slow down and reset between reps. ':''
  const prefix='Practice target: '
  const goal=(matchPracticeSaved||reviewLatest)&&saved.note.startsWith(prefix)?saved.note.split('\n')[0].slice(prefix.length):''
  return `<section class="practice-recap" aria-label="Practice recap">
   <small class="stat-eyebrow">Practice recap · ${saved.sharedWithCoach?'Shared with coach':'Private'}</small>
   <h2>${html(card.title)}</h2>
   ${goal?`<p class="recap-goal"><strong>Your goal</strong> ${html(goal)}</p>`:''}
   ${goal?goalCheckHtml(choice):''}
   ${historyComplete&&!historyError&&!historyBusy?weeklyMilestoneHtml(owner,history,saved):''}
   ${breakthroughHtml(saved,history,goals)}
   ${next||`<p>Self-rated proof · ${saved.rating}/5</p><p>${cue}${html(card.cue)}</p>
    ${trainingHistoryActionHtml(card,readDrillEvidence(card,saved)?.version)}`}
  </section>`
 }
 const progressScreenHtml=()=>`<header class="training-inbox-header">
  <h1 tabindex="-1" data-progress-control="title">Training progress</h1>
  <button type="button" class="secondary" data-history data-progress-control="refresh" aria-label="Refresh account progress" aria-disabled="${historyBusy}">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10a8.2 8.2 0 1 0 0 5M20 4v6h-6"/></svg>
  </button>
  <button type="button" class="secondary" data-close data-progress-control="close" aria-label="Close Level Up">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
  </button>
 </header>
 <div class="progress-body">
 <p role="status" data-notice>${html(notice)}</p>
 ${recapToggleHtml()}
 ${feedbackForSave()}
 ${scheduledContext&&matchPracticeSaved?scheduledPracticeContextHtml(scheduledContext,fromScheduledCalendar,true,{completed:scheduledCompleted,reviewCompletion:firstPartyBuild&&!!savedScheduledSessionId}):''}
 ${matchPracticeSaved?'<div class="training-scorecard-coach"><p>Use your practice result in a coach check-in when it relates to your assignment.</p><button type="button" class="secondary" data-inbox data-inbox-coach>Open coach assignments</button></div>':''}
 ${historyBusy?`<p role="status">${history?'Refreshing your practice log…':'Loading your practice log…'}</p>`:''}
 ${historyError?`<p role="alert">${history?.length?'Showing your last loaded sessions. Refresh to try again.':'Training history is unavailable. Refresh to try again.'}</p>`:''}
 ${firstPartyBuild&&history&&historyComplete&&!historyBusy&&!historyError&&!historyCardId&&!weekOpen&&!matchPracticeSaved?
  '<details class="player-week" data-player-week><summary>My weekly recap</summary><div data-week-content></div></details>':''}
 ${firstPartyBuild&&history&&!historyError&&!historyCardId&&!weekOpen?goalProgress(monthlyGoal(owner,history)):''}
 ${history&&historyComplete&&!historyError&&!historyCardId&&!matchPracticeSaved&&!weekOpen?practicePulseHtml(history):''}
 ${!weekOpen&&!historyError&&!historyBusy&&!historyCardId&&challenge?challenge.summary:''}
 <button type="button" class="secondary" data-progress-control="suggest" data-suggest-week aria-expanded="${weekOpen}">${weekOpen?'Hide weekly suggestions':'Plan my week'}</button>
 ${weekOpen?weekLoading||coachBusy||historyBusy?'<p role="status">Checking your practice priorities…</p>':`
  ${suggestionNotice||coachError||historyError?`<p role="status">${suggestionNotice} ${coachError?'Coach work unavailable.':''} ${historyError?'Practice results unavailable.':''}</p>`:''}
  ${historyError?'':challenge?.markup??''}
  ${suggestedWeekHtml(historyError?[]:history??[],coachWork??null,weekFocus,new Date(),weekDates,firstPartyBuild&&history&&!historyError?owner:undefined)}
  <p role="status" data-week-date-status>${html(weekDateNotice)}</p>`:''}
 ${history&&(!historyError||history.length||historyCardId)?`${drillHistoryControlsHtml(history,historyCardId)}
  ${historyCardId?`<h2 class="training-history-selection">${html(LEVEL_UP_CARDS.find(card=>card.id===historyCardId)?.title??'Saved drill')}</h2>`:''}
  ${drillComparisonHtml(history,historyCardId)}
  ${historyCardId&&!selectDrillHistory(history,historyCardId).length?'<div class="training-history-empty"><h2>No loaded sessions for this drill</h2><p>Choose another drill or refresh your account progress.</p></div>':trainingHistoryHtml(selectDrillHistory(history,historyCardId),historyComplete,featuredPractice()?.id)}`:''}
 <details class="training-inbox-fold" data-inbox-fold="progress-tools"><summary data-progress-control="tools">More training tools</summary>
  ${trainingAccessHtml()}${trainingViews()}
  <button type="button" class="secondary" data-inbox>Weekly plans and coach work</button>
 </details></div>`
 const modulesScreenHtml=(module:LevelUpModule|null)=>`<header class="training-inbox-header">
  <h1 tabindex="-1">${module?'Practice block':'Practice modules'}</h1><button type="button" class="secondary" data-close aria-label="Close Level Up">Close</button>
 </header>
 ${module?`<button type="button" class="secondary" data-modules-back>Back to practice modules</button>
  <p role="status" data-notice>${html(notice)}</p>${trainingModuleHtml(module,completed)}`:
  `<p class="training-modules-intro">Pick a focused block for your serve, movement, or match readiness.</p>
  <ul class="training-catalog-list" role="list">${LEVEL_UP_MODULES.map(item=>`<li>
   <button type="button" class="secondary training-catalog-card" data-module="${html(item.id)}" aria-labelledby="module-title-${html(item.id)}" aria-describedby="module-summary-${html(item.id)}">
    <span class="training-catalog-card-title" id="module-title-${html(item.id)}"><span class="sr-only">Open module </span>${html(item.title)}</span>
    <span class="training-module-tile-summary" id="module-summary-${html(item.id)}">
     <span class="training-catalog-card-facts"><span class="training-catalog-time">${html(item.durationLabel)}</span></span>
     <span class="training-catalog-goal">${html(item.subtitle)}</span>
    </span><span class="training-catalog-arrow" aria-hidden="true">›</span>
   </button>
  </li>`).join('')}</ul>
  <details class="training-inbox-fold" data-inbox-fold="module-tools"><summary>More training tools</summary>
   ${trainingViews()}<button type="button" class="secondary" data-inbox>Weekly plans and coach work</button>
  </details>`}`
 let matchChoice:string|undefined
 let formSummary='',formLoading=false
 const compareForm=async()=>{
  const date=scorecardStart?.matchDate,rows=scorecardStart?.results
  if(!date||!rows||!pick||formSummary||formLoading||!active())return
  formLoading=true
  const update=(text:string)=>{
   if(!active()||phase!=='match-focus')return
   const slot=dialog.querySelector('[data-form-summary]')
   if(slot)slot.innerHTML=text
  }
  update('Checking your practice log…')
  try{
   const sessions=historyComplete&&history&&!historyError?history:await loadTrainingHistory(client,owner,active)
   if(!active())return
   const earliest=shiftCalendarDay(date,-30)
   const day=sessions.filter(s=>s.cardId===pick?.cardId).map(s=>localCalendarDate(new Date(s.completedAt)))
    .find(d=>d>=earliest&&d<date)
   if(!day){
    formSummary='No saved session for this drill in the 30 days before this match. Save a session to compare your next results.'
   }else{
    const start=shiftCalendarDay(day,-30)
    const record=(label:string,games:MatchFormRow[])=>{
     const wins=games.filter(row=>row.outcome==='Won').length
     return `<span>${label}<b>${games.length?wins+'W · '+(games.length-wins)+'L':'No matches'}</b></span>`
    }
    formSummary=`<b>${scorecardStart.doubles?'Doubles':'Singles'} · Practiced ${html(matchDate(day))}</b>
     <div class="match-form-record">${record('30 days before',rows.filter(r=>r.match_date>=start&&r.match_date<day))}
     ${record('Since practice',rows.filter(r=>r.match_date>day&&r.match_date<=date))}</div>
     Loaded results through ${html(matchDate(date))}. Practice day excluded.`
   }
   update(formSummary)
  }catch{update('Practice log unavailable. Close and reopen Match form to retry.')}
  finally{formLoading=false}
 }
 const bindMatchChoices=()=>{
  const form=dialog.querySelector<HTMLDetailsElement>('[data-match-form]')
  if(form)form.ontoggle=()=>{if(form.open)void compareForm()}
  dialog.querySelectorAll<HTMLButtonElement>('[data-match-focus]').forEach(button=>{
   button.onclick=()=>{
    const choice=button.dataset.matchFocus==='recommended'?pick:matchFocusChoices.find(item=>item.card.id===button.dataset.matchFocus)
    if(!active()||!choice)return
    selected=choice.card;matchChoice=button.dataset.matchFocus
    if(matchPractice?.cardId!==choice.cardId)matchPractice={cardId:choice.cardId,target:choice.target}
    phase='card';notice='';render();focus()
   }
  })
 }
 const readAssessment=async(report=false)=>{
  let answers
  if(firstPartyBuild){
   try{answers=(await loadTiqAccount(client,owner,active)).head?.answers}
   catch{if(report)suggestionNotice='Account TiQ unavailable.'}
  }
  if(!active())return
  if(!answers){
   try{answers=(await starterStorage(owner).read()).history?.current.answers}
   catch{if(report)suggestionNotice='TiQ unavailable.'}
   if(answers&&report)suggestionNotice='Using your device TiQ.'
  }
  return answers
 }
 let pick:(ScorecardPractice & {card:LevelUpCard;skill:string;cue?:string})|undefined
 const savedFocus=matchFocusChoices.find(choice=>choice.cardId===scorecardStart?.takeaway)
 if(savedFocus)pick={...savedFocus,skill:savedFocus.title}
 const pickHtml=()=>pick?`<section class="match-pick" aria-label="Recommended practice">
  <strong>${savedFocus?'Your takeaway':'TiQ focus'} · ${html(pick.skill)}</strong>
  <h2>${html(pick.card.title)} · ${pick.card.durationMinutes} min</h2>
  <p>${html(pick.target)}</p>
  ${pick.cue?`<p class="match-pick-cue"><b>Coach’s cue</b> ${html(pick.cue)}</p>`:''}
  <button type="button" class="primary" data-match-focus="recommended">Open drill</button>
  ${scorecardStart?.results?.length?`<details data-match-form><summary>Match form</summary>
   <div data-form-summary role="status">${formSummary||'Checking your practice log…'}</div></details>`:''}
 </section>`:''
 const loadMatchPick=async()=>{
  if(!scorecardStart)return
  const [answers,work]=await Promise.all([
   readAssessment(),
   loadTrainingCoachWork(client,owner,active).catch(()=>null)
  ])
  if(!answers||!active())return
  const other=scorecardStart.doubles?'singles-':'doubles-'
  const questions=starterQuestionGroups.flatMap(group=>[...group.questions])
   .filter(q=>!q.id.startsWith(other)&&answers[q.id]!==undefined)
  const lowest=Math.min(...questions.map(q=>answers[q.id]??4))
  const tied=questions.filter(q=>answers[q.id]===lowest)
  const feedback=work&&trainingCoachFeedback({...work,assignments:work.assignments.filter(a=>
   work.links.some(link=>link.id===a.studentLinkId&&link.status==='active')&&
   tied.some(q=>q.drill.id===a.assignment.cardId))})
  const question=tied.find(q=>q.drill.id===feedback?.assignment.assignment.cardId)??tied[0]
  if(!question)return
  const cardId=question.drill.id
  const card=LEVEL_UP_CARDS.find(item=>item.id===cardId)
  const target=scorecardFocusOptions.find(item=>item.cardId===cardId)?.target??tiqSkills.find(item=>item.drill.id===cardId)?.target
  if(!card||!target)return
  pick={cardId,card,target,skill:question.skill,cue:feedback?.review.nextFocus}
  if(phase==='match-focus'&&dialog.querySelector('h1')===document.activeElement){
   const slot=dialog.querySelector('[data-match-pick]')
   if(slot)slot.innerHTML=pickHtml()
   dialog.querySelector<HTMLButtonElement>(`[data-match-focus="${cardId}"]`)?.closest('li')?.remove()
   bindMatchChoices()
  }
 }
 const matchFocusHtml=()=>`<header class="training-inbox-header">
  <h1 tabindex="-1">Next practice</h1><button type="button" class="secondary" data-close aria-label="Back to scorecard">Back</button>
 </header>
 <p class="training-scorecard-source">${html(scorecardLabel)}</p>
 <p>${savedFocus?'Start with your saved focus or choose another drill.':scorecardStart?.outcome==='won'?'What worked in the win? Pick a skill to repeat.':scorecardStart?.outcome==='lost'?'Which shot would you like back?':'Choose one focus for your next session.'}</p>
 <div data-match-pick aria-live="polite">${pickHtml()}</div>
 <ul class="training-catalog-list" role="list">${matchFocusChoices.filter(item=>item.cardId!==pick?.cardId).map(({title,card})=>`<li>
  <button type="button" class="secondary training-catalog-card" data-match-focus="${html(card.id)}" aria-labelledby="match-focus-${html(card.id)}" aria-describedby="match-focus-drill-${html(card.id)}">
   <span class="training-catalog-card-title" id="match-focus-${html(card.id)}">${html(title)}</span>
   <span class="training-catalog-goal" id="match-focus-drill-${html(card.id)}"><span>${html(card.title)}</span> <span class="training-scorecard-duration">${card.durationMinutes}&nbsp;min</span></span>
   <span class="training-catalog-arrow" aria-hidden="true">›</span>
  </button>
 </li>`).join('')}</ul>`
 const targetNote=()=>matchPractice?`Practice target: ${matchPractice.target.trim()}`:''
 const canWarmUp=(card:LevelUpCard)=>Boolean(launch?.starterWarmup&&launch.cardId===card.id&&!cardFromInbox&&!cardFromPlan&&!cardFromProgress&&!practiceModule)
 const assessmentPractice=(card:LevelUpCard)=>launch?.returnTo?.context==='assessment'&&launch.cardId===card.id&&tiqSkills.some(skill=>skill.drill.id===card.id)
  ?{cardId:card.id,target:launch.returnTo.target}:null
 const assignedPractice=(card:LevelUpCard)=>cardFromInbox&&assignmentCalendarDraft?.cardId===card.id?assignmentCalendarDraft:null
 const assignedSchedule=()=>selected&&assignedPractice(selected)&&assignmentCalendarKey?assignmentCalendarLinks.get(assignmentCalendarKey):undefined
 const nextCoachPractice=()=>{
  const saved=savedAssignmentPractice,next=saved?.nextPractice
  if(!saved||!next||assignmentCalendarLinks.get(saved.sourceKey)?.id!==next.id)return null
  const launch=trainingInboxLaunches([],coachWork??null,requestedFeedbackId).find(row=>row.practiceSourceKey===saved.sourceKey&&row.cardId===next.practiceFocus.cardId)
  return launch?{receipt:next,key:launch.key}:null
 }
 const skillCue=(card:LevelUpCard)=>cardFromProgress&&repeatSetup?.id===card.id&&
  repeatSetup.version===currentDrillPractice()?.version?repeatSetup.cue:
  launch?.practiceCue&&launch.cardId===card.id&&!cardFromProgress&&!cardFromPlan&&!cardFromInbox&&
  currentDrillPractice()?.version===(launch.pressure?'pressure':'control')?launch.practiceCue:undefined
 const drillScreenHtml=(card:LevelUpCard)=>{
  const warmup=canWarmUp(card)
  const assigned=assignedPractice(card)
  const schedule=assignedSchedule()
  const canReviewSavedPractice=firstPartyBuild&&savedAssignmentPractice?.sourceKey===assignmentCalendarKey&&Boolean(schedule&&sameAssignmentPractice(savedAssignmentPractice.receipt,schedule))
  const hasSavedPractice=Boolean(assigned&&assignmentCalendarKey&&assignmentCalendarLinks.has(assignmentCalendarKey))
  const canSchedule=Boolean(scorecardStart&&matchPractice||assessmentPractice(card)||assigned)
  const feedback=`<p role="status" data-notice>${html(notice)}</p>`
  const footerNote=warmup
   ?`<p id="training-warmup-help">Use the timer for this visit.${allowed===true?'':` Save practice to your history with ${MEMBERSHIP_TIERS.player_plus.name}.`}</p>${accessError?trainingAccessHtml():''}`
   :allowed===true?'':trainingAccessHtml()
  const back=matchPractice?(scorecardStart?['match-focus-back','Change focus']:null):cardFromInbox?['inbox','Back to training inbox']:cardFromPlan?['plan-back','Back to your direction']:cardFromProgress?['progress-back','Back to training progress']:practiceModule?['module-back','Back to practice module']:['catalog-back','Back to training cards']
  return `<header class="training-drill-header"><h1 tabindex="-1">Practice drill</h1><button type="button" class="secondary" data-close aria-label="Close Level Up">Close</button></header>
   <div class="training-drill-body" data-training-drill-body>
    ${scheduledContext&&matchPractice?.cardId===scheduledFocus?.cardId?scheduledPracticeContextHtml(scheduledContext,fromScheduledCalendar,false):''}
    ${back?`<button type="button" class="secondary" data-${back[0]}>${back[1]}</button>`:''}
    ${cardFromInbox?trainingAssignmentRepHtml(assignmentPracticeRep)+trainingPackRepHtml(packPracticeRep)+trainingWeekRepHtml(weekPracticeRep):''}
    ${assignmentPracticeReceiptHtml(schedule,{directions:true,reviewCompletion:canReviewSavedPractice,completed:savedAssignmentPractice?.completed})}
    ${medalTargetHtml(card)}
    ${trainingDrillOverviewHtml(card,skillCue(card))}
    ${cardFromInbox?trainingCoachCueHtml(coachPracticeCue):''}
    ${drillSetupHtml(card,currentDrillPractice(),card.playbook?.versions[0].rounds!==1)}
    ${matchPractice?`<div class="training-scorecard-target"><label>Practice target<textarea rows="3" data-match-target maxlength="${matchTargetLimit}" aria-describedby="training-match-target-help">${html(matchPractice.target)}</textarea></label><p id="training-match-target-help">Set a number you can track. It saves with your completed session.</p></div>`:''}
    ${trainingSafetyHtml(card)}
    ${trainingRoutineHtml(card,currentDrillPractice())}
    ${drillCoachingHtml(card,currentDrillPractice())}
    <details class="training-inbox-fold" data-drill-fold="notes"><summary>Coaching notes &amp; proof</summary>${trainingDrillNotesHtml(card)}</details>
    ${canSchedule?'':feedback}
    ${matchPractice?'':`<details class="training-inbox-fold" data-drill-fold="tools"><summary>More training tools</summary>
     ${trainingViews()}
     ${hasSavedPractice?`<button type="button" class="secondary" data-schedule-another-practice aria-haspopup="dialog"${checkingPracticeCalendar?' disabled':''}>Schedule another practice</button>`:''}
     ${cardFromInbox?'':'<button type="button" class="secondary" data-inbox>Weekly plans and coach work</button>'}
    </details>`}
   </div>
   <footer class="training-drill-footer"${canSchedule?' data-practice-actions':''}>
    ${canSchedule?feedback:''}
    ${footerNote}
    ${allowed===true||!warmup?`<button type="button" data-start ${allowed!==true?'disabled':''}>Start training</button>`:''}
    ${canSchedule?`<button type="button" class="secondary" data-schedule-match-practice aria-haspopup="dialog"${checkingPracticeCalendar?' disabled':''}>${hasSavedPractice?'Edit practice date':'Schedule practice'}</button>`:''}
    ${warmup?`<button type="button" ${allowed===true?'class="secondary" ':''}data-start-warmup aria-describedby="training-warmup-help">Start warm-up</button>`:''}
   </footer>`
 }
 const timerHint=()=>pausedInBackground?'Paused while the app was in the background.':onCourt?'Pauses in background · 2-hour limit.':'The timer pauses in the background. Up to two hours per session.'
 const timerAction=()=>clock.running()?'Pause timer':'Resume timer'
 const timerButtonText=()=>onCourt?(clock.running()?'Pause':'Resume'):timerAction()
 const paintSessionClock=()=>{
  const elapsed=dialog.querySelector<HTMLElement>('[data-clock]')
  if(!elapsed)return
  const time=trainingClockText(clock.seconds())
  if(elapsed.textContent!==time)elapsed.textContent=time
 }
 const paintTimerControls=()=>{
  paintSessionClock()
  paintRestCountdown(dialog,rest.snapshot(),Boolean(payload)||saving||checking,currentRoundShortcut())
  const state=dialog.querySelector<HTMLElement>('[data-clock-state]')
  if(state){
   state.textContent=clock.running()?'Running':'Paused'
   state.toggleAttribute('data-clock-running',clock.running())
  }
  const control=dialog.querySelector<HTMLButtonElement>('[data-timer]')
  if(control){control.textContent=timerButtonText();control.setAttribute('aria-label',timerAction())}
  const hint=dialog.querySelector<HTMLElement>('[data-timer-hint]')
  if(hint)hint.textContent=timerHint()
 }
 const sessionTimerHtml=(card:LevelUpCard,locked:boolean,warmup=false)=>`
  <section class="training-session-clock" aria-label="Training timer">
   <div class="training-session-clock-head">
    <small class="stat-eyebrow">Elapsed time</small>
    <span data-clock-state aria-live="polite" ${clock.running()?'data-clock-running':''}>${clock.running()?'Running':'Paused'}</span>
   </div>
   <h2>${html(card.title)}</h2>
   <p role="timer" data-clock>${trainingClockText(clock.seconds())}</p>
   <div class="training-clock-controls">
    <button type="button" class="secondary" data-timer data-session-control="timer" aria-label="${timerAction()}" ${locked?'disabled':''}>${timerButtonText()}</button>
    ${!warmup&&drillGuidePage(card,currentDrillPractice(),courtPosition)?`<button type="button" class="secondary" data-court-toggle data-session-control="view" ${locked?'disabled':''}>${onCourt?'Full log':'On-court view'}</button>`:''}
   </div>
   <p data-timer-hint>${timerHint()}</p>
   ${warmup?'<button type="button" data-finish-warmup>Finish warm-up</button>':''}
  </section>`
 const warmupScreenHtml=(card:LevelUpCard)=>`
  <header class="training-inbox-header">
   <h1 tabindex="-1">Warm-up</h1><button type="button" class="secondary" data-close aria-label="Close Level Up">Close</button>
  </header>
  ${sessionTimerHtml(card,false,true)}
  ${trainingCueHtml(card)}
  ${trainingSafetyHtml(card)}
  ${drillSetupHtml(card,currentDrillPractice())}
  ${trainingRoutineHtml(card,currentDrillPractice())}`
 const sessionScreenHtml=(card:LevelUpCard,locked:boolean)=>`
  <header class="training-inbox-header">
   <h1 tabindex="-1">${onCourt?'On-court practice':'Training session'}</h1>
   <button type="button" class="secondary" data-close aria-label="Close Level Up" ${saving||checking?'disabled':''}>Close</button>
  </header>
  ${sessionTimerHtml(card,locked)}
  ${cardFromInbox&&!onCourt?trainingAssignmentRepHtml(assignmentPracticeRep)+trainingPackRepHtml(packPracticeRep)+trainingWeekRepHtml(weekPracticeRep):''}
  ${!onCourt?assignmentPracticeReceiptHtml(assignedSchedule()):''}
  ${onCourt?'':drillDoseSummaryHtml(card,currentDrillPractice(),'session')}
  ${onCourt?`<div class="training-court-tools" role="group" aria-label="On-court tools">
   <button type="button" class="secondary" data-court-pane="instructions" data-session-control="court-instructions" aria-controls="training-court-instructions" aria-pressed="${courtPane==='instructions'}">Steps</button>
   <button type="button" class="secondary" data-court-pane="rounds" data-session-control="court-rounds" aria-controls="training-court-rounds" aria-pressed="${courtPane==='rounds'}">Rounds</button>
   ${restTabHtml(rest.snapshot(),courtPane==='rest')}
  </div><div class="training-court-body" data-court-body>${cardFromInbox?trainingAssignmentRepHtml(assignmentPracticeRep,{onCourt:true})+trainingPackRepHtml(packPracticeRep,{onCourt:true})+trainingWeekRepHtml(weekPracticeRep,{onCourt:true})+trainingCoachCueHtml(coachPracticeCue,{onCourt:true}):''}${assignmentPracticeReceiptHtml(assignedSchedule(),{onCourt:true})}<div id="training-court-instructions" data-court-instructions ${courtPane==='instructions'?'':'hidden'}>${drillCourtGuideHtml(card,currentDrillPractice(),courtPosition,!skillCue(card))}`:''}
  ${onCourt&&!skillCue(card)?'':trainingCueHtml(card,skillCue(card))}
  ${onCourt?'':drillCoachingHtml(card,currentDrillPractice(),true,coachingOpen)}
  ${cardFromInbox&&!onCourt?trainingCoachCueHtml(coachPracticeCue):''}
  ${trainingSafetyHtml(card)}
  ${matchPractice?`<p class="training-session-track"><strong>Practice target</strong> ${html(matchPractice.target)}</p>`:''}
  ${onCourt?'':`<p class="training-session-track"><strong>Track</strong> ${html(card.proof)}</p>`}
  <details class="training-inbox-fold" data-instructions ${instructionsOpen?'open':''}>
   <summary data-session-control="instructions">Review training instructions</summary>
   ${trainingCardHtml(card,currentDrillPractice())}
  </details>
  ${onCourt?'</div>':''}
  <section class="training-session-log" ${onCourt&&courtPane!=='rounds'?'hidden':''}>
   ${onCourt?'':`<h2>Log your session</h2><p>${matchPractice?'Save your target and result to your private training history.':sessionOrigin?`Private practice from ${html(sessionOrigin)}.`:'Save your proof to your private training history.'}</p>${sessionDirection?`<p>Training direction · ${html(trainingIdentity(sessionDirection)?.title||'')}</p>`:''}`}
   <form data-proof>
    <div id="training-court-rounds" data-session-rounds ${onCourt&&courtPane!=='rounds'?'hidden':''}>${onCourt&&courtPane==='rounds'&&!locked?targetTrackerHtml(card.id):''}${medalTargetHtml(card)}${drillResultsHtml(card,currentDrillPractice(),locked,onCourt?rest.snapshot():null)}</div>
    <div data-session-details ${onCourt?'hidden':''}>
    <label>Self-rated proof (0–5)<select name="rating" ${onCourt?'':'required'} ${locked?'disabled':''}>
     <option value="">Choose a proof rating</option>
     ${[0,1,2,3,4,5].map(value=>`<option value="${value}" ${String(value)===rating?'selected':''}>${value} / 5</option>`).join('')}
    </select></label>
    <label>Training context<select name="context" ${cardTrainingContextHint(card,undefined,true)?'aria-describedby="training-context-help"':''} ${locked?'disabled':''}>
     ${trainingContexts(card).map(value=>`<option value="${value}" ${value===context?'selected':''}>${html(trainingContextLabel(value))}</option>`).join('')}
    </select></label>
    ${cardTrainingContextHint(card,undefined,true)?`<p id="training-context-help">${html(cardTrainingContextHint(card,undefined,true))}</p>`:''}
    <label>How did you feel?<select name="feeling" ${locked?'disabled':''}>
     ${['ready','tight','tired','nervous'].map(value=>`<option value="${value}" ${value===feeling?'selected':''}>${value}</option>`).join('')}
    </select></label>
    <label>${matchPractice?'How did you do against your target?':'Your training note'}<textarea name="note" maxlength="${trainingNoteLimit-(matchPractice?targetNote().length+2:0)}" rows="3" ${locked?'disabled':''}></textarea></label>
    <p role="status" tabindex="-1" data-notice>${html(notice)}</p>
    ${payload?`<button type="button" data-check ${saving||checking?'disabled':''}>Check whether this session saved</button>`:''}
    <button type="submit" ${payload?'class="secondary"':''} ${saving||checking?'disabled':''}>${saving?'Saving…':payload?'Retry same session':'Save completed session'}</button>
    </div>
   </form>
  </section>
  ${onCourt?`<div id="training-court-rest" data-session-rest ${courtPane==='rest'?'':'hidden'}>${restCountdownHtml(rest.snapshot(),locked,currentRoundShortcut(),currentRestGuidance())}</div>${drillCoachingHtml(card,currentDrillPractice(),true,coachingOpen)}</div><footer class="training-court-footer"><button type="button" data-court-finish data-session-control="court-finish">Finish &amp; log</button></footer>`:''}`
 const inboxHtml=()=>`
  <header class="training-inbox-header"><h1 tabindex="-1">Training inbox</h1><button type="button" class="secondary" data-close aria-label="Close Level Up">Close</button></header>
  <div class="match-filters training-inbox-tabs" role="group" aria-label="Training inbox sections">
   <button type="button" class="secondary" data-inbox-section="coach" aria-controls="training-inbox-coach" aria-pressed="${inboxSection==='coach'}">Coach assignments</button>
   <button type="button" class="secondary" data-inbox-section="weeks" aria-controls="training-inbox-weeks" aria-pressed="${inboxSection==='weeks'}">Saved weeks</button>
  </div>
  <p role="status" data-notice>${html(notice)}</p>
  <div role="region" aria-label="Coach assignments" tabindex="-1" id="training-inbox-coach" data-inbox-region="coach" ${inboxSection==='coach'?'':'hidden'}>
   ${firstPartyBuild&&savedAssignmentPractice?assignmentPracticeCompletionHtml(savedAssignmentPractice.receipt,savedAssignmentPractice.completed,savedAssignmentPractice.sessionSummary,nextCoachPractice()?.receipt):''}
   ${feedbackHistoryReturn?'<button type="button" class="secondary" data-feedback-history-back>Back to completed work</button>':''}
   ${coachBusy?'<p role="status">Loading coach assignments…</p>':coachError?'<p role="alert">Coach assignments couldn’t load. Try refreshing.</p>':coachWork?trainingCoachWorkHtml(coachWork,new Date(),requestedAssignmentId,requestedFeedbackId):''}
   <button type="button" class="secondary" data-coach-refresh ${coachBusy?'disabled':''}>Refresh coach work</button>
   <button type="button" class="secondary" data-training-web="coach">Coach check-ins on website</button>
  </div>
  <div role="region" aria-label="Saved weekly plans" tabindex="-1" id="training-inbox-weeks" data-inbox-region="weeks" ${inboxSection==='weeks'?'':'hidden'}>
   ${plansBusy?'<p role="status">Loading saved weekly plans…</p>':plansError?'<p role="alert">Saved weeks couldn’t load. Try refreshing.</p>':plans?trainingPlansHtml(plans,allowed===true||Boolean(coachWork?.links.some(l=>l.status!=='paused')),requestedPlanId,savedWeekPractice,{links:readScheduledPracticeLinks(owner),alreadyInCalendar:Boolean(weeksStart?.fromCalendar)}):''}
   <button type="button" class="secondary" data-plan-refresh ${plansBusy?'disabled':''}>Refresh saved weeks</button>
   <button type="button" class="secondary" data-training-web="weekly">Manage saved weeks on website</button>
  </div>
  <details class="training-inbox-fold" data-inbox-fold="tools"><summary>Training tools</summary>${trainingAccessHtml()}${trainingViews()}</details>`
 const refreshDates=async()=>{
  weekDates=undefined;weekDateNotice=''
  if(!firstPartyBuild)return
  try{weekDates=await loadWeekDates(client,owner,active)}
  catch{weekDateNotice='Calendar unavailable. Reopen weekly suggestions to retry.'}
 }
 const toggleSuggestions=async()=>{
  if(!active()||phase!=='progress')return
  weekOpen=!weekOpen
  if(!weekOpen||weekLoading){render();return}
  weekLoading=true;weekFocus=null;suggestionNotice='';render()
  const assessment=async()=>{
   const answers=await readAssessment(true)
   if(active()&&answers)weekFocus=starterResult(answers).focus
  }
  await Promise.all([assessment(),refreshDates(),readCoach(),historyError||!history?readHistory():Promise.resolve()])
  if(!active())return
  if(history&&!historyError)challenge=weeklyChallenge(owner,history,(weekFocus as Focus|null)?.drill.id??'',new Date(),challenge?.challenge)
  weekLoading=false
  if(phase==='progress')render()
 }
 const render=()=>{if(!active())return
  // Native toggle events can arrive after a close or panel change removes the details.
  // Capture on-court choices and feedback context before replacing the view.
  dialog.querySelectorAll<HTMLDetailsElement>('[data-court-body] details[data-inbox-fold],.training-feedback-check-in[data-inbox-fold]').forEach(fold=>{
   const key=fold.dataset.inboxFold!
   if(fold.open)openInboxFolds.add(key);else openInboxFolds.delete(key)
  })
  if(!(scheduledContext&&['card','progress'].includes(phase)||assignedSchedule()&&phase==='card')||saving||checking){practiceDirections?.dispose();practiceDirections=null}
  const previousCoaching=dialog.querySelector<HTMLDetailsElement>('[data-session-coaching]')
  if(previousCoaching)coachingOpen=previousCoaching.open
  dialog.classList.toggle('training-inbox-screen',phase==='inbox'&&!weekPending)
  dialog.classList.toggle('training-week-change-screen',Boolean(weekPending))
  dialog.classList.toggle('training-drill-screen',phase==='card'&&Boolean(selected))
  dialog.classList.toggle('training-session-screen',(phase==='session'||phase==='warmup')&&!confirming&&Boolean(selected))
  dialog.classList.toggle('training-court-screen',phase==='session'&&onCourt&&!confirming&&Boolean(selected))
  dialog.classList.toggle('training-progress-screen',phase==='progress')
  dialog.classList.toggle('training-catalog-screen',phase==='catalog')
  dialog.classList.toggle('training-scorecard-screen',phase==='match-focus')
  dialog.classList.toggle('training-modules-screen',phase==='modules'||phase==='module')
  dialog.classList.toggle('training-direction-screen',phase==='plan'&&!weekPending)
  dialog.classList.toggle('training-assessment-context',launch?.returnTo?.context==='assessment')
  if(weekPending){renderWeekChange();return}
  if(confirming){dialog.innerHTML=`<h1 tabindex="-1">Leave this session?</h1><p>${payload?'The save may already be recorded. Check account progress before starting it again.':'Your timer and unsaved training notes will be discarded.'}</p><button type="button" class="secondary" data-keep>Keep training</button><button type="button" data-discard>Discard and close</button>`;dialog.querySelector<HTMLButtonElement>('[data-keep]')!.onclick=()=>{confirming=false;render();restoreSession()};dialog.querySelector<HTMLButtonElement>('[data-discard]')!.onclick=returnToLaunch;return}
  const frozen=Boolean(payload),locked=frozen||saving||checking
  const focusedInboxSection=dialog.querySelector<HTMLElement>('[data-inbox-section]:focus')?.dataset.inboxSection
  const focusedInboxCard=dialog.querySelector<HTMLElement>('[data-inbox-card]:focus')?.dataset.inboxCard
  const focusedFeedback=Boolean(dialog.querySelector('[data-coach-feedback-focus]:focus'))
  const focusedWeekControl=dialog.querySelector<HTMLElement>('[data-week-plan] :is(h2,[data-week-rep],[data-week-mark]):focus')
  const focusedWeekId=focusedWeekControl?.closest<HTMLElement>('[data-week-plan]')?.dataset.weekPlan
  const focusedProgressControl=dialog.querySelector<HTMLElement>('[data-progress-control]:focus')?.dataset.progressControl
  const focusedTarget=dialog.querySelector<HTMLTextAreaElement>('[data-match-target]:focus')
  const focusedDrillVersion=Boolean(dialog.querySelector('[data-drill-version]:focus'))
  const focusedWarmup=Boolean(dialog.querySelector('[data-start-warmup]:focus'))
  const focusedSessionControl=phase==='session'?dialog.querySelector<HTMLElement>('[data-session-control]:focus')?.dataset.sessionControl:undefined
  const previousDrill=dialog.querySelector<HTMLElement>('[data-training-drill-body]')
  const drillScroll=previousDrill?.scrollTop??0
  const openDrillFolds=Array.from(previousDrill?.querySelectorAll<HTMLDetailsElement>('[data-drill-fold][open]')??[],fold=>fold.dataset.drillFold)
  // Access checks may repaint progress after the weekly data arrives.
  const progressScroll=dialog.querySelector('.progress-body')?.scrollTop??0
  const keepWeek=phase==='progress'&&dialog.querySelector<HTMLDetailsElement>('[data-player-week][open]')
  dialog.innerHTML=phase==='match-focus'?matchFocusHtml():phase==='inbox'?inboxHtml():phase==='progress'?progressScreenHtml():phase==='catalog'?catalogScreenHtml():phase==='modules'||phase==='module'?modulesScreenHtml(phase==='module'?practiceModule:null):phase==='card'&&selected?drillScreenHtml(selected):phase==='session'&&selected?sessionScreenHtml(selected,locked):phase==='warmup'&&selected?warmupScreenHtml(selected):planScreenHtml()
  if(phase==='inbox'&&inboxSection==='coach'&&requestedFeedbackId&&coachWork&&!coachBusy&&firstPartyBuild){
   const badge=dialog.querySelector('.training-coach-feedback .coach-medal')
   const feedback=trainingCoachFeedback(coachWork,requestedFeedbackId)
   const medal=feedback?.review.medal
   if(badge&&feedback&&medal){
    const id=feedback.assignment.id
    if(medalReceipts(owner).mark(id,medal)){
     const verify=async()=>{
      const fresh=await loadTrainingCoachWork(client,owner,active)
      return active()&&trainingCoachFeedback(fresh,id)?.review.medal===medal
     }
     coachWin={id,medal,panel:practiceCelebration([{id:medal,tier:'Coach',name:coachMedals[medal]}],client,owner,active,{verify})}
    }
    if(coachWin?.id===id&&coachWin.medal===medal)badge.replaceWith(coachWin.panel)
   }
  }
  const recap=dialog.querySelector('.practice-recap')
  const highlight=recap?.querySelector('.recap-highlight')
  if(highlight)recap?.querySelector('h2')?.after(highlight)
  if(win && ['progress','inbox','module','plan'].includes(phase)){
   if(recap&&recapId){
    recap.after(win)
    const jump=document.createElement('button')
    jump.type='button';jump.className='secondary recap-awards'
    jump.textContent='View '+(win.querySelector('h2')?.textContent||'achievement')
    jump.onclick=()=>{
     const status=win?.querySelector<HTMLElement>('[role="status"]')
     if(!active()||!jump.isConnected||!status?.isConnected)return
     status.scrollIntoView({block:'center'});status.focus({preventScroll:true})
    }
    const anchor=highlight??recap.querySelector('h2')
    anchor?.after(jump)
   }else dialog.querySelector('[data-notice]')?.after(win)
  }
  const drillBody=dialog.querySelector<HTMLElement>('[data-training-drill-body]')
  if(drillBody)bindDrillDemo(drillBody)
  if(drillBody&&previousDrill){
   drillBody.querySelectorAll<HTMLDetailsElement>('[data-drill-fold]').forEach(fold=>{fold.open=openDrillFolds.includes(fold.dataset.drillFold)})
   drillBody.scrollTop=drillScroll
  }
  const close=dialog.querySelector<HTMLButtonElement>('[data-close]')!
  close.onclick=requestClose
  const assignmentDirections=dialog.querySelector<HTMLButtonElement>('[data-assignment-practice-directions]')
  if(assignmentDirections)assignmentDirections.onclick=()=>{
   const receipt=assignedSchedule(),court=receipt&&practiceCourtFromLocation(receipt.location)?.club
   if(!active()||phase!=='card'||!receipt||!court||!assignmentDirections.isConnected||!dialog.contains(assignmentDirections)||practiceCalendar?.isOpen()||practiceDirections?.isOpen()||practiceCompletion?.isOpen())return
   practiceDirections=openCourtDirections(court,()=>dialog.querySelector('[data-assignment-practice-directions]'),()=>active()&&phase==='card'&&assignedSchedule()===receipt)
  }
  const scheduledDate=dialog.querySelector<HTMLButtonElement>('[data-scheduled-practice-date]')
  if(scheduledDate&&scheduledStart?.fromPartner)scheduledDate.textContent='Back to chat'
  if(scheduledDate)scheduledDate.onclick=()=>{
   if(!active()||!scheduledDate.isConnected||!dialog.contains(scheduledDate)||!scheduledContext||!['card','progress'].includes(phase)||saving||checking||practiceCalendar?.isOpen()||practiceDirections?.isOpen()||practiceCompletion?.isOpen())return
   if(fromScheduledCalendar||scheduledStart?.fromPartner){requestClose();return}
   const openDate=editScheduledDate
   if(!openDate)return
   dispose()
   if(current())openDate()
  }
  const directions=dialog.querySelector<HTMLButtonElement>('[data-scheduled-practice-directions]')
  if(directions)directions.onclick=()=>{
   if(!active()||!directions.isConnected||!dialog.contains(directions)||!scheduledContext||!['card','progress'].includes(phase)||saving||checking||practiceCalendar?.isOpen()||practiceDirections?.isOpen()||practiceCompletion?.isOpen())return
   const scheduled=scheduledContext,court=practiceCourtFromLocation(scheduled.location)?.club
   if(court)practiceDirections=openCourtDirections(court,()=>dialog.querySelector<HTMLElement>('[data-scheduled-practice-directions]'),()=>active()&&scheduledContext===scheduled&&['card','progress'].includes(phase))
  }
  const completion=dialog.querySelector<HTMLButtonElement>('[data-scheduled-practice-completion]')
  if(completion)completion.onclick=()=>{
   if(!active()||phase!=='progress'||!completion.isConnected||!dialog.contains(completion)||!scheduledContext||!savedScheduledSessionId||saving||checking||practiceCompletion?.isOpen()||practiceCalendar?.isOpen()||practiceDirections?.isOpen())return
   practiceCompletion=openPracticeCompletion(client,owner,active,scheduledContext.eventId,()=>dialog.querySelector('[data-scheduled-practice-completion]'),(_changed,completed,coachWorkStale)=>{practiceCompletion=null;if(active()){if(coachWorkStale){coachVersion++;coachBusy=false;coachWork=undefined}scheduledCompleted=completed;render();dialog.querySelector<HTMLElement>('[data-scheduled-practice-completion]')?.focus({preventScroll:true})}},savedScheduledSessionId,scheduledStart?.fromPartner)
  }
  const assignmentCompletion=dialog.querySelector<HTMLButtonElement>('[data-assignment-practice-completion]')
  if(assignmentCompletion)assignmentCompletion.onclick=()=>{
   const saved=savedAssignmentPractice
   if(!active()||!firstPartyBuild||!saved||!assignmentCompletion.isConnected||!dialog.contains(assignmentCompletion)||!['card','inbox'].includes(phase)||phase==='inbox'&&inboxSection!=='coach'||phase==='card'&&assignmentCalendarKey!==saved.sourceKey||saving||checking||checkingPracticeCalendar||practiceCompletion?.isOpen()||practiceCalendar?.isOpen()||practiceDirections?.isOpen()||coachEditor?.isOpen())return
   practiceCompletion=openPracticeCompletion(client,owner,active,saved.receipt.id,()=>dialog.querySelector('[data-assignment-practice-completion]'),(_changed,completed,coachWorkStale,nextItem)=>{
    practiceCompletion=null;if(!active())return
    if(coachWorkStale){coachVersion++;coachBusy=false;coachWork=undefined;notice=''}
    let next:AssignmentPracticeReceipt|null=null
    if(savedAssignmentPractice===saved){
     const candidate=nextItem&&assignmentPracticeReceipt(nextItem,saved.receipt.practiceFocus.cardId)
     if(candidate&&candidate.id!==saved.receipt.id&&assignmentCalendarLinks.get(saved.sourceKey)?.id===(saved.nextPractice?.id??saved.receipt.id)){
      next=candidate;assignmentCalendarLinks.delete(saved.sourceKey);assignmentCalendarLinks.set(saved.sourceKey,candidate)
     }
     savedAssignmentPractice={...saved,completed,...(next?{nextPractice:next}:{})}
    }
    if(next)notice='Next practice saved to Calendar.'
    render();const nextButton=next?dialog.querySelector<HTMLElement>('[data-next-coach-practice-open]'):null
    if(nextButton)focusSavedPracticeAction(nextButton);else focusAssignmentCompletion()
    if(coachWorkStale&&phase==='inbox')void readCoach(true)
   },saved.sessionId)
  }
  const nextPracticeOpen=dialog.querySelector<HTMLButtonElement>('[data-next-coach-practice-open]')
  if(nextPracticeOpen)nextPracticeOpen.onclick=()=>{
   if(!active()||phase!=='inbox'||inboxSection!=='coach'||!nextPracticeOpen.isConnected||!dialog.contains(nextPracticeOpen)||!nextPracticeOpen.getClientRects().length||practiceCompletion?.isOpen()||practiceCalendar?.isOpen())return
   const next=nextCoachPractice();if(next)openInboxDrill(next.key)
  }
  if(launch?.returnTo){
   close.textContent=launch.returnTo.label;close.setAttribute('aria-label',launch.returnTo.label)
   const context=document.createElement('div');context.className='training-session-track';context.dataset.growthPracticeReturn=''
   const assessment=launch.returnTo.context==='assessment'
   context.innerHTML=`<p><strong>${assessment?'Practice focus':'Plan target'}</strong> ${html(launch.returnTo.target)}</p>${returnPractice&&phase==='progress'?(assessment
    ?'<p>Your completed session is saved privately. Practice does not change your TiQ; update your self-assessment when you are ready.</p>'
    :'<p>Your last completed session is saved privately. Review its date and note before adding it to your plan.</p><button type="button" data-return-practice>Review practice for plan</button>'):''}`
   const courtBody=dialog.querySelector('[data-court-body]')
   if(courtBody)courtBody.prepend(context);else close.closest('header')?.after(context)
   context.querySelector('[data-return-practice]')?.addEventListener('click',requestClose)
  }
  dialog.querySelectorAll<HTMLDetailsElement>('details[data-inbox-fold]').forEach(fold=>{
   const key=fold.dataset.inboxFold!
   fold.open=openInboxFolds.has(key)
   fold.ontoggle=()=>{if(!fold.isConnected)return;if(fold.open)openInboxFolds.add(key);else openInboxFolds.delete(key)}
  })
  if(focusedInboxSection)dialog.querySelector<HTMLElement>(`[data-inbox-section="${focusedInboxSection}"]`)?.focus({preventScroll:true})
  if(focusedInboxCard)findInboxCard(focusedInboxCard)?.focus({preventScroll:true})
  if(focusedFeedback)dialog.querySelector<HTMLElement>('[data-coach-feedback-focus]')?.focus({preventScroll:true})
  if(focusedWeekId)weekFocusTarget(focusedWeekId,focusedWeekControl?.dataset.weekMark,focusedWeekControl?.dataset.weekRep)?.focus({preventScroll:true})
  if(focusedProgressControl)dialog.querySelector<HTMLElement>(`[data-progress-control="${focusedProgressControl}"]`)?.focus({preventScroll:true})
  if(focusedWarmup)dialog.querySelector<HTMLElement>('[data-start-warmup]')?.focus({preventScroll:true})
  if(focusedDrillVersion)dialog.querySelector<HTMLElement>('[data-drill-version]')?.focus({preventScroll:true})
  if(focusedSessionControl)Array.from(dialog.querySelectorAll<HTMLElement>('[data-session-control]')).find(el=>el.dataset.sessionControl===focusedSessionControl&&el.getClientRects().length>0)?.focus({preventScroll:true})
  const targetInput=dialog.querySelector<HTMLTextAreaElement>('[data-match-target]')
  if(targetInput){
   targetInput.oninput=()=>{
    if(matchPractice)matchPractice.target=targetInput.value.replace(/\p{Cc}/gu,' ')
    notice=''
    const status=dialog.querySelector<HTMLElement>('[data-notice]')
    if(status)status.textContent=''
   }
   if(focusedTarget){targetInput.focus({preventScroll:true});targetInput.setSelectionRange(focusedTarget.selectionStart,focusedTarget.selectionEnd)}
  }
  bindMatchChoices()
  const toggleRecap=dialog.querySelector<HTMLButtonElement>('[data-progress-control="latest-recap"]')
  if(toggleRecap)toggleRecap.onclick=()=>{
   if(!active()||phase!=='progress'||!toggleRecap.isConnected||!latestPractice())return
   reviewLatest=!reviewLatest
   render()
   dialog.querySelector<HTMLButtonElement>('[data-progress-control="latest-recap"]')?.focus({preventScroll:true})
  }
  dialog.querySelectorAll<HTMLButtonElement>('.practice-recap [data-goal-check]').forEach(button=>button.onclick=()=>{
   const saved=featuredPractice()
   if(!active()||phase!=='progress'||!button.isConnected||!saved||(!matchPracticeSaved&&!reviewLatest))return
   const value=button.dataset.goalCheck!
   if(!recordPracticeGoal(owner,saved.id,value)){
    button.closest('.goal-check')!.querySelector('small')!.textContent='Could not save on this device.'
    return
   }
   render()
   dialog.querySelector<HTMLButtonElement>('[data-goal-check="'+value+'"]')?.focus({preventScroll:true})
  })
  if(phase==='progress'&&history){
   bindDrillTrend(dialog)
   const trendBooking=dialog.querySelector<HTMLElement>('[data-trend-book]')
   const trendCard=LEVEL_UP_CARDS.find(card=>card.id===historyCardId)
   if(trendCard&&trendBooking?.dataset.trendBook)bindRecapSchedule(trendBooking,trendCard.id,trendCard.title,trendBooking.dataset.trendBook,()=>{
    weekDates=undefined
    if(weekOpen)void refreshDates()
   })
   const booking=dialog.querySelector<HTMLElement>('.practice-recap [data-follow-up]')
   const saved=featuredPractice()
   const drill=saved&&LEVEL_UP_CARDS.find(card=>card.id===drillHistoryKey(saved))
   if(booking?.dataset.followUp&&drill)bindRecapSchedule(booking,drill.id,drill.title,booking.dataset.followUp,()=>{
    weekDates=undefined
    if(weekOpen)void refreshDates()
   })
   const week=dialog.querySelector<HTMLDetailsElement>('[data-player-week]')
   if(week&&keepWeek){
    week.replaceWith(keepWeek)
    dialog.querySelector<HTMLElement>('.progress-body')!.scrollTop=progressScroll
   }
   else bindPlayerWeekRecap(dialog,client,owner,active,history,bindCards,bindRecapSchedule,(id,feedback)=>{
    if(!active()||phase!=='progress'||practiceCalendar?.isOpen())return
    if(feedback){
     requestedAssignmentId=undefined;requestedFeedbackId=id;inboxSection='coach'
     coachWork=feedback.work;coachError=false;focusRequestedFeedback=false
     if(!inboxLoaded){inboxLoaded=true;void readPlans()}
     if(feedback.key&&openInboxDrill(feedback.key))return
     phase='inbox';practiceModule=null;notice='';render()
     const heading=dialog.querySelector<HTMLElement>('[data-coach-feedback-focus]')
     heading?.scrollIntoView({block:'nearest'});heading?.focus({preventScroll:true})
     return
    }
    requestedAssignmentId=id;requestedFeedbackId=undefined;inboxSection='coach'
    phase='inbox';practiceModule=null;notice='';coachWork=undefined;render();focus()
    if(!inboxLoaded){inboxLoaded=true;void readPlans()}
    void readCoach()
   },async(id,updatedAt,button,review)=>{
    const present=()=>active()&&phase==='progress'&&button.isConnected&&dialog.contains(button)&&!coachEditor?.isOpen()&&!practiceCalendar?.isOpen()
    if(!present()||button.disabled)return
    const status=button.parentElement!.querySelector<HTMLElement>('[data-plan-status]')!
    button.disabled=true
    status.textContent='Checking assignment…'
    try{
     const fresh=await loadTrainingCoachWork(client,owner,present)
     if(!present())return
     const assignment=review?confirmPlanRecipient(fresh,review.assignment):fresh.assignments.find(a=>a.id===id&&a.updatedAt===updatedAt)
     const link=fresh.links.find(l=>l.id===assignment?.studentLinkId&&l.status==='active')
     const stats=assignment&&!review?findCoachPracticeStats(assignment,history??[],owner):undefined
     if(!assignment||!link||(!stats&&!review)){
      status.textContent='This assignment changed. Open it to see the latest details.'
      return
     }
     status.textContent=''
     button.disabled=false
     button.focus({preventScroll:true})
     coachEditor=openCoachCheckIn(client,owner,active,assignment,link,saved=>{
      if(!active()||phase!=='progress')return
      notice=saved?'Check-in sent to your coach.':'Review your latest assignments.'
      coachWork=undefined
      const recap=dialog.querySelector<HTMLDetailsElement>('[data-player-week]')
      if(recap)recap.open=false
      jumpToWeek=true;weekOrigin=review?'week-pick-development':'';render()
     },stats,review?{recap:review.recap,evidence:review.evidence}:stats?{recap:'',evidence:appendCoachPracticeEvidence('',stats)??''}:undefined)
    }catch{if(present())status.textContent='Couldn’t check this assignment. Try again.'}
    finally{button.disabled=false}
   },jumpToWeek&&isReportPick(weekOrigin)?weekOrigin:'',weekAhead&&jumpToWeek&&!weekOrigin,invitePartner,
   matchSource&&{posted:matchSource.posted,weeklyReport:matchSource.weeklyReport?()=>{
    if(!active()||phase!=='progress'||!dialog.open||practiceCalendar?.isOpen())return
    dispose()
    matchSource.weeklyReport?.()
   }:undefined,compose:matchSource.compose?(id,name,body)=>{
    if(!active()||phase!=='progress'||!dialog.open||practiceCalendar?.isOpen())return
    dispose()
    matchSource.compose?.(id,name,body)
   }:undefined,review:card=>{
    if(!active()||phase!=='progress'||!dialog.open||practiceCalendar?.isOpen()||!matchSource.review(card))return false
    dispose()
    return true
   }})
   if(week&&jumpToWeek&&!keepWeek){
    jumpToWeek=false
    week.open=true
    requestAnimationFrame(()=>{
     if(active()&&week.isConnected&&week.open&&!week.querySelector('[data-week-content]')?.contains(document.activeElement)){
      // Announce the screen without selecting the disclosure on touch entry.
      dialog.querySelector<HTMLElement>('[data-progress-control="title"]')?.focus({preventScroll:true})
      week.scrollIntoView({block:'start'})
     }
    })
   }
  }
  dialog.querySelector<HTMLButtonElement>('[data-match-focus-back]')?.addEventListener('click',()=>{
   phase='match-focus';notice='';render()
   const button=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-match-focus]')).find(item=>item.dataset.matchFocus===(matchChoice===pick?.cardId?'recommended':matchChoice))
   if(button)button.focus();else focus()
  })
  const primaryPracticeSchedule=dialog.querySelector<HTMLButtonElement>('[data-schedule-match-practice]')
  const anotherPracticeSchedule=dialog.querySelector<HTMLButtonElement>('[data-schedule-another-practice]')
  const schedulePractice=async(scheduleMatchPractice:HTMLButtonElement,another=false)=>{
   if(!active()||!selected||checkingPracticeCalendar||scheduleMatchPractice.disabled||practiceCalendar?.isOpen()||practiceDirections?.isOpen()||practiceCompletion?.isOpen())return
   const card=selected,assessment=assessmentPractice(card),assigned=assignedPractice(card)
   if(!matchPractice&&!assessment&&!assigned)return
   const sourceKey=assignmentCalendarKey,savedPracticeId=assigned&&sourceKey?assignmentCalendarLinks.get(sourceKey)?.id:undefined
   const rememberPractice=(item:import('../../lib/player-calendar-items').PlayerCalendarItem)=>{
    if(!active()||!assigned||!sourceKey)return
    const receipt=assignmentPracticeReceipt(item,assigned.cardId)
    if(!receipt)return
    if(savedAssignmentPractice?.sourceKey===sourceKey){
     if(savedAssignmentPractice.nextPractice?.id===receipt.id)savedAssignmentPractice={...savedAssignmentPractice,nextPractice:receipt}
     else savedAssignmentPractice=sameAssignmentPractice(savedAssignmentPractice.receipt,receipt)?{...savedAssignmentPractice,receipt}:null
    }
    assignmentCalendarLinks.delete(sourceKey);assignmentCalendarLinks.set(sourceKey,receipt)
    if(assignmentCalendarLinks.size>50){const oldest=assignmentCalendarLinks.keys().next().value;if(oldest){assignmentCalendarLinks.delete(oldest);if(savedAssignmentPractice?.sourceKey===oldest)savedAssignmentPractice=null}}
   }
   if(assigned&&savedPracticeId&&!another){
    practiceCalendar=openCalendar(client,owner,active,scheduleMatchPractice,{
     practiceEventId:savedPracticeId,focusPractice:true,expectedPracticeCardId:assigned.cardId,
     onPracticeItem:rememberPractice,
     onPracticeClose:(changed,message,removed)=>{
      practiceCalendar=null;if(!active())return
      if(removed&&assignmentCalendarLinks.get(sourceKey)?.id===savedPracticeId)assignmentCalendarLinks.delete(sourceKey)
      if(removed&&savedAssignmentPractice?.sourceKey===sourceKey)savedAssignmentPractice=savedAssignmentPractice.nextPractice?.id===savedPracticeId?{...savedAssignmentPractice,nextPractice:undefined}:null
      if(phase!=='card'||selected!==card||assignmentCalendarKey!==sourceKey)return
      notice=message||(changed?(removed?'Saved practice is no longer available.':'Practice date updated.'):'')
      render();dialog.querySelector<HTMLButtonElement>('[data-schedule-match-practice]')?.focus({preventScroll:true})
     },
    })
    return
   }
   let practiceFocus:ScorecardPractice
   try{practiceFocus=assigned?{cardId:assigned.cardId,target:assigned.target}:readScorecardPractice(matchPractice??assessment)}
   catch{notice='Enter a practice target before scheduling.';render();dialog.querySelector<HTMLTextAreaElement>('[data-match-target]')?.focus();return}
   if(assessment||assigned){
    checkingPracticeCalendar=true
    scheduleMatchPractice.disabled=true
    notice='Checking your calendar…'
    const paintNotice=()=>{const status=dialog.querySelector('[data-notice]');if(status)status.textContent=notice}
    paintNotice()
    try{
     const today=localCalendarDate()
     const result=await calendarRequest(client,owner,active,{from:today,to:today})
     if(result.practiceFocusVersion!==calendarPracticeFocusVersion)throw Error()
    }catch{
     if(active()&&phase==='card'&&selected===card&&assignedPractice(card)===assigned){notice='Practice scheduling isn’t available right now. Try again later.';paintNotice()}
     return
    }finally{
     checkingPracticeCalendar=false
     if(active()){
      dialog.querySelectorAll<HTMLButtonElement>('[data-schedule-match-practice],[data-schedule-another-practice]').forEach(button=>{button.disabled=false})
      if(notice==='Checking your calendar…'){notice='';paintNotice()}
     }
    }
    if(!active()||!scheduleMatchPractice.isConnected||phase!=='card'||selected!==card||assignedPractice(card)!==assigned)return
    notice='';paintNotice()
   }
   practiceCalendar=openCalendar(client,owner,active,scheduleMatchPractice,{
    practiceTitle:assigned?.title??card.title,practiceFocus,
    ...(assigned?{editPracticeTarget:true,practiceTargetSource:{label:assigned.sourceLabel,text:assigned.sourceText}}:{}),
    ...(assigned&&sourceKey?{onPracticeSaved:rememberPractice}:{}),
    onClose:changed=>{
     practiceCalendar=null
     if(!active()||phase!=='card'||selected!==card||assignedPractice(card)!==assigned)return
     if(changed)notice='Practice added to Calendar.'
     render();const button=dialog.querySelector<HTMLButtonElement>(another?'[data-schedule-another-practice]':'[data-schedule-match-practice]');button?.scrollIntoView({block:'nearest'});button?.focus({preventScroll:true})
    },
   })
  }
  if(primaryPracticeSchedule)primaryPracticeSchedule.onclick=()=>{void schedulePractice(primaryPracticeSchedule)}
  if(anotherPracticeSchedule)anotherPracticeSchedule.onclick=()=>{void schedulePractice(anotherPracticeSchedule,true)}
  dialog.querySelector<HTMLButtonElement>('[data-access]')?.addEventListener('click',()=>{void readAccess()})
  dialog.querySelectorAll<HTMLButtonElement>('[data-catalog]').forEach(b=>{b.onclick=()=>{phase='catalog';practiceModule=null;notice='';render();focus()}})
  dialog.querySelector<HTMLButtonElement>('[data-catalog-back]')?.addEventListener('click',()=>{
   medalTarget=undefined
   phase='catalog';notice='';render()
   const card=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-cards] [data-card]')).find(button=>button.dataset.card===catalogReturnCard)
   if(!card){focus();return}
   card.scrollIntoView({block:'nearest'});card.focus({preventScroll:true})
  })
  dialog.querySelector<HTMLButtonElement>('[data-progress]')?.addEventListener('click',()=>{phase='progress';notice='';render();focus()})
  const afterWeekEdit=async(message:string,id:string)=>{
   if(!active())return
   practiceCalendar=null;practiceCompletion=null;weekDateBusy=true
   await refreshDates()
   if(!active())return
   weekDateBusy=false
   if(weekDates)weekDateNotice=message
   if(phase!=='progress')return
   render()
   const picker=Array.from(dialog.querySelectorAll<HTMLElement>('.practice-week [data-card]')).find(el=>el.dataset.card===id)
   picker?.focus()
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-week-book],[data-week-edit],[data-week-review],[data-week-remind]').forEach(button=>button.onclick=async()=>{
   if(!active()||!button.isConnected||phase!=='progress'||!weekDates||weekDateBusy||practiceCalendar?.isOpen()||practiceCompletion?.isOpen())return
   const {weekBook,weekEdit,weekReview,weekRemind,bookAssignment}=button.dataset
   const item=weekDates.items.find(row=>row.id===(weekEdit||weekReview||weekRemind))
   const id=weekBook||item?.practiceFocus?.cardId
   if(!id)return
   const status=(text:string)=>{weekDateNotice=text;const live=dialog.querySelector('[data-week-date-status]');if(live)live.textContent=text}
   if(weekRemind&&item){
    weekDateBusy=true;button.disabled=true;status('Preparing calendar reminder…')
    try{
     await exportPracticeAlarm(client,owner,()=>active()&&button.isConnected,item)
     if(active())status('Finish adding the event in your calendar. Check its alert and update that copy if practice moves.')
    }catch{if(active())status('Reminder not exported. Check the practice date and reopen weekly suggestions.')}
    finally{weekDateBusy=false;button.disabled=false}
   }else if(weekReview&&item){
    practiceCompletion=openPracticeCompletion(client,owner,active,item.id,button,(_changed,done,stale)=>{
     if(stale)coachWork=undefined
     void afterWeekEdit(done?'Practice completed.':'',id)
    })
   }else if(weekEdit&&item){
    practiceCalendar=openCalendar(client,owner,active,button,{practiceEventId:item.id,focusPractice:true,expectedPracticeCardId:id,
     onPracticeClose:(changed,message,removed)=>void afterWeekEdit(removed?'Practice removed.':changed?'Practice date updated.':message,id)})
   }else if(weekBook){
    const assigned=bookAssignment?trainingInboxLaunches([],coachWork??null).find(row=>row.checkInAssignmentId===bookAssignment&&row.cardId===id):null
    const draft=assigned?assignmentPracticeCalendar(id,assigned.assignmentRep??null,assigned.coachCue??''):null
    if(bookAssignment&&!draft){status('Open the coach assignment to review its current target.');return}
    const card=LEVEL_UP_CARDS.find(c=>c.id===id),practiceFocus=draft?{cardId:draft.cardId,target:draft.target}:weekTarget(id,button.dataset.pressure==='true')
    if(!card||!practiceFocus)return
    weekDateBusy=true;button.disabled=true;status('Checking your calendar…')
    try{
     const fresh=await loadWeekDates(client,owner,active)
     if(!active()||!button.isConnected)return
     if(fresh.start!==weekDates?.start||fresh.items.some(row=>row.practiceFocus?.cardId===id)){
      weekDates=fresh;weekDateNotice='Your calendar changed. Review this week’s practices.';render();return
     }
     status('')
     const date=practiceWeekPlan(historyError?[]:history??[],coachWork??null,weekFocus,new Date(),fresh,history&&!historyError?owner:undefined).days.get(id)
     if(date!==button.dataset.weekDay){
      weekDates=fresh;weekDateNotice='Your suggested dates changed. Review the updated week.';render();return
     }
     practiceCalendar=openCalendar(client,owner,active,button,{practiceTitle:draft?.title??card.title,practiceFocus,
      ...(date?{practiceSeed:{date,time:'',location:''}}:{}),
      ...(draft?{editPracticeTarget:true,practiceTargetSource:{label:draft.sourceLabel,text:draft.sourceText}}:{}),
      onClose:changed=>void afterWeekEdit(changed?'Private practice saved. Only dates this week appear here.':'',id)})
    }catch{if(active())status('Could not check your calendar. Try again.')}
    finally{weekDateBusy=false;button.disabled=false}
   }
  })
  dialog.querySelector<HTMLButtonElement>('[data-suggest-week]')?.addEventListener('click',toggleSuggestions)
  dialog.querySelector<HTMLButtonElement>('[data-progress-back]')?.addEventListener('click',()=>{
   if(weekOrigin==='week-pick-form'||weekOrigin==='week-pick-next'||isReportPick(weekOrigin))jumpToWeek=true
   phase='progress';notice='';render()
   const action=dialog.querySelector<HTMLButtonElement>(weekOrigin?`[data-progress-control="${weekOrigin}"]`:'.training-history-action')
   if(!action){focus();return}
   action.scrollIntoView({block:'nearest'});action.focus({preventScroll:true})
  })
  const historyRefresh=dialog.querySelector<HTMLButtonElement>('[data-history]')
  historyRefresh?.addEventListener('click',()=>{if(!active()||phase!=='progress'||!historyRefresh.isConnected||!dialog.contains(historyRefresh))return;historyRefresh.focus({preventScroll:true});void readHistory()})
  const historyDrill=dialog.querySelector<HTMLSelectElement>('[data-history-drill]')
  historyDrill?.addEventListener('change',()=>{
   if(!active()||phase!=='progress'||!historyDrill.isConnected||!dialog.contains(historyDrill)||historyDrill.value&&!LEVEL_UP_CARDS.some(card=>card.id===historyDrill.value))return
   reviewLatest=false;historyCardId=historyDrill.value;render();dialog.querySelector<HTMLElement>('[data-history-drill]')?.focus({preventScroll:true})
  })
  dialog.querySelector<HTMLButtonElement>('[data-modules]')?.addEventListener('click',()=>{phase='modules';practiceModule=null;notice='';render();focus()})
  dialog.querySelector<HTMLButtonElement>('[data-modules-back]')?.addEventListener('click',()=>{
   const moduleId=practiceModule?.id
   phase='modules';practiceModule=null;notice='';render()
   const entry=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-module]')).find(button=>button.dataset.module===moduleId)
   if(entry)entry.focus();else focus()
  })
  dialog.querySelector<HTMLButtonElement>('[data-module-back]')?.addEventListener('click',()=>{
   phase='module';notice='';render()
   const entry=Array.from(dialog.querySelectorAll<HTMLButtonElement>('.training-module-steps [data-card]')).find(button=>button.dataset.card===selected?.id)
   if(entry)entry.focus();else focus()
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-module]').forEach(b=>{b.onclick=()=>{practiceModule=LEVEL_UP_MODULES.find(m=>m.id===b.dataset.module)||null;if(!practiceModule)return;phase='module';notice='';render();focus()}})
  dialog.querySelectorAll<HTMLButtonElement>('[data-plan]').forEach(b=>{b.onclick=()=>{phase='plan';practiceModule=null;notice='';render();focus()}})
  dialog.querySelector<HTMLButtonElement>('[data-plan-back]')?.addEventListener('click',()=>{
   phase='plan';notice='';render()
   const card=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-card]')).find(button=>button.dataset.card===selected?.id&&button.getClientRects().length>0)
   if(card)card.focus();else focus()
  })
  const identityForm=dialog.querySelector<HTMLFormElement>('[data-identity]')
  if(identityForm){
   const persistChoices=()=>{try{choiceStored=saveTrainingChoices(owner,choices,window.localStorage)}catch{choiceStored=false}}
   const feedback=identityForm.querySelector<HTMLElement>('[data-identity-feedback]')!
   identityForm.onchange=()=>{feedback.textContent=''}
   identityForm.onsubmit=event=>{
    event.preventDefault()
    if(!active())return
    const kind=(event.submitter as HTMLButtonElement|null)?.value
    if(kind!=='style'&&kind!=='focus')return
    try{choices=chooseTrainingIdentity(choices,String(new FormData(identityForm).get(kind)||''))}
    catch{
     feedback.textContent=kind==='style'?'Choose a playing style first.':'Choose a development focus first.'
     feedback.focus();return
    }
    persistChoices();notice='Training direction updated.';render()
    dialog.querySelector<HTMLElement>('[data-direction-title]')?.focus()
   }
   dialog.querySelector<HTMLButtonElement>('[data-clear-identity]')?.addEventListener('click',()=>{
    if(!active())return
    choices=emptyTrainingChoices();persistChoices();notice='Training choices cleared.';render();focus()
   })
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-inbox]').forEach(button=>{button.onclick=()=>{
   if(!active()||!button.isConnected||practiceCompletion?.isOpen())return
   const returning=phase==='card'&&cardFromInbox
   if(button.hasAttribute('data-inbox-coach'))inboxSection='coach'
   if(button.closest('.practice-week')){requestedAssignmentId=undefined;requestedFeedbackId=undefined}
   if(button.dataset.weekCoach){requestedAssignmentId=button.dataset.weekCoach;requestedFeedbackId=undefined}

   phase='inbox';practiceModule=null;notice='';render()
   if(returning)focusInboxReturn();else{inboxReturnCard='';coachPracticeCue='';assignmentPracticeRep=null;assignmentCalendarDraft=null;assignmentCalendarKey='';packPracticeRep=null;weekPracticeRep=null;focus()}
   if(button.dataset.weekCoach)dialog.querySelector<HTMLElement>('[data-coach-assignment-focus]')?.focus()
   if(!inboxLoaded){inboxLoaded=true;void readPlans();if(!button.dataset.weekCoach)void readCoach()}
   else if(inboxSection==='coach'&&coachWork===undefined&&!coachBusy)void readCoach()
  }})
  dialog.querySelector<HTMLButtonElement>('[data-plan-refresh]')?.addEventListener('click',()=>{void readPlans()})
  dialog.querySelector<HTMLButtonElement>('[data-coach-refresh]')?.addEventListener('click',()=>{void readCoach()})
  const schedule=dialog.querySelector<HTMLButtonElement>('[data-week-schedule]')
  if(schedule)schedule.onclick=()=>{
   const {weekSchedule:repId,scheduleTitle}=schedule.dataset
   const plan=plans?.find(row=>row.id===schedule.closest<HTMLElement>('[data-week-plan]')?.dataset.weekPlan)
   if(!active()||practiceCalendar?.isOpen()||!plan||!repId||!scheduleTitle)return
   const key=weeklyDrillKey(plan.id,repId),hasDrill=Boolean(findInboxCard(key))
   practiceCalendar=openCalendar(client,owner,active,undefined,{
    practiceTitle:scheduleTitle,
    weeklyRep:hasDrill?{planId:plan.id,repId,identitySlug:plan.identitySlug,weekStart:plan.weekStart}:undefined,
    openDrill:hasDrill?()=>{openInboxDrill(key)}:undefined,
    onClose:()=>{
     practiceCalendar=null
     if(active()){render();focusPracticeAction(plan.id,repId)}
    },
   })
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-week-calendar]').forEach(button=>{button.onclick=()=>{
   const repId=button.dataset.weekCalendar
   const plan=plans?.find(row=>row.id===button.closest<HTMLElement>('[data-week-plan]')?.dataset.weekPlan)
   if(!active()||practiceCalendar?.isOpen()||!plan||!repId)return
   const key=calendarWeeklyRepKey({planId:plan.id,repId,identitySlug:plan.identitySlug,weekStart:plan.weekStart})
   const linked=readScheduledPracticeLinks(owner).get(key)
   if(!linked){render();focusPracticeAction(plan.id,repId);return}
   practiceCalendar=openCalendar(client,owner,active,undefined,{
    practiceEventId:linked.eventId,
    onPracticeClose:(changed,message)=>{
     practiceCalendar=null
     if(!active())return
     if(changed){notice=message;notifyCalendarWeeklyRepChange(owner,true)}
     render();focusPracticeAction(plan.id,repId)
    },
   })
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-inbox-card]').forEach(button=>{button.onclick=()=>{
   if(!active()||phase!=='inbox'||!button.isConnected||!dialog.contains(button)||!button.getClientRects().length)return
   if(button.dataset.inboxCard)openInboxDrill(button.dataset.inboxCard)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-coach-feedback]').forEach(button=>{button.onclick=()=>{
   if(!active()||phase!=='inbox'||coachBusy||!button.isConnected||!dialog.contains(button)||!button.getClientRects().length)return
   const id=button.dataset.coachFeedback
   if(!id||!coachWork||!trainingCoachFeedback(coachWork,id))return
   // Capture the history disclosure before its deferred toggle event can be lost to rendering.
   if(dialog.querySelector<HTMLDetailsElement>('[data-inbox-fold="completed"]')?.open)openInboxFolds.add('completed')
   feedbackHistoryReturn={assignmentId:id,feedbackId:feedbackHistoryReturn?feedbackHistoryReturn.feedbackId:requestedFeedbackId}
   requestedFeedbackId=id;focusRequestedFeedback=false;render()
   const target=dialog.querySelector<HTMLElement>('[data-coach-feedback-focus]')
   target?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true})
  }})
  const feedbackBack=dialog.querySelector<HTMLButtonElement>('[data-feedback-history-back]')
  if(feedbackBack)feedbackBack.onclick=()=>{
   if(!active()||phase!=='inbox'||!feedbackBack.isConnected||!dialog.contains(feedbackBack)||!feedbackBack.getClientRects().length||!feedbackHistoryReturn)return
   const returning=feedbackHistoryReturn
   requestedFeedbackId=returning.feedbackId;feedbackHistoryReturn=null;openInboxFolds.add('completed');render()
   const button=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-coach-feedback]')).find(item=>item.dataset.coachFeedback===returning.assignmentId&&item.getClientRects().length>0)
   const target=button??dialog.querySelector<HTMLElement>('[data-inbox-fold="completed"] summary,[data-coach-refresh]:not(:disabled)')??dialog.querySelector<HTMLElement>('[data-inbox-region="coach"]')
   target?.scrollIntoView({block:'center'});target?.focus({preventScroll:true})
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-training-web]').forEach(b=>{b.onclick=async()=>{if(!active())return;const path=b.dataset.trainingWeb==='weekly'?'/level-up/my-quest':b.dataset.trainingWeb==='coach'?'/mylab#coach-assignments':null;if(!path)return;b.disabled=true;try{await Browser.open({url:'https://www.tenaceiq.com'+path})}catch{if(active()){notice='The website could not be opened. Try again when your connection is ready.';render()}}finally{if(active()&&b.isConnected)b.disabled=false}}})
  const sections=dialog.querySelectorAll<HTMLButtonElement>('[data-inbox-section]')
  const regions=dialog.querySelectorAll<HTMLElement>('[data-inbox-region]')
  sections.forEach(button=>{button.onclick=()=>{
   inboxSection=button.dataset.inboxSection==='weeks'?'weeks':'coach'
   sections.forEach(section=>section.setAttribute('aria-pressed',String(section===button)))
   regions.forEach(region=>region.hidden=region.dataset.inboxRegion!==inboxSection)
   button.focus({preventScroll:true})
   if(calendarRepStart&&inboxSection==='coach'&&coachWork===undefined&&!coachBusy){void readCoach();if(!historyComplete)void readHistory()}
  }})
  const directionWeek=dialog.querySelector<HTMLButtonElement>('[data-direction-week]')
  if(directionWeek)directionWeek.onclick=()=>{void openDirectionWeek(directionWeek)}
  dialog.querySelectorAll<HTMLButtonElement>('[data-week-reply]').forEach(b=>{b.onclick=()=>{if(!active()||replyEditor?.isOpen())return;const plan=plans?.find(p=>p.id===b.dataset.weekReply);if(!plan)return;replyEditor=openWeeklyCoachReply(client,owner,active,plan,saved=>{notice=saved?'Your reply is saved with this week.':'Review your latest coach update below.';plansVersion++;plansBusy=false;void readPlans().then(()=>{if(active()){const region=dialog.querySelector<HTMLElement>('[data-inbox-region=weeks]');region?.scrollIntoView({block:'start'});region?.focus({preventScroll:true})}})})}})
  const openAssignmentCheckIn=(id:string,button:HTMLButtonElement)=>{
   if(!active()||coachEditor?.isOpen())return
   const assignment=coachWork?.assignments.find(a=>a.id===id),link=coachWork?.links.find(l=>l.id===assignment?.studentLinkId)
   if(!assignment||!link||assignment.status!=='assigned'||getPlayerAssignmentCheckIn(assignment.assignment))return
   const practice=findCoachPracticeStats(assignment,history??[],owner)
   button.focus({preventScroll:true})
   coachEditor=openCoachCheckIn(client,owner,active,assignment,link,saved=>{
    if(requestedAssignmentId===assignment.id)requestedAssignmentId=undefined
    notice=saved?'Check-in sent to your coach.':'Review your latest coach assignments.';coachVersion++;coachBusy=false;coachWork=null
    void readCoach().then(()=>{if(active()&&phase==='inbox'&&inboxSection==='coach')dialog.querySelector<HTMLElement>('[data-inbox-region="coach"]')?.focus()})
   },practice)
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-assignment-tactics]').forEach(button=>{button.onclick=()=>{
   const id=button.dataset.assignmentTactics,assignment=coachWork?.assignments.find(a=>a.id===id)
   if(!id||!assignment||!active()||tacticsViewer?.isOpen())return
   const checkedIn=getPlayerAssignmentCheckIn(assignment.assignment)
   tacticsViewer=openSharedTactics(button,active,()=>loadAssignmentTactics(client,owner,active,id),{
    title:assignment.title,cue:getCoachAssignmentSummary(assignment.assignment).detail||assignment.focus,
    checkIn:assignment.status==='assigned'&&!checkedIn?()=>openAssignmentCheckIn(id,button):undefined,
    completion:checkedIn?'Check-in recorded':assignment.status==='completed'?'Completed':undefined,
   })
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-coach-checkin]').forEach(button=>{button.onclick=()=>{
   if(button.dataset.coachCheckin)openAssignmentCheckIn(button.dataset.coachCheckin,button)
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-week-mark]').forEach(b=>{b.onclick=()=>{if(!active())return;try{const [planId,repId]=JSON.parse(b.dataset.weekMark||'[]') as string[],plan=plans?.find(p=>p.id===planId);if(!plan)return;weekPending=completionWeeklyChange(plan,repId,b.dataset.weekCompleted==='true');weekAttempted=false;weekConflict=false;weekNotice='';render();focus()}catch{notice='Refresh saved weeks before changing a rep.';render()}}})
  const catalogResults=dialog.querySelector<HTMLElement>('[data-cards]')
  if(catalogResults){
   const search=dialog.querySelector<HTMLInputElement>('[data-search]')!
   const settingSelect=dialog.querySelector<HTMLSelectElement>('[data-setting]')!
   const timeSelect=dialog.querySelector<HTMLSelectElement>('[data-catalog-time]')!
   const count=dialog.querySelector<HTMLElement>('[data-catalog-count]')!
   const clear=dialog.querySelector<HTMLButtonElement>('[data-catalog-clear]')!
   const formatButtons=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-training-format]'))
   const trackedButton=dialog.querySelector<HTMLButtonElement>('[data-catalog-tracked]')!
   const catalogActive=()=>active()&&phase==='catalog'&&catalogResults.isConnected&&dialog.contains(catalogResults)
   const details=dialog.querySelector<HTMLButtonElement>('[data-catalog-detail]')!
   details.onclick=()=>{
    if(!catalogActive())return
    catalogDetails=!catalogDetails
    details.setAttribute('aria-pressed',String(catalogDetails))
    catalogResults.dataset.compact=String(!catalogDetails)
   }
   const filters=dialog.querySelector<HTMLDetailsElement>('.training-filters')!
   const filterSummary=filters.querySelector<HTMLElement>('[data-filter-summary]')!
   filters.ontoggle=()=>{if(catalogActive()&&filters.isConnected)filtersExpanded=filters.open}
   const paintCatalog=()=>{
    if(!catalogActive())return
    const matches=trainingSelection(LEVEL_UP_CARDS,query,setting,maxMinutes,catalogFormat,catalogTracked)
    const visible=Math.min(matches.length,catalogLimit)
    count.textContent=matches.length===1?'1 drill':visible<matches.length?`${visible} of ${matches.length} drills`:`${matches.length} drills`
    clear.hidden=!query&&!setting&&maxMinutes===Infinity&&!catalogFormat&&!catalogTracked
    for(const button of formatButtons)button.setAttribute('aria-pressed',String(button.dataset.trainingFormat===catalogFormat))
    trackedButton.setAttribute('aria-pressed',String(catalogTracked))
    const selected=[
     catalogFormat&&trainingFormats.find(format=>format.id===catalogFormat)?.label,
     catalogTracked&&'Round tracking',setting&&settingSelect.selectedOptions[0]?.textContent,
     maxMinutes!==Infinity&&timeSelect.selectedOptions[0]?.textContent,
    ].filter(Boolean)
    filterSummary.textContent=selected.length?selected.join(' · '):'Setup, setting & time'
    filters.toggleAttribute('data-filtered',selected.length>0)
    catalogResults.innerHTML=catalogCardsHtml(matches,catalogLimit)
    bindCards()
    const more=catalogResults.querySelector<HTMLButtonElement>('[data-catalog-more]')
    if(more)more.onclick=()=>{
     if(!catalogActive()||!more.isConnected)return
     const next=catalogLimit
     catalogLimit+=catalogPageSize
     paintCatalog()
     catalogResults.querySelectorAll<HTMLButtonElement>('[data-card]')[next]?.focus()
    }
   }
   const updateFilters=()=>{
    if(!catalogActive()||!search.isConnected||!settingSelect.isConnected||!timeSelect.isConnected)return
    query=search.value;setting=settingSelect.value;maxMinutes=Number(timeSelect.value)
    catalogLimit=catalogPageSize
    paintCatalog()
   }
   const syncQuery=bindTabSearch(search,{live:true})
   search.oninput=updateFilters;settingSelect.onchange=updateFilters;timeSelect.onchange=updateFilters
   for(const button of formatButtons)button.onclick=()=>{if(!catalogActive()||!button.isConnected||!trainingFormats.some(format=>format.id===button.dataset.trainingFormat))return;catalogFormat=button.dataset.trainingFormat as TrainingFormat;catalogLimit=catalogPageSize;paintCatalog()}
   trackedButton.onclick=()=>{if(!catalogActive()||!trackedButton.isConnected)return;catalogTracked=!catalogTracked;catalogLimit=catalogPageSize;paintCatalog()}
   clear.onclick=()=>{
    if(!catalogActive()||!clear.isConnected)return
    catalogFormat='';catalogTracked=false
    search.value='';syncQuery();settingSelect.value='';timeSelect.value='Infinity'
    updateFilters();count.focus()
   }
   paintCatalog()
  }else bindCards()
  dialog.querySelector<HTMLButtonElement>('[data-start-warmup]')?.addEventListener('click',()=>{
   if(!active()||phase!=='card'||!selected||!canWarmUp(selected))return
   phase='warmup';pausedInBackground=false;clock.reset();clock.start();render();focus()
  })
  dialog.querySelector<HTMLButtonElement>('[data-finish-warmup]')?.addEventListener('click',()=>{
   if(!active()||phase!=='warmup'||!selected)return
   clock.pause()
   const {title}=selected,seconds=clock.seconds()
   dispose()
   if(current())launch?.starterWarmup?.onFinish(title,seconds)
  })
  const startTraining=dialog.querySelector<HTMLButtonElement>('[data-start]')
  startTraining?.addEventListener('click',()=>{if(startTraining.isConnected)beginPractice()})
  const timerButton=dialog.querySelector<HTMLButtonElement>('[data-timer]')
  timerButton?.addEventListener('click',()=>{
   if(!active()||!['session','warmup'].includes(phase)||confirming||payload||saving||checking||!timerButton.isConnected||!dialog.contains(timerButton))return
   if(clock.running()){clock.pause();rest.pause()}
   else clock.start()
   pausedInBackground=false;paintTimerControls()
   timerButton.focus({preventScroll:true})
  })
  const sessionControlActive=(control:HTMLElement)=>active()&&phase==='session'&&!confirming&&!payload&&!saving&&!checking&&control.isConnected&&dialog.contains(control)
  dialog.querySelectorAll<HTMLElement>('[data-session-control]').forEach(control=>control.addEventListener('focus',()=>{if(sessionControlActive(control))sessionControl=control.dataset.sessionControl??''}))
  const viewButton=dialog.querySelector<HTMLButtonElement>('[data-court-toggle]')
  viewButton?.addEventListener('click',()=>{
   if(!sessionControlActive(viewButton)||!selected||!drillGuidePage(selected,currentDrillPractice(),courtPosition))return
   onCourt=!onCourt;if(!onCourt)rest.pause();render();dialog.scrollTop=0
   dialog.querySelector<HTMLElement>('[data-court-toggle]')?.focus({preventScroll:true})
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-court-pane]').forEach(button=>button.addEventListener('click',()=>{
   if(!sessionControlActive(button)||!onCourt||!['instructions','rounds','rest'].includes(button.dataset.courtPane??''))return
   courtPane=button.dataset.courtPane as typeof courtPane;render()
   dialog.querySelector<HTMLElement>('[data-court-pane="'+courtPane+'"]')?.focus({preventScroll:true})
  }))
  const roundRest=dialog.querySelector<HTMLButtonElement>('[data-round-rest]')
  roundRest?.addEventListener('click',()=>{
   if(!sessionControlActive(roundRest)||!onCourt||courtPane!=='rounds'||roundRest.disabled)return
   const intent=roundRest.dataset.roundRestPhase,state=rest.snapshot()
   if(!['idle','running','paused','complete'].includes(intent??''))return
   // A View rest tap can cross the deadline without asking for another rest.
   if(intent!=='running'){
    if(intent!==state.phase){paintRestCountdown(dialog,state,false,currentRoundShortcut());return}
    if(state.phase==='complete')rest.reset()
    rest.start()
   }
   courtPane='rest';sessionControl='court-rest';render()
   dialog.querySelector('[data-court-body]')?.scrollTo({top:0})
   dialog.querySelector<HTMLElement>('[data-court-pane="rest"]')?.focus({preventScroll:true})
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-rest-action]').forEach(button=>button.addEventListener('click',()=>{
   if(!sessionControlActive(button)||!onCourt||courtPane!=='rest'||button.disabled)return
   const state=rest.snapshot()
   if(button.dataset.restAction==='reset')rest.reset()
   else if(button.dataset.restAction==='toggle'){
    if(state.phase==='running')rest.pause()
    else{if(state.phase==='complete')rest.reset();rest.start()}
   }else return
   paintRestCountdown(dialog,rest.snapshot(),false,currentRoundShortcut())
   const focusTarget=button.dataset.restAction==='reset'?dialog.querySelector<HTMLButtonElement>('[data-rest-action="toggle"]'):button
   focusTarget?.focus({preventScroll:true})
  }))
  const restDuration=dialog.querySelector<HTMLSelectElement>('[data-rest-duration]')
  restDuration?.addEventListener('change',()=>{
   if(!sessionControlActive(restDuration)||!onCourt||courtPane!=='rest'||restDuration.disabled)return
   const seconds=Number(restDuration.value);if(restDurations(currentRestGuidance()).some(value=>value===seconds))rest.setDuration(seconds)
   paintRestCountdown(dialog,rest.snapshot(),false,currentRoundShortcut());restDuration.focus({preventScroll:true})
  })
  const restRound=dialog.querySelector<HTMLButtonElement>('[data-rest-round]')
  restRound?.addEventListener('click',()=>{
   if(!sessionControlActive(restRound)||!onCourt||courtPane!=='rest'||restRound.hidden||restRound.disabled||rest.snapshot().phase!=='complete')return
   const target=currentRoundShortcut();if(!target)return
   courtPane='rounds';sessionControl='';sessionField='drill-round-'+target.index;render();restoreSessionField(true)
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-court-step]').forEach(button=>button.addEventListener('click',()=>{
   if(!sessionControlActive(button)||!onCourt||courtPane!=='instructions'||!selected||!['-1','1'].includes(button.dataset.courtStep??''))return
   courtPosition=moveDrillGuide(selected,currentDrillPractice(),courtPosition,Number(button.dataset.courtStep) as -1|1)
   const page=drillGuidePage(selected,currentDrillPractice(),courtPosition)
   if(!page)return
   const position=dialog.querySelector('[data-court-position]'),instruction=dialog.querySelector('[data-court-instruction]')
   if(position)position.textContent='Instruction '+(page.index+1)+' of '+page.total
   if(instruction)instruction.textContent=page.instruction
   dialog.querySelector('[data-court-step="-1"]')?.setAttribute('aria-disabled',String(!page.previous))
   dialog.querySelector('[data-court-step="1"]')?.setAttribute('aria-disabled',String(!page.next))
   button.focus({preventScroll:true})
  }))
  const finishCourt=()=>{
   if(!active()||phase!=='session'||!onCourt||confirming||payload||saving||checking)return
   clock.pause();rest.pause();onCourt=false;sessionControl='';sessionField='rating';render();restoreSessionField(true)
  }
  const finishButton=dialog.querySelector<HTMLButtonElement>('[data-court-finish]')
  finishButton?.addEventListener('click',()=>{if(sessionControlActive(finishButton))finishCourt()})
  const instructions=dialog.querySelector<HTMLDetailsElement>('[data-instructions]');if(instructions)instructions.ontoggle=()=>{if(active()&&phase==='session'&&instructions.isConnected&&dialog.contains(instructions))instructionsOpen=instructions.open}
  const form=dialog.querySelector<HTMLFormElement>('[data-proof]')
  if(form){
   form.querySelector<HTMLTextAreaElement>('[name=note]')!.value=note
   form.addEventListener('focusin',event=>{const field=event.target;if(active()&&phase==='session'&&form.isConnected&&field instanceof HTMLElement&&field.getAttribute('name')){sessionField=field.getAttribute('name')!;sessionControl=''}})
   const capture=()=>{
    if(!active()||phase!=='session'||payload||!form.isConnected||!dialog.contains(form))return
    const fields=new FormData(form)
    rating=String(fields.get('rating')||'');note=String(fields.get('note')||'')
    context=String(fields.get('context')||'alone');feeling=String(fields.get('feeling')||'ready')
    const practice=currentDrillPractice()
    if(practice&&selected){
     practice.results=practice.results.map((_,index)=>String(fields.get('drill-round-'+index)??''))
     const target=form.querySelector<HTMLElement>('[data-medal-tally]')
     if(target){
      const progress=medalProgress(selected)
      if(target.textContent!==progress)target.textContent=progress
     }
     const feedback=drillRoundFeedback(selected,practice)
     const tally=form.querySelector<HTMLElement>('[data-drill-feedback]')
     if(tally&&tally.textContent!==feedback.text)tally.textContent=feedback.text
     form.querySelectorAll<HTMLInputElement>('[data-drill-result]').forEach(input=>{
      const invalid=input.name===feedback.field,description='training-round-help'+(invalid?' training-round-totals':'')
      if(invalid){if(input.getAttribute('aria-invalid')!=='true')input.setAttribute('aria-invalid','true')}else input.removeAttribute('aria-invalid')
      if(input.getAttribute('aria-describedby')!==description)input.setAttribute('aria-describedby',description)
     })
    }
   }
   if(drillPractice&&onCourt&&courtPane==='rounds')bindDrillTargets(form,drillPractice,()=>active()&&phase==='session'&&form.isConnected&&!payload&&!saving&&!checking&&!confirming)
   form.oninput=capture;form.onchange=capture
   const moveRoundEntry=(input:HTMLInputElement,backward=false)=>{
    if(!sessionControlActive(input)||!form.contains(input)||input.matches(':disabled'))return
    const inputs=Array.from(form.querySelectorAll<HTMLInputElement>('[data-drill-result]')),index=inputs.indexOf(input)
    if(index<0)return
    capture()
    const next=backward?inputs[Math.max(0,index-1)]:inputs[index+1]
    if(next===input)return
    if(next){sessionControl='';sessionField=next.name}else sessionControl='round-summary'
    restoreSessionField(true)
   }
   form.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing)return
    const field=event.target
    if(field instanceof HTMLInputElement&&field.matches('[data-drill-result]')){event.preventDefault();if(!event.repeat)moveRoundEntry(field,event.shiftKey)}
    else if(field instanceof HTMLElement&&field.matches('[data-drill-tally]'))event.preventDefault()
   })
   form.onsubmit=event=>{
    event.preventDefault();if(!active()||phase!=='session'||!form.isConnected||!dialog.contains(form))return
    // Some keyboards submit without a key event. Explicit Save still has a submitter.
    if(!event.submitter){const field=document.activeElement;if(field instanceof HTMLInputElement&&form.contains(field)&&field.matches('[data-drill-result]')){moveRoundEntry(field);return}if(field instanceof HTMLElement&&form.contains(field)&&field.matches('[data-drill-tally]'))return}
    capture();if(onCourt)finishCourt();else void save()
   }
  }
  const drillVersion=dialog.querySelector<HTMLSelectElement>('[data-drill-version]')
  drillVersion?.addEventListener('change',()=>{if(!active()||phase!=='card'||!selected||!drillVersion.isConnected||practiceCompletion?.isOpen()||!['control','pressure'].includes(drillVersion.value))return;drillPractice=newDrillPractice(selected,drillVersion.value as DrillPractice['version']);render();dialog.querySelector<HTMLElement>('[data-drill-version]')?.focus({preventScroll:true})})
  dialog.querySelector<HTMLButtonElement>('[data-check]')?.addEventListener('click',()=>{void checkSaved()})
 }
 const accepted=(row:TrainingSession)=>{
  if(cardFromProgress&&repeatSetup?.adjustedFrom)rememberAdjustment(owner,row,repeatSetup)
  repeatSetup=undefined
  medalTarget=undefined
  const assignmentSchedule=assignedSchedule()
  if(cardFromInbox)savedAssignmentPractice=assignmentSchedule&&assignmentCalendarKey&&selected?.id===row.cardId&&row.playerUserId===owner?{sourceKey:assignmentCalendarKey,receipt:assignmentSchedule,sessionId:row.id,sessionSummary:{drillTitle:row.drillTitle,rating:row.rating,elapsedSeconds:row.elapsedSeconds},completed:false}:null
  savedScheduledSessionId=matchPractice&&matchPractice.cardId===row.cardId?row.id:''
  if(launch?.returnTo&&row.cardId===launch.cardId&&row.playerUserId===owner)returnPractice=row
  if(row.playerUserId===owner)savedDuringVisit=true
  if(practiceModule&&selected&&practiceModule.cardIds.includes(selected.id))completed.add(selected.id)
  historyVersion++;historyBusy=false;historyError=false
  history=[row,...(history||[]).filter(r=>r.id!==row.id)].sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt)).slice(0,80)
  const prior=rememberPracticeAwards(owner,history.filter(item=>item.id!==row.id))
  const earned=rememberPracticeAwards(owner,history).filter((item,i)=>item.rank>prior[i].rank)
  challenge=weeklyChallenge(owner,history,undefined,new Date(),challenge?.challenge)
  const unlocked=challenge?.unlocked?[...earned,{...weeklyMedal,achievement:challenge.challenge.target?
   'You reached your weekly target of '+challenge.challenge.target+' hits in two rounds.':'You completed your weekly drill on two different days.'}]:earned
  const month=firstPartyBuild?monthlyGoal(owner,history):null
  const awards=month?.record()?[...unlocked,{...monthlyMedal,achievement:'You reached your monthly goal of '+month.target+' practice '+(month.target===1?'day.':'days.')}]:unlocked
  const skillMedal=firstPartyBuild?skillMonth(owner,countedPractices(owner,history,new Date()))?.record():undefined
  const medals=skillMedal?[...awards,skillMedal]:awards
  win=medals.length?practiceCelebration(medals,client,owner,active):null
  if(historyCardId)historyCardId=LEVEL_UP_CARDS.some(card=>card.id===drillHistoryKey(row))?drillHistoryKey(row):''
  const practicedRep=cardFromInbox&&inboxSection==='weeks'
   ?trainingInboxLaunches(plans??[],null).find(launch=>launch.key===inboxReturnCard&&launch.cardId===row.cardId):undefined
  const practicedCoachId=cardFromInbox&&inboxSection==='coach'
   ?trainingInboxLaunches([],coachWork??null).find(launch=>launch.key===inboxReturnCard&&launch.cardId===row.cardId)?.checkInAssignmentId:undefined
  const practicedAssignment=coachWork?.assignments.find(assignment=>assignment.id===practicedCoachId)
  const checkInReady=Boolean(practicedAssignment&&findCoachPracticeStats(practicedAssignment,[row],owner))
  if(practicedRep)savedWeekPractice={key:practicedRep.key,cardId:row.cardId,rating:row.rating,elapsedSeconds:row.elapsedSeconds}
  matchPracticeSaved=Boolean(matchPractice);matchPractice=null
  payload=null;selected=null;drillPractice=null;sessionField='note'
  onCourt=false;courtPane='instructions';courtPosition=0;sessionControl='';sessionBodyScroll=0
  phase=practiceModule?'module':cardFromInbox?'inbox':cardFromPlan?'plan':'progress'
  reviewLatest=false
  recapId=phase==='progress'&&row.playerUserId===owner?row.id:''
  notice=checkInReady?'Practice saved privately. You can add its stats to your check-in.':matchPracticeSaved?'Practice saved privately with your target.':practicedRep?'':practiceModule?'Drill saved to your account.':'Session saved to your account. Your self-rated training proof is separate from your TIQ rating.'
  if(practicedRep&&calendarRepStart&&practicedRep.key===weeklyDrillKey(calendarRepStart.planId,calendarRepStart.repId)){
   const plan=plans?.find(plan=>plan.id===calendarRepStart.planId)
   const rep=plan&&getWeeklyLevelUpPlanReps(plan).find(rep=>rep.id===calendarRepStart.repId)
   if(plan&&rep&&!rep.completedAt){
    weekPending=completionWeeklyChange(plan,rep.id,true)
    reviewingScheduledPractice=true
    inboxReturnCard=''
    coachPracticeCue=''
    assignmentPracticeRep=null;assignmentCalendarDraft=null;assignmentCalendarKey='';packPracticeRep=null
    weekPracticeRep=null
    render();focus();return
   }
  }
  render()
  if(cardFromInbox){focusInboxReturn(Boolean(practicedRep),checkInReady,Boolean(savedAssignmentPractice));return}
  const next=dialog.querySelector<HTMLElement>('[data-module-next],[data-module-complete]')
  if(next)next.focus();else focus()
 }
 const showSessionStatus=()=>{
  render()
  dialog.querySelector<HTMLElement>('.training-session-log [data-notice]')?.focus()
 }
 const save=async()=>{
  if(!active()||phase!=='session'||saving||checking||!selected||allowed!==true)return
  try{
   if(!payload){
    if(rating==='')throw Error('Choose a proof rating.')
    clock.pause()
    const sessionNote=drillSessionNote(selected,currentDrillPractice(),note,matchPractice?targetNote():'',context)
    payload=freezeTrainingSave(selected,Number(rating),sessionNote,context,feeling,clock.seconds(),'level-up-'+crypto.randomUUID(),new Date().toISOString(),sessionDirection)
   }
  }catch(error){
   payload=null;notice=error instanceof DrillResultError?error.message:'Choose a proof rating from 0 to 5 before saving.';showSessionStatus();if(error instanceof DrillResultError){sessionControl='';sessionField=error.field;restoreSessionField(true)}return
  }
  const frozen=payload,request=version
  saving=true;notice='Saving this completed session…';showSessionStatus()
  try{
   const row=await saveTrainingSession(client,owner,()=>active()&&version===request,frozen)
   if(active()&&version===request){saving=false;accepted(row)}
  }catch{
   if(!active()||version!==request)return
   saving=false;notice='Check whether this session saved before retrying.';showSessionStatus()
  }
 }
 const checkSaved=async()=>{
  if(!payload||saving||checking||!active())return
  const frozen=payload
  checking=true;notice='Checking account progress…';showSessionStatus()
  try{
   const rows=await loadTrainingHistory(client,owner,active)
   if(!active())return
   history=rows;historyComplete=true;historyError=false;checking=false
   const row=rows.find(item=>item.id===frozen.id)
   if(row&&confirmsTrainingSave(row,frozen)){accepted(row);return}
   notice='Retry the same session when your connection is ready.'
  }catch{
   if(!active())return
   checking=false;notice='Keep this session and check your progress when you’re connected.'
  }
  showSessionStatus()
 }
 const beginPractice=(quick=false)=>{
   if(!active()||phase!=='card'||allowed!==true||!selected||practiceDirections?.isOpen()||practiceCalendar?.isOpen()||practiceCompletion?.isOpen())return
   if(matchPractice){
    matchPractice.target=matchPractice.target.trim()
    if(!matchPractice.target){notice='Enter a practice target before you start.';render();dialog.querySelector<HTMLTextAreaElement>('[data-match-target]')?.focus();return}
   }
   win=null
   phase='session';instructionsOpen=false;pausedInBackground=false;openInboxFolds.delete('court-coach-cue');openInboxFolds.delete('court-pack-focus');openInboxFolds.delete('court-week-focus');openInboxFolds.delete('court-assignment-focus');openInboxFolds.delete('court-assignment-schedule')
   const mode=selectedDrillVersion(selected,currentDrillPractice())
   drillPractice=newDrillPractice(selected,mode?.id);sessionField='note'
   onCourt=quick&&Boolean(mode);courtPane='instructions';courtPosition=0;sessionControl='';sessionBodyScroll=0;coachingOpen=false
   context=mode?.requiresPartner?'partner':initialTrainingContext(selected)
   if(cardFromProgress&&repeatSetup?.id===selected.id&&repeatSetup.version===mode?.id&&
    (!mode.requiresPartner||repeatSetup.context!=='alone'))context=repeatSetup.context
   rating='';note='';feeling='ready'
   clock.reset();clock.start();rest.setDuration(currentRestGuidance()?.seconds??60);notice='';render();focus()
   if(!historyComplete)void readHistory()
  }
 const quickId=scheduledStart?.startNow&&scheduledContext?scheduledFocus?.cardId:launch?.startNow?launch.cardId:undefined
 let quickPending=Boolean(quickId&&selected)
 const readAccess=async()=>{
  if(accessBusy||!active())return
  accessBusy=true;accessError=false
  const paintAccess=()=>{
   if(phase==='plan'){
    const access=dialog.querySelector<HTMLElement>('[data-direction-access]')
    if(access){
     access.innerHTML=trainingAccessHtml()
     access.querySelector<HTMLButtonElement>('[data-access]')?.addEventListener('click',()=>{void readAccess()})
    }
    const create=dialog.querySelector<HTMLButtonElement>('[data-direction-week]')
    if(create)create.hidden=allowed!==true
   }else if(phase!=='warmup'&&phase!=='match-focus'&&phase!=='catalog'&&phase!=='modules'&&phase!=='module')render()
  }
  paintAccess()
  try{
   const value=await trainingAccess(client,owner,active)
   if(active())allowed=value
  }catch{
   if(active()){allowed=null;accessError=true}
  }finally{
   if(active()){
    accessBusy=false
    const startNow=quickPending&&allowed===true&&phase==='card'&&selected?.id===quickId&&
     !document.hidden&&dialog.open&&!practiceCalendar?.isOpen()&&!practiceDirections?.isOpen()
    quickPending=false
    if(startNow)beginPractice(true)
    else paintAccess()
   }
  }
 }
 const readHistory=async()=>{
  if(historyBusy||!active())return
  const request=++historyVersion
  historyBusy=true;historyError=false
  if(phase==='progress')render()
  try{
   const rows=await loadTrainingHistory(client,owner,active)
   if(active()&&request===historyVersion){history=rows;rememberPracticeAwards(owner,rows);challenge=weeklyChallenge(owner,rows,undefined,new Date(),challenge?.challenge);historyComplete=true}
  }catch{
   if(active()&&request===historyVersion)historyError=true
  }finally{
   if(active()&&request===historyVersion){
    historyBusy=false
    if(phase==='progress')render()
   }
  }
 }
 const readPlans=async()=>{
  if(plansBusy||!active())return
  const request=++plansVersion
  const target=calendarRepStart?.planId===requestedPlanId?calendarRepStart:undefined
  const resume=resumeCalendarRep
  let launchKey:string|undefined
  let revealRep:CalendarWeeklyRep|undefined
  plansBusy=true;plansError=false
  if(phase==='inbox')render()
  try{
   const rows=await (target?loadTrainingWeek(client,owner,active,target):loadTrainingPlans(client,owner,active))
   if(!active()||request!==plansVersion)return
   plans=rows
   syncCalendarWeeklyRepProgress(owner,rows)
   if(resume&&target){
    resumeCalendarRep=false
    const [week]=rows
    if(week){
     if(getWeeklyLevelUpPlanProgress(week).nextRep?.id!==target.repId)openInboxFolds.add(JSON.stringify(['week-reps',week.id]))
     if(weeksStart?.reviewRep){
      if(getWeeklyLevelUpPlanReps(week).some(rep=>rep.id===target.repId))revealRep=target
      else notice='This rep is no longer in the saved week.'
     }else launchKey=weeklyDrillKey(week.id,target.repId)
    }
   }
  }catch{if(active()&&request===plansVersion){plans=null;plansError=true}}
  finally{
   if(active()&&request===plansVersion){
    plansBusy=false
    if(phase==='inbox'){
     const resumeKey=inboxSection==='weeks'?launchKey:undefined
     if(!resumeKey||!openInboxDrill(resumeKey)){
      if(resumeKey)notice='This rep’s drill is unavailable in the saved week.'
      render()
      if(revealRep&&inboxSection==='weeks')focusSavedWeek(revealRep.planId,undefined,revealRep.repId)
     }
    }
   }
  }
 }
 const readCoach=async(keepPracticeFocus=false)=>{
  if(coachBusy||!active())return
  const request=++coachVersion
  coachBusy=true;coachError=false
  if(phase==='inbox'){render();if(keepPracticeFocus)focusAssignmentCompletion()}
  try{
   const rows=await loadTrainingCoachWork(client,owner,active)
   if(active()&&request===coachVersion)coachWork=rows
  }catch{
   if(active()&&request===coachVersion){coachWork=null;coachError=true}
  }finally{
   if(active()&&request===coachVersion){
    coachBusy=false
    if(phase==='progress'&&weekOpen&&!weekLoading)render()
    if(phase==='inbox'){
     render()
     if(keepPracticeFocus)focusAssignmentCompletion()
     else if(focusRequestedFeedback&&inboxSection==='coach'){
      const feedback=dialog.querySelector<HTMLElement>('[data-coach-feedback-focus]')
      const target=feedback??dialog.querySelector<HTMLElement>('[data-coach-refresh]')
      target?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true})
     }else if(requestedAssignmentId&&inboxSection==='coach'){
      if(pendingChallenge&&coachWork&&!coachError){
       const revision=pendingChallenge
       pendingChallenge=undefined
       const assignment=trainingAssignmentQueue(coachWork,new Date()).active.find(row=>row.id===requestedAssignmentId&&row.updatedAt===revision)
       const launch=assignment&&coachWork.links.some(link=>link.id===assignment.studentLinkId&&link.status!=='paused')&&
        trainingInboxLaunches([],coachWork).find(item=>item.checkInAssignmentId===assignment.id)
       if(launch&&openInboxDrill(launch.key))return
       notice='This challenge changed. Review your latest assignments before practicing.'
       render()
      }
      const target=dialog.querySelector<HTMLElement>('[data-coach-assignment-focus]')
      target?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true})
     }
    }
    if(!coachError)focusRequestedFeedback=false
   }
  }
 }
 const showSavedWeek=(saved:WeeklyLevelUpPlan,message='')=>{
  const otherWeeks=(plans??[]).filter(plan=>plan.id!==saved.id&&(plan.identitySlug!==saved.identitySlug||plan.weekStart!==saved.weekStart))
  plans=[saved,...otherWeeks].slice(0,SAVED_WEEK_LIST_LIMIT)
  requestedPlanId=saved.id;plansError=false;notice=message
  weekPending=null;weekBusy=false;weekAttempted=false;weekConflict=false;weekLeaving=false;weekNotice='';reviewingScheduledPractice=false
  plansVersion++;plansBusy=false;phase='inbox';inboxSection='weeks';inboxLoaded=true
  syncCalendarWeeklyRepProgress(owner,[saved])
  render()
  focusSavedWeek(saved.id)
  if(!calendarRepStart&&!coachWork&&!coachBusy)void readCoach()
 }
 const openDirectionWeek=async(button:HTMLButtonElement)=>{
  if(!active()||allowed!==true||!choices.active||button.getAttribute('aria-disabled')==='true')return
  const slug=choices.active
  const current=()=>active()&&button.isConnected&&phase==='plan'&&choices.active===slug
  const feedback=dialog.querySelector<HTMLElement>('[data-week-lookup-error]')!
  const idleLabel=button.textContent
  feedback.textContent='';button.textContent='Checking this week…';button.setAttribute('aria-disabled','true')
  try{
   const change=newWeeklyChange(slug)
   const rows=await loadTrainingPlans(client,owner,current)
   let saved=rows.find(plan=>plan.identitySlug===slug&&plan.weekStart===change.plan.weekStart)
   if(!saved&&rows.length===SAVED_WEEK_LIST_LIMIT)saved=await findSavedWeeklyPlan(client,owner,current,change)??undefined
   if(!current())return
   plans=rows
   if(saved){showSavedWeek(saved);return}
   plansVersion++;plansBusy=false;plansError=false
   weekPending=change;weekAttempted=false;weekConflict=false;weekNotice='';render();focus()
  }catch{
   if(current())feedback.textContent='Couldn’t check this week. Try again.'
  }finally{
   if(button.isConnected){button.textContent=idleLabel;button.removeAttribute('aria-disabled')}
  }
 }
 const finishWeekChange=(saved:WeeklyLevelUpPlan)=>{
  const change=weekPending
  if(!change)return
  const message=reviewingScheduledPractice?'Practice saved privately. Rep marked done.':change.kind==='create'?'Your private weekly plan is saved.':change.completed?'Rep marked done.':'Rep reopened.'
  showSavedWeek(saved,message)
 }
 const showWeekStatus=()=>{
  render()
  dialog.querySelector<HTMLElement>('[data-week-status]')?.focus()
 }
 const sendWeekChange=async()=>{
  if(!weekPending||weekBusy||!active()||weekConflict)return
  const frozen=weekPending
  weekBusy=true;weekAttempted=true;weekNotice='Saving your week…';showWeekStatus()
  try{
   const saved=await saveWeeklyChange(client,owner,active,frozen)
   if(active())finishWeekChange(saved)
  }catch(error){
   if(!active())return
   weekBusy=false;weekConflict=error instanceof WeeklyChangeError&&error.conflict
   weekNotice=weekConflict?'This week changed. Check the saved week before applying the change.':'Check whether your change saved before trying again.'
   showWeekStatus()
  }
 }
 const checkWeekChange=async()=>{
  if(!weekPending||weekBusy||!active())return
  const frozen=weekPending
  weekBusy=true;weekNotice='Checking the current saved week…';showWeekStatus()
  try{
   const found=frozen.kind==='create'?await findSavedWeeklyPlan(client,owner,active,frozen):await checkWeeklyChange(client,owner,active,frozen)
   if(!active())return
   if(found){
    if(frozen.kind==='create'&&!weeklyChangeMatches(frozen,found))showSavedWeek(found,'Opened the plan already saved for this week.')
    else finishWeekChange(found)
    return
   }
   weekNotice='Discard and refresh to review the latest saved week before trying again.'
  }catch{
   if(!active())return
   weekNotice='Keep this change and check the saved week when you’re connected.'
  }
  weekBusy=false;showWeekStatus()
 }
 const renderWeekChange=()=>{
  if(!weekPending||!active())return
  const change=weekPending
  const creating=change.kind==='create'
  const receipt=reviewingScheduledPractice?savedWeekPractice:undefined
  const title=receipt?'Finish this rep':creating?'Review this week’s plan':change.completed?'Mark this rep done?':'Reopen this rep?'
  const action=creating?'Save this week':change.completed?'Mark rep done':'Reopen rep'
  const week=`<time datetime="${html(change.plan.weekStart)}">${html(formatWeekdayDate(change.plan.weekStart))}</time>`
  dialog.innerHTML=`<header class="training-inbox-header week-change-header">
   <div><small class="stat-eyebrow">${receipt?'Scheduled practice':'Saved weeks'}</small><h1 tabindex="-1">${weekLeaving?'Leave this plan change?':title}</h1></div>
   ${weekLeaving?'':`<button type="button" class="secondary" data-week-close aria-label="Close Level Up" ${weekBusy?'disabled':''}>Close</button>`}
  </header>
  ${weekLeaving?`
   <p>Your change may already be saved. Refresh your saved week to check before applying it again.</p>
   <div class="week-change-actions"><button type="button" data-week-keep>Keep this change</button><button type="button" class="secondary" data-week-leave>Discard and close</button></div>`:`
   <div class="week-change-summary">
    <small class="stat-eyebrow">Week of ${week}</small>
    <h2>${creating?html(trainingIdentity(change.plan.identitySlug)?.title.replace(/^The /,'')??'Your practice plan'):html(change.title)}</h2>
    ${receipt?trainingWeekPracticeReceiptHtml(receipt):creating?`<p>Private plan · ${change.plan.reps.length} reps</p><ol>${change.plan.reps.map(rep=>`<li>${html(rep.title)}</li>`).join('')}</ol>`:`<p>Status after saving <strong>${change.completed?'Complete':'Open'}</strong></p>`}
   </div>
   ${receipt?'<p>Your practice log stays private.</p>':''}
   ${creating?'':`<p>${change.plan.sharedWithCoach?'Your coach can see this rep’s updated status in the shared week.':'This updates your progress for the saved week.'}</p>`}
   <p class="week-change-status" data-week-status tabindex="-1" role="status">${html(weekNotice)}</p>
   <div class="week-change-actions">
    ${weekAttempted?`<button type="button" data-week-check ${weekBusy?'disabled':''}>Check current saved week</button>`:''}
    <button type="button" data-week-save ${weekAttempted?'class="secondary"':''} ${weekBusy||weekConflict?'disabled':''}>${weekBusy?'Working…':weekAttempted?'Retry same change':action}</button>
    <button type="button" class="secondary" data-week-cancel ${weekBusy?'disabled':''}>${weekAttempted?'Discard change and refresh':receipt?'Keep rep open':'Cancel change'}</button>
   </div>`}`
  dialog.querySelector('[data-week-save]')?.addEventListener('click',()=>{void sendWeekChange()})
  dialog.querySelector('[data-week-check]')?.addEventListener('click',()=>{void checkWeekChange()})
  dialog.querySelector('[data-week-close]')?.addEventListener('click',requestClose)
  dialog.querySelector('[data-week-keep]')?.addEventListener('click',()=>{weekLeaving=false;render();focus()})
  dialog.querySelector('[data-week-leave]')?.addEventListener('click',returnToLaunch)
  dialog.querySelector('[data-week-cancel]')?.addEventListener('click',()=>{
   const refresh=weekAttempted
   weekPending=null;weekAttempted=false;weekConflict=false;weekNotice='';reviewingScheduledPractice=false
   if(refresh){
    phase='inbox';inboxSection='weeks';plansVersion++;plansBusy=false;render();void readPlans()
    if(!inboxLoaded){inboxLoaded=true;void readCoach()}
    focus()
   }else{
    render()
    if(change.kind==='completion')focusSavedWeek(change.plan.id,JSON.stringify([change.plan.id,change.repId]))
    else dialog.querySelector<HTMLButtonElement>('[data-direction-week]')?.focus()
   }
  })
 }
 const visibility=()=>{
  if(document.visibilityState!=='hidden')return
  const wasRunning=clock.running();clock.pause();rest.pause()
  if(active()){pausedInBackground=wasRunning||pausedInBackground;paintTimerControls()}
 }
 const tick=setInterval(()=>{if(!active()){dispose();return}paintSessionClock();paintRestCountdown(dialog,rest.snapshot(),Boolean(payload)||saving||checking,currentRoundShortcut())},1000)
 document.addEventListener('visibilitychange',visibility);dialog.oncancel=e=>{e.preventDefault();if(confirming){confirming=false;render();restoreSession()}else requestClose()};document.body.append(dialog);render();dialog.showModal();focus();void readAccess();if(scorecardStart&&!savedFocus)void loadMatchPick();if(openPlanner)void toggleSuggestions();else if(!scorecardStart&&!calendarRepStart&&!scheduledFocus)void readHistory();if(phase==='inbox'){inboxLoaded=true;void readPlans();if(!calendarRepStart)void readCoach()}return {dispose,isOpen:()=>!disposed,back:requestClose}
}
