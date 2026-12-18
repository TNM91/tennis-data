import type { CoachAssignment } from '../../lib/coach-storage'
import { localCalendarDate, shiftCalendarDay } from './calendar-data'
import { html } from './match-details'

const drills = [
  ['Serve placement', 'Call wide, body or T before the toss. Count serves that land in the called target.'],
  ['Return depth', 'Return ten second serves per round. Count returns that land beyond the service line and inside the baseline.'],
  ['Crosscourt control', 'Rally with a partner. Count balls that land in the opposite diagonal singles half.'],
  ['Volley placement', 'Split as your partner feeds. Count volleys that land in the deep half of your chosen service box.'],
]
export const isCoachChallenge = (a: CoachAssignment) => a.title.startsWith('Challenge · ')

const drillIds = ['serve-target-call','return-depth-lane','crosscourt-consistency','volley-ready-split']
export function assignmentDrillId(row:CoachAssignment) {
  if (!isCoachChallenge(row) || row.assignment.cardId || row.assignment.levelUpPack || row.assignment.tiqGrowth) return row.assignment.cardId
  const detail = row.assignment.detail
  if (typeof detail !== 'string') return undefined
  const index = drills.findIndex(([focus,cue])=>row.focus===focus && detail.startsWith(cue+' Play three rounds of ten.'))
  return drillIds[index]
}

export function challengePicker(name:string, assignments:CoachAssignment[], more:boolean) {
  const challenges = assignments.filter(isCoachChallenge)
  const done = challenges.filter(a => a.status === 'completed').length
  const open = challenges.filter(a => a.status === 'assigned').length
  return `<details class="coach-challenge"><summary>Set a challenge</summary>
    <p>Set a target for ${html(name)}. Review the drill and due date before sending.</p>
    ${open+done ? `<button type="button" class="secondary" data-challenge-list>View challenges · ${open} assigned · ${done} completed${more?' (recent only)':''}</button>` : ''}
    <label>Drill<select data-challenge-drill>${drills.map(([title],i)=>`<option value="${i}">${title}</option>`).join('')}</select></label>
    <label>Target per round<select data-challenge-target>${[5,6,7,8,9,10].map(n=>`<option value="${n}" ${n===7?'selected':''}>${n} of 10</option>`).join('')}</select></label>
    <button type="button" data-challenge-build>Customize challenge</button>
  </details>`
}

export function challengeFields(index:number, target:number, now=new Date()) {
  if (!Number.isInteger(index) || !drills[index] || !Number.isInteger(target) || target<5 || target>10) return null
  const [focus, cue] = drills[index]
  return {title:'Challenge · '+focus, focus, dueDate:shiftCalendarDay(localCalendarDate(now),7),
    instructions:`${cue} Play three rounds of ten. Aim for ${target}/10 or better in at least two rounds.`,
    evidence:'Check in with all three round scores and one adjustment that helped.'}
}
