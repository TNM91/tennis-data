import {monthMoment,monthPriorities,monthSkillEvidence,type MonthPriority} from './month-story'
import type {MonthImpact} from './month-impact'
import {tiqSkills,tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import type {TiqHistory} from '../../lib/tiq-self-assessment'
import {localCalendarDate} from './calendar-data'
import {drillHistoryKey,fullSessionGains} from './drill-progress'
import {html} from './html'
import type {TrainingSession} from './level-up-data'
import {starterResult} from './starter-tiq'
import {monthSkillResults,monthSkillsHtml} from './month-skill-results'
import {monthActivityHtml,monthFeedbackHtml,monthMatchHtml,type MonthCourtReport} from './month-court-report'

const label=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})

export function monthPerformance(owner:string,history:TrainingSession[],now:Date,tiq:TiqHistory|null){
 const today=localCalendarDate(now),start=today.slice(0,8)+'01'
 const personal=tiq?.owner===owner&&tiq.student===null
 const assessments=personal?tiq.items.filter(item=>item.date<=today):[]
 const rows=assessments.filter(item=>item.date>=start)
 const latest=rows[0]
 const prior=assessments.find(item=>item.date<start)
 // A first assessment establishes a baseline. Missing days are never scored as zero.
 const series=[...rows,...(latest&&prior?[prior]:[])].reverse()
 const trend=series.map(item=>({day:item.date,score:starterResult(item.answers).score}))
 const base=series.length>1?series[0]:undefined
 const attempts=new Map<string,number>()
 for(const session of history){
  const time=new Date(session.completedAt)
  if(session.playerUserId!==owner||!Number.isFinite(time.getTime())||time>now||localCalendarDate(time)<start)continue
  const id=drillHistoryKey(session)
  attempts.set(id,(attempts.get(id)??0)+1)
 }
 const skills=latest?tiqSkills.map(skill=>{
  const value=latest.answers[skill.id]
  return {...skill,value,delta:base?value-base.answers[skill.id]:0,played:attempts.get(skill.drill.id)??0}
 }):[]
 const improved=skills.filter(skill=>skill.delta>0).sort((a,b)=>b.delta-a.delta)[0]
 const focus=skills.slice().sort((a,b)=>a.value-b.value||a.delta-b.delta||a.played-b.played)[0]
 const gain=fullSessionGains(owner,history,now).filter(item=>item.day>=start).sort((a,b)=>b.gain-a.gain||b.time-a.time)[0]
 const results=monthSkillResults(owner,history,now,personal?assessments:null)
 return {today,trend,skills,improved,focus,gain,results}
}

