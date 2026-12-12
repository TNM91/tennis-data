import type {NativePractice} from './captain-practices-data'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {practiceCourtDisplayLocation} from './practice-court'
import {html} from './html'

type Occurrence=Pick<NativePractice,'title'|'date'|'time'|'endTime'|'facility'>
export function practiceOccurrenceSummary(practice:Occurrence,label:string,showYear=false){
 const dateLabel=formatCaptainPracticeDate(practice.date)+(showYear&&practice.date?' · '+practice.date.slice(0,4):'')
 return `<section class="practice-occurrence-summary" aria-label="${html(label)}">
  <p class="stat-eyebrow">${html(label)}</p><h2>${html(practice.title)}</h2>
  <dl><div><dt>When</dt><dd><time datetime="${html(practice.date)}">${html(dateLabel)}</time><span>${html(formatCaptainPracticeTimeRange(practice.time,practice.endTime)||'Time not set')}</span></dd></div>
   <div><dt>Where</dt><dd>${html(practiceCourtDisplayLocation(practice.facility)||'Location not set')}</dd></div></dl>
 </section>`
}
