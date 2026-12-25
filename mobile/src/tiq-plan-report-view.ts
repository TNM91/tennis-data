import {trainingContextLabel} from '../../lib/level-up/training-context'
import {tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import {shiftCalendarDay} from './calendar-data'
import {html} from './html'
import type {PlanReport} from './tiq-plan-report'

const day=(value:string)=>new Date(value+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}).replaceAll(' ','\u00a0')
const range=(a:string,b:string)=>a===b?day(a):day(a)+' – '+day(b)
const level=(value:number|undefined)=>value===undefined?'Unavailable':tiqSkillLevels[value]
const record=(value:PlanReport['records'][number]['during'])=>value?`${value.wins}W · ${value.losses}L`:'—'

function drillResult(report:PlanReport){
 const {scores,limited,early}=report
 if(!scores)return '<p>Drill scores couldn’t load. Refresh your plan to try again.</p>'
 const {latest,prior}=scores
 let detail=early?'No full retest logged before review.':'No full week four retest in your linked drills.'
 if(latest){
  const {clean,attempts,label}=latest.result
  const change=prior?clean-prior.result.clean:0
  const caption=prior?change===0?'Same score':Math.abs(change)+(change>0?' more':' fewer')+' on target':
   'No earlier baseline with the same setup.'
  detail=`<small>${html(label)} · ${html(trainingContextLabel(latest.context))}</small>
   <strong>${prior?prior.result.clean+' → ':''}${clean} / ${attempts}</strong>${caption}`
 }
 return `<p>${detail}</p>${limited?'<p>Only your latest 80 training sessions are available.</p>':''}`
}

export function planReportHtml(report:PlanReport,canStart:boolean,locked:boolean){
 const {start,end,skill,rhythm,met,total,pace,early,changes,records,next}=report
 const focus=changes.find(s=>s.id===skill.id)!
 const dates=range(start,end)
 const weeks=rhythm.filter(w=>w.status!=='future').length
 const heading=early?'Early review':'Four-week review'
 const hasMatches=records.some(r=>r.before||r.during)
 const perWeek=next.block.sessions/4
 return `<div class="tiq-plan-report" role="region" aria-label="TiQ Progress Report" data-plan-report>
  <div class="report-cover">
   <small>${heading}</small><h3>${html(skill.skill)}</h3><time datetime="${end}">${dates}</time>
  </div>
  <div class="report-body">
   <div class="report-rating">
    <div><small>Starting TiQ</small><strong>${report.before??'—'}</strong></div>
    <span aria-hidden="true">→</span>
    <div><small>Review TiQ</small><strong>${report.after??'—'}</strong></div>
   </div>
   <p class="report-source">Self-rated TiQ · Out of 10</p>
   <p>${html(skill.skill)} · ${level(focus.before)} → ${level(focus.after)}</p>
   <details><summary>All six skills</summary>
    <p>Logging practice doesn’t change your self-rating.</p>
    <dl>${changes.map(s=>`<div><dt>${html(s.skill)}</dt><dd>${level(s.before)} → ${level(s.after)}</dd></div>`).join('')}</dl>
   </details>
   <div class="report-part">
    <h4>Practice rhythm</h4>
    <p>${total} ${total===1?'practice':'practices'} logged · Weekly goal met ${met} of ${weeks} ${weeks===1?'week':'weeks'}</p>
    <div class="report-weeks">${rhythm.map((w,i)=>`<div>
     <small>Wk ${i+1}</small>
     <progress max="${pace}" value="${Math.min(pace,w.count)}" aria-label="Week ${i+1}" aria-valuetext="${w.status==='future'?'After review':w.count+' of '+pace+' practices'}"></progress>
     <b>${w.status==='future'?'—':w.count+'/'+pace}</b>
    </div>`).join('')}</div>
   </div>
   <div class="report-part" data-retest><h4>${html(skill.drill.title)}</h4>${drillResult(report)}</div>
   <div class="report-part">
    <h4>Match record</h4>
    ${hasMatches?`<table><thead><tr><th scope="col">Play</th><th scope="col">Before</th><th scope="col">During</th></tr></thead>
     <tbody>${records.map(row=>`<tr><th scope="row">${row.format==='singles'?'Singles':'Doubles'}</th><td>${record(row.before)}</td><td>${record(row.during)}</td></tr>`).join('')}</tbody></table>
     <p>Before · ${range(report.from,shiftCalendarDay(start,-1))}<br>During · ${dates}</p>
     <p>Completed scorecards loaded in My Lab. A dash means no result is available.</p>`:
    '<p>No completed matches loaded for these dates. Load earlier scorecards in My Lab, then refresh.</p>'}
   </div>
  </div>
  <div data-report-coach></div>
  <div class="report-next"><small>Next four weeks</small><h4>${html(next.skill.drill.title)}</h4>
   <p>${html(next.why)}</p>
   ${canStart?`<button type="button" data-new-four data-report-plan ${locked?'disabled':''}>Plan ${perWeek} ${perWeek===1?'practice':'practices'} a week</button>`:''}
  </div>
 </div>`
}
