import {feedbackPractice} from './training-inbox-view'
import {practiceTimeEditor,practiceTimeMarkup} from './week-availability'
import {practicePlan,weekAssignments} from './weekly-practice-plan'
import {mountWeekImpact} from './coach-match-impact'
import {linkedDrills} from './tiq-coach-loop'
import {drillRequest} from './coach-practice-request'
import {mountCoachSelection} from './tiq-coach-draft'
import {mountWeekSwap} from './week-swap-view'
import {partnerPractice,practiceInvitation,weekPartnerDrill,type PartnerLaunch} from './weekly-practice-invite'
import {chatSheetButtonIcon} from './chat-sheet-ui'
import type {DrillSwap,PlanDrill} from './weekly-drill-swap'
import {adaptiveWeek,weekCalendarTarget} from './adaptive-week'
import type {WeekPracticeImpact} from './week-practice-impact'
import {plays} from './match-tactics'
import {progressMatches} from './tiq-practice-progress'
import {practiceReminder,revisitTiming,type WeeklyMatchPlan} from './weekly-match-focus'
import websiteUi from '../generated/website-ui.json'
import {drillGamePlan} from './tiq-game-plan'
import './week-focus.css'
import {weeklyHighlightsHtml,weeklyResultsHtml,practiceRetryTarget} from './drill-progress'
import {weeklyLeaderboardHtml,reopenLeaderboard} from './weekly-leaderboard'
import {bindMatchFollowups,type WeekMatchSource} from './weekly-match-followup'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {initialTrainingContext} from './level-up-model'
import {medalCelebration,playerMedals} from './player-medals'
import {Share} from '@capacitor/share'
import type {SupabaseClient} from '@supabase/supabase-js'
import {drillWeek,saveWeeklyGoal,weeklyGoalChoice,weeklyGoalOptions} from './weekly-drill-goal'
import {mountRecapReminder} from './recap-reminder'
import {reviewWeek} from './week-booking-view'
import {moveWindow,practiceMoves} from './week-move'
import {movePrompts,reviewMove} from './week-move-view'
import type {WeekPick} from './week-booking'
import {practiceDates,recentRoutine,type PracticeDatePicker} from './month-practice'
import {monthPriorities} from './month-story'
import {bindMonthPriorities,closeMonthRequest} from './month-priority-view'
import './month-story.css'
import {monthPerformance,monthPerformanceHtml} from './month-performance'
import {bindMonthSkills} from './month-skill-results'
import {monthImpact} from './month-impact'
import {mountMonthImpact} from './month-impact-view'
import {bindMonthFeedback,monthCourtReport} from './month-court-report'
import type {PlanCheckIn} from './development-coach'
import {mountDevelopmentPlan} from './development-plan-view'
import {loadCalendarSources} from './calendar-practices-data'
import {requestPlayerPractices} from './player-practices-data'
import {practiceRecord,scoredRounds} from './practice-insights'
import {activeDayChallenge,monthBests,periodTotals,remainingActiveDays} from './player-performance'
import {calendarOccurrences,localCalendarDate,shiftCalendarDay} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import {html} from './match-details'
import {loadPersonalMatches} from './personal-match-data'
import {starterResult} from './starter-tiq'
import {loadTiqAccount} from './tiq-account-data'
import {loadTrainingCoachWork,trainingCoachFeedback,type TrainingCoachWork} from './training-inbox-data'
import {challengeStore} from './weekly-challenge'
import {weekArtwork,weekCard,type WeekStat} from './player-week-card'
import {exportCoachFile} from './native-coach-files'

const label=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})

function impactPath(plan:WeeklyMatchPlan,impact:WeekPracticeImpact,assigned:boolean,canOpen:boolean){
 const {practice,verdict,day,previous,history}=impact
 const {skill,format}=plan
 const held=verdict==='Held up'
 const repeat=practiceReminder(plan)
 const score=practice.clean+'/'+practice.attempts
 const rows=[{day,answer:verdict},...history]
 const title=skill.skill+' · '+(format==='singles'?'Singles':'Doubles')
 const summary=history.length?'Last '+rows.length+' reviews':previous?'Compare reviews':'How it works'
 const prior=previous&&!history.some(row=>row.day===previous.day)
 const cue=held?(impact.detail??plays[skill.id][format]):assigned?'Your coach has this drill in your plan.':''
 return `<div class="week-path impact-path" data-focus-stage="${plan.step}" role="group" aria-label="Practice impact">
  <div class="week-path-title"><div><small>Practice impact</small><strong>${html(title)}</strong></div>
   <div aria-hidden="true">${websiteUi.icons.progress}</div></div>
  <div class="impact-track">
   <div><time datetime="${practice.day}">${label(practice.day)} · Drill</time><b>${score}</b></div>
   <div><time datetime="${day}">${label(day)} · Match</time><b>${verdict}</b></div>
  </div>
  ${held?`<p><b>Next ${format} match</b> ${html(cue)}</p>`:cue?`<p>${cue}</p>`:''}
  <details class="impact-reviews">
   <summary>${summary}</summary>
   <p>${html(skill.drill.title)} · ${format}</p>
   <p>Last drill · ${score} on ${label(practice.day)}</p>
   ${repeat?`<p>${html(repeat.revisit.reason)}</p>`:''}
   ${prior?`<div>Before practice · ${label(previous.day)}<b>${previous.answer}</b></div>`:''}
   ${rows.map(row=>`<div><time datetime="${row.day}">${label(row.day)}</time><b>${row.answer}</b></div>`).join('')}
   <p>Only the first ${format} match after a practice day counts. Each match counts once.</p>
   ${canOpen?`<button type="button" class="secondary" data-impact-scorecard>View ${label(day)} scorecard</button><div role="status"></div>`:''}
  </details>
 </div>`
}

function matchFocusHtml(plan:WeeklyMatchPlan,canReview:boolean,assigned:boolean){
 const {step,skill,format,date}=plan
 const repeat=practiceReminder(plan)
 const pending=step==='practice'
 const review=step==='review'
 const held=step==='held'
 const eyebrow=repeat?.step==='practice'?(repeat.revisit.due?'Time to revisit':'Practice priority'):
  repeat?'Ready for play':pending?'Match focus':held?'Your review':'Practice complete'
 const title=pending?skill.skill+' · '+format:held?skill.skill+' held up':review?'How did it go?':'Next '+format+' match'
 const stages=[label(date),pending?'Next':plan.result.clean+'/'+plan.result.attempts,
  held?label(plan.day):review?label(plan.card.match_date):pending?'Later':'Next']
 const cue=pending?(assigned?'Your coach has this drill in your plan.':repeat?revisitTiming(repeat):''):
  repeat?repeat.revisit.cue+' '+revisitTiming(repeat):
  held?'You picked '+skill.skill.toLowerCase()+' as a strength in your next '+format+' match.':
  review?'Did your '+skill.skill.toLowerCase()+' hold up in '+format+'?':
  (drillGamePlan(skill.drill.id,format)?.first??skill.target)+' Rate your '+skill.skill.toLowerCase()+' afterward.'
 return `<div class="week-path" data-focus-stage="${step}">
   <div class="week-path-title">
    <div><small>${eyebrow}</small>
     <strong>${html(title)}</strong></div>
    <div aria-hidden="true">${pending?websiteUi.icons.catalog:held?websiteUi.icons.progress:websiteUi.icons.matchup}</div>
   </div>
   ${repeat&&pending?`<span class="week-review-count">${html(repeat.revisit.reason)}</span>`:''}
   <ol role="list" aria-label="Your match focus">${stages.map((stage,i)=>`<li${!held&&i===(pending?1:2)?' aria-current="step"':''}>
    <b>${['Review','Drill','Match'][i]}</b>${html(stage)}</li>`).join('')}</ol>
   ${pending?'':`<span>${html(skill.drill.title)} · ${label(plan.result.day)}</span>`}
   ${cue?`<p>${html(cue)}</p>`:''}
   ${review&&!canReview?'<span>Open the scorecard in My Lab to rate it.</span>':''}
   ${review&&canReview?`<button type="button" data-week-review>Review ${label(plan.card.match_date)} match</button><div role="status"></div>`:''}
  </div>`
}

