import type {SupabaseClient} from '@supabase/supabase-js'
import type {Format} from '../../lib/tiq-performance'
import {weekReport,weekPractice,coachHighlights,type WeekReport} from './tiq-week-report'
import {mountCoachDraft,type CoachDraftAction} from './tiq-coach-draft'
import {developmentWeek,pressurePrefix,type DevelopmentWeek} from './tiq-development'
import {milestoneHtml} from './tiq-milestones-view'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'
import {weeklyDrillReport} from './tiq-practice-impact'
import {mountImpact} from './tiq-practice-impact-view'

type Actions={
 review?:(card:ReviewCard,button:HTMLButtonElement)=>void;log?:()=>void;drill:(id:string,pressure?:boolean)=>void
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
  const impact=body.querySelector<HTMLElement>('[data-week-impact]')!
  impact.replaceChildren()
  const progress=practice?.compatible.length?weeklyDrillReport(owner,cards,practice.compatible,data):undefined
  if(progress?.drills.length){
   const {outings,drills,matchCount}=progress
   impact.innerHTML=`<div class="week-impact-heading"><h3>Practice in matches</h3>
    <span>${drills.length} ${drills.length===1?'drill':'drills'} · ${matchCount} ${matchCount===1?'match':'matches'}</span></div>`
   for(const row of drills){
    const item=document.createElement('div')
    impact.append(item)
    mountImpact(item,outings,row.latest,today,data.format,{
     ...actions,drill:id=>actions.drill(id,row.latest.practice.result.version==='pressure')
    },row)
   }
   const note=document.createElement('p')
   note.className='week-source'
   note.textContent='First '+data.format+' match within 28 days of each drill. Your reviews describe how the skill felt.'+
    (drills.some(row=>row.unclear)?' Unclear means missing, mixed or unrelated feedback.':'')
   impact.append(note)
  }
  const proposal=priority&&practice?developmentWeek(priority.drill.id,reason,practice.compatible,today):undefined
  const drill=body.querySelector<HTMLButtonElement>('[data-weekly-drill]')
  const target=body.querySelector<HTMLElement>('[data-week-target]')
  if(drill&&priority&&target){
   const row=progress?.drills.find(item=>item.latest.practice.skill===priority)
   const need=row?.work
   const hold=row?.held
   const why=need?`You marked ${priority.skill.toLowerCase()} “Needs work” in ${need} ${need===1?'match':'matches'} after practice.`:
    hold?`Your ${priority.skill.toLowerCase()} held up in ${hold} ${hold===1?'match':'matches'} after practice.`:''
   const goal=proposal?.setting?proposal.mode+' · '+(proposal.target===undefined?'Set a new baseline':`Aim for ${proposal.target}/${proposal.reps}`):''
   target.textContent=[why,goal].filter(Boolean).join(' ')
   drill.onclick=()=>{if(active()&&drill.isConnected)actions.drill(priority.drill.id,proposal?.block.target.startsWith(pressurePrefix))}
  }
  const plan=body.querySelector<HTMLButtonElement>('[data-weekly-plan]')
  if(plan&&actions.plan){
   const existing=actions.existing?.()
   plan.hidden=!existing&&!proposal
   plan.textContent=existing?'Open my practice plan':'Plan next week'
   plan.onclick=()=>{if(active()&&plan.isConnected)actions.plan?.(actions.existing?.()?undefined:proposal)}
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
   <div data-week-impact></div>
   <section class="week-focus"><small>Next 7 days</small>
    ${priority?`<h3>${priority.skill}</h3><p>${reason} · ${priority.target}</p><p data-week-target></p>
     <button type="button" data-weekly-drill>Open ${priority.drill.title}</button>`:
     '<p>Mark what held up and what needs work in a match review to get your next drill.</p>'}
    <button type="button" class="secondary" data-weekly-plan hidden></button></section>
   <div data-week-share></div><div data-week-awards></div>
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
