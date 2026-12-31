import websiteUi from '../generated/website-ui.json'
import {formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {localCalendarDate,type CalendarOccurrence} from './calendar-data'
import {canSaveOpener,competitionWindow} from './player-intelligence'
import {readMatchFocus,readTakeaway,saveMatchFocus} from './tiq-match-focus'
import {bindMatchTools,matchToolsHtml} from './match-warmup-view'
import type {MatchWarmup} from './match-warmup'
import {matchDayPlan} from './tiq-game-plan'
import type {PracticeForMatch} from './tiq-coach-loop'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'
import type {WeekReport} from './tiq-week-report'
import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {html} from './html'

export type CourtActions={
 scout?:(format:ReviewCard['format'],label:string,routine:MatchWarmup)=>void
 upcoming?:()=>CalendarOccurrence[]
 practiceForMatch?:PracticeForMatch
 practiceGain?:TiqSkillId
 focusChanged?:()=>void
}

export function weeklyCourtPlan(owner:string,cards:readonly ReviewCard[],week:WeekReport,
 practices:readonly CountedPractice[],events:readonly CalendarOccurrence[],practiceForMatch?:PracticeForMatch,practiceGain?:TiqSkillId){
 const {today,format}=week
 const event=competitionWindow(events,today).find(e=>e.scorecardFormat===format)
 const date=event?.date??today
 const plan=matchDayPlan({owner,cards,today,matchDate:date,competition:event,practices,practiceForMatch,
  practiceGain:week.priority?undefined:practiceGain,takeaway:id=>readTakeaway(owner,id)},format)
 if(!event&&!plan.personalized)return
 const saveable=event?canSaveOpener(events,event,today):
  !events.some(e=>e.source==='competition'&&e.date===today&&(!e.scorecardFormat||e.scorecardFormat===format))
 return {plan,event,date,saveable}
}

export function mountWeeklyCourt(host:HTMLElement,owner:string,cards:readonly ReviewCard[],week:WeekReport,
 practices:readonly CountedPractice[],active:()=>boolean,actions:CourtActions){
 const read=()=>weeklyCourtPlan(owner,cards,week,practices,actions.upcoming?.()??[],actions.practiceForMatch,actions.practiceGain)
 const {format,today}=week
 function draw(){
  const state=read()
  if(!state){host.replaceChildren();return}
  const {event,date,plan,saveable}=state
  const {skill,saved,priorities,warm}=plan
  const day=date===today?'Today':new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
  const start=event?.time?formatCaptainPracticeTime(event.time.slice(0,5)):''
  const title=event?day+' · '+skill.skill:skill.skill
  const action=saved?'Clear saved focus':date===today?'Use for today’s '+format:'Save focus for '+day
  const opened=host.querySelector('details')?.open
  host.innerHTML=`<details class="week-court" ${opened?'open':''}>
   <summary><span aria-hidden="true">${websiteUi.icons.tactics}</span><span><small>Match plan · ${format}</small>
    <strong>${html(title)}${saved?' · Saved':''}</strong></span></summary>
   ${event?`<p class="court-fixture">${html(event.title)}${start?` <span>${html(start)}</span>`:''}</p>`:''}
   ${plan.rematch&&actions.scout?`<button type="button" class="secondary" data-week-scout>View scouting report <span aria-hidden="true">→</span></button>`:''}
   <p class="court-warm"><b>Warm up</b> ${html(warm)}</p>${matchToolsHtml}
   <ol class="pi-steps" role="list" aria-label="Three priorities">
    ${priorities.map((p,i)=>`<li${i===0?' data-court-cue':''}><b>${html(p.label)}</b><p>${html(p.cue)}</p></li>`).join('')}
   </ol>
   ${saveable?`<button type="button" class="secondary" data-week-save>${html(action)}</button>`:''}
   <p role="status">${!saveable?'Preview only. Check your schedule and match format before saving a focus.':
    saved?'Saved on this device. Check how it went on your '+format+' scorecard.':
    'Private to this device. Your '+format+' scorecard will ask how it went.'}</p>
  </details>`
  const panel=host.querySelector('details')!
  const transfer=host.parentElement?.querySelector('[data-week-transfer] p')
  panel.toggleAttribute('data-shows-transfer',!!transfer&&transfer.textContent===priorities[0].cue)
  panel.querySelector('summary')!.onclick=()=>{
   if(!panel.open)requestAnimationFrame(()=>{
    if(active()&&panel.open&&panel.isConnected)panel.scrollIntoView({block:'start'})
   })
  }
  bindMatchTools(host,plan.routine,active)
  const scout=host.querySelector<HTMLButtonElement>('[data-week-scout]')
  const opponent=plan.rematch?.label
  if(scout&&opponent)scout.onclick=()=>{if(active()&&scout.isConnected)actions.scout?.(format,opponent,plan.routine)}
  const save=host.querySelector<HTMLButtonElement>('[data-week-save]')
  if(!save)return
  save.onclick=()=>{
   if(!active()||!save.isConnected||!panel.open)return
   const status=host.querySelector<HTMLElement>('[role=status]')!
   // A calendar refresh, a new day or a change in another view can make
   // the original button stale. Never retarget a save to another date.
   const current=read()
   if(localCalendarDate()!==today||!current?.saveable||current.date!==date||current.event?.key!==event?.key||
     event&&!canSaveOpener(actions.upcoming?.()??[],event,today)||
     current.plan.skill.id!==skill.id||readMatchFocus(owner,date,format)?.id!==saved){
    status.textContent='Your schedule or focus changed. Reopen the weekly report to refresh.'
    return
   }
   if(!saveMatchFocus(owner,date,format,saved?null:skill.id)){
    status.textContent='Couldn’t save on this device. You can still use the plan.'
    return
   }
   draw()
   actions.focusChanged?.()
   host.querySelector<HTMLButtonElement>('[data-week-save]')?.focus({preventScroll:true})
  }
 }
 draw()
}
