import type {SupabaseClient} from '@supabase/supabase-js'
import type {Format} from '../../lib/tiq-performance'
import {weekReport,weekPractice,coachHighlights,type WeekReport} from './tiq-week-report'
import {mountCoachDraft,type CoachDraftAction} from './tiq-coach-draft'
import {developmentWeek,type DevelopmentWeek} from './tiq-development'
import {milestoneHtml} from './tiq-milestones-view'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'
import {practiceOutings,weekOuting} from './tiq-practice-impact'
import {mountImpact} from './tiq-practice-impact-view'

type Actions={
 review?:(card:ReviewCard,button:HTMLButtonElement)=>void;log?:()=>void;drill:(id:string)=>void
 plan?:(week?:DevelopmentWeek)=>void;existing?:()=>boolean;compose?:CoachDraftAction
}
const record=(part:WeekReport['week'])=>part.wins+'W · '+(part.count-part.wins)+'L'
const shortDay=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
export function mountWeekReport(host:HTMLElement,client:SupabaseClient,owner:string,cards:readonly ReviewCard[],today:string,
 active:()=>boolean,actions:Actions){
 const select=host.querySelector<HTMLSelectElement>('[data-week-format]')!
 const body=host.querySelector<HTMLElement>('[data-week-content]')!
 let practices:CountedPractice[]|null|undefined
 let report:WeekReport|undefined
 function trainingSummary(data:WeekReport){
  const {priority,reason}=data
  const practice=practices&&weekPractice(data,practices)
  body.querySelector<HTMLElement>('[data-counted-days]')!.textContent=practice?String(practice.days):'—'
  const notice=body.querySelector<HTMLElement>('[data-session-count]')!
  notice.textContent=practice?`${practice.rows.length} full drill ${practice.rows.length===1?'session':'sessions'}`:practices===null?'Practice history unavailable.':'Checking practice history…'
  if(practices===undefined)return
  if(practice?.compatible.length){
   const outings=practiceOutings(owner,cards,practice.compatible,today,data.format)
   const latest=weekOuting(outings,data.start)
   if(latest)mountImpact(body.querySelector<HTMLElement>('[data-week-impact]')!,outings,latest,today,data.format,actions,true)
  }
  const plan=body.querySelector<HTMLButtonElement>('[data-weekly-plan]')
  if(plan&&actions.plan){
   const proposal=priority&&practice&&!actions.existing?.()?developmentWeek(priority.drill.id,reason,practice.compatible,today):undefined
   if(proposal||actions.existing?.()){
    plan.hidden=false
    plan.textContent=proposal?'Plan next week':'Open my practice plan'
    plan.onclick=()=>{if(active()&&plan.isConnected)actions.plan?.(actions.existing?.()?undefined:proposal)}
   }
  }
  body.querySelector<HTMLElement>('[data-week-awards]')!.innerHTML=milestoneHtml(owner,cards,today,practices??[])
  if(actions.compose)mountCoachDraft(body.querySelector<HTMLElement>('[data-week-share]')!,client,owner,
   ()=>active()&&!host.hidden,data,coachHighlights(data,practice??undefined),actions.compose)
 }
 function paint(format:Format){
  if(!active())return
  select.value=format
  const data=weekReport(owner,cards,today,format)
  report=data
  const {week,prior,reviewed,missing,priority,reason,strength}=data
  body.innerHTML=`<section class="week-score" aria-label="Weekly results">
    <small>${shortDay(data.start)} – ${shortDay(today)}</small>
    <h3>${week.count?record(week):'No matches logged'}</h3>
    <p>Previous 7 days · ${prior.count?record(prior):'No matches logged'}</p>
    <div class="week-stats"><div><b>${week.count}</b>Played</div><div><b>${reviewed}</b>Reviewed</div><div><b data-counted-days>—</b>Drill days</div></div>
    <p data-session-count role="status"></p></section>
   ${strength?`<p class="week-strength">Top strength this week · <b>${strength.skill}</b></p>`:''}
   ${missing&&actions.review?`<button type="button" class="secondary" data-week-review>Review ${shortDay(missing.match_date)} match</button>`:
     !week.count&&actions.log?'<button type="button" class="secondary" data-week-log>Open match log</button>':''}
   <section class="week-focus"><small>Next 7 days</small>
    ${priority?`<h3>${priority.skill}</h3><p>${reason} · ${priority.target}</p>
     <button type="button" data-weekly-drill>Open ${priority.drill.title}</button>`:
     '<p>Mark what held up and what needs work in a match review to get your next drill.</p>'}
    <button type="button" class="secondary" data-weekly-plan hidden></button></section>
   <div data-week-impact></div><div data-week-share></div><div data-week-awards></div>
   <p class="week-source">From loaded ${format} scorecards and full drills. Solo and partner drills count in both formats. Sync private reviews from Performance.</p>`
  const review=body.querySelector<HTMLButtonElement>('[data-week-review]')
  if(review&&missing)review.onclick=()=>{if(active()&&review.isConnected)actions.review?.(missing,review)}
  const log=body.querySelector<HTMLButtonElement>('[data-week-log]')
  if(log)log.onclick=()=>{if(active()&&log.isConnected)actions.log?.()}
  const drill=body.querySelector<HTMLButtonElement>('[data-weekly-drill]')
  if(drill&&priority)drill.onclick=()=>{if(active()&&drill.isConnected)actions.drill(priority.drill.id)}
  trainingSummary(data)
 }
 select.onchange=()=>paint(select.value==='doubles'?'doubles':'singles')
 return {
  open:(format:Format)=>{if(report?.format!==format)paint(format)},
  invalidate:()=>{report=undefined},
  hide:()=>{const share=body.querySelector('details.week-coach');if(share)share.removeAttribute('open')},
  training:(rows:CountedPractice[]|null)=>{practices=rows;if(active()&&report)trainingSummary(report)}
 }
}
