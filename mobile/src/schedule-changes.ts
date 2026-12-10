import type {ScheduleChange,ScheduleChanges,ScheduleSnapshot} from '../../lib/native-schedule-change-contract'
import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'
import {formatTournamentEventTime,tournamentCourtLabel} from '../../lib/tournament-event-presentation'
import {html} from './html'

const day=(s:ScheduleSnapshot)=>isValidCalendarDate(s.date)?formatCalendarDay(s.date):'Date not set'
const time=(value:string)=>value?formatTournamentEventTime(value):'Not set'
function venue(s:ScheduleSnapshot){
 const court=s.court?.trim(),facility=s.facility.trim()
 if(!court)return facility
 if(facility.endsWith(' · '+court))return facility.slice(0,-(' · '+court).length)
 const marker=' · Court '+court,index=facility.lastIndexOf(marker),tail=facility.slice(index+marker.length)
 return index>=0&&(!tail||tail.startsWith(' — '))?facility.slice(0,index)+tail:facility
}
const status=(value:string)=>({confirmed:'Scheduled',coordinator_set:'Scheduled',scheduled:'Scheduled',proposed:'Proposed',postponed:'New date pending',cancelled:'Cancelled',completed:'Completed',open:'Not published'} as Record<string,string>)[value]||value.replaceAll('_',' ')
export function scheduleChangeRows(change:ScheduleChange){
 const a=change.before,b=change.after
 return [
  ['Date',day(a),day(b)],['Start time',time(a.time),time(b.time)],['End time',time(a.endTime),time(b.endTime)],
  ['Time zone',a.zone||'Not set',b.zone||'Not set'],['Venue',venue(a)||'Venue not set',venue(b)||'Venue not set'],
  ['Court',tournamentCourtLabel(a.court||'')||'Not assigned',tournamentCourtLabel(b.court||'')||'Not assigned'],
  ['Status',status(a.status),status(b.status)],
 ].filter(([,before,after])=>before!==after)
}
export function scheduleChangeSummary(change:ScheduleChange){return scheduleChangeRows(change).map(([label,before,after])=>`${label}: ${before} → ${after}`).join('\n')}
function note(change:ScheduleChange){return change.reason?`<p class="schedule-change-note"><strong>Organizer note</strong><span>${html(change.reason)}</span></p>`:''}
export function scheduleChangesHtml(changes:ScheduleChanges|undefined,compact=false){
 if(!changes)return ''
 if(!changes.available)return compact?'':'<p class="rating-context" data-schedule-history-unavailable>Change history could not be checked. The current schedule is shown above.</p>'
 const comparison=changes.comparison
 const summary=comparison?`<div class="schedule-change-comparison" data-schedule-change-comparison><h3>${compact?'What changed':changes.baseline==='confirmed'?'Changed since your confirmation':'Latest recorded change'}</h3><dl>${scheduleChangeRows(comparison).map(([label,before,after])=>`<div><dt>${label}</dt><dd><span class="schedule-change-before"><small>Before</small>${html(before)}</span><span class="schedule-change-after"><small>Now</small>${html(after)}</span></dd></div>`).join('')}</dl>${note(comparison)}</div>`:''
 if(compact)return summary
 return summary+`<details class="schedule-change-history" data-schedule-change-history><summary>Recent schedule changes${changes.entries.length?' ('+changes.entries.length+')':''}</summary>${changes.entries.length?`<ol>${changes.entries.map(entry=>`<li><time datetime="${html(entry.changedAt)}">${html(new Date(entry.changedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</time>${scheduleChangeRows(entry).map(([label,before,after])=>`<p><strong>${label}</strong><span>Before: ${html(before)}</span><span class="schedule-change-after">Now: ${html(after)}</span></p>`).join('')}${note(entry)}</li>`).join('')}</ol>`:'<p>No recorded changes yet. Only saved schedule details are used for comparisons.</p>'}${changes.limited?'<p class="rating-context">Showing recent recorded changes. Older history may no longer be available.</p>':''}</details>`
}
