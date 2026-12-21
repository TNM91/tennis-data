import {html} from './match-details'
import {matchForm,type Outcome} from './match-form'

type Standing = {
 kind:'league'|'tournament'
 position:number
 name:string
 group?:string
 results?:[wins:number,losses:number,ties:number]
 record:string
 stats:string
 metric?:{value:string;label:string}
 actionAttributes?:string
 form?:Outcome[]
}

function recordBar([wins,losses,ties]:NonNullable<Standing['results']>) {
 const total=wins+losses+ties
 if(!total||![wins,losses,ties].every(n=>Number.isSafeInteger(n)&&n>=0))return ''
 return `<svg class="standing-bar" aria-hidden="true" viewBox="0 0 ${total} 1" preserveAspectRatio="none">
  <rect width="${wins}" height="1" fill="var(--premium-lime)"/>
  <rect x="${wins}" width="${losses}" height="1" fill="#6083b7"/>
  <rect x="${wins+losses}" width="${ties}" height="1" fill="var(--premium-ice)"/>
 </svg>`
}

export function competitionStandingHtml({kind,position,results,name,group,record,stats,metric,actionAttributes,form}:Standing) {
 const id=`${kind}-standing-${position}`
 const content=`<span class="standing-position" id="${id}-position"><span class="sr-only">List position </span>${position}</span>
  <span class="standing-copy">
   <span class="standing-name"><strong>${html(name)}</strong>${group?`<span class="standing-group">${html(group)}</span>`:''}</span>
   <span class="standing-performance"><span class="standing-record-block"><span class="standing-stat-label" aria-hidden="true">Match record</span><span class="standing-record" id="${id}-record">${html(record)}</span>${results?recordBar(results):''}</span>${metric?`<span class="standing-metric" id="${id}-metric"><strong>${html(metric.value)}</strong><span class="standing-metric-label"> ${html(metric.label)}</span></span>`:''}</span>
   <span class="standing-stats" id="${id}-stats">${html(stats)}${form?matchForm(form):''}</span>
  </span>`
 if(!actionAttributes)return `<li value="${position}"><div class="standing-row">${content}</div></li>`
 const label=html('View matches for '+name+(group?' · '+group:''))
 return `<li value="${position}"><button type="button" class="standing-row secondary" ${actionAttributes} aria-label="${label}" aria-describedby="${id}-position ${id}-record ${id}-stats${metric?` ${id}-metric`:''}">
  ${content}<span class="standing-arrow" aria-hidden="true"></span>
 </button></li>`
}
