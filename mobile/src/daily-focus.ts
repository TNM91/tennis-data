import {clearReview,readReview,scorecardFocus,scorecardRecommendation,type ReviewCard as Card} from './tiq-match-review'
import {scorecardDrills,type ScorecardDrill} from './scorecard-drills'
import {html} from './html'
import {formatCalendarDay} from '../../lib/calendar-date'
import {plays} from './match-tactics'
import {readTakeaway} from './tiq-match-focus'
import {takeawayKey as key} from './tiq-progress-keys'
import {drillWeek,saveWeeklyGoal,weeklyGoalChoice,weeklyGoalOptions} from './weekly-drill-goal'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {drillHistoryKey,readDrillEvidence,weeklyHighlights} from './drill-progress'
import {dailyProgression} from './daily-progression'
import type {TrainingSession} from './level-up-data'
import {medalHtml,weeklyStreak,weeklyStreakHtml} from './practice-awards'
import {openDayDrill,type AssessmentFocus} from './tiq-daily-link'
import type {TiqCoach} from '../../lib/tiq-self-assessment'
import type {TrainingCoachWork} from './training-inbox-data'
import {matchPracticeCue,type PracticeForMatch} from './tiq-coach-loop'
import {dailyCoachingCue} from './daily-coaching-cue'
import {competitionWindow,eventBrief,playerProfile} from './player-intelligence'
import {mountMatchPrep} from './match-prep'
import {practiceReminder,revisitTiming,weeklyMatchPlan} from './weekly-match-focus'
import {courtReplay,scorecardPractices} from './tiq-practice-impact'
import {countedPractices,fitsPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'
import type {GamePlan} from './tiq-game-plan'
import type {CoachLoopOptions} from './tiq-coach-loop-view'
import {needsCalendarReply,scheduleSummary,type ScheduleWarning} from './calendar-planner'
import {agendaStart,declinedDate} from './lab-priorities'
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
export {readTakeaway}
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
 const review=host.querySelector<HTMLDetailsElement>('.tiq-check')!
 const summary=review.querySelector('summary')!
 const pick=document.createElement('small')
 pick.hidden=true
 summary.append(pick)
 review.insertAdjacentHTML('beforeend',`<label>Next warm-up
  <span><select data-warmup><option value="">Use suggestion</option>
   ${choices.map(c=>`<option value="${c.cardId}">${c.title}</option>`).join('')}
  </select></span></label><small role="status" data-warmup-status></small>`)
 const select=host.querySelector<HTMLSelectElement>('[data-warmup]')!,status=host.querySelector<HTMLElement>('[data-warmup-status]')!
 const detail=host.parentElement?.querySelector('#match-practice-detail')
 const original='Explore other drills and practice targets'
 const saved=readTakeaway(owner,match.id)
 if(choices.some(c=>c.cardId===saved))select.value=saved!
 const describe=()=>{
  const index=scorecardFocusOptions.findIndex(c=>c.cardId===select.value)
  if(detail)detail.textContent=index<0?original:scorecardFocusOptions[index].target
  pick.hidden=index<0
  pick.textContent=index<0?'':'Next warm-up · '+scorecardFocusOptions[index].title
  status.textContent=index<0?'Optional · Pick a different warm-up for My Lab.':tactics[index]+' · Saved on this device'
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
   const {next,target,reason,fromReview,debrief}=scorecardRecommendation(owner,match,cards)
   const date=new Date(match.match_date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
   if(next)return {label:match.format+' follow-up · '+date,cue:target??next.target,cardId:next.drill.id,
    followUp:{format:match.format,title:next.drill.title,reason,fromReview,day:match.match_date,detail:debrief?.selected?.label}}
  }
 }
 if(form.suggestion)return {label:'Recent results',cue:form.suggestion.reason,cardId:form.suggestion.id}
 if(matchDay)return {label:'First four points',cue:tactics[1],cardId:'return-depth-lane'}
 if(recent[0]?.format==='doubles')return {label:'Doubles focus',cue:tactics[3],cardId:'doubles-return-first-move'}
 return {label:'Rally rhythm',cue:'Build a steady rally. Aim for ten clean hits in a row.',cardId:'wall-rally-rhythm'}
}