function scoreTrend(trend:ReturnType<typeof monthPerformance>['trend']){
 const latest=trend.at(-1)
 if(!latest)return ''
 const baseline=trend[0],change=latest.score-baseline.score
 const caption=trend.length===1?'First rating · '+label(latest.day):
  (change===0?'Steady':(change>0?'+':'')+change.toFixed(1))+' since '+label(baseline.day)
 const points=trend.map((point,i)=>[5+130*i/Math.max(1,trend.length-1),47-4*point.score])
 const description=trend.map(point=>label(point.day)+' '+point.score+'/10').join(', ')
 const chart=trend.length>1?`<svg viewBox="0 0 140 52" role="img" aria-label="Self-rated TiQ · ${html(description)}" focusable="false">
  <path d="M5 7H135M5 27H135M5 47H135" stroke="currentColor" opacity=".22"/>
  <polyline points="${points.map(p=>p.join(',')).join(' ')}" stroke="currentColor" stroke-width="3" stroke-linejoin="round" fill="none"/>
  ${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===points.length-1?4:2.4}" fill="currentColor"/>`).join('')}
 </svg>`:''
 return `<div class="month-rating"><div><small>Self-rated TiQ</small>
  <strong>${latest.score}<span>/10</span></strong></div>${chart}</div>
  <span>${caption}</span>`
}

type Report=ReturnType<typeof monthPerformance>
export function monthlyDrill(report:Report,court?:MonthCourtReport){
 const pick=monthPriorities(report,court)[0]
 if(!pick)return
 return {...pick.skill.drill,target:pick.skill.target,reason:pick.reason,
  label:court?.form.suggestion&&!court.partialMatches?'From your matches':'Next focus · '+pick.skill.skill}
}

function ratingDetails(report:Report){
 const rows=monthSkillEvidence(report)
 if(!rows.length)return ''
 const missing=rows.filter(r=>!r.scored)
 return `<details class="ms-rating"><summary>What shapes my TiQ?</summary>
  <p>Your six core answers count equally toward this 1–10 self-rating. Matches and drills help you check your answers. They don’t change the score.</p>
  <dl>${rows.map(r=>`<div><dt>${html(r.skill)}</dt><dd>${r.before?html(r.before)+' → ':''}<b>${html(r.level)}</b></dd></div>`).join('')}</dl>
  <p>${missing.length?'No full drill score this month for '+html(missing.map(r=>r.skill.toLowerCase()).join(', '))+'.':'You have a full drill score for all six skills this month.'}</p>
 </details>`
}

export const monthKey=(pick:MonthPriority)=>'week-pick-month-'+pick.skill.id

export function monthActions(pick:MonthPriority,canAsk:boolean){
 const {skill,reason}=pick
 return `<span class="ms-reason">${html(reason)}</span>
  <button type="button" data-progress-control="${monthKey(pick)}" data-card="${skill.drill.id}" data-skill-cue="${html(skill.target)}">Open drill</button>
  <button type="button" class="secondary" data-recap-book aria-haspopup="dialog">Schedule practice</button>
  <div data-week-receipt role="status"></div>
  <button type="button" class="secondary" data-recap-reminder hidden>Add 30-minute reminder</button>
  <div data-reminder-message role="status"></div>
  ${canAsk?`<details class="ms-ask"><summary>Ask my coach</summary>
    <p>Ask for this drill and choose which highlights to include. Your notes and opponents stay private.</p>
    ${pick.format?`<small>${pick.format==='doubles'?'Doubles':'Singles'} · ${html(skill.skill)}</small>`:
     `<label>Match format<select aria-label="Coach request format"><option value="singles">Singles</option><option value="doubles">Doubles</option></select></label>`}
    <div data-month-request></div>
   </details>`:''}`
}

export function monthPerformanceHtml(report:Report,court?:MonthCourtReport,options?:{
 picks:MonthPriority[];impact:MonthImpact;streak:number;canAsk:boolean;returnKey:string
}){
 const {trend,improved,focus,results,today}=report
 const gain=results.some(row=>row.skill.drill.title===report.gain?.title)?undefined:report.gain
 const picks=options?.picks??monthPriorities(report,court)
 const pick=picks.find(p=>monthKey(p)===options?.returnKey)??picks[0]
 if(!focus&&!gain&&!results.length&&!court?.totals.days&&!court?.feedback&&!court?.missingMatches&&!court?.missingCoach&&!pick&&!options?.impact.length)return ''
 const added=gain?gain.after-gain.before:0
 const moment=monthMoment(report,court,options?.impact,options?.streak)
 const next=new Date(today+'T12:00:00Z')
 next.setUTCMonth(next.getUTCMonth()+1,1)
 const month=next.toLocaleDateString('en-US',{month:'long',timeZone:'UTC'})
 return `<section class="month-performance" aria-label="Your monthly progress">
  <div class="ms-title"><h3>Your month in tennis</h3></div>
  ${court?monthActivityHtml(court):''}
  ${moment?`<div class="ms-moment"><div><small>Monthly highlight</small><strong>${html(moment.title)}</strong></div>
   <img src="brand/web/home-watermark.png" alt=""><span>${html(moment.detail)}</span></div>`:''}
  ${pick?`<button type="button" class="secondary" data-show-priorities hidden aria-expanded="false">Practice priorities · ${month}</button>
  <div class="month-priority"><small>Practice priorities · ${month}</small>
   ${picks.length>1?`<select data-month-priority aria-label="Practice priority for ${month}">${picks.map((p,i)=>`<option value="${p.skill.id}"${p===pick?' selected':''}>${i+1} · ${html(p.skill.skill)}</option>`).join('')}</select>`:''}
   <b data-month-title aria-live="polite">${html(pick.skill.drill.title)}</b>
   <div data-month-actions>${monthActions(pick,!!options?.canAsk)}</div>
  </div>`:''}
  ${scoreTrend(trend)}
  ${ratingDetails(report)}
  ${court?monthMatchHtml(court):''}
  ${improved?`<div class="month-rise"><small>Skill progress · Self-rated</small><b>${html(improved.skill)}</b>
   <span>${tiqSkillLevels[improved.value-improved.delta]} → ${tiqSkillLevels[improved.value]}</span></div>`:''}
  ${gain?`<div class="month-rise"><small>Practice gain · ${label(gain.day)}</small><b>${html(gain.title)} · +${added} clean ${added===1?'rep':'reps'}</b>
   <span>${html(gain.mode)} · ${html(gain.setting)} · ${gain.before}/${gain.attempts} → ${gain.after}/${gain.attempts}</span></div>`:''}
  ${monthSkillsHtml(results)}
  ${court?monthFeedbackHtml(court):''}
 </section>`
}
