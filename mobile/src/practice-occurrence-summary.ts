import type {NativePractice} from './captain-practices-data'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {practiceCourtDisplayLocation} from './practice-court'
import {html} from './html'

type Occurrence=Pick<NativePractice,'title'|'date'|'time'|'endTime'|'facility'>
export function practiceOccurrenceSummary(practice:Occurrence,label:string){
 return `<section class="practice-occurrence-summary" aria-label="${html(label)}">
  <p class="stat-eyebrow">${html(label)}</p><h2>${html(practice.title)}</h2>
  <dl><div><dt>When</dt><dd><time datetime="${html(practice.date)}">${html(formatCaptainPracticeDate(practice.date))}</time><span>${html(formatCaptainPracticeTimeRange(practice.time,practice.endTime)||'Time not set')}</span></dd></div>
   <div><dt>Where</dt><dd>${html(practiceCourtDisplayLocation(practice.facility)||'Location not set')}</dd></div></dl>
 </section>`
}
