import {chatTimestamp} from '../../lib/chat-timestamp'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {estimateTiqScore,type TiqAssessment} from '../../lib/tiq-self-assessment'
import {html} from './match-details'
import {tiqAssessmentChoiceLabel} from './tiq-assessment-label'
import {orderedTiqProgress,tiqProgressComparison} from './tiq-progress-comparison'

// Callers supply only the confirmed owner history or the selected coach's shared history.
export function tiqProgressTrend(rows:readonly TiqAssessment[]){
  if(rows.some(row=>!isValidCalendarDate(row.date)||tiqSkills.some(({id})=>
    !Number.isInteger(row.answers[id])||row.answers[id]<0||row.answers[id]>3)))return null
  const records=orderedTiqProgress(rows).reverse()
  if(records.length<2||records.some((row,index)=>index>0&&row.date===records[index-1].date&&
    chatTimestamp(row.createdAt)===chatTimestamp(records[index-1].createdAt)))return null
  const points=records.map((entry,index)=>{
    const score=estimateTiqScore(tiqSkills.map(({id})=>entry.answers[id]))
    return {entry,score,x:Math.round((32+index/(records.length-1)*276)*100)/100,
      y:Math.round((12+(10-score)/9*104)*100)/100}
  })
  const first=points[0],latest=points.at(-1)!
  const comparison=tiqProgressComparison(records,{earlier:first.entry.id,later:latest.entry.id})
  return comparison?{points,first,latest,change:latest.score-first.score,comparison}:null
}

const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
export function tiqProgressTrendHtml(rows:readonly TiqAssessment[],options:{shared:boolean;more:boolean;disabled:boolean}){
  const trend=tiqProgressTrend(rows)
  if(!trend)return ''
  const {points,first,latest,change,comparison}=trend
  const delta=change>0?'+'+change:String(change)
  return `<section class="tiq-progress-trend" aria-label="TiQ progress">
    <h3>TiQ progress</h3><p class="tiq-trend-scope">${points.length} loaded self-assessments · Oldest to newest.</p>
    <div class="tiq-trend-totals"><div><small>Latest six-skill TiQ</small><strong data-tiq-trend-latest>${latest.score} <span>/ 10</span></strong></div>
      <div><small>Change across this view</small><strong data-tiq-trend-change>${delta}</strong></div></div>
    <svg class="tiq-trend-chart" viewBox="0 0 320 128" aria-hidden="true" focusable="false">
      ${[10,5,1].map(value=>{const y=12+(10-value)/9*104;return `<line class="tiq-trend-grid" x1="28" y1="${y}" x2="314" y2="${y}"/><text x="3" y="${y+4}">${value}</text>`}).join('')}
      <polyline class="tiq-trend-line" points="${points.map(point=>point.x+','+point.y).join(' ')}"/>
      ${points.map((point,index)=>`<circle class="tiq-trend-point${index===points.length-1?' tiq-trend-current':''}" cx="${point.x}" cy="${point.y}" r="${index===points.length-1?5:3}"/>`).join('')}
    </svg>
    <div class="tiq-trend-dates"><span><small>First loaded</small>${html(date.format(new Date(first.entry.date+'T12:00:00Z')))}</span><span><small>Latest</small>${html(date.format(new Date(latest.entry.date+'T12:00:00Z')))}</span></div>
    <p class="tiq-trend-scope">${comparison.higher} higher · ${comparison.same} same · ${comparison.lower} lower self-rated skills.</p>
    <p class="tiq-trend-scope">Points follow assessment order. Self-rated on a fixed 1–10 scale.</p>
    ${options.shared?'<p class="tiq-trend-scope">Only assessments shared with you are included.</p>':''}
    ${options.more?'<p class="tiq-trend-scope">Load earlier assessments below to extend this view.</p>':''}
    <button type="button" class="secondary" data-tiq-trend-compare ${options.disabled?'disabled':''}>Compare first and latest</button>
    <details class="tiq-trend-values"><summary>View assessment scores</summary><ol>${points.map(point=>`<li>${html(tiqAssessmentChoiceLabel(point.entry,rows))}</li>`).join('')}</ol></details>
  </section>`
}
