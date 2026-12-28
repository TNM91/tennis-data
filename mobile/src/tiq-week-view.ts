import type {SupabaseClient} from '@supabase/supabase-js'
import websiteUi from '../generated/website-ui.json'
import {chatSheetButtonIcon} from './chat-sheet-ui'
import type {Format} from '../../lib/tiq-performance'
import {weekReport,weekPractice,coachHighlights,type WeekReport} from './tiq-week-report'
import {mountCoachDraft,type CoachDraftAction} from './tiq-coach-draft'
import {developmentWeek,pressurePrefix,type DevelopmentWeek} from './tiq-development'
import {milestoneHtml} from './tiq-milestones-view'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'
import {weeklyDrillReport} from './tiq-practice-impact'
import {mountImpact,weeklyTakeaway} from './tiq-practice-impact-view'
import {skillMonth} from './skill-month'

type Actions={
 review?:(card:ReviewCard,button:HTMLButtonElement)=>void;log?:()=>void;drill:(id:string,pressure?:boolean)=>void
 plan?:(week?:DevelopmentWeek)=>void;existing?:()=>boolean;compose?:CoachDraftAction
 schedule?:(panel:HTMLElement,week:DevelopmentWeek)=>void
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
   impact.innerHTML=`<div class="week-impact-heading"><h3>Weekly improvement</h3>
    <span>${drills.length} ${drills.length===1?'drill':'drills'} · ${matchCount} ${matchCount===1?'match':'matches'}</span></div>`
   const takeaway=weeklyTakeaway(drills)
   if(takeaway){
    const insight=document.createElement('p')
    insight.className='week-takeaway'
    insight.textContent=takeaway.text
    impact.append(insight)
   }
   const ordered=takeaway?[takeaway.row,...drills.filter(row=>row!==takeaway.row)]:drills
   for(const row of ordered){
    const item=document.createElement('div')
    impact.append(item)
    mountImpact(item,outings,row.latest,today,data.format,{
     ...actions,drill:id=>actions.drill(id,(row.accuracy?.latest??row.latest.practice).result.version==='pressure')
    },row)
   }
   const note=document.createElement('p')
   note.className='week-source'
   note.textContent='Accuracy compares the same drill, difficulty and practice setting. Reviews cover the first '+data.format+' match within 28 days of each drill.'+
    (drills.some(row=>row.unclear)?' Unclear means missing, mixed or unrelated feedback.':'')
   impact.append(note)
  }else if(practice){
   const tip=document.createElement('p')
   tip.className='week-source'
   tip.textContent='Finish all rounds of a drill to set a baseline. Repeat it with the same settings next week to compare.'
   impact.append(tip)
  }
  const proposal=priority&&practice?developmentWeek(priority.drill.id,reason,practice.compatible,today):undefined
  const drill=body.querySelector<HTMLButtonElement>('[data-weekly-drill]')
  const target=body.querySelector<HTMLElement>('[data-week-target]')
  if(drill&&priority&&target){
   const row=progress?.drills.find(item=>item.latest.practice.skill===priority)
   const need=row?.work
   const hold=row?.held
   const why=need?`You chose to work on your ${priority.skill.toLowerCase()} after ${need===1?'one match':need+' matches'} this week.`:
    hold?`Your ${priority.skill.toLowerCase()} held up in ${hold===1?'one match':hold+' matches'} after practice.`:''
   if(why)body.querySelector<HTMLElement>('[data-week-reason]')!.textContent=why
   if(proposal){
    body.querySelector<HTMLElement>('[data-week-players]')!.textContent=
     proposal.players===1?'Solo':proposal.players===2?'With a partner':proposal.players+' players'
    const goal=proposal.target===undefined?proposal.reps+' reps':
     (proposal.target===proposal.previous?'Repeat ':'Aim for ')+proposal.target+'/'+proposal.reps
    target.innerHTML=`<span>${proposal.mode}</span><strong>${goal}</strong><span>${proposal.metric}</span>`
    const booking=body.querySelector<HTMLElement>('[data-week-booking]')!
    if(actions.schedule){
     booking.hidden=false
     actions.schedule(booking,proposal)
    }
   }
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
  if(actions.compose){
   const month=practices?skillMonth(owner,practices,data.today):null
   mountCoachDraft(body.querySelector<HTMLElement>('[data-week-share]')!,client,owner,
    ()=>active()&&!host.hidden,data,coachHighlights(data,practice??undefined,month),actions.compose)
  }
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
   <section class="week-focus"><div class="week-focus-heading"><small>Next 7 days</small><span data-week-players></span></div>
    ${priority?`<h3>${priority.skill}</h3><p data-week-reason>${reason} · ${priority.target}</p><div data-week-target></div>
     <button type="button" data-weekly-drill>Open ${priority.drill.title}</button>
     <div data-week-booking hidden>
      <button type="button" class="secondary" data-recap-book aria-haspopup="dialog">
       <span aria-hidden="true">${websiteUi.icons.calendar}</span><span data-book-label>Schedule practice</span>
      </button>
      <p data-week-receipt role="status"></p>
      <button type="button" class="secondary" data-invite-partner aria-haspopup="dialog" hidden>${chatSheetButtonIcon('members')}Invite a partner</button>
     </div>`:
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
