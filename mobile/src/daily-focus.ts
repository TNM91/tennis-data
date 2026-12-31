import {clearReview,scorecardRecommendation,type ReviewCard as Card} from './tiq-match-review'
import {scorecardDrills,type ScorecardDrill} from './scorecard-drills'
import {html} from './html'
import {takeawayKey as key} from './tiq-progress-keys'
import {drillWeek,saveWeeklyGoal,weeklyGoalChoice,weeklyGoalOptions} from './weekly-drill-goal'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {drillHistoryKey,readDrillEvidence,weeklyHighlights,weeklyPracticePick} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {medalHtml,weeklyStreak,weeklyStreakHtml} from './practice-awards'
import {openDayDrill,type AssessmentFocus} from './tiq-daily-link'
import {mountMatchPrep} from './match-prep'
import {countedPractices,progressMatches} from './tiq-practice-progress'
import type {GamePlan} from './tiq-game-plan'
import type {CoachLoopOptions} from './tiq-coach-loop-view'
import {scheduleSummary,type ScheduleWarning} from './calendar-planner'
import {eventCalendarStart} from '../../lib/calendar-date'
import {highlightDateDetails} from './lab-calendar'
import {scorecardFocusOptions} from '../../lib/level-up/scorecard-practice'
import {localCalendarDate,shiftCalendarDay,type CalendarOccurrence} from './calendar-data'
import {matchPatterns} from './player-performance'
import {recapTraining,sundayRecap} from './sunday-recap'

