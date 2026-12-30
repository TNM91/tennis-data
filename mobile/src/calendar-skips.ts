import type {CalendarDraft} from '../../lib/native-calendar-contract'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'

// Use an ordinary one-off private note so older clients also see the conflict.
// Reserve a UUIDv8 tag for these notes. A user-typed title is never enough to
// make an ordinary calendar item eligible for one-tap Undo.
const skipTitle='Skipped weekly time'
const skipId=/^player-calendar-[a-f0-9]{8}-[a-f0-9]{4}-8a11-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export function weeklySkip(date:string,time:string):CalendarDraft {
 const uuid=crypto.randomUUID()
 return {
  id:'player-calendar-'+uuid.slice(0,14)+'8a11'+uuid.slice(18),title:skipTitle,
  date,time:time.slice(0,5),kind:'availability',availabilityStatus:'unavailable',
  recurrenceRule:'',location:'',venueDirectoryId:'',venuePreferenceId:'',
 }
}
export function isWeeklySkip(p:PlayerCalendarItem){
 return p.kind==='availability'&&p.availabilityStatus==='unavailable'&&!!p.time&&!p.recurrenceRule&&
  !p.location&&!p.venueDirectoryId&&!p.venuePreferenceId&&p.title===skipTitle&&skipId.test(p.id)
}
export function weeklySkipTimes(items:PlayerCalendarItem[]){
 return new Set(items.filter(isWeeklySkip).map(p=>p.date+'T'+p.time.slice(0,5)))
}