const priorityPick=(key:string)=>key==='week-pick-month'||key.startsWith('week-pick-month-')
export const isMonthlyPick=(key:string)=>priorityPick(key)||key==='week-pick-development'||key.startsWith('week-pick-skill-')
export const isReportPick=(key:string)=>isMonthlyPick(key)||key.startsWith('week-pick-result-')||key.startsWith('week-pick-rank-')

// Keep the player's private practice results outside both sharing paths.
async function teamWeek(client:SupabaseClient,owner:string,current:()=>boolean,start:string,today:string,calendar:Awaited<ReturnType<typeof loadCalendarSources>>){
 const {practices}=calendar
 if(!practices)throw Error('Practice dates unavailable')
 const dates=practices.filter(p=>p.status!=='cancelled'&&p.date>=start&&p.date<=today)
 const scopes=new Map(dates.map(({scope})=>[JSON.stringify([scope.leagueName,scope.teamName,scope.flight]),scope]))
 // Bound the extra work for multi-team accounts, regardless of calendar size.
 const lists=await Promise.all([...scopes.values()].slice(0,3).map(async scope=>{
  const {practices}=await requestPlayerPractices(client,owner,current,scope)
  return practices.filter(p=>p.status!=='cancelled'&&p.date>=start&&p.date<=today&&dates.some(d=>d.id===p.id))
 }))
 const items=[...new Map(lists.flat().map(p=>[p.id,p])).values()]
 const marked=items.filter(p=>typeof p.mine.attended==='boolean')
 const record=practiceRecord(items.flatMap(scoredRounds))
 return {marked:marked.length,attended:marked.filter(p=>p.mine.attended).length,record,partial:items.length<dates.length}
}