const tactics=[
 'Pick a serve target before the toss. Recover for the next ball.',
 'Return deep through the middle. Split-step as your opponent hits.',
 'Start crosscourt. Change direction on a short ball.',
 'Call the middle with your partner before the return.'
]
export function readTakeaway(owner:string,id:string){
 try{return localStorage.getItem(key(owner,id))}catch{return null}
}
export function forgetTakeaway(owner:string,id:string){
 clearReview(owner,id)
 try{localStorage.removeItem(key(owner,id))}catch{/* Storage disabled. */}
}
export function resultInsight(match:Card){
 const form=matchPatterns([match])
 if(!form.scored)return ''
 const won=match.outcome==='Won'
 if(!form.deciders)return won?'You won both sets. What would you repeat?':'You dropped both sets. What would you try in the opening games?'
 if(won)return form.starts?'You won the deciding set. What helped you reset?':'You came back from a set down. What changed?'
 return form.starts?'You won the opener. What would you carry into the second set?':'You forced a deciding set. What helped you level the match?'
}
export function bindTakeaway(host:HTMLElement,owner:string,match:Card,active:()=>boolean,changed:()=>void){
 const choices=scorecardFocusOptions.filter(item=>!('doublesOnly' in item)||match.format==='doubles')
 host.insertAdjacentHTML('beforeend',`<label>Next warm-up
  <select data-warmup><option value="">No focus selected</option>
   ${choices.map(c=>`<option value="${c.cardId}">${c.title}</option>`).join('')}
  </select></label><small role="status" data-warmup-status></small>`)
 const select=host.querySelector<HTMLSelectElement>('[data-warmup]')!,status=host.querySelector<HTMLElement>('[data-warmup-status]')!
 const detail=host.parentElement?.querySelector('#match-practice-detail')
 const original=detail?.textContent??''
 const saved=readTakeaway(owner,match.id)
 if(choices.some(c=>c.cardId===saved))select.value=saved!
 const describe=()=>{
  const index=scorecardFocusOptions.findIndex(c=>c.cardId===select.value)
  if(detail)detail.textContent=index<0?original:scorecardFocusOptions[index].target
  status.textContent=index<0?'Private · On this device':tactics[index]+' · Saved on this device'
 }
 describe()
 select.onchange=()=>{
  if(!active()||!host.isConnected)return
  try{
   if(select.value)localStorage.setItem(key(owner,match.id),select.value)
   else localStorage.removeItem(key(owner,match.id))
  }catch{select.value=readTakeaway(owner,match.id)??'';describe();status.textContent='Couldn\u2019t save on this device.';return}
  describe()
  changed()
 }
}
export function dailyFocus(cards:readonly Card[],today:string,matchDay:boolean,focus:string|null,owner?:string){
 const recent=cards.filter(c=>c.match_date<=today&&c.match_date>=shiftCalendarDay(today,-27))
 const form=matchPatterns(recent)
 const picked=scorecardFocusOptions.findIndex(c=>c.cardId===focus&&(!('doublesOnly' in c)||recent[0]?.format==='doubles'))
 if(recent.length&&picked>=0)return {label:'Your last takeaway',cue:tactics[picked],cardId:scorecardFocusOptions[picked].cardId}
 if(owner&&!matchDay&&recent.length){
  const completed=progressMatches(recent,today)
  const match=completed[0]
  // A date alone cannot tell us which of two scorecards was played last.
  if(match&&match.match_date!==completed[1]?.match_date){
   // Only the match that prompts today's drill must be recent. Compare it
   // with the same five-match window the player sees on the scorecard.
   const {next,reason,fromReview}=scorecardRecommendation(owner,match,cards)
   const date=new Date(match.match_date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
   if(next)return {label:match.format+' follow-up · '+date,cue:next.target,cardId:next.drill.id,
    followUp:{format:match.format,title:next.drill.title,reason,fromReview}}
  }
 }
 if(form.suggestion)return {label:'Recent results',cue:form.suggestion.reason,cardId:form.suggestion.id}
 if(matchDay)return {label:'First four points',cue:tactics[1],cardId:'return-depth-lane'}
 if(recent[0]?.format==='doubles')return {label:'Doubles focus',cue:tactics[3],cardId:'doubles-return-first-move'}
 return {label:'Rally rhythm',cue:'Build a steady rally. Aim for ten clean hits in a row.',cardId:'wall-rally-rhythm'}
}

export function dailyActivities(day:CalendarOccurrence[]){
 const stamp=(e:CalendarOccurrence)=>{
  if(!e.time)return Infinity
  const time=e.time.slice(0,5)
  return (e.timeZone?eventCalendarStart(e.date,time,e.timeZone):new Date(e.date+'T'+time))?.getTime()??Infinity
 }
 return day.filter(e=>((e.kind==='match'||e.source==='competition')&&!e.matchNeedsReply)||
  (e.source==='personal'&&e.kind==='practice'&&!e.recurring&&e.practiceFocus&&!e.practiceCompletion))
  .map(event=>({event,start:stamp(event)})).sort((a,b)=>a.start-b.start).map(row=>row.event)
}

export function todayTraining(owner:string,history:TrainingSession[],now:Date){
 const {start,sessions:logged,suggested,reason}=drillWeek(owner,history,now)
 const sessions=logged.map(row=>{
  const time=new Date(row.completedAt)
  const day=localCalendarDate(time)
  const card=LEVEL_UP_CARDS.find(c=>c.id===drillHistoryKey(row))
  const result=card&&readDrillEvidence(card,row)
  const score=result?result.clean+'/'+result.attempts+' '+card!.playbook!.countLabel.toLowerCase():''
  return {day,time:time.getTime(),title:row.drillTitle,seconds:row.elapsedSeconds,score,
   id:card?.id,version:result?.version,mode:result?.label}
 })
 const dates=new Set(sessions.map(session=>session.day))
 sessions.sort((a,b)=>b.time-a.time)
 const pick=weeklyPracticePick(owner,history,now)
 const card=pick&&LEVEL_UP_CARDS.find(c=>c.id===pick.id)
 const drill=card&&pick?{id:card.id,title:card.title,pressure:pick.version==='pressure',cue:pick.target,reason:pick.reason,evidence:pick.recentEvidence,trend:pick.trend,context:pick.context}:null
 const weekly={suggested,reason,gain:sessions.length?weeklyHighlights(owner,history,now).top:undefined}
 const recap=recapTraining(owner,history,now,logged,weekly.gain)
 return {start,dates,sessions,weekly,recap,drill,goals:scorecardDrills(owner,history,now),practices:countedPractices(owner,history,now),streak:weeklyStreak(owner,history,now),today:localCalendarDate(now)}
}

function dailyGoalHtml(goal:ScorecardDrill){
 const {latest,medalTarget}=goal
 const scores=latest?`<div class="daily-scores">
  <span>Past scores · ${html(latest.label)}</span>
  ${latest.prior?`<span>Prior <b>${latest.prior}</b></span>`:''}
  <span>Last <b>${latest.score}</b></span>
 </div>`:''
 if(!medalTarget)return scores
 const {medal,cue}=medalTarget
 return scores+`<div class="daily-medal">
  ${medalHtml({id:medal.id,tier:medal.next})}
  <div><span>Next medal</span><b>${html(medal.next+' '+medal.name)}</b></div>
  <span>${html(cue)}</span>
 </div>`
}

export function mountDailyFocus(host:HTMLElement,owner:string,active:()=>boolean,drill:(button:HTMLButtonElement,id:string,quick?:Pick<ScorecardDrill,'pressure'|'medalTarget'>)=>void,plan:(button:HTMLButtonElement,weekAhead?:boolean)=>void,coach?:CoachLoopOptions){
 let assessment:AssessmentFocus|undefined
 let training:ReturnType<typeof todayTraining>|undefined
 let openMatch:((button:HTMLButtonElement,event:CalendarOccurrence)=>void)|undefined
 let warnings=new Map<string,ScheduleWarning>()
 let rows:readonly Card[]=[],ready=false,events:CalendarOccurrence[]=[],selected=''
 host.innerHTML=`<div class="daily-switch" hidden>
  <button type="button" class="secondary" aria-label="Previous activity">‹</button>
  <b></b><button type="button" class="secondary" aria-label="Next activity">›</button>
 </div><div class="daily-copy" aria-live="polite"><small></small><strong></strong><span></span><p></p><div class="daily-goal"></div></div>
 <div class="daily-actions"><button type="button" class="secondary" hidden>View match</button><button type="button" class="secondary"></button></div>
 <details class="training-why" hidden><summary></summary><div></div></details>
 <aside class="daily-warning" hidden><b></b><div></div><button type="button" class="secondary">Review event</button></aside>
 <details class="daily-game-plan" hidden><summary>Game plan</summary><div class="tiq-game"></div></details>
 <details class="match-prep" hidden></details>
 <div class="daily-week" hidden>
  <details class="daily-target">
   <summary><span class="target-ring" aria-hidden="true"><b></b></span>
    <span class="target-copy"><strong></strong><span></span></span>
   </summary>
   <div class="target-settings">
    <div class="target-gain" hidden><small>Best gain this week</small><b></b><span></span></div>
    <label>Weekly sessions<select aria-describedby="daily-target-help"></select></label>
    <div id="daily-target-help"></div><div role="status"></div>
   </div>
  </details>
  <div class="week-track"></div>
  <div data-weekly-streak></div><div id="daily-log" class="daily-log" hidden></div>
  <button type="button" class="secondary daily-plan">Plan this week</button></div>
 <div data-daily-notice role="status"></div>`
 let gamePlan:GamePlan|undefined
 let defaultCue=''
 const prep=mountMatchPrep(host.querySelector<HTMLDetailsElement>('.match-prep')!,host.querySelector<HTMLDetailsElement>('.daily-game-plan')!,owner,active,selectedPlan=>{
  gamePlan=selectedPlan
  host.querySelector<HTMLElement>('.daily-copy p')!.textContent=gamePlan?.priorities[0].cue??defaultCue
 },(id,trigger)=>drill(trigger,id),coach)
 const controls=host.querySelector<HTMLElement>('.daily-switch')!
 const [previous,next]=Array.from(controls.querySelectorAll('button'))
 const [view,button]=Array.from(host.querySelectorAll<HTMLButtonElement>('.daily-actions button'))
 const alertBox=host.querySelector<HTMLElement>('.daily-warning')!
 const review=alertBox.querySelector('button')!
 const notice=host.querySelector<HTMLElement>('[data-daily-notice]')!
 const progress=host.querySelector<HTMLElement>('.daily-week')!
 const recap=document.createElement('button')
 recap.type='button'
 recap.hidden=true
 recap.className='secondary sunday-recap'
 recap.setAttribute('aria-haspopup','dialog')
 recap.onclick=()=>{if(active()&&recap.isConnected&&!recap.hidden)plan(recap,true)}
 host.after(recap)
 const planner=progress.querySelector<HTMLButtonElement>('.daily-plan')!
 planner.onclick=()=>{if(active()&&planner.isConnected&&!progress.hidden)plan(planner)}
 const track=progress.querySelector<HTMLElement>('.week-track')!
 const log=progress.querySelector<HTMLElement>('.daily-log')!
 let displayed:typeof training
 const goals=progress.querySelector<HTMLDetailsElement>('.daily-target')!
 const picker=goals.querySelector('select')!
 // Use the same owner-scoped practice history and goal as the weekly recap.
 const weekButton=host.closest('.lab-today')?.querySelector<HTMLElement>('[data-week-progress]')
 const weekDescription=host.closest('.lab-today')?.querySelector<HTMLElement>('#lab-week-progress')
 function weekProgress(stats:typeof training){
  if(!weekButton||!weekDescription)return
  const count=stats?.sessions.length??0,choice=weeklyGoalChoice(owner)
  const target=choice==='auto'?stats?.weekly.suggested:Number(choice)
  weekButton.hidden=!count||!target
  weekButton.textContent=weekButton.hidden?'':count+' / '+target
  weekDescription.textContent=weekButton.hidden?'':count+' of '+target+' practice sessions this week'
 }
 const paintGoal=(saved?:boolean)=>{
  if(!displayed)return
  if(saved!==undefined)weekProgress(displayed)
  const {sessions,dates,weekly}=displayed
  const {suggested,reason,gain}=weekly
  const choice=weeklyGoalChoice(owner)
  const target=choice==='auto'?suggested:Number(choice)
  const count=sessions.length,met=count>=target
  goals.dataset.reached=String(met)
  goals.style.setProperty('--progress',Math.min(100,100*count/target)+'%')
  goals.querySelector('.target-ring b')!.textContent=met?'':count+'/'+target
  const title=met?'Goal reached':'Weekly goal'
  const days=dates.size?dates.size+(dates.size===1?' practice day':' practice days')+' this week':'Start your first drill this week'
  const total=count+' of '+target+(target===1?' session':' sessions')
  goals.querySelector('summary')!.setAttribute('aria-label',title+' · '+total+' · '+days+' · Edit weekly goal')
  goals.querySelector('strong')!.textContent=count>target?title+' · +'+(count-target):met?title+' · '+count+'/'+target:title
  goals.querySelector('.target-copy span')!.textContent=days
  const highlight=goals.querySelector<HTMLElement>('.target-gain')!
  highlight.hidden=!gain
  if(gain){
   const added=gain.after-gain.before
   highlight.querySelector('b')!.textContent=gain.title+' · +'+added+(added===1?' clean rep':' clean reps')
   highlight.querySelector('span')!.textContent=gain.mode+' · '+gain.setting+' · '+gain.before+'/'+gain.attempts+' → '+gain.after+'/'+gain.attempts
  }
  if(picker.dataset.suggested!==String(suggested)){
   picker.innerHTML=weeklyGoalOptions(suggested)
   picker.dataset.suggested=String(suggested)
  }
  picker.value=choice
  goals.querySelector('#daily-target-help')!.textContent=choice==='auto'?reason:'Your target stays the same each week. Choose Auto to follow your recent pace.'
  goals.querySelector('[role=status]')!.textContent=saved===undefined?'':saved?'Saved · '+total:'Couldn’t save. Your goal hasn’t changed.'
 }
 picker.onchange=()=>{
  if(active()&&picker.isConnected&&displayed)paintGoal(saveWeeklyGoal(owner,picker.value))
 }
 const showDay=(day:string)=>{
  const stats=displayed
  if(!stats||!active()||!host.isConnected)return
  const open=track.querySelector<HTMLButtonElement>('[aria-expanded=true]')
  const expand=open?.dataset.day!==day
  open?.setAttribute('aria-expanded','false')
  log.replaceChildren()
  log.hidden=!expand
  if(!expand)return
  const trigger=track.querySelector<HTMLButtonElement>('[data-day="'+day+'"]')!
  trigger.setAttribute('aria-expanded','true')
  const heading=document.createElement('h3')
  heading.textContent=new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'})
  log.append(heading)
  for(const session of stats.sessions.filter(s=>s.day===day)){
   const entry=document.createElement('div')
   const stamp=new Date(session.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
   const minutes=Math.floor(session.seconds/60),seconds=session.seconds%60
   const duration=[minutes?minutes+' min':'',seconds?seconds+' sec':''].filter(Boolean).join(' ')
   const label=document.createElement('small')
   label.textContent=[stamp,duration].filter(Boolean).join(' · ')
   const name=document.createElement('strong')
   name.textContent=session.title
   entry.append(label,name)
   if(session.score){
    const score=document.createElement('p')
    score.textContent=session.mode+' · '+session.score
    entry.append(score)
   }
   const id=session.id
   if(id){
    const repeat=document.createElement('button')
    repeat.type='button';repeat.className='secondary'
    repeat.textContent=session.version?'Repeat drill':'Open drill'
    repeat.setAttribute('aria-label',repeat.textContent+' · '+session.title+' · '+stamp)
    repeat.onclick=()=>{
     if(active()&&repeat.isConnected&&displayed===stats)drill(repeat,id,session.version?{pressure:session.version==='pressure'}:undefined)
    }
    entry.append(repeat)
   }
   log.append(entry)
  }
  log.scrollIntoView({block:'nearest'})
 }
 const paint=()=>{
  if(!ready||!active()||!host.isConnected)return
  const index=Math.max(0,events.findIndex(e=>e.key===selected))
  const item=events[index]
  const warning=item&&warnings.get(item.key)
  alertBox.hidden=!warning
  if(warning){
   alertBox.querySelector('b')!.textContent=(warning.kind==='travel'?'Check travel · ':'')+warning.label
   alertBox.querySelector('div')!.textContent=warning.other.title+' · '+highlightDateDetails(warning.other,new Date())
   review.setAttribute('aria-label','Review '+warning.other.title+' in Calendar')
   review.onclick=()=>{if(active()&&review.isConnected)openMatch?.(review,warning.other)}
  }else review.onclick=null
  const practice=item?.practiceFocus?item:undefined
  const match=practice?undefined:item
  controls.hidden=events.length<2
  controls.querySelector('b')!.textContent='Today · '+(index+1)+' of '+events.length
  const move=(step:number)=>{
   if(!active()||!events.length||button.disabled||view.disabled)return
   selected=events[(index+step+events.length)%events.length].key
   notice.textContent=''
   paint()
  }
  previous.onclick=()=>move(-1)
  next.onclick=()=>move(1)
  const today=localCalendarDate(new Date())
  const last=rows.find(c=>c.match_date<=today)
  const pick=dailyFocus(rows,today,!!match,last?readTakeaway(owner,last.id):null,owner)
  const planned=!match&&practice?.practiceFocus
  let goal=''
  try{
   const target=localStorage.getItem('tiq:active-days:'+owner+':'+today.slice(0,8)+'01')
   if(target&&/^(?:[1-9]|[12][0-9]|3[01])$/.test(target))goal='Goal · '+target+' active day'+(target==='1'?'':'s')
  }catch{/* Device preferences are optional. */}
  const stats=training?.today===today?training:undefined
  weekProgress(stats)
  const report=sundayRecap(today,stats?.recap,rows)
  recap.hidden=!report
  recap.innerHTML=report
  // A saved focus wins over weekly training. A suggestion inferred from
  // sets alone should never displace the player's current weekly drill.
  const suggested=!item&&pick.label!=='Your last takeaway'&&!pick.followUp?.fromReview?stats?.drill:undefined
  const followUp=!item&&!suggested?pick.followUp:undefined
  const target=followUp?stats?.goals.get(followUp.format+'/'+pick.cardId):undefined
  const personal=!item&&!suggested&&pick.label==='Rally rhythm'?openDayDrill(owner,today,rows,stats?.practices??[],assessment):undefined
  const headline=match?'Match day':planned?'Planned drill':suggested?"Today's drill":personal?.label??pick.label
  const cue=planned?planned.target:suggested?.cue??personal?.cue??pick.cue
  const id=planned?planned.cardId:suggested?.id??personal?.id??pick.cardId
  host.dataset.mode=match?'match':planned?'planned':'training'
  const copy=host.querySelector<HTMLElement>('.daily-copy')!
  copy.querySelector('small')!.textContent=headline
  const title=copy.querySelector('strong')!
  title.textContent=match?.title||(planned?practice?.title:suggested?.title??personal?.title??followUp?.title)||''
  title.hidden=!title.textContent
  // Keep the next drill above long coaching cues without separating match
  // actions from the date and venue. Don't move a focused control on refresh.
  const actions=button.parentElement!
  const anchor=!item&&!title.hidden?title:copy
  if(anchor.nextElementSibling!==actions&&!actions.contains(document.activeElement))anchor.after(actions)
  const context=copy.querySelector('span')!
  context.textContent=item?highlightDateDetails(item,new Date()):suggested?suggested.reason+' · '+suggested.evidence:followUp?.reason??personal?.reason??goal
  context.hidden=!context.textContent
  copy.querySelector('.daily-goal')!.innerHTML=target?dailyGoalHtml(target):''
  defaultCue=cue
  const why=host.querySelector<HTMLDetailsElement>('.training-why')!
  why.hidden=!suggested
  const insight=why.querySelector('div')!
  insight.replaceChildren()
  if(suggested){
   const {trend}=suggested
   const delta=trend?trend.totals[2]-trend.totals[0]:0
   why.querySelector('summary')!.textContent=trend?'TiQ insight · '+(trend.weak>=0?'Round '+(trend.weak+1):delta?(delta>0?'+':'')+delta+(Math.abs(delta)===1?' rep':' reps'):'Same total'):'Why this drill?'
   if(trend){
    const bars=document.createElement('div')
    bars.className='training-bars'
    for(const total of trend.totals){
     const point=document.createElement('b')
     point.textContent=total+'/'+trend.attempts
     point.style.setProperty('--fill',100*total/trend.attempts+'%')
     bars.append(point)
    }
    insight.append('Last three · '+trend.mode+' · oldest first',bars)
   }
   insight.append(trend?.goal??suggested.context)
  }else why.open=false
  prep(match,{owner,cards:rows,today,practices:stats?.practices,takeaway:key=>readTakeaway(owner,key)},cue)
  view.hidden=!match
  view.onclick=()=>{if(active()&&view.isConnected&&match)openMatch?.(view,match)}
  progress.hidden=!stats||!!item||(!stats.dates.size&&!suggested&&!stats.streak.count&&weeklyGoalChoice(owner)==='auto')
  if(progress.hidden||displayed!==stats){
   if(progress.hidden)goals.open=false
   displayed=undefined;track.replaceChildren();log.replaceChildren();log.hidden=true
  }
  if(stats&&!progress.hidden&&displayed!==stats){
   displayed=stats
   progress.querySelector('[data-weekly-streak]')!.innerHTML=weeklyStreakHtml(stats.streak)
   paintGoal()
   track.innerHTML=Array.from({length:7},(_,index)=>{
    const day=shiftCalendarDay(stats.start,index)
    const logged=stats.dates.has(day)
    const label=new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'})
    const content='MTWTFSS'[index]+'<b>'+Number(day.slice(-2))+'</b>'
    const current=day===today?'aria-current="date"':''
    return logged?`<button type="button" data-day="${day}" data-state="logged" ${current} aria-label="${label} · Practice logged" aria-controls="daily-log" aria-expanded="false">${content}</button>`:
     `<span role="img" data-state="open" ${current} aria-label="${label}">${content}</span>`
   }).join('')
   track.querySelectorAll<HTMLButtonElement>('button').forEach(day=>day.onclick=()=>showDay(day.dataset.day!))
  }
  const quick=suggested?{pressure:suggested.pressure}:target
  button.textContent=match?'Warm up':planned?'Start planned drill':target?'Start drill · '+target.mode:suggested?'Start drill':'Open drill'
  button.onclick=()=>{
   if(!active()||!button.isConnected)return
   if(planned&&practice)openMatch?.(button,practice)
   else drill(button,match&&gamePlan?gamePlan.drillId:id,quick)
  }
  host.hidden=false
 }
 return {
  assessment:(focus?:AssessmentFocus)=>{assessment=focus;paint()},
  training:(summary:ReturnType<typeof todayTraining>|undefined)=>{training=summary;paint()},
  refreshGoal:()=>{if(displayed){weekProgress(displayed);paintGoal()}else paint()},
  refreshGamePlan:paint,
  scores:(cards:readonly Card[])=>{rows=cards;paint()},
  schedule:(day:CalendarOccurrence[],open:(button:HTMLButtonElement,event:CalendarOccurrence)=>void)=>{
   openMatch=open
   warnings=scheduleSummary(day).warnings
   events=dailyActivities(day)
   if(!events.some(e=>e.key===selected))selected=''
   ready=true
   paint()
  },
 }
}
