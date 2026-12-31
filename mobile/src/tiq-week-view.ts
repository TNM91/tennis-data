import type {SupabaseClient} from '@supabase/supabase-js'
import websiteUi from '../generated/website-ui.json'
import {chatSheetButtonIcon} from './chat-sheet-ui'
import type {Format} from '../../lib/tiq-performance'
import {weekReport,weekPractice,coachHighlights,weekGain,weeklyExercise,type WeekReport} from './tiq-week-report'
import {mountCoachDraft,type CoachDraftAction} from './tiq-coach-draft'
import {developmentWeek,pressurePrefix,type DevelopmentWeek} from './tiq-development'
import {milestoneHtml} from './tiq-milestones-view'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'
import {weeklyDrillReport} from './tiq-practice-impact'
import {mountImpact,weeklyTakeaway} from './tiq-practice-impact-view'
import {skillMonth} from './skill-month'
import {plays} from './match-tactics'
import {html} from './html'
import {mountWeeklyCourt,type CourtActions} from './weekly-court-plan'
import './weekly-development.css'

type Actions=CourtActions&{
 review?:(card:ReviewCard,button:HTMLButtonElement)=>void;log?:()=>void;drill:(id:string,pressure?:boolean,practiceCue?:string)=>void
 plan?:(week?:DevelopmentWeek)=>void;existing?:()=>boolean;compose?:CoachDraftAction
 schedule?:(panel:HTMLElement,week:DevelopmentWeek)=>void
}
const record=(part:WeekReport['week'])=>part.wins+'W · '+(part.count-part.wins)+'L'
const shortDay=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
function reviewLine(data:WeekReport,field:'kept'|'workOn',canReview:boolean){
 const item=data[field]
 if(!item)return ''
 const name=field==='kept'?'Held up':'Needs work'
 const count=data.reviewed===1?'1 review':item.count+' of '+data.reviewed+' reviews'
 const day=shortDay(item.day)
 const line=`<span><small>${name}</small><b>${html(item.skill.skill)}</b></span><span>${count}<small>${day}</small></span>`
 if(!item.match||!canReview)return `<div class="week-answer" data-signal="${field}">${line}</div>`
 return `<button type="button" class="week-answer secondary" data-signal="${field}" aria-label="${name} · ${html(item.skill.skill)} · ${count}. Open ${day} scorecard">${line}<i aria-hidden="true">›</i></button>`
}