export function bindPlayerWeekRecap(dialog:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,history:TrainingSession[],bindCards:(root:HTMLElement)=>void,bindSchedule:(root:HTMLElement,id:string,title:string,target:string,changed:()=>void,assignmentId?:string,pickDates?:PracticeDatePicker)=>void,openAssignment:(id:string,feedback?:{work:TrainingCoachWork;key?:string})=>void,checkIn:(id:string,updatedAt:string,button:HTMLButtonElement,review?:PlanCheckIn)=>void,returnToResult='',focusPlan=false,invitePartner?:PartnerLaunch,matchSource?:WeekMatchSource){
 const fold=dialog.querySelector<HTMLDetailsElement>('[data-player-week]')
 const body=fold?.querySelector<HTMLElement>('[data-week-content]')
 if(!fold||!body)return
 let loading=false,loaded=false,generation=0
 fold.ontoggle=()=>{
  if(!fold.open){
   closeMonthRequest(body)
   const feedback=body.querySelector<HTMLDetailsElement>('.month-feedback')
   if(feedback)feedback.open=false
   return
  }
  if(!loading&&!loaded)void load()
 }
 const load=async(retryMonthly?:boolean)=>{
  if(!active()||!fold.isConnected||!fold.open)return
  const run=++generation
  const current=()=>run===generation&&active()&&fold.isConnected
  loading=true
  loaded=false
  body.innerHTML='<p role="status" tabindex="-1">Checking your week…</p>'
  if(retryMonthly!==undefined)body.querySelector<HTMLElement>('[role=status]')!.focus({preventScroll:true})
  const now=new Date(),today=localCalendarDate(now)
  const week=drillWeek(owner,history,now)
  const {start,sessions}=week
  const upcoming=now.getDay()===0?drillWeek(owner,history,now,true):undefined
  let planning=focusPlan&&upcoming?upcoming:week
  const within=(date:string)=>date>=start&&date<=today
  const minutes=Math.round(sessions.reduce((sum,row)=>sum+row.elapsedSeconds,0)/60)
  // One snapshot covers recent unlogged drills, the next seven days and
  // the extra match day needed to keep a pre-match practice light.
  const windowRange=moveWindow(today)
  const loadDates=()=>loadCalendarSources(client,owner,current,windowRange).catch(()=>null)
  const calendar=loadDates()
  const practices=calendar.then(data=>data&&teamWeek(client,owner,current,start,today,data)).catch(()=>null)
  const [log,tiq,work]=await Promise.all([
   loadPersonalMatches(client,owner,current).catch(()=>null),
   loadTiqAccount(client,owner,current).catch(()=>null),
   loadTrainingCoachWork(client,owner,current).catch(()=>null)
  ])
  if(!current())return
  const matches=log?.matches.filter(row=>within(row.match_date))??[]
  const wins=matches.filter(row=>row.outcome==='Won').length
  const cutoff=log?.more?log.matches.at(-1)?.match_date??today:''
  const partial=cutoff>=start
  const record=log?(partial?'Latest ':'')+wins+'W · '+(matches.length-wins)+'L':'Unavailable'
  const assessments=tiq?.items.filter(item=>item.date<=today)??[]
  const latest=assessments[0],prior=assessments.find(item=>item.date<start)
  const rating=latest&&within(latest.date)?'Self-rated TiQ · '+(prior?starterResult(prior.answers).score+' → ':'')+starterResult(latest.answers).score+'/10':''
  const feedback=work&&trainingCoachFeedback({...work,assignments:work.assignments.filter(a=>
   work.links.some(link=>link.id===a.studentLinkId&&link.status==='active'))})
  const cue=feedback&&feedback.sortTime<=now.getTime()&&within(localCalendarDate(new Date(feedback.sortTime)))?
   feedback.review.nextFocus||feedback.review.note:''
  const followUp=cue&&feedback?.review.nextFocus?feedbackPractice(feedback.assignment):null
  const replay=followUp&&!followUp.isPack?followUp.drills[0]:undefined
  const earned=challengeStore(owner).read().wins.has(start)
  const range=start===today?label(today):label(start)+' – '+label(today)
  const count=sessions.length+(sessions.length===1?' session':' sessions')
  const training=count+' · '+minutes+' min'
  const limited=history.length>=80&&sessions.length===history.length
  const dates=history.filter(row=>row.playerUserId===owner&&Date.parse(row.completedAt)<=now.getTime())
   .map(row=>({day:localCalendarDate(new Date(row.completedAt)),seconds:row.elapsedSeconds}))
  const trainingCutoff=history.length>=80?dates.map(row=>row.day).sort()[0]??today:''
  const previousStart=shiftCalendarDay(start,-7),previousEnd=shiftCalendarDay(today,-7)
  const prev=periodTotals(dates,log?.matches??[],previousStart,previousEnd)
  const monthStart=today.slice(0,8)+'01'
  const court=monthCourtReport(dates,log?.matches??null,now,cutoff,trainingCutoff,work)
  const month=court.totals
  const monthRange=label(monthStart)+' – '+label(today)+', '+today.slice(0,4)
  const monthLimited=court.limited
  const best=monthLimited?null:monthBests(dates,log?.matches??[],today)
  const maxDays=new Date(Date.UTC(now.getFullYear(),now.getMonth()+1,0)).getUTCDate()
  const journey=new Map<string,string[]>()
  const milestone=(date:string,text:string)=>{
   if(date>=monthStart&&date<=today)journey.set(date,[...(journey.get(date)??[]),text])
  }
  assessments.forEach((item,i)=>{
   const before=assessments[i+1]
   milestone(item.date,'Self-rated TiQ '+(before?starterResult(before.answers).score+' → ':'')+starterResult(item.answers).score+'/10')
  })
  if(earned&&start>=monthStart)milestone(start,'Court Star · Week of '+label(start))
  for(const date of new Set(dates.map(s=>s.day))){
   const drills=dates.filter(d=>d.day===date)
   milestone(date,drills.length+' drill'+(drills.length===1?'':'s')+' · '+Math.round(drills.reduce((sum,d)=>sum+d.seconds,0)/60)+' min')
  }
  for(const row of log?.matches??[])milestone(row.match_date,(row.format==='doubles'?'Doubles':'Singles')+' · '+row.outcome)
  const timeline=[...journey].sort(([a],[b])=>b.localeCompare(a))
  const performance=monthPerformance(owner,history,now,tiq)
  const posted=matchSource?.posted()??[]
  const impact=monthImpact(owner,history,log,now,posted)
  const picks=monthPriorities(performance,court,impact)
  const canAsk=!!(tiq&&tiq.owner===owner&&tiq.student===null&&tiq.coaches.length&&matchSource?.compose)
  const scores=performance.trend
  const monthRating=scores.length?'Self-rated TiQ · '+(scores.length>1?scores[0].score+' → ':'')+scores.at(-1)!.score+'/10':''
  const formStart=shiftCalendarDay(today,-27)
  const {recent,form,suggestion,next,suggestions,matchPlan,impact:practiceImpact}=adaptiveWeek(owner,history,now,week,log?[...posted,...log.matches]:[],cutoff>=formStart,
   latest&&latest.date>=formStart?latest.answers:undefined,cutoff,trainingCutoff)
  const assignments=weekAssignments(work,now,shiftCalendarDay(start,6),{owner,history})
  const card=next&&!assignments.some(a=>a.ids.includes(next.id))&&LEVEL_UP_CARDS.find(item=>item.id===next.id)
  const focused=matchPlan?.step==='practice'&&!!card&&card.id===matchPlan.skill.drill.id
  const reminder=focused&&tiq?.coaches.length&&matchSource?.compose?practiceReminder(matchPlan):undefined
  const path=matchPlan&&practiceImpact?impactPath(matchPlan,practiceImpact,!focused,!!matchSource):
   matchPlan?matchFocusHtml(matchPlan,!!matchSource,!focused):''
  const diff=minutes-prev.minutes
  const shareable=matches.length||sessions.length||earned||rating
  const unavailable=[!log&&'Match log',!tiq&&'TiQ',!work&&'Coach feedback'].filter(Boolean)
  body.innerHTML=`<div class="recap-period" role="group" aria-label="Report period">
    <button type="button" class="secondary" aria-label="This week" aria-pressed="true">Week</button>
    <button type="button" class="secondary" aria-label="This month" aria-pressed="false">Month</button>
   </div>
   <div class="recap-retry" data-recap-retry hidden>
    <span role="status"></span><button type="button" class="secondary">Try again</button>
   </div>
   <div data-week-only>
    <button type="button" class="secondary" data-development-link hidden></button>
   <div class="training-snapshot">
    <small class="stat-eyebrow">${range}</small>
    <div class="player-week-stats">
     <b>${minutes} <span>min</span></b>
     <span>${count} · ${!log?'Match log unavailable':matches.length||partial?record:'No matches'}</span>
    </div>
    ${matchSource?.weeklyReport?'<button type="button" class="secondary" data-open-weekly-report aria-haspopup="dialog">Weekly report <span aria-hidden="true">›</span></button>':''}
   </div>
   ${!focused&&path?`<section class="week-match-focus" aria-label="Match focus">${path}</section>`:''}
   ${next&&card?`<section class="week-next" aria-label="Next practice">
    ${focused?path:`<small>${html(next.reason)}</small>`}
    <strong>${html(card.title)} · ${card.durationMinutes} min</strong>
    ${next.evidence?`<span class="pick-evidence">${html(card.playbook!.countLabel)}<br>
     ${next.weekEvidence?'Week to week\u00a0· '+html(next.weekEvidence):''}
     ${next.weekEvidence===next.evidence?'':(next.weekEvidence?'<br>Recent practices\u00a0· ':'')+html(next.evidence)}</span>`:''}
    ${!focused&&next.context?`<p>${html(next.context)}</p>`:''}
    <p>${html(next.target)}</p>
    ${focused&&!next.completed?'':`<span>This drill · ${limited&&!next.completed?'No sessions in loaded history':(limited?'At least ':'')+next.completed+' session'+(next.completed===1?'':'s')+' this week'}</span>`}
    <button type="button" data-progress-control="week-pick-next" data-card="${html(card.id)}" data-history-version="${next.version}"
     data-repeat-setting="${html(next.setting||initialTrainingContext(card))}" data-skill-cue="${html(next.target)}">${next.action}</button>
    <button type="button" data-recap-book aria-haspopup="dialog">Schedule practice</button>
    <div data-week-receipt role="status"></div>
   </section>`:''}
   ${reminder?`<details class="week-request"><summary>Ask my coach</summary>
    <p>Match notes and opponents stay private.</p>
    <div data-request-panel></div></details>`:''}
   <div data-week-impact></div>
   ${rating?`<p class="week-rating">${rating}</p>`:''}
   ${cue&&feedback?`<section class="week-feedback" aria-label="Coach feedback">
    <small>Coach feedback · ${label(localCalendarDate(new Date(feedback.sortTime)))}</small>
    <strong>${html(feedback.assignment.title)}</strong>
    ${feedback.review.note&&feedback.review.note!==feedback.review.nextFocus?`<p>${html(feedback.review.note)}</p>`:''}
    ${feedback.review.nextFocus?`<div class="player-week-cue"><b>Next practice</b><p>${html(feedback.review.nextFocus)}</p></div>`:''}
    <button type="button" class="secondary" data-week-feedback>${replay?'Practice '+html(replay.title):'Open feedback'}</button>
    <div role="status"></div>
   </section>`:''}
   <div class="lab-week-goal"><h2>Your training plan</h2>
    ${upcoming?`<div class="plan-period" role="group" aria-label="Training dates">
     <button type="button" class="secondary">This week</button><button type="button" class="secondary">Next week</button>
    </div><b data-plan-range></b>`:''}
    <label>Weekly drill goal<select aria-label="Weekly drill goal"></select></label>
    <progress aria-label="Drill sessions completed"></progress><small role="status" data-goal-status></small>
    <small data-auto-goal></small>${practiceTimeMarkup}<div data-drill-plan>Checking dates…</div></div>
   ${weeklyHighlightsHtml(owner,history,now)}
   ${weeklyLeaderboardHtml(owner,history,now)}
   ${weeklyResultsHtml(owner,sessions,history)}
   ${trainingCutoff<previousStart&&cutoff<previousStart&&log&&(prev.sessions||prev.matches||sessions.length||matches.length)?
    `<div class="recap-compare"><small>Last week · Same days · ${label(previousStart)} – ${label(previousEnd)}</small>
     <span>${prev.record} · ${prev.sessions} drill${prev.sessions===1?'':'s'} · ${prev.minutes} min</span>
     <strong>${diff===0?'Same training time':Math.abs(diff)+' min '+(diff>0?'more':'less')+' this week'}</strong></div>`:''}
   <div class="week-team" role="status">Checking team practices…</div>
   ${limited||partial?'<p>Only the latest loaded records are counted.</p>':''}
   ${earned?'<strong>Court Star earned</strong>':''}
   </div>
   <div data-month-only hidden>
    <div class="training-snapshot">
     <small class="stat-eyebrow">${monthRange}</small>
     <div class="player-week-stats">
      <b>${month.minutes} <span>min</span></b>
      <span>${month.sessions} session${month.sessions===1?'':'s'} · ${monthLimited?'Partial log':month.matches?month.record:'No matches'}</span>
     </div>
    </div>
    ${monthPerformanceHtml(performance,court,{picks,impact,streak:best?.streak??0,canAsk,returnKey:returnToResult})}
    <details data-development></details>
    <div data-month-impact></div>
    ${tiq?.next?'<small>Trend uses your latest loaded self-ratings.</small>':''}
    ${best?`<div class="lab-week-goal month-goal">
     <label>Monthly goal<select aria-label="Monthly active day goal">${Array.from({length:maxDays},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+(i?' days':' day')+'</option>').join('')}</select></label>
     <strong>${month.days} active day${month.days===1?'':'s'}</strong>
     <progress aria-label="Active days this month"></progress>
     <span role="status"></span><small>Log a match or save a drill to count a day.</small>
    </div>`:''}
    ${best&&month.days?`<div class="month-bests"><small>Personal bests · ${now.toLocaleDateString('en-US',{month:'long'})}</small>
     <div>Longest streak<b>${best.streak} day${best.streak===1?'':'s'}</b></div>
     ${best.longestSeconds?`<div>Longest drill<b>${best.longestSeconds<60?'&lt;1':Math.round(best.longestSeconds/60)} min</b></div>`:''}</div>`:''}
    ${timeline.length?`<details class="player-journey"><summary>Progress timeline · ${timeline.length} date${timeline.length===1?'':'s'}</summary>
      <ol>${timeline.map(([day,entries])=>`<li><time datetime="${day}">${label(day)}</time><span>${entries.map(html).join('<br>')}</span></li>`).join('')}</ol></details>`:''}
    ${monthLimited?'<p>Only loaded records are shown. Sharing is off until the full month is available.</p>':''}
   </div>
   ${recent.length?`<div class="recap-form" data-week-form><small>Match form · Last 28 days${cutoff>=formStart?' · Latest entries':''}</small>
    ${form.formats.map(row=>`<div><span>${row.format==='singles'?'Singles':'Doubles'}</span><b>${row.record}</b></div>`).join('')}
    ${form.scored?`<div><span>Opening sets won</span><b>${form.starts} / ${form.scored}</b></div>`:''}
    ${form.deciders?`<div><span>Deciders won</span><b>${form.closed} / ${form.deciders}</b></div>`:''}
    ${form.scored<recent.length?'<small>Set counts use complete best-of-three scores only.</small>':''}
    ${suggestion?`<div data-form-drill><p>${html(suggestion.reason)}</p><button type="button" data-progress-control="week-pick-form" data-card="${html(suggestion.id)}">Try ${html(suggestion.title)}</button></div>`:''}
   </div>`:''}
   <div data-period-share></div>`
  const reportButton=body.querySelector<HTMLButtonElement>('[data-open-weekly-report]')
  if(reportButton)reportButton.onclick=()=>{if(current()&&reportButton.isConnected)matchSource?.weeklyReport?.()}
  const afterPractice=body.querySelector<HTMLElement>('[data-week-impact]')!
  if(log&&work&&tiq&&matchSource)mountWeekImpact(afterPractice,client,{owner,today,cards:[...posted,...log.matches]},
   linkedDrills(work,tiq.coaches,today),cutoff,current,matchSource)
  const ask=body.querySelector<HTMLDetailsElement>('.week-request')
  const compose=matchSource?.compose
  if(ask&&reminder&&tiq&&compose){
   const panel=ask.querySelector<HTMLElement>('[data-request-panel]')!
   const request=drillRequest(reminder)
   const valid=()=>current()&&ask.open&&ask.isConnected&&!ask.closest('[hidden]')&&!body.querySelector('.week-next [data-swap-undo]')
   ask.ontoggle=()=>{
    panel.replaceChildren()
    if(valid())mountCoachSelection(panel,client,owner,valid,request.items,request.draft,compose,undefined,
     {coaches:tiq.coaches,moreCoaches:tiq.moreCoaches,privateOnly:true})
   }
  }
  if(practiceImpact&&matchSource&&matchPlan){
   // The swap editor recreates its inner markup on undo. Bind once to
   // this week's container and open only the original reviewed scorecard.
   const panel=body.querySelector<HTMLElement>('[data-week-only]')!
   const source=progressMatches(recent,today)[0]
   panel.addEventListener('click',event=>{
    const button=event.target instanceof Element&&event.target.closest('button[data-impact-scorecard]')
    if(!button||!current()||!button.isConnected||panel.hidden||!button.closest('details[open]'))return
    if(!source||source.match_date!==practiceImpact.day||source.format!==matchPlan.format||!matchSource.review(source)){
     button.nextElementSibling!.textContent='Reopen My Week to check the latest score.'
    }
   })
  }
  const check=body.querySelector<HTMLButtonElement>('[data-week-review]')
  if(check&&matchPlan?.step==='review'&&matchSource)check.onclick=()=>{
   if(!current()||!check.isConnected)return
   if(!matchSource.review(matchPlan.card))check.nextElementSibling!.textContent='Reopen My Week to check the latest score.'
  }
  bindMonthFeedback(body,court.feedback,current,()=>loadTrainingCoachWork(client,owner,current),
   (id,fresh)=>openAssignment(id,{work:fresh}))
  const follow=body.querySelector<HTMLButtonElement>('[data-week-feedback]')
  if(follow&&feedback)follow.onclick=async()=>{
   if(!current()||follow.disabled)return
   const status=follow.parentElement!.querySelector<HTMLElement>('[role=status]')!
   follow.disabled=true
   status.textContent='Checking feedback…'
   try{
    const fresh=await loadTrainingCoachWork(client,owner,current)
    if(!current()||!follow.isConnected)return
    const updated=trainingCoachFeedback(fresh,feedback.assignment.id)
    if(!updated||!fresh.links.some(link=>link.id===updated.assignment.studentLinkId&&link.status==='active')){
     status.textContent='Feedback unavailable. Reopen My Week to refresh.'
     return
    }
    const unchanged=updated.assignment.updatedAt===feedback.assignment.updatedAt&&updated.sortTime===feedback.sortTime&&
     updated.review.nextFocus===feedback.review.nextFocus&&updated.review.note===feedback.review.note
    status.textContent=''
    openAssignment(updated.assignment.id,{work:fresh,key:unchanged?replay?.key:undefined})
   }catch{if(current())status.textContent='Couldn’t load feedback. Try again.'}
   finally{follow.disabled=false}
  }
  bindMonthSkills(body,performance.results,returnToResult)
  bindMatchFollowups(body,owner,history,log,now,current,bindCards,returnToResult,matchSource)
  bindCards(body)
  const monthSchedule=(host:HTMLElement,id:string,title:string,target:string,through?:string)=>
   bindSchedule(host,id,title,target,refreshDates,undefined,(calendar,at)=>practiceDates(owner,history,calendar,at,through))
  bindMonthPriorities(body,picks,performance,impact,client,owner,tiq,compose,current,bindCards,monthSchedule)
  body.querySelectorAll<HTMLElement>('[data-retry-session]').forEach(root=>{
   const session=sessions.find(item=>item.id===root.dataset.retrySession)
   const focus=session&&practiceRetryTarget(session)
   const drill=focus&&LEVEL_UP_CARDS.find(item=>item.id===focus.cardId)
   if(focus&&drill)bindSchedule(root,focus.cardId,drill.title,focus.target,refreshDates)
  })
  const goal=body.querySelector<HTMLElement>('.lab-week-goal')!
  // The Sunday shortcut goes straight to scheduling. Keep the recap and
  // period selector together underneath it, even when the data loads late.
  if(focusPlan)body.prepend(goal)
  mountRecapReminder(goal,owner,current)
  const picker=goal.querySelector('select')!
  const periods=goal.querySelectorAll<HTMLButtonElement>('.plan-period button')
  const weeklyTarget=()=>picker.value==='auto'?planning.suggested:Number(picker.value)
  const plan=goal.querySelector<HTMLElement>('[data-drill-plan]')!
  const stamp=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
  let events:ReturnType<typeof calendarOccurrences>|undefined|null=null
  let personal:NonNullable<Awaited<typeof calendar>>['personal']=[]
  const partnerButton=(hidden=false)=>`<button type="button" class="secondary week-partner" data-invite-partner aria-haspopup="dialog" ${hidden?'hidden':''}>${chatSheetButtonIcon('members')}Invite a partner</button>`
  const rotation:PlanDrill[]=suggestions.map(pick=>({id:pick.id,reason:pick.reason,tip:pick.target,target:weekCalendarTarget(pick),
   pressure:pick.version==='pressure'}))
  // Swaps are session drafts. Only the Calendar review can create an event.
  const swaps=new Map<string,DrillSwap>()
  const bindSuggestion=(root:HTMLElement,drill:PlanDrill,blocked:()=>Set<string>,date='',quickOnly=false)=>{
   const original=LEVEL_UP_CARDS.find(c=>c.id===drill.id)!
   const key=date+'|'+drill.id
   const draft=swaps.get(key)
   if(draft&&(blocked().has(draft.id)||(quickOnly&&!draft.short)))swaps.delete(key)
   mountWeekSwap(root,drill,original.title,date?stamp(date):'',{
    current,priorities:rotation,blocked,quickOnly,
    keep:pick=>{if(pick)swaps.set(key,pick);else swaps.delete(key)},
    bind:pick=>{
     bindCards(root)
     if(!date&&invitePartner&&weekPartnerDrill(pick?.id??original.id,pick?.target??drill.target)){
      root.querySelector('[data-week-receipt]')!.insertAdjacentHTML('afterend',partnerButton(true))
     }
     bindSchedule(root,pick?.id??original.id,pick?.title??original.title,pick?.target??drill.target,()=>{
      swaps.delete(key)
      refreshDates()
     })
    }
   },swaps.get(key))
  }
  if(next&&card)bindSuggestion(body.querySelector<HTMLElement>('.week-next')!,rotation[0],()=>new Set(assignments.flatMap(a=>a.ids)))
  let planPick:typeof rotation[number]|null=null
  let incomplete=false
  const availability=practiceTimeEditor(goal.querySelector<HTMLElement>('.week-time')!,owner,today,current,()=>paintPlan())
  const paintPlan=()=>{
   if(events===null)return
   const time=new Date()
   if(localCalendarDate(time)!==today){availability.render(null,0);plan.textContent='Reopen My Week for today’s plan.';return}
   const ahead=planning===upcoming
   if(ahead&&(!events||incomplete)){
    availability.render(null,0)
    plan.textContent='Some dates are unavailable. Reopen My Week to check next week’s calendar before scheduling.'
    return
   }
   const tasks=ahead?weekAssignments(work,now,shiftCalendarDay(planning.start,6),{owner,history})
    .filter(a=>!a.stats&&(!a.due||a.due>=planning.start)):assignments
   const context={owner,start:planning.start,today,goal:weeklyTarget(),history,times:availability.times,matchDays:recent.map(m=>m.match_date)}
   const moves=events&&!incomplete&&work?practiceMoves(context,work,personal,events,time):[]
   const {days,coach,booked,suggestions:dates,shortfall}=practicePlan(planning.start,ahead?planning.start:today,ahead?'00:00':time.toTimeString().slice(0,5),events&&!incomplete?weeklyTarget():0,
    planning.sessions.map(row=>localCalendarDate(new Date(row.completedAt))),events??[],planPick&&!ahead?[planPick,...rotation]:rotation,
    tasks,context.matchDays,availability.times)
   const suggestedCount=dates.length+coach.filter(a=>a.date).length
   availability.render(events&&!incomplete?days:null,suggestedCount)
   const scheduled=booked.length+coach.filter(task=>task.booking).length
   const bookedSummary=ahead?`<div class="week-ahead-count" role="status"><strong>${scheduled} scheduled</strong><span>Goal · ${weeklyTarget()} ${weeklyTarget()===1?'session':'sessions'}</span></div>`:''
   const reviewButton=suggestedCount>1?'<button type="button" data-week-book aria-haspopup="dialog">Review '+suggestedCount+' practices</button>':''
   plan.innerHTML=bookedSummary+movePrompts(moves,stamp)+reviewButton+(!events||incomplete?`<div class="recap-retry">
    <small role="status">${!events?'Calendar unavailable.':'Some dates are unavailable.'} Check dates before scheduling.</small>
    <button type="button" class="secondary" data-calendar-retry>Retry calendar</button></div>`:'')+coach.map((a,i)=>{
    const due=a.due?(a.due===today?'Due today':(a.due<today?'Overdue · ':'Due ')+stamp(a.due).replace(/ (\d+)$/, '\u00a0$1')):'No due date'
    return `<div class="plan-assignment" data-plan-coach="${i}"${a.date?` data-plan-date="${a.date}"`:''}>
     <small>Coach · ${due}</small>
     <button type="button" class="secondary" data-plan-open aria-label="Open assignment: ${html(a.title)}"><span>${html(a.title)}</span><span aria-hidden="true">›</span></button>
     ${a.stats?`<div class="plan-result">
      <small>Saved · ${stamp(localCalendarDate(new Date(a.stats.completedAt)))}</small>
      <strong>${html(a.stats.roundResult??a.stats.drillTitle)}</strong>
      <button type="button" data-plan-checkin aria-haspopup="dialog">Check in</button>
      <div role="status" data-plan-status></div>
     </div>`:''}
     ${a.booking?`<small>Scheduled · ${stamp(a.booking.date)}${a.booking.time?' · '+html(a.booking.time.slice(0,5)):''}${a.due&&a.booking.date>a.due?' · After due date':''}</small>`:''}
     ${a.needsTime?'<small>No full drill fits '+(a.due?'by the due date.':'this week.')+' Check Practice time.</small>':''}
     ${a.date?`<button type="button" class="secondary" data-recap-book aria-haspopup="dialog" aria-label="Schedule ${html(a.title)} on ${stamp(a.date)}">Schedule ${stamp(a.date).split(',')[0]}</button>
      <div data-week-receipt role="status"></div>`:''}
    </div>`
   }).join('')+booked.map((item,index)=>{
    const event=personal.find(row=>row.id===item.id)
    const partner=!incomplete&&invitePartner&&event?.practiceFocus&&weekPartnerDrill(event.practiceFocus.cardId,event.practiceFocus.target)&&partnerPractice(event,time)
    return `<div data-week-booked="${index}"><small>Scheduled · ${stamp(item.date)}${item.time?' · '+html(item.time.slice(0,5)):''}</small>
     <strong>${html(item.title)}</strong>${item.practiceFocus?.target.startsWith('5 min · ')?'<small>5 min · One round</small>':''}${partner?partnerButton()+'<span role="status"></span>':''}</div>`
   }).join('')+
    (dates.length?'<div class="week-open-days"><b>Suggested practices</b><span>Schedule a drill or swap it for another.</span></div>':'')+
    dates.map(({date,drill,quick})=>{
     const card=LEVEL_UP_CARDS.find(c=>c.id===drill.id)!
     const reason=quick&&days.some(day=>day.date===date&&day.preMatch)?'Pre-match tune-up':
      quick&&drill.pressure?'Control round':drill.reason
     return `<div class="week-slot" data-plan-date="${date}">
      <small><time datetime="${date}">${stamp(date)}</time> · ${quick?5:card.durationMinutes} min</small>
      <strong>${html(card.title)}</strong>
      <span class="plan-reason">${html(reason)}${!quick&&drill.pressure&&drill.reason!=='Ready for pressure'?' · Pressure':''}</span>
      <span class="plan-cue">${html(quick?.tip??drill.tip)}</span>
      <button type="button" class="secondary" data-recap-book aria-haspopup="dialog" aria-label="Schedule ${html(card.title)} on ${stamp(date)}">Schedule</button>
      <div data-week-receipt role="status"></div></div>`
    }).join('')+(shortfall?'<small>No more drills fit '+(ahead?'next':'this')+' week. Adjust Practice time or your goal.</small>':'')
   plan.querySelectorAll<HTMLButtonElement>('[data-review-move]').forEach(trigger=>{
    const move=moves[Number(trigger.dataset.reviewMove)]
    if(!move?.options.length)return
    trigger.onclick=()=>{
     if(!current()||!trigger.isConnected||plan.querySelector('[data-recap-book]:disabled'))return
     reviewMove({client,current,context,trigger,move,stamp,refresh:refreshDates})
    }
   })
   const review=plan.querySelector<HTMLButtonElement>('[data-week-book]')
   if(review)review.onclick=()=>{
    if(!current()||!review.isConnected||!events||incomplete||plan.querySelector('[data-recap-book]:disabled'))return
    const picks:WeekPick[]=[]
    for(const task of coach){
     if(!task.date||!task.drill)continue
     const card=LEVEL_UP_CARDS.find(c=>c.id===task.drill?.id)!
     picks.push({date:task.date,title:task.title,cardId:task.drill.id,target:task.drill.target,
      minutes:card.durationMinutes,coach:{id:task.id,updatedAt:task.updatedAt}})
    }
    for(const {date,drill,quick} of dates){
     const swap=swaps.get(date+'|'+drill.id)
     const card=LEVEL_UP_CARDS.find(c=>c.id===(swap?.id??drill.id))!
     picks.push({date,title:card.title,cardId:card.id,target:swap?.target??quick?.target??drill.target,
      minutes:(swap?.short??!!quick)?5:card.durationMinutes})
    }
    reviewWeek({client,owner,current,start:planning.start,times:availability.times,picks,events,
     routine:recentRoutine(owner,history,new Date()).time,trigger:review,stamp,refresh:refreshDates})
   }
   const calendarRetry=plan.querySelector<HTMLButtonElement>('[data-calendar-retry]')
   if(calendarRetry)calendarRetry.onclick=()=>{
    if(!current()||!calendarRetry.isConnected||calendarRetry.disabled)return
    calendarRetry.disabled=true
    calendarRetry.textContent='Checking dates…'
    refreshDates()
   }
   plan.querySelectorAll<HTMLElement>('[data-plan-coach]').forEach((root,i)=>{
    const assignment=coach[i]
    root.querySelector<HTMLButtonElement>('[data-plan-open]')!.onclick=()=>{if(current())openAssignment(assignment.id)}
    const review=root.querySelector<HTMLButtonElement>('[data-plan-checkin]')
    if(review)review.onclick=()=>{if(current())checkIn(assignment.id,assignment.updatedAt,review)}
    if(assignment.date&&assignment.drill)bindSchedule(root,assignment.drill.id,assignment.title,assignment.drill.target,refreshDates,assignment.id)
   })
   plan.querySelectorAll<HTMLButtonElement>('[data-week-booked] [data-invite-partner]').forEach(trigger=>{
    const index=Number(trigger.closest<HTMLElement>('[data-week-booked]')!.dataset.weekBooked)
    const event=personal.find(row=>row.id===booked[index].id)
    trigger.onclick=()=>{
     if(!current()||!trigger.isConnected||!event||!invitePartner)return
     const invite=practiceInvitation(client,owner,current,event)
     if(invite)invitePartner(trigger,invite)
     else trigger.nextElementSibling!.textContent='Practice ended or changed. Check Calendar.'
    }
   })
   const reserved=[...tasks.flatMap(a=>a.ids),...booked.map(item=>item.practiceFocus!.cardId)]
   plan.querySelectorAll<HTMLElement>('.week-slot').forEach((root,i)=>{
    const {date,drill,quick}=dates[i]
    // Preserve both a neighbour's original drill for Undo and its current choice.
    const blocked=()=>new Set([...reserved,...dates.flatMap((other,j)=>{
     if(i===j)return []
     const replacement=swaps.get(other.date+'|'+other.drill.id)
     return replacement?[other.drill.id,replacement.id]:[other.drill.id]
    })])
    bindSuggestion(root,quick?{...drill,...quick,pressure:false}:drill,blocked,date,!!quick)
   })
  }
  let revision=0
  const refreshPlan=async(source:typeof calendar)=>{
   const request=++revision
   const data=await source
   if(!current()||request!==revision||!plan.isConnected)return
   const restore=plan.contains(document.activeElement)
   incomplete=!!data?.warnings.length||!!data?.practicesUnavailable
   personal=data?.personal??[]
   events=data?calendarOccurrences(data):undefined
   paintPlan()
   if(restore)picker.focus({preventScroll:true})
  }
  void refreshPlan(calendar)
  function refreshDates(){
   if(current())void refreshPlan(loadDates())
  }
  const paintGoal=(saved=true)=>{
   const aim=weeklyTarget(),left=aim-planning.sessions.length
   const hint=goal.querySelector<HTMLElement>('[data-auto-goal]')!
   hint.hidden=picker.value!=='auto'
   hint.textContent=planning.reason
   const bar=goal.querySelector('progress')!
   bar.hidden=planning===upcoming
   bar.max=aim;bar.value=Math.min(aim,planning.sessions.length)
   paintPlan()
   const status=planning===upcoming?'Your goal applies every week. Review each date before saving.':
    sessions.length+' of '+aim+' completed'+(left<=0?' · Goal reached':
     sessions.length?' · '+left+' more session'+(left===1?'':'s'):'')
   goal.querySelector('[data-goal-status]')!.textContent=status+(saved?'':' · Couldn’t save goal')
  }
  picker.onchange=()=>{
   if(!current())return
   const saved=saveWeeklyGoal(owner,picker.value)
   if(!saved)picker.value=weeklyGoalChoice(owner)
   paintGoal(saved)
   if(saved)window.dispatchEvent(new Event('tenaceiq-weekly-goal-changed'))
  }
  const showPlan=(selected:typeof week)=>{
   planning=selected
   periods.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===0?planning===week:planning===upcoming)))
   const caption=goal.querySelector('[data-plan-range]')
   if(caption)caption.textContent=label(planning.start)+' – '+label(shiftCalendarDay(planning.start,6))
   picker.innerHTML=weeklyGoalOptions(planning.suggested)
   picker.value=weeklyGoalChoice(owner)
   paintGoal()
  }
  if(upcoming)periods.forEach((button,i)=>button.onclick=()=>{
   if(current()&&button.getAttribute('aria-pressed')!=='true')showPlan(i===0?week:upcoming)
  })
  showPlan(planning)
  let checkedMedals=false
  const monthlyGoal=body.querySelector<HTMLElement>('.month-goal')
  if(monthlyGoal){
   const select=monthlyGoal.querySelector('select')!
   const storageKey='tiq:active-days:'+owner+':'+monthStart
   let savedTarget=0
   try{savedTarget=Number(localStorage.getItem(storageKey))}catch{/* Optional device storage. */}
   const playedToday=dates.some(d=>d.day===today)||matches.some(m=>m.match_date===today)
   const available=remainingActiveDays(today,playedToday)
   const hasGoal=Number.isInteger(savedTarget)&&savedTarget>0&&savedTarget<=maxDays
   // Never lower an explicit goal or mark a newly suggested goal as earned on the last day.
   const suggested=available?Math.min(8,month.days+available):8
   select.value=String(hasGoal?savedTarget:suggested)
   const priorEnd=shiftCalendarDay(monthStart,-1),priorStart=priorEnd.slice(0,8)+'01'
   const previousDays=trainingCutoff<priorStart&&cutoff<priorStart?
    periodTotals(dates,log?.matches??[],priorStart,priorEnd).days:null
   const challenge=activeDayChallenge(today,month.days,playedToday,previousDays)
   const paintMonth=(saved=true)=>{
    const target=Number(select.value),left=target-month.days
    const progress=monthlyGoal.querySelector('progress')!
    progress.max=target
    progress.value=Math.min(month.days,target)
    monthlyGoal.classList.toggle('achieved',left<=0)
    const message=left<=0?'Monthly goal reached!':left>available?
     (available?available+' possible training day'+(available===1?'':'s')+' left':'No more days left this month'):
     left+' more day'+(left===1?'':'s')+' to go'
    monthlyGoal.querySelector('[role=status]')!.textContent=message+(saved?'':' · Couldn’t save goal')
   }
   select.onchange=()=>{
    if(!current()||!select.isConnected)return
    monthlyGoal.querySelector('.month-challenge')?.remove()
    try{localStorage.setItem(storageKey,select.value);paintMonth()}catch{paintMonth(false)}
   }
   if(challenge&&!hasGoal&&challenge.target!==suggested){
    const offer=document.createElement('div')
    offer.className='month-challenge'
    offer.innerHTML=`<small>Suggested challenge</small><span>${challenge.reason}</span>
     <button type="button" class="secondary">Set goal · ${challenge.target} day${challenge.target===1?'':'s'}</button>`
    offer.querySelector('button')!.onclick=()=>{
     if(!current()||!offer.isConnected)return
     select.value=String(challenge.target)
     select.focus({preventScroll:true})
     select.dispatchEvent(new Event('change'))
    }
    monthlyGoal.append(offer)
   }
   paintMonth()
  }
  const team=body.querySelector<HTMLElement>('.week-team')!
  const recovery=body.querySelector<HTMLElement>('[data-recap-retry]')!
  const retry=recovery.querySelector<HTMLButtonElement>('button')!
  const showRecovery=()=>{
   recovery.hidden=!unavailable.length
   recovery.querySelector('span')!.textContent=unavailable.length?'Couldn’t load '+unavailable.join(', ')+'.':''
  }
  showRecovery()
  retry.onclick=()=>{
   if(current()&&retry.isConnected)void load(!body.querySelector<HTMLElement>('[data-month-only]')!.hidden)
  }
  void practices.then(result=>{
   if(!current()||!team.isConnected)return
   loaded=Boolean(log&&tiq&&work&&result)
   loading=false
   if(!result){team.remove();unavailable.push('Team practice');showRecovery();return}
   const {marked,attended,record,partial}=result
   if(!marked&&!record.total&&!partial){
    if(!cue&&!shareable&&loaded)team.textContent='Log a match or save a drill to start your recap.'
    else team.remove()
    return
   }
   team.innerHTML=`<b>Team practice · Private</b>
    ${marked?`<span>Attended ${attended} of ${marked} marked</span>`:''}
    ${record.total?`<span>${record.won} of ${record.total} games won · ${record.share}%</span><progress aria-label="Team practice games won" value="${record.won}" max="${record.total}"></progress>`:''}
    ${partial?'<small>Some practices are missing. Check individual teams for full results.</small>':''}`
  })
  const tabs=body.querySelectorAll<HTMLButtonElement>('.recap-period button')
  const period=(monthly:boolean)=>{
   fold.querySelector('summary')!.textContent=focusPlan?'Plan & recap':monthly?'My monthly recap':'My weekly recap'
   tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(monthly===(i===1))))
   if(monthly){
    if(ask)ask.open=false
    afterPractice.querySelector('details')?.removeAttribute('open')
   }
   body.querySelector<HTMLElement>('[data-week-only]')!.hidden=monthly
   body.querySelector<HTMLElement>('[data-month-only]')!.hidden=!monthly
   const rollingForm=body.querySelector<HTMLElement>('[data-week-form]')
   if(rollingForm)rollingForm.hidden=monthly
   const monthlyFeedback=body.querySelector<HTMLDetailsElement>('.month-feedback')
   if(!monthly&&monthlyFeedback)monthlyFeedback.open=false
   if(!monthly)closeMonthRequest(body)
   const formDrill=body.querySelector<HTMLElement>('[data-form-drill]')
   if(formDrill)formDrill.hidden=!!card
   if(!monthly)body.querySelector('.medal-moment')?.remove()
   if(monthly&&!checkedMedals&&log&&monthlyGoal){
    checkedMedals=true
    const result=playerMedals(owner,now,history,log)
    const {medals,available}=result
    monthlyGoal.insertAdjacentHTML('beforebegin',medalCelebration(result))
    const earned=medals.filter(m=>m.earned)
    if(earned.length){
     const note=document.createElement('small')
     note.className='month-wins'
     note.textContent=(available?'Trophy Case · ':'This month · ')+earned.map(m=>m.name).join(' · ')
     monthlyGoal.append(note)
    }
   }
   const container=body.querySelector<HTMLElement>('[data-period-share]')!
   const canShare=monthly?!monthLimited&&(month.days||monthRating):shareable
   const selectedRating=monthly?monthRating:rating
   const selectedRange=monthly?monthRange:range
   container.innerHTML=canShare?`<details class="player-week-preview"><summary>Preview &amp; share</summary>
    ${selectedRating?'<label><input type="checkbox"> Include my TiQ</label>':''}
    <div data-week-card></div>
    <button type="button" data-share-card hidden>${monthly?'Share monthly graphic':'Share weekly graphic'}</button>
    <details class="player-week-text"><summary>Share as text</summary><p data-preview></p>
    <button type="button" class="secondary" data-share-text>Share my ${monthly?'month':'week'}</button></details><small role="status"></small>
   </details>`:''
   const preview=body.querySelector<HTMLElement>('[data-preview]')
   if(!preview)return
   const include=container.querySelector<HTMLInputElement>('input')
   const button=body.querySelector<HTMLButtonElement>('[data-share-text]')!
   const graphic=body.querySelector<HTMLButtonElement>('[data-share-card]')!
   const slot=body.querySelector<HTMLElement>('[data-week-card]')!
   const panel=body.querySelector<HTMLDetailsElement>('.player-week-preview')!
   const status=panel.querySelector<HTMLElement>('[role=status]')!
   let art:Awaited<ReturnType<typeof weekArtwork>>|undefined
   let pending=false
   const update=()=>{
    const lines=monthly?[
     month.matches?'Match log · '+month.record:'',
     month.sessions?month.sessions+' saved drill'+(month.sessions===1?'':'s')+' · '+month.minutes+' min':'',
     month.days?month.days+' active day'+(month.days===1?'':'s'):'',
     include?.checked?monthRating:''
    ].filter(Boolean):[matches.length?'Match log · '+record:'',sessions.length?(limited?'Latest ':'')+training:'',
     earned?'Court Star earned':'',include?.checked?rating:''].filter(Boolean)
    preview.textContent=lines.length?[(monthly?'My tennis month · ':'My tennis week · ')+selectedRange,...lines,'TenAceIQ'].join('\n'):'Select TiQ to include your assessment.'
    button.disabled=!lines.length
    graphic.hidden=true
    slot.replaceChildren()
    if(!lines.length){slot.textContent=preview.textContent;return}
    if(!art)return
    const stats:WeekStat[]=[]
    if(monthly){
     if(month.matches)stats.push({label:'Match record',value:month.record})
     if(month.sessions&&include?.checked)stats.push({label:'Saved drills',value:month.sessions+' · '+month.minutes+' min'})
     else if(month.sessions)stats.push({label:'Saved drills',value:String(month.sessions)},{label:'Practice',value:month.minutes+' min'})
     if(include?.checked&&monthRating)stats.push({label:'Self-rated TiQ',value:monthRating.split(' · ')[1]})
     if(month.days)stats.push({label:'Active days',value:String(month.days)})
    }else{
    if(matches.length)stats.push({label:partial?'Latest matches':'Match record',value:wins+'W · '+(matches.length-wins)+'L'})
    if(sessions.length)stats.push({label:limited?'Latest sessions':'Sessions',value:String(sessions.length)},{label:'Practice',value:minutes+' min'})
    if(include?.checked&&rating)stats.push({label:'Self-rated TiQ',value:rating.split(' · ')[1]})
    if(earned)stats.push({label:'Court Star',value:'Earned'})
    }
    slot.append(weekCard(art,selectedRange,stats,monthly))
    graphic.hidden=false
   }
   panel.ontoggle=async()=>{
    if(!panel.open||art||pending)return
    pending=true
    try{
     art=await weekArtwork()
     if(current()&&panel.isConnected)update()
    }catch{
     if(current())status.textContent='Graphic unavailable. You can still share as text.'
    }finally{pending=false}
   }
   if(include)include.onchange=update
   update()
   const share=async(image:boolean)=>{
    if(!current()||!panel.isConnected||button.disabled)return
    status.textContent=''
    button.disabled=graphic.disabled=true
    if(include)include.disabled=true
    try{
     if(image){
      const card=slot.querySelector('canvas')
      if(!card)return
      const blob=await new Promise<Blob|null>(resolve=>card.toBlob(resolve,'image/png'))
      if(!blob)throw Error('Image unavailable')
      await exportCoachFile(owner,()=>current()&&card.isConnected,blob,(monthly?'TenAceIQ-month-'+monthStart:'TenAceIQ-week-'+start)+'.png')
     }else await Share.share({text:preview.textContent!})
    }
    catch(error){
     if(current()&&!(error instanceof Error&&/cancel|abort/i.test(error.name+' '+error.message)))
      status.textContent=image?'Couldn’t share the graphic. Try sharing as text.':'Sharing unavailable. Select and copy the preview above.'
    }finally{
     if(include)include.disabled=false
     button.disabled=graphic.disabled=false
    }
   }
   button.onclick=()=>share(false)
   graphic.onclick=()=>share(true)

  }
  tabs.forEach((tab,i)=>tab.onclick=()=>{if(tab.getAttribute('aria-pressed')!=='true')period(i===1)})
  const development=mountDevelopmentPlan(body,owner,history,now,performance.focus,week.suggested,{
   current,work,impact,bindCards,open:()=>period(true),
   checkIn:(draft,button)=>checkIn(draft.assignment.id,draft.assignment.updatedAt,button,draft),
   schedule:monthSchedule,
   changed:pick=>{
    planPick=pick&&!pick.extra?{id:pick.id,target:pick.target,tip:pick.tip,reason:'Your 30-day plan',pressure:pick.version==='pressure'}:null
    paintPlan()
   }
  })
  mountMonthImpact(body,impact,matchSource,current,development)
  if(priorityPick(returnToResult)&&body.querySelector<HTMLElement>('.month-priority')?.hidden)
   body.querySelector<HTMLButtonElement>('[data-show-priorities]')?.click()
  const reviewingSkill=returnToResult.startsWith('week-pick-skill-')
  period(retryMonthly??isMonthlyPick(returnToResult))
  if(retryMonthly!==undefined){
   if(fold.open){
    const target=unavailable.length?retry:tabs[retryMonthly?1:0]
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'nearest'})
   }
   return
  }
  if(returnToResult.startsWith('week-pick-rank-')&&fold.open){
   reopenLeaderboard(body,returnToResult)
  }else if(returnToResult==='week-pick-development'&&fold.open){
   development.reveal(true)
  }else if((reviewingSkill||priorityPick(returnToResult))&&fold.open){
   const origin=Array.from(body.querySelectorAll<HTMLButtonElement>('[data-progress-control]')).find(button=>button.dataset.progressControl===returnToResult&&button.getClientRects().length)??tabs[1]
   origin.focus({preventScroll:true})
   origin.scrollIntoView({block:'center'})
  }else if(returnToResult&&fold.open){
   const results=body.querySelector<HTMLDetailsElement>('.week-results')
   const origin=Array.from(results?.querySelectorAll<HTMLButtonElement>('button')??[]).find(button=>button.dataset.progressControl===returnToResult)
   if(results&&origin){
    results.open=true
    if(dialog.contains(document.activeElement)&&!body.contains(document.activeElement)){
     origin.focus({preventScroll:true})
     origin.scrollIntoView({block:'nearest'})
    }
   }
  }
 }
}
