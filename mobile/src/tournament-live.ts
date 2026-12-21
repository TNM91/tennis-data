import {eventCalendarStart} from '../../lib/calendar-date'
import {formatTournamentEventTime,tournamentCourtLabel} from '../../lib/tournament-event-presentation'
import type {ScheduleChanges} from '../../lib/native-schedule-change-contract'
import type {TournamentPlayerSchedule} from '../../lib/tournament-player-schedule'
import {html} from './match-details'

type Slot={date:string;time:string;zone?:string;court?:string}
export function slotChange(before:Slot,after:Slot){
 const start=eventCalendarStart(before.date,before.time,before.zone??'')
 const end=eventCalendarStart(after.date,after.time,after.zone??'')
 const minutes=start&&end?Math.round((end.getTime()-start.getTime())/60000):0
 const court=tournamentCourtLabel(after.court??'')
 const moved=!!before.court&&!!court&&tournamentCourtLabel(before.court)!==court
 const timing=minutes&&Math.abs(minutes)<=1440?
  (minutes>0?minutes+' min later':-minutes+' min earlier'):
  before.date!==after.date?'New date':before.time!==after.time?'New time':''
 return [timing,moved?'Moved to '+court:''].filter(Boolean).join(' · ')
}
export function publishedMove(changes?:ScheduleChanges){
 if(!changes?.available||!changes.comparison)return ''
 const {before,after}=changes.comparison
 if(!before.date||!before.time)return ''
 const change=slotChange(before,after)
 return change?`<p class="event-shift"><strong>${html(change)}</strong> · ${changes.baseline==='confirmed'?'Since you confirmed':'From the previous schedule'}</p>`:''
}
export type LiveAssignment={match:string;slot?:TournamentPlayerSchedule;phase:string}
export function assignmentUpdate(previous:LiveAssignment,next:LiveAssignment){
 if(previous.match!==next.match)return 'Your next match changed. Check the new assignment.'
 const old=previous.slot,now=next.slot
 if(old&&now&&(old.resource!==now.resource||old.sides.some((s,i)=>s!==now.sides[i])))return 'Matchup changed. Check your opponent.'
 const change=old&&now?slotChange(old,now):''
 const phase=previous.phase!==next.phase?next.phase:''
 if(!now)return phase|| (old?'Check with the event desk for your assignment.':'')
 if(!change&&!phase&&old&&old.zone===now.zone)return ''
 return [phase,change||(!phase?'Assignment updated':''),formatTournamentEventTime(now.time),
  old&&old.court!==now.court&&change?'':tournamentCourtLabel(now.court)].filter(Boolean).join(' · ')
}