// A single invitation to finish a recent plan. Date alone can't tell us
// which match the player meant after a doubleheader or a partial download.
export function pendingDebrief(owner:string,rows:readonly Card[],today:string,cutoff='',practices:readonly CountedPractice[]=[]){
 const [match]=progressMatches(rows,today)
 if(!match||match.match_date<shiftCalendarDay(today,-6)||match.match_date<=cutoff)return
 const review=readReview(owner,match)
 if(review?.best||review?.work)return
 const focus=scorecardFocus(owner,match,rows,today)??scorecardPractices(owner,rows,practices,match,today)
  .find(c=>c.replay&&c.before&&c.before.date>cutoff)?.practice.skill
 if(focus)return {match,focus}
}

export function dailyActivities(day:CalendarOccurrence[]){
 return day.filter(e=>((e.kind==='match'||e.source==='competition')&&!needsCalendarReply(e)&&!declinedDate(e)&&e.readiness!=='Maybe')||
  (e.source==='personal'&&e.kind==='practice'&&!e.recurring&&e.practiceFocus&&!e.practiceCompletion))
  .map(event=>({event,start:agendaStart(event)})).sort((a,b)=>a.start-b.start).map(row=>row.event)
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
 const practices=countedPractices(owner,history,now)
 const drill=dailyProgression(owner,history,now,practices)
 const weekly={suggested,reason,gain:sessions.length?weeklyHighlights(owner,history,now).top:undefined}
 const recap=recapTraining(owner,history,now,logged,weekly.gain)
 return {start,dates,sessions,weekly,recap,drill,goals:scorecardDrills(owner,history,now),practices,streak:weeklyStreak(owner,history,now),today:localCalendarDate(now)}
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

export function mountDailyFocus(host:HTMLElement,owner:string,active:()=>boolean,drill:(button:HTMLButtonElement,id:string,quick?:Pick<ScorecardDrill,'pressure'|'medalTarget'>&{cue?:string})=>void,plan:(button:HTMLButtonElement,weekAhead?:boolean)=>void,coach?:CoachLoopOptions,planHit?:(button:HTMLButtonElement)=>void,profile?:(trigger:HTMLButtonElement,prep:boolean)=>void,viewWeek?:(trigger:HTMLButtonElement)=>void,reviewMatch?:(card:Card,trigger:HTMLButtonElement,sessionId?:string)=>boolean){
 let ahead:CalendarOccurrence[]=[]
 let leadMatch:{key:string;button:HTMLButtonElement}|undefined
 let openDay=false
 let assessment:AssessmentFocus|undefined
 let training:ReturnType<typeof todayTraining>|undefined
 let coachWork:TrainingCoachWork|undefined,coaches:readonly TiqCoach[]=[],scoreCutoff=''
 const practiceForMatch:PracticeForMatch=(date,format)=>{
  if(!active()||!host.isConnected)return
  return matchPracticeCue(owner,rows,localCalendarDate(),format,date,coachWork,coaches,scoreCutoff)
 }
 let openMatch:((button:HTMLButtonElement,event:CalendarOccurrence)=>void)|undefined
 let warnings=new Map<string,ScheduleWarning>()
 let dismissed:string|undefined
 let rows:readonly Card[]=[],ready=false,events:CalendarOccurrence[]=[],selected=''
 host.innerHTML=`<button type="button" class="secondary pi-daily" hidden></button>
 <div class="daily-switch" hidden>
  <button type="button" class="secondary" aria-label="Previous activity">‹</button>
  <b></b><button type="button" class="secondary" aria-label="Next activity">›</button>
 </div><div class="daily-copy" aria-live="polite"><small></small><strong></strong><span></span><div class="tiq-game daily-format" hidden></div><div class="daily-match-focus" hidden></div><p></p><div class="daily-goal"></div></div>
 <div class="daily-actions"><button type="button" class="secondary" hidden>View match</button><button type="button" class="secondary"></button></div>
 <button type="button" class="secondary daily-variation" hidden aria-haspopup="dialog"><span><small></small><b></b></span></button>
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
 let gamePlan:GamePlan|undefined,featuredTeam:string|undefined
 let defaultCue=''
 const formatHost=host.querySelector<HTMLElement>('.daily-format')!
 const prep=mountMatchPrep(host.querySelector<HTMLDetailsElement>('.match-prep')!,host.querySelector<HTMLDetailsElement>('.daily-game-plan')!,owner,active,selectedPlan=>{
  gamePlan=selectedPlan
  const focus=host.querySelector<HTMLElement>('.daily-match-focus')!
  const result=gamePlan?.weeklyResult
  focus.hidden=!gamePlan
  focus.innerHTML=gamePlan?`<b>${html(gamePlan.skill.skill)} · ${gamePlan.format}</b>${gamePlan.replay?`<em>${html(gamePlan.replay.detail.label)}</em>`:result?
   `<em>My Week · ${result.clean}/${result.attempts}</em>`:gamePlan.saved===gamePlan.skill.id?'<em>Saved focus</em>':gamePlan.carry?'<em>After practice</em>':''}`:''
  host.querySelector<HTMLElement>('.daily-copy p')!.textContent=gamePlan?.priorities[0].cue??defaultCue
 },(id,trigger)=>drill(trigger,id),coach,formatHost,()=>paint())
 const controls=host.querySelector<HTMLElement>('.daily-switch')!
 const [previous,next]=Array.from(controls.querySelectorAll('button'))
 const summary=host.querySelector<HTMLButtonElement>('.pi-daily')!
 const variation=host.querySelector<HTMLButtonElement>('.daily-variation')!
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
 // Calendar and player data can settle together. Paint the schedule and
 // direct actions immediately, folding the remaining reads into one frame.
 let pendingFrame:number|undefined
 const schedulePaint=()=>{
  if(!ready||pendingFrame!==undefined||!active()||!host.isConnected)return
  pendingFrame=requestAnimationFrame(()=>{
   pendingFrame=undefined
   paint()
  })
 }
 const paint=()=>{
  if(pendingFrame!==undefined){cancelAnimationFrame(pendingFrame);pendingFrame=undefined}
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
  // Let Up Next handle the logistics only when the same match is
  // directly above us. Switched activities keep their own details and link.
  const featured=!!match&&events.length===1&&(featuredTeam===match.key||leadMatch?.key===match.key)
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
  const dayPlan=competitionWindow(ahead,today)[0]
  const stats=training?.today===today?training:undefined
  const pending=reviewMatch&&!item&&!dayPlan?pendingDebrief(owner,rows,today,scoreCutoff,stats?.practices):undefined
  const debrief=pending?.match.id===dismissed?undefined:pending
  const planned=!match&&practice?.practiceFocus
  let goal=''
  try{
   const target=localStorage.getItem('tiq:active-days:'+owner+':'+today.slice(0,8)+'01')
   if(target&&/^(?:[1-9]|[12][0-9]|3[01])$/.test(target))goal='Goal · '+target+' active day'+(target==='1'?'':'s')
  }catch{/* Device preferences are optional. */}
  weekProgress(stats)
  const report=sundayRecap(today,stats?.recap,rows)
  recap.hidden=!report
  recap.innerHTML=report
  // A saved focus wins over weekly training. A suggestion inferred from
  // sets alone should never displace the player's current weekly drill.
  const reviewed=pick.followUp
  const replay=!item&&!dayPlan&&reviewed?.detail&&reviewed.day>scoreCutoff&&stats
   ?courtReplay(owner,rows,stats.practices,today,reviewed.format):undefined
  const result=replay?.proof.practice.result
  const tailored=!item&&reviewed?.detail&&reviewed.day>=shiftCalendarDay(today,-6)&&
   !stats?.practices.some(p=>p.skill.drill.id===pick.cardId&&p.day>reviewed.day&&fitsPractice(p,reviewed.format))
  const repeat=!replay&&!tailored&&!item&&stats&&pick.label!=='Your last takeaway'
   ?practiceReminder(weeklyMatchPlan(owner,rows,stats.practices,today)):undefined
  const readyForMatch=repeat?.step==='play'
  const suggested=!item&&!repeat&&pick.label!=='Your last takeaway'&&!pick.followUp?.fromReview?stats?.drill:undefined
  // Keep the saved play beside its question instead of guessing a drill
  // from the score. Preserve existing plans and explicit drill selections.
  const opener=debrief&&!repeat&&!suggested&&pick.label!=='Your last takeaway'?debrief.focus:undefined
  const followUp=!item&&!suggested&&!opener?reviewed:undefined
  const target=!replay&&!tailored&&followUp&&!repeat?stats?.goals.get(followUp.format+'/'+pick.cardId):undefined
  const personal=!item&&!suggested&&pick.label==='Rally rhythm'?openDayDrill(owner,today,rows,stats?.practices??[],assessment):undefined
  const headline=replay?'Next '+replay.format+' match':opener?'Revisit your first play':repeat?(readyForMatch?'Ready for '+repeat.format:repeat.revisit.due?'Time to revisit':'Practice priority'):
   match?'Match day':planned?'Planned drill':suggested?"Today's drill"+(suggested.mode?' · '+suggested.mode:''):personal?.label??pick.label
  formatHost.hidden=!match||!!match.scorecardFormat
  const cue=replay?replay.detail.court:opener?plays[opener.id].warm:match&&!match.scorecardFormat?'Choose singles or doubles to see your tactic.':
   planned?planned.target:repeat?.revisit.cue??suggested?.cue??personal?.cue??pick.cue
  const id=opener?.drill.id??(planned?planned.cardId:repeat?.skill.drill.id??suggested?.id??personal?.id??pick.cardId)
  host.dataset.mode=match?'match':planned?'planned':'training'
  const copy=host.querySelector<HTMLElement>('.daily-copy')!
  copy.toggleAttribute('data-court-cue',!!replay)
  copy.querySelector('small')!.textContent=headline
  const title=copy.querySelector('strong')!
  title.textContent=replay?replay.skill.skill+' · '+replay.detail.label:opener?opener.drill.title:featured?'Your opening play':match?.title||(planned?practice?.title:repeat?.skill.drill.title??suggested?.title??personal?.title??followUp?.title)||''
  title.hidden=!title.textContent
  // Keep the next drill above long coaching cues without separating match
  // actions from the date and venue. Don't move a focused control on refresh.
  const actions=button.parentElement!
  const anchor=!item&&!replay&&!title.hidden?title:copy
  if(anchor.nextElementSibling!==actions&&!actions.contains(document.activeElement))anchor.after(actions)
  const context=copy.querySelector('span')!
  context.textContent=opener?'':tailored&&followUp?'Match debrief · '+followUp.detail:repeat?(readyForMatch?repeat.result.clean+'/'+repeat.result.attempts+' in practice.':repeat.revisit.reason)+' '+revisitTiming(repeat):
   featured?'':item?highlightDateDetails(item,new Date()):suggested?suggested.reason+' · '+suggested.evidence:followUp?.reason??personal?.reason??goal
  copy.toggleAttribute('data-progression',!!suggested?.mode)
  if(suggested?.mode){
   const reason=document.createElement('b')
   reason.textContent=suggested.reason
   context.replaceChildren(reason,document.createTextNode(suggested.evidence))
  }
  if(replay&&result){
   const tally=document.createElement('b')
   tally.textContent=result.clean+'/'+result.attempts
   context.replaceChildren(replay.skill.drill.title+' ',tally)
  }
  context.hidden=!context.textContent
  copy.querySelector('.daily-goal')!.innerHTML=target?dailyGoalHtml(target):''
  defaultCue=cue
  const change=suggested?.variation
  variation.hidden=!change
  variation.onclick=null
  if(change){
   variation.querySelector('small')!.textContent='Change the pattern · '+change.setup
   variation.querySelector('b')!.textContent='Try '+change.title
   variation.onclick=()=>{
    if(!active()||!variation.isConnected||variation.hidden)return
    drill(variation,change.id,{pressure:false,cue:change.cue})
   }
  }
  const why=host.querySelector<HTMLDetailsElement>('.training-why')!
  why.hidden=!suggested
  const insight=why.querySelector('div')!
  insight.replaceChildren()
  if(suggested){
   const {trend}=suggested
   why.querySelector('summary')!.textContent=trend&&suggested.mode?'Why this drill? · '+trend.totals.length+' days':'Why this drill?'
   if(trend){
    const bars=document.createElement('div')
    bars.className='training-bars'
    bars.style.setProperty('--days',String(trend.totals.length))
    for(const total of trend.totals){
     const point=document.createElement('b')
     point.textContent=total+'/'+trend.attempts
     point.style.setProperty('--fill',100*total/trend.attempts+'%')
     bars.append(point)
    }
    insight.append(trend.mode+' · oldest first',bars)
   }
   insight.append(trend?.goal??suggested.context)
  }else why.open=false
  prep(match,{owner,cards:rows,today,practiceForMatch,practices:stats?.practices,takeaway:key=>readTakeaway(owner,key)},cue)
  const invite=!!(openDay&&planHit&&!item&&(assessment||rows.length||stats?.sessions.length))
  view.hidden=featured||(!match&&!invite)
  view.textContent=invite?'Plan a hit':'View match'
  actions.toggleAttribute('data-open-day',invite)
  view.onclick=()=>{
   if(!active()||!view.isConnected||view.hidden)return
   if(match)openMatch?.(view,match)
   else if(invite)planHit?.(view)
  }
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
  const quick=replay||tailored?{pressure:false,cue:pick.cue}:repeat?.step==='practice'?{pressure:false,cue:repeat.revisit.cue}:suggested?{pressure:suggested.pressure,cue:suggested.mode?suggested.cue:undefined}:target
  button.textContent=replay?'Repeat drill':readyForMatch&&viewWeek?'View My Week':repeat?.step==='practice'?'Start control drill':match?'Warm up':planned?'Start planned drill':tailored?'Start drill':target?'Start drill · '+target.mode:suggested?'Start drill':'Open drill'
  button.onclick=()=>{
   if(!active()||!button.isConnected)return
   if(readyForMatch&&viewWeek)viewWeek(button)
   else if(planned&&practice)openMatch?.(button,practice)
   else drill(button,match&&gamePlan?gamePlan.drillId:id,quick)
  }
  // The opening play belongs to its own fixture, never to a different RSVP
  // that the calendar has promoted to the top of the day.
  const beside=leadMatch?.button.isConnected&&leadMatch.key===dayPlan?.key?leadMatch.button:undefined
  if(beside){
   if(summary.previousElementSibling!==beside)beside.after(summary)
  }else if(summary.parentElement!==host)host.prepend(summary)
  if(beside&&dayPlan)summary.setAttribute('aria-label','Warm-up and first play for '+dayPlan.title+(dayPlan.scorecardFormat?' · '+dayPlan.scorecardFormat:''))
  else summary.removeAttribute('aria-label')
  const side=match?.scorecardFormat??dayPlan?.scorecardFormat??last?.format
  const brief=dayPlan?.scorecardFormat&&profile?eventBrief(owner,rows,today,dayPlan,dayPlan.scorecardFormat,stats?.practices??[],practiceForMatch):undefined
  const perspective=!debrief&&!dayPlan&&side&&profile?playerProfile(owner,rows,today,side,stats?.practices??[],assessment?.id):undefined
  const coachingCue=perspective&&!item&&stats&&!pending&&pick.label!=='Your last takeaway'?
   dailyCoachingCue(owner,perspective,rows,stats.practices,today,scoreCutoff):undefined
  const coaching=coachingCue?.check?
   reviewMatch&&coachingCue.check.card.id!==dismissed?coachingCue:undefined:
   perspective?.skill?.drill.id===id&&!tailored&&!replay?coachingCue:undefined
  if(coaching&&!coaching.check&&followUp&&!repeat&&followUp.fromReview&&
   (followUp.reason==='Keep it sharp'||followUp.reason==='Work on '+perspective?.skill?.skill.toLowerCase()))context.hidden=true
  summary.toggleAttribute('data-coaching',!!coaching)
  if(beside&&brief?.carry)summary.setAttribute('aria-label',summary.getAttribute('aria-label')+' · '+brief.focus.skill+' · '+brief.carry.summary)
  summary.hidden=!debrief&&(!profile||(!dayPlan&&!perspective?.skill))
  summary.innerHTML=debrief?
   `<span><small>Match debrief · ${html(new Date(debrief.match.match_date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}))}</small>
    <b>How did your ${html(debrief.focus.skill.toLowerCase())} hold up?</b><span class="pi-hint">Review ${debrief.match.format} play</span></span>`:beside?
   brief?.carry?`<span><b>Warm-up &amp; first play</b><small><em>${html(brief.focus.skill)}</em> · ${html(brief.carry.summary)}</small></span>`:
   `<b>Warm-up &amp; first play</b>${brief?`<span class="pi-hint">${html(brief.focus.skill)}</span>`:''}`:dayPlan?
   `<span><small>${html(brief?dayPlan.title:'Match prep · '+(dayPlan.date===today?'Today':formatCalendarDay(dayPlan.date,false)))}</small>
    <b>${brief?'First play · '+html(brief.focus.skill):html(dayPlan.title)}</b>
    <span class="pi-hint">${brief?.carry?html(brief.carry.summary)+' · Warm-up &amp; first play':'View warm-up &amp; opening play'}</span></span>`:
   coaching&&perspective?.skill?`<span><small><em>TiQ</em> · ${side} · ${html(perspective.skill.skill)}</small>
    <b>${html(coaching.title)}</b><span class="pi-tip">${html(coaching.tip)}</span>
    <span class="pi-hint">${coaching.check?'Review '+html(new Date(coaching.check.card.match_date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}))+' match':'View my profile'}</span></span>`:
   perspective?.skill?'<span><small>Player profile · '+side+'</small><b>'+html(perspective.skill.skill)+' · '+html(perspective.source)+'</b><span class="pi-hint">View my profile</span></span>':''
  summary.onclick=()=>{
   if(!active()||summary.hidden)return
   if(coaching?.check){
    const {card,sessionId}=coaching.check
    const answer=readReview(owner,card)
    if(localCalendarDate()!==today||answer?.best||answer?.work){paint();return}
    if(!reviewMatch?.(card,summary,sessionId))notice.textContent='Finish any open edits, then reopen the match log.'
    return
   }
   if(!debrief){profile?.(summary,!!dayPlan);return}
   const current=pendingDebrief(owner,rows,localCalendarDate(),scoreCutoff,stats?.practices)
   if(current?.match!==debrief.match||current.focus!==debrief.focus){paint();return}
   if(!reviewMatch?.(debrief.match,summary))notice.textContent='Finish any open edits, then reopen the match log.'
  }
  host.hidden=false
 }
 return {
  // A second, unconfirmed match on the same day can make a saved focus ambiguous.
  upcoming:()=>ahead,
  practiceForMatch,
  coachWork:(work:TrainingCoachWork|null)=>{coachWork=work??undefined;schedulePaint()},
  assessment:(focus?:AssessmentFocus,links?:readonly TiqCoach[])=>{assessment=focus;coaches=links??[];schedulePaint()},
  training:(summary:ReturnType<typeof todayTraining>|undefined)=>{training=summary;schedulePaint()},
  refreshGoal:()=>{if(displayed){weekProgress(displayed);paintGoal()}else paint()},
  refreshGamePlan:paint,
  skipDebrief:(id:string)=>{dismissed=id;paint()},
  scores:(cards:readonly Card[],cutoff='')=>{rows=cards;scoreCutoff=cutoff;schedulePaint()},
  schedule:(day:CalendarOccurrence[],open:(button:HTMLButtonElement,event:CalendarOccurrence)=>void,free=false,teamKey?:string,upcoming:CalendarOccurrence[]=[],lead?:{key:string;button:HTMLButtonElement})=>{
   ahead=upcoming
   leadMatch=lead
   featuredTeam=teamKey
   openDay=free
   openMatch=open
   warnings=scheduleSummary(day).warnings
   events=dailyActivities(day)
   if(!events.some(e=>e.key===selected))selected=''
   ready=true
   paint()
  },
 }
}
