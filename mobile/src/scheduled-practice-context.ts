import type {CalendarOccurrence} from './calendar-data'
import type {ScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {html} from './match-details'
import {practiceCourtDisplayLocation,practiceCourtFromLocation} from './practice-court'

export type ScheduledPracticeContext={eventId:string;date:string;time:string;location:string}

export function scheduledPracticeContext(event:CalendarOccurrence|undefined,focus:ScorecardPractice):ScheduledPracticeContext|undefined{
 if(!event||event.source!=='personal'||event.kind!=='practice'||event.recurring||event.practiceFocus?.cardId!==focus.cardId||event.practiceFocus.target!==focus.target)return
 return {eventId:event.id,date:event.date,time:event.time,location:event.location}
}

export function scheduledPracticeContextHtml(context:ScheduledPracticeContext,fromCalendar:boolean,saved:boolean,options:{completed?:boolean;reviewCompletion?:boolean}={}){
 return `<section class="training-scheduled-practice" aria-label="Scheduled practice">
  <small class="stat-eyebrow">Scheduled practice</small>
  <p class="training-scheduled-date">${html(formatWeekdayDate(context.date))} · ${html(formatCaptainPracticeTimeRange(context.time)||'All day')}</p>
  <p>${html(practiceCourtDisplayLocation(context.location)||'Location not set')}</p>
  ${saved?options.completed?'<p>Practice marked completed. Your TiQ is unchanged.</p>':'<p>Your session is saved privately. Your TiQ and calendar entry are unchanged.</p>':''}
  <div class="training-scheduled-actions">
   ${options.reviewCompletion?`<button type="button" class="secondary" data-scheduled-practice-completion>${options.completed?'View saved session':'Review completion'}</button>`:''}
   ${practiceCourtFromLocation(context.location)?'<button type="button" class="secondary" data-scheduled-practice-directions aria-haspopup="dialog">Directions</button>':''}
   <button type="button" class="secondary" data-scheduled-practice-date>${fromCalendar?'Back to Calendar':'Edit practice date'}</button>
  </div>
 </section>`
}