export function mountWeekReport(host:HTMLElement,client:SupabaseClient,owner:string,cards:readonly ReviewCard[],today:string,
 active:()=>boolean,actions:Actions){
 const select=host.querySelector<HTMLSelectElement>('[data-week-format]')!
 const body=host.querySelector<HTMLElement>('[data-week-content]')!
 let practices:CountedPractice[]|null|undefined
 let report:WeekReport|undefined
 let practiceGain:CourtActions['practiceGain']
 function court(data:WeekReport){
  const target=body.querySelector<HTMLElement>('[data-week-court]')!
  mountWeeklyCourt(target,owner,cards,data,practices??[],()=>active()&&!host.hidden,{...actions,practiceGain})
 }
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
  const gain=weekGain(progress?.drills??[])
  const transfer=body.querySelector<HTMLElement>('[data-week-transfer]')
  if(transfer&&practice){
   const latest=gain?.skill??practice.rows[0]?.skill
   if(latest){
    transfer.querySelector('small')!.textContent='Try it in '+data.format
    transfer.querySelector('p')!.textContent=plays[latest.id][data.format]
   }
  }
  practiceGain=gain?.skill.id
  court(data)
  const gainHost=body.querySelector<HTMLElement>('[data-practice-gain]')!
  gainHost.replaceChildren()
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
    if(gain?.row===row){
     const skill=html(gain.skill.skill)
     gainHost.innerHTML=`<button type="button" class="week-answer secondary" aria-label="${skill} drill accuracy rose from ${gain.from}% to ${gain.to}%. Compare weeks">
      <span><small>Practice gain</small><b>${skill}</b></span><span>${gain.from}% → ${gain.to}%<small>Drill accuracy</small></span><i aria-hidden="true">›</i></button>`
     gainHost.querySelector('button')!.onclick=()=>{
      if(!active()||!item.isConnected)return
      const detail=item.querySelector('details')!
      detail.open=true
      detail.querySelector('summary')!.focus({preventScroll:true})
      detail.scrollIntoView({block:'center'})
     }
    }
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
  const exercise=weeklyExercise(data,practice)
  const proposal=priority&&practice?developmentWeek(priority.drill.id,reason,practice.compatible,today,exercise?.target):undefined
  const drill=body.querySelector<HTMLButtonElement>('[data-weekly-drill]')
  const target=body.querySelector<HTMLElement>('[data-week-target]')
  if(drill&&priority&&target){
   const detail=data.detail
   if(detail)body.querySelector<HTMLElement>('[data-week-reason]')!.textContent=exercise?.target??detail.court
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
   drill.onclick=()=>{if(active()&&drill.isConnected)actions.drill(priority.drill.id,proposal?.block.target.startsWith(pressurePrefix),exercise?.target)}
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
  const {week,prior,reviewed,missing,priority,reason}=data
  body.innerHTML=`<section class="week-score" aria-label="Weekly results">
    <div class="week-banner${week.count?'':' week-unplayed'}">
     <img alt="" src="./brand/tennis/practice-v3.webp" width="1200" height="400">
     <small>${shortDay(data.start)} – ${shortDay(today)}</small>
     <h3>${week.count?record(week):'No matches logged'}</h3>
    </div>
    ${prior.count?`<p>Previous 7 days · ${record(prior)}</p>`:week.count?'<p>No matches in the previous 7 days</p>':''}
    <div class="week-stats"><div><b>${week.count}</b>Played</div><div><b>${reviewed}</b>Reviewed</div><div><b data-counted-days>—</b>Drill days</div></div>
    <p data-session-count role="status"></p>
    ${reviewLine(data,'kept',!!actions.review)}
    ${reviewLine(data,'workOn',!!actions.review)}
    <div data-practice-gain></div></section>
   <div data-week-court></div>
   <section class="week-focus"${priority?'':' data-week-transfer'}><div class="week-focus-heading"><small>Next practice</small><span data-week-players></span></div>
    ${priority?`<h3>${priority.skill}${data.detail?' · '+html(data.detail.label):''}</h3><p data-week-reason>${html(data.detail?.target??(data.workOn||data.kept?priority.target:reason+' · '+priority.target))}</p><div data-week-target></div>
     <button type="button" data-weekly-drill>Open ${priority.drill.title}</button>
     <div data-week-booking hidden>
      <button type="button" class="secondary" data-recap-book aria-haspopup="dialog">
       <span aria-hidden="true">${websiteUi.icons.calendar}</span><span data-book-label>Schedule practice</span>
      </button>
      <p data-week-receipt role="status"></p>
      <button type="button" class="secondary" data-invite-partner aria-haspopup="dialog" hidden>${chatSheetButtonIcon('members')}Invite a partner</button>
     </div>`:
     '<p>Review one scorecard to choose what to work on next.</p>'}
    <button type="button" class="secondary" data-weekly-plan hidden></button></section>
   ${missing&&actions.review?`<button type="button" class="secondary" data-week-review>Review ${shortDay(missing.match_date)} match</button>`:
     !week.count&&actions.log?'<button type="button" class="secondary" data-week-log>Open match log</button>':''}
   <div data-week-impact></div>
   <div data-week-share></div><div data-week-awards></div>
   <p class="week-source">From loaded ${format} scorecards and full drills. Solo and partner drills count in both formats. Sync private reviews from Performance.</p>`
  for(const key of ['kept','workOn'] as const){
   const button=body.querySelector<HTMLButtonElement>('button[data-signal='+key+']')
   const card=data[key]?.match
   if(button&&card)button.onclick=()=>{if(active()&&button.isConnected)actions.review?.(card,button)}
  }
  const review=body.querySelector<HTMLButtonElement>('[data-week-review]')
  if(review&&missing)review.onclick=()=>{if(active()&&review.isConnected)actions.review?.(missing,review)}
  const log=body.querySelector<HTMLButtonElement>('[data-week-log]')
  if(log)log.onclick=()=>{if(active()&&log.isConnected)actions.log?.()}
  const drill=body.querySelector<HTMLButtonElement>('[data-weekly-drill]')
  if(drill&&priority)drill.onclick=()=>{if(active()&&drill.isConnected)actions.drill(priority.drill.id,false,data.detail?.target)}
  trainingSummary(data)
 }
 select.onchange=()=>paint(select.value==='doubles'?'doubles':'singles')
 return {
  open:(format:Format)=>{if(report?.format!==format)paint(format);else if(practices!==undefined)court(report)},
  invalidate:()=>{report=undefined},
  hide:()=>{const share=body.querySelector('details.week-coach');if(share)share.removeAttribute('open')},
  training:(rows:CountedPractice[]|null)=>{practices=rows;if(active()&&report)trainingSummary(report)}
 }
}
