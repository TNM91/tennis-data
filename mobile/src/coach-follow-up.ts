import {assignmentNeedsCoachReview, getCoachAssignmentReview, getPlayerAssignmentCheckIn, type CoachAssignment} from '../../lib/coach-storage'
import {html} from './match-details'

// Form limits use UTF-16 length; keep a whole character at the boundary.
const fit = (value: string, max: number) => value.slice(0, max).replace(/[\uD800-\uDBFF]$/, '')

export function coachFollowUpFields(source: CoachAssignment) {
  const review = getCoachAssignmentReview(source.assignment)
  if (source.status !== 'completed' || !getPlayerAssignmentCheckIn(source.assignment) || !review?.nextFocus.trim()) return null
  const cue = review.nextFocus.trim()
  return {title: fit('Follow-up: ' + source.title, 180), focus: fit(cue, 300), instructions: fit(cue, 2000), dueDate: '', evidence: ''}
}

export function suggestedFollowUp(rows: readonly CoachAssignment[]) {
  if (rows.some(row => row.status === 'assigned' || row.status === 'draft' || (row.status === 'completed' && assignmentNeedsCoachReview(row)))) return
  const latest = rows.filter(row => row.status === 'completed' && getPlayerAssignmentCheckIn(row.assignment))
    .sort((a,b) => Date.parse(getPlayerAssignmentCheckIn(b.assignment)!.completedAt) - Date.parse(getPlayerAssignmentCheckIn(a.assignment)!.completedAt))[0]
  if (latest && coachFollowUpFields(latest)) return latest
}

export function coachFollowUpHtml(source: CoachAssignment | undefined, paused = false) {
  const fields = source && coachFollowUpFields(source)
  if (!source || !fields) return ''
  return `<section class="coach-follow-up" aria-labelledby="coach-follow-up-title">
    <h3 id="coach-follow-up-title">Next practice</h3>
    <small>From ${html(source.title)}</small>
    <p class="coach-written" id="coach-follow-up-focus">${html(fields.instructions)}</p>
    <button type="button" class="secondary" data-coach-follow-up="${html(source.id)}" aria-describedby="coach-follow-up-focus" ${paused ? 'disabled' : ''}>Plan follow-up</button>
    ${paused ? '<p>Resume this connection in Edit student before assigning practice.</p>' : ''}
  </section>`
}

export function coachFollowUpReferenceHtml(source:CoachAssignment|undefined,player:string){
 if(!source||!coachFollowUpFields(source))return ''
 const check=getPlayerAssignmentCheckIn(source.assignment)!,review=getCoachAssignmentReview(source.assignment)!
 const date=(label:string,value:string)=>{
  const time=Date.parse(value)
  return Number.isFinite(time)?`<p class="coach-check-in-date">${label} <time datetime="${new Date(time).toISOString()}">${html(new Date(time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</time></p>`:`<p class="coach-check-in-date">${label==='Checked in'?'Check-in':'Feedback'} date unavailable.</p>`
 }
 return `<section class="coach-review-context" aria-label="Follow-up for"><small class="stat-eyebrow">Follow-up for</small><h3>${html(player)}</h3><p>${html(source.title)}</p></section>
  <details class="coach-review-reference" data-coach-follow-up-reference><summary>Previous check-in &amp; feedback</summary>
   <section class="coach-check-in-detail" aria-label="Previous player check-in"><h3>Player check-in</h3>${date('Checked in',check.completedAt)}
    <dl><div><dt>Player proof</dt><dd class="coach-written" data-follow-up-proof>${html(check.evidence||'No proof added.')}</dd></div><div><dt>Player recap</dt><dd class="coach-written" data-follow-up-recap>${html(check.recap||'No recap added.')}</dd></div></dl>
   </section>
   <section class="coach-check-in-detail" aria-label="Previous coach feedback"><h3>Your saved feedback</h3>${date('Reviewed',review.reviewedAt)}
    <dl><div><dt>Your feedback</dt><dd class="coach-written">${html(review.note||'No feedback note added.')}</dd></div><div><dt>Next tennis focus</dt><dd class="coach-written">${html(review.nextFocus)}</dd></div></dl>
   </section>
  </details>`
}
