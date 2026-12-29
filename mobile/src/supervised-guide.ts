import {drills,type Participant} from '../../lib/school-practice'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'

// The supervised workspace derives a guide from one approved practice record.
// No personal plan, private results or contact details are read here.
const stages:Record<Exclude<Participant['drill'],'none'>,string[]>={
 'wall-rally-rhythm':['Count controlled contacts on each wing.','Recover your feet after every bounce.','Alternate forehands and backhands.','Hold your rhythm for the last three contacts.'],
 'wall-return-recovery':['Count returns that finish in ready position.','Keep the backswing short.','Recover to your line from both sides.','Finish each return ready for the next ball.'],
 'reaction-volley-wall':['Count balanced first volleys on each wing.','Keep the racket in front.','Switch wings after each reset.','Call the target before your last five attempts.'],
 'pressure-basket':['Pick one target and count quality reps.','Use the same reset after every miss.','Change lanes between blocks.','Call the score before the last five reps.']
}
const dateLabel=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
export function supervisedGuide(drill:Participant['drill'],starts:string,lesson:boolean,now=new Date()){
 if(drill==='none'||!Object.hasOwn(stages,drill)||!Number.isFinite(Date.parse(starts)))return ''
 const start=localCalendarDate(new Date(starts)),today=localCalendarDate(now)
 const rows=[...stages[drill],'Repeat your first run in the same setup. Compare the two counts together.']
 return `<details class="supervised-guide"><summary>30-day drill guide</summary>
  <b>${html(drills[drill])}</b>
  <p>Use this guide together at ${lesson?'lessons':'practice'}. Your counts stay off the shared record.</p>
  <ol>${rows.map((goal,i)=>{
   const from=shiftCalendarDay(start,i*7),to=shiftCalendarDay(start,Math.min(i*7+6,29))
   return `<li${from<=today&&today<=to?' aria-current="step"':''}><small>${i===4?'Retest':'Week '+(i+1)} · ${dateLabel(from)} – ${dateLabel(to)}</small>${goal}</li>`
  }).join('')}</ol>
  <p>All linked guardians must allow a check-in. The athlete, coach and guardians see the same response.</p>
 </details>`
}
