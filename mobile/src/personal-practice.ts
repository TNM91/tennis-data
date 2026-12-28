import {assessmentContexts, type CoachAssessment} from '../../lib/native-coach-assessment-contract'
import {localCalendarDate, shiftCalendarDay} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import {playerPracticePriority, type SelfAssessmentHistory} from './player-progress-model'
import {matchInsights, type ReviewCard} from './tiq-match-review'
import {countedPractices, progressMatches, type CountedPractice} from './tiq-practice-progress'

type Priority = NonNullable<ReturnType<typeof playerPracticePriority>>
export type PracticeStep = Pick<Priority, 'drill' | 'target' | 'assessment'> & {
  reasons: string[]
  last?: CountedPractice
}

// Only a linked coach observation can route a drill to an assignment. Match
// reviews and self-assessments can reinforce that choice, never change the link.
export function personalPracticePlan(owner: string, cards: readonly ReviewCard[], self: SelfAssessmentHistory | null,
  assessment: CoachAssessment | undefined, sessions: TrainingSession[], now = new Date()) {
  const today = localCalendarDate(now)
  const practices = countedPractices(owner, sessions, now)
  const steps: PracticeStep[] = []
  function add(item: Pick<PracticeStep,'drill' | 'target'>, reason: string, coach?: CoachAssessment) {
    const existing = steps.find(step => step.drill.id === item.drill.id)
    if (existing) {
      existing.reasons.push(reason)
      return
    }
    steps.push({drill: item.drill, target: item.target, assessment: coach, reasons: [reason],
      last: practices.find(row => row.skill.drill.id === item.drill.id)})
  }
  const coach = playerPracticePriority(null, assessment)
  if (coach?.assessment && Date.parse(coach.assessment.createdAt) <= now.getTime()) {
    const {coach: name, observation, createdAt} = coach.assessment
    const date = new Date(createdAt).toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'})
    add(coach, name + ' · ' + assessmentContexts[observation.context] + ' · ' + date, coach.assessment)
  }
  const cutoff = shiftCalendarDay(today, -89)
  const recent = progressMatches(cards, today).filter(row => row.match_date >= cutoff)
  const latest = recent[0]
  // Scorecards only have dates. Don't assume which format was played last.
  if (latest && !recent.some(row => row.match_date === latest.match_date && row.format !== latest.format)) {
    const {pick} = matchInsights(owner, recent, latest.format)
    if (pick) add(pick.skill, (latest.format === 'singles' ? 'Singles' : 'Doubles') + ' · ' + pick.title)
  }
  const rating = playerPracticePriority(self)
  if (rating && self?.history && self.history.current.date <= today) add(rating, 'From your latest TiQ self-assessment')
  return {steps, today, practices}
}
