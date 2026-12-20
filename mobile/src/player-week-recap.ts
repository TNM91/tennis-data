import {feedbackPractice} from './training-inbox-view'
import {practicePlan,weekAssignments} from './weekly-practice-plan'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {weeklyHighlightsHtml,weeklyPracticePick,weeklyResultsHtml,practiceRetryTarget} from './drill-progress'
import {readTakeaway} from './daily-focus'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {medalCelebration,playerMedals} from './player-medals'
import {Share} from '@capacitor/share'
import type {SupabaseClient} from '@supabase/supabase-js'
import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {loadCalendarSources} from './calendar-practices-data'
import {requestPlayerPractices} from './player-practices-data'
import {practiceRecord,scoredRounds} from './practice-insights'
import {activeDayChallenge,weeklyDrill,matchPatterns,monthBests,periodTotals} from './player-performance'
import {calendarOccurrences,calendarWindow,localCalendarDate,shiftCalendarDay} from './calendar-data'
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

export function bindPlayerWeekRecap(dialog:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,history:TrainingSession[],bindCards:(root:HTMLElement)=>void,bindSchedule:(root:HTMLElement,id:string,title:string,target:string,changed:()=>void,assignmentId?:string)=>void,openAssignment:(id:string,feedback?:{work:TrainingCoachWork;key?:string})=>void,checkIn:(id:string,updatedAt:string,button:HTMLButtonElement)=>void,returnToResult=''){
 const fold=dialog.querySelector<HTMLDetailsElement>('[data-player-week]')
 const body=fold?.querySelector<HTMLElement>('[data-week-content]')
 if(!fold||!body)return
 const current=()=>active()&&fold.isConnected
 let loading=false,loaded=false
 fold.ontoggle=async()=>{
  if(!fold.open||loading||loaded||!current())return
  loading=true
  body.textContent='Checking your week…'
  const now=new Date(),start=getWeeklyLevelUpPlanWeekStart(now),today=localCalendarDate(now)
  const within=(date:string)=>date>=start&&date<=today
  const sessions=history.filter(row=>row.playerUserId===owner&&Date.parse(row.completedAt)<=now.getTime()&&within(localCalendarDate(new Date(row.completedAt))))
  const minutes=Math.round(sessions.reduce((sum,row)=>sum+row.elapsedSeconds,0)/60)
  const calendar=loadCalendarSources(client,owner,current,calendarWindow(today,'week')).catch(()=>null)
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
  const month=periodTotals(dates,log?.matches??[],monthStart,today)
  const monthRange=label(monthStart)+' – '+label(today)+', '+today.slice(0,4)
  const monthLimited=trainingCutoff>=monthStart||cutoff>=monthStart||!log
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
  const monthPrior=assessments.find(item=>item.date<monthStart)
  const monthRating=latest&&latest.date>=monthStart?'Self-rated TiQ · '+(monthPrior?starterResult(monthPrior.answers).score+' → ':'')+starterResult(latest.answers).score+'/10':''
  const formStart=shiftCalendarDay(today,-27)
  const recent=log?.matches.filter(row=>row.match_date>=formStart&&row.match_date<=today)??[]
  const form=matchPatterns(recent)
  const suggestion=form.suggestion
  const source=matches.map(m=>({match:m,choice:readTakeaway(owner,m.id)})).find(row=>row.choice)
  const assignments=weekAssignments(work,now,shiftCalendarDay(start,6),{owner,history})
  const matchPick=weeklyDrill(source?.choice??null,source?.match.format,suggestion,undefined,sessions)
  const practice=matchPick?undefined:weeklyPracticePick(owner,history,now)
  const next=matchPick??practice??weeklyDrill(null,undefined,null,latest&&latest.date>=formStart?latest.answers:undefined,sessions)
  const card=next&&!assignments.some(a=>a.ids.includes(next.id))&&LEVEL_UP_CARDS.find(item=>item.id===next.id)
  const diff=minutes-prev.minutes
  const shareable=matches.length||sessions.length||earned||rating
  const unavailable=[!log&&'Match log',!tiq&&'TiQ',!work&&'Coach feedback'].filter(Boolean)
  body.innerHTML=`<div class="recap-period" role="group" aria-label="Report period">
    <button type="button" class="secondary" aria-label="This week" aria-pressed="true">Week</button>
    <button type="button" class="secondary" aria-label="This month" aria-pressed="false">Month</button>
   </div>
   <div data-week-only>
   <small class="stat-eyebrow">${range}</small>
   <div class="player-week-stats"><span>Match log<b>${record}</b></span><span>${count}<b>${minutes}&nbsp;min</b></span></div>
   ${weeklyHighlightsHtml(owner,history,now)}
   ${rating?`<p class="week-rating">${rating}</p>`:''}
   ${next&&card?`<section class="week-next" aria-label="Next practice">
    <small>${html(next.reason)}</small>
    <strong>${html(card.title)} · ${card.durationMinutes} min</strong>
    ${practice?`<span class="pick-evidence">${html(practice.evidence)} · ${html(card.playbook!.countLabel)}</span>`:''}
    ${next.context?`<p>${html(next.context)}</p>`:''}
    <p>${html(next.target)}</p>
    <span>This drill · ${limited&&!next.completed?'No sessions in loaded history':(limited?'At least ':'')+next.completed+' session'+(next.completed===1?'':'s')+' this week'}</span>
    <button type="button" data-progress-control="week-pick-next" data-card="${html(card.id)}" data-history-version="${practice?.version??'control'}">${practice?practice.action:next.completed?'Repeat drill':'Open drill'}</button>
    <button type="button" data-recap-book aria-haspopup="dialog">Schedule practice</button>
    <div data-week-receipt role="status"></div>
   </section>`:''}
   ${cue&&feedback?`<section class="week-feedback" aria-label="Coach feedback">
    <small>Coach feedback · ${label(localCalendarDate(new Date(feedback.sortTime)))}</small>
    <strong>${html(feedback.assignment.title)}</strong>
    ${feedback.review.note&&feedback.review.note!==feedback.review.nextFocus?`<p>${html(feedback.review.note)}</p>`:''}
    ${feedback.review.nextFocus?`<div class="player-week-cue"><b>Next practice</b><p>${html(feedback.review.nextFocus)}</p></div>`:''}
    <button type="button" class="secondary" data-week-feedback>${replay?'Practice '+html(replay.title):'Open feedback'}</button>
    <div role="status"></div>
   </section>`:''}
   <div class="lab-week-goal"><strong>Your training plan</strong><label>Weekly drill goal
    <select aria-label="Weekly drill goal">${Array.from({length:7},(_,i)=>`<option value="${i+1}">${i+1} session${i?'s':''}</option>`).join('')}</select></label>
    <progress aria-label="Drill sessions completed"></progress><small role="status"></small><div data-drill-plan>Checking dates…</div></div>
   ${weeklyResultsHtml(owner,sessions,history)}
   ${trainingCutoff<previousStart&&cutoff<previousStart&&log&&(prev.sessions||prev.matches||sessions.length||matches.length)?
    `<div class="recap-compare"><small>Last week · Same days · ${label(previousStart)} – ${label(previousEnd)}</small>
     <span>${prev.record} · ${prev.sessions} drill${prev.sessions===1?'':'s'} · ${prev.minutes} min</span>
     <strong>${diff===0?'Same training time':Math.abs(diff)+' min '+(diff>0?'more':'less')+' this week'}</strong></div>`:''}
   <div class="week-team" role="status">Checking team practices…</div>
   ${limited||partial?'<p>Only the latest loaded records are counted.</p>':''}
   ${earned?'<strong>Court Star earned</strong>':''}
   ${unavailable.length?`<p>Unavailable · ${unavailable.join(', ')}. Reopen to retry.</p>`:''}
   </div>
   <div data-month-only hidden>
    <small class="stat-eyebrow">${monthRange}</small>
    ${best?`<div class="lab-week-goal month-goal">
     <label>Monthly goal<select aria-label="Monthly active day goal">${Array.from({length:maxDays},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+(i?' days':' day')+'</option>').join('')}</select></label>
     <strong>${month.days} active day${month.days===1?'':'s'}</strong>
     <progress aria-label="Active days this month"></progress>
     <span role="status"></span><small>Log a match or save a drill to count a day.</small>
    </div>`:''}
    ${best&&month.days?`<div class="month-bests"><small>Personal bests · ${now.toLocaleDateString('en-US',{month:'long'})}</small>
     <div>Longest streak<b>${best.streak} day${best.streak===1?'':'s'}</b></div>
     ${best.longestSeconds?`<div>Longest drill<b>${best.longestSeconds<60?'&lt;1':Math.round(best.longestSeconds/60)} min</b></div>`:''}</div>`:''}
    <div class="player-week-stats"><span>Match log<b>${log?month.record:'Unavailable'}</b></span><span>${month.sessions} drill${month.sessions===1?'':'s'}<b>${month.minutes} min</b></span></div>
    ${monthRating?`<p>${monthRating}</p>`:''}
    ${timeline.length?`<details class="player-journey"><summary>Progress timeline · ${timeline.length} date${timeline.length===1?'':'s'}</summary>
      <ol>${timeline.map(([day,entries])=>`<li><time datetime="${day}">${label(day)}</time><span>${entries.map(html).join('<br>')}</span></li>`).join('')}</ol></details>`:''}
    ${monthLimited?'<p>Only loaded records are shown. Sharing is off until the full month is available.</p>':!month.days&&!monthRating?'<p>Log a match or save a drill to start your month.</p>':''}
   </div>
   ${recent.length?`<div class="recap-form"><small>Match form · Last 28 days${cutoff>=formStart?' · Latest entries':''}</small>
    ${form.formats.map(row=>`<div><span>${row.format==='singles'?'Singles':'Doubles'}</span><b>${row.record}</b></div>`).join('')}
    ${form.scored?`<div><span>Opening sets won</span><b>${form.starts} / ${form.scored}</b></div>`:''}
    ${form.deciders?`<div><span>Deciders won</span><b>${form.closed} / ${form.deciders}</b></div>`:''}
    ${form.scored<recent.length?'<small>Set counts use complete best-of-three scores only.</small>':''}
    ${suggestion?`<div data-form-drill><p>${html(suggestion.reason)}</p><button type="button" data-progress-control="week-pick-form" data-card="${html(suggestion.id)}">Try ${html(suggestion.title)}</button></div>`:''}
   </div>`:''}
   <div data-period-share></div>`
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
  bindCards(body)
  if(next&&card)bindSchedule(body.querySelector<HTMLElement>('.week-next')!,card.id,card.title,next.target,refreshDates)
  body.querySelectorAll<HTMLElement>('[data-retry-session]').forEach(root=>{
   const session=sessions.find(item=>item.id===root.dataset.retrySession)
   const focus=session&&practiceRetryTarget(session)
   const drill=focus&&LEVEL_UP_CARDS.find(item=>item.id===focus.cardId)
   if(focus&&drill)bindSchedule(root,focus.cardId,drill.title,focus.target,refreshDates)
  })
  const goal=body.querySelector<HTMLElement>('.lab-week-goal')!
  const picker=goal.querySelector('select')!
  const key='tiq:weekly-drills:'+owner
  let target=''
  try{target=localStorage.getItem(key)??''}catch{/* Device storage may be unavailable. */}
  picker.value=/^[1-7]$/.test(target)?target:'2'
  const plan=goal.querySelector<HTMLElement>('[data-drill-plan]')!
  const suggestions=[next,weeklyDrill(null,undefined,null,latest?.answers,sessions),practice??weeklyPracticePick(owner,history,now),
   ...tiqSkills.map(skill=>({id:skill.drill.id,target:skill.target}))]
   .flatMap(item=>item?[{id:item.id,target:item.target}]:[])
  const stamp=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
  let events:ReturnType<typeof calendarOccurrences>|undefined|null=null
  const paintPlan=()=>{
   if(events===null)return
   const time=new Date()
   if(localCalendarDate(time)!==today){plan.textContent='Reopen My Week for today’s plan.';return}
   const {coach,booked,suggestions:dates,shortfall}=practicePlan(start,localCalendarDate(time),time.toTimeString().slice(0,5),events?Number(picker.value):0,
    sessions.map(row=>localCalendarDate(new Date(row.completedAt))),events??[],suggestions,assignments)
   plan.innerHTML=(events?'':'<small>Calendar unavailable. Reopen My Week to check dates.</small>')+coach.map((a,i)=>{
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
     ${a.date?`<button type="button" class="secondary" data-recap-book aria-haspopup="dialog" aria-label="Schedule ${html(a.title)} on ${stamp(a.date)}">Schedule ${stamp(a.date).split(',')[0]}</button>
      <div data-week-receipt role="status"></div>`:''}
    </div>`
   }).join('')+booked.map(item=>`<div><small>Scheduled · ${stamp(item.date)}${item.time?' · '+html(item.time.slice(0,5)):''}</small><strong>${html(item.title)}</strong></div>`).join('')+
    dates.map(({date,drill})=>{
     const card=LEVEL_UP_CARDS.find(c=>c.id===drill.id)!
     return `<div data-plan-date="${date}"><small>${stamp(date)} · ${card.durationMinutes} min</small><strong>${html(card.title)}</strong>
      <button type="button" class="secondary" data-recap-book aria-haspopup="dialog" aria-label="Schedule ${html(card.title)} on ${stamp(date)}">Schedule</button>
      <div data-week-receipt role="status"></div></div>`
    }).join('')+(shortfall?'<small>No more open days this week. Adjust your goal or choose a date in Calendar.</small>':'')
   plan.querySelectorAll<HTMLElement>('[data-plan-coach]').forEach((root,i)=>{
    const assignment=coach[i]
    root.querySelector<HTMLButtonElement>('[data-plan-open]')!.onclick=()=>{if(current())openAssignment(assignment.id)}
    const review=root.querySelector<HTMLButtonElement>('[data-plan-checkin]')
    if(review)review.onclick=()=>{if(current())checkIn(assignment.id,assignment.updatedAt,review)}
    if(assignment.date&&assignment.drill)bindSchedule(root,assignment.drill.id,assignment.title,assignment.drill.target,refreshDates,assignment.id)
   })
   plan.querySelectorAll<HTMLElement>('[data-plan-date]:not([data-plan-coach])').forEach((root,i)=>{
    const drill=dates[i].drill
    bindSchedule(root,drill.id,LEVEL_UP_CARDS.find(c=>c.id===drill.id)!.title,drill.target,refreshDates)
   })
  }
  let revision=0
  const refreshPlan=async(source:typeof calendar)=>{
   const request=++revision
   const data=await source
   if(!current()||request!==revision||!plan.isConnected)return
   const restore=plan.contains(document.activeElement)
   events=data?calendarOccurrences(data):undefined
   paintPlan()
   if(restore)picker.focus({preventScroll:true})
  }
  void refreshPlan(calendar)
  function refreshDates(){
   if(current())void refreshPlan(loadCalendarSources(client,owner,current,calendarWindow(today,'week')).catch(()=>null))
  }
  const paintGoal=(saved=true)=>{
   const aim=Number(picker.value),left=aim-sessions.length
   const bar=goal.querySelector('progress')!
   bar.max=aim;bar.value=Math.min(aim,sessions.length)
   paintPlan()
   goal.querySelector('small')!.textContent=sessions.length+' of '+aim+' completed · '+(left<=0?'Goal reached':left+' more session'+(left===1?'':'s')+' this week')+(saved?'':' · Couldn’t save goal')
  }
  picker.onchange=()=>{
   if(!current())return
   try{localStorage.setItem(key,picker.value);paintGoal()}catch{paintGoal(false)}
  }
  paintGoal()
  let checkedMedals=false
  const monthlyGoal=body.querySelector<HTMLElement>('.month-goal')
  if(monthlyGoal){
   const select=monthlyGoal.querySelector('select')!
   const storageKey='tiq:active-days:'+owner+':'+monthStart
   let savedTarget=0
   try{savedTarget=Number(localStorage.getItem(storageKey))}catch{/* Optional device storage. */}
   select.value=String(Number.isInteger(savedTarget)&&savedTarget>0&&savedTarget<=maxDays?savedTarget:8)
   const priorEnd=shiftCalendarDay(monthStart,-1),priorStart=priorEnd.slice(0,8)+'01'
   const previousDays=trainingCutoff<priorStart&&cutoff<priorStart?
    periodTotals(dates,log?.matches??[],priorStart,priorEnd).days:null
   const challenge=activeDayChallenge(today,month.days,dates.some(d=>d.day===today)||matches.some(m=>m.match_date===today),previousDays)
   const paintMonth=(saved=true)=>{
    const target=Number(select.value),left=target-month.days
    const progress=monthlyGoal.querySelector('progress')!
    progress.max=target
    progress.value=Math.min(month.days,target)
    monthlyGoal.classList.toggle('achieved',left<=0)
    const message=left<=0?'Monthly goal reached!':left+' more day'+(left===1?'':'s')+' to go'
    monthlyGoal.querySelector('[role=status]')!.textContent=message+(saved?'':' · Couldn’t save goal')
   }
   select.onchange=()=>{
    if(!current()||!select.isConnected)return
    monthlyGoal.querySelector('.month-challenge')?.remove()
    try{localStorage.setItem(storageKey,select.value);paintMonth()}catch{paintMonth(false)}
   }
   if(challenge&&!savedTarget){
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
  void practices.then(result=>{
   if(!current()||!team.isConnected)return
   loaded=Boolean(log&&tiq&&work&&result)
   loading=false
   if(!result){team.textContent='Team practice unavailable. Reopen to retry.';return}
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
   fold.querySelector('summary')!.textContent=monthly?'My monthly recap':'My weekly recap'
   tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(monthly===(i===1))))
   body.querySelector<HTMLElement>('[data-week-only]')!.hidden=monthly
   body.querySelector<HTMLElement>('[data-month-only]')!.hidden=!monthly
   const formDrill=body.querySelector<HTMLElement>('[data-form-drill]')
   if(formDrill)formDrill.hidden=!monthly&&!!card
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
   const include=body.querySelector<HTMLInputElement>('input')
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
  period(false)
  if(returnToResult&&fold.open){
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
