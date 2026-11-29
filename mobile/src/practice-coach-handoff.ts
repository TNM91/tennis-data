import {getCoachAssignmentPack,getPlayerAssignmentCheckIn,type CoachAssignment} from '../../lib/coach-storage'
import type {PracticeSession} from '../../lib/practice-completion-contract'
import type {TrainingCoachLink,TrainingCoachWork} from './training-inbox-data'
import {trainingAssignmentQueue} from './training-inbox-data'
import type {practiceCompletionRequest} from './practice-completion-data'
import {trainingTime} from './level-up-model'

export type CompletedPracticeSnapshot=Awaited<ReturnType<typeof practiceCompletionRequest>>
export function currentCompletedPractice(value:CompletedPracticeSnapshot,sessionId:string){
 return value.completion?.state==='completed'&&value.completion.sessionId===sessionId&&value.session?.id===sessionId
  &&value.session.cardId===value.item.practiceFocus?.cardId
}
export function practiceCoachChoices(work:TrainingCoachWork,session:PracticeSession,now=new Date()){
 return trainingAssignmentQueue(work,now).active.flatMap(assignment=>{
  const link=work.links.find(row=>row.id===assignment.studentLinkId&&row.status!=='paused')
  if(!link||assignment.assignment.cardId!==session.cardId||getPlayerAssignmentCheckIn(assignment.assignment)
   ||getCoachAssignmentPack(assignment.assignment)||assignment.assignment.levelUpPack!==undefined||assignment.assignment.tiqGrowth!==undefined
   ||!Number.isFinite(Date.parse(session.completedAt))||!Number.isFinite(Date.parse(assignment.updatedAt))||Date.parse(session.completedAt)<Date.parse(assignment.updatedAt))return []
  return [{assignment,link}]
 })
}
export function samePracticeForCoach(before:CompletedPracticeSnapshot,after:CompletedPracticeSnapshot,sessionId:string){
 const fields=(value:CompletedPracticeSnapshot)=>[value.item.id,value.item.title,value.item.date,value.item.time,value.item.location,value.item.updatedAt,value.item.practiceFocus,value.session]
 return currentCompletedPractice(before,sessionId)&&currentCompletedPractice(after,sessionId)&&JSON.stringify(fields(before))===JSON.stringify(fields(after))
}
export function samePracticeCoachAssignment(before:{assignment:CoachAssignment;link:TrainingCoachLink},after:{assignment:CoachAssignment;link:TrainingCoachLink}){
 return JSON.stringify(before)===JSON.stringify(after)
}
export function practiceCoachPrefill(session:PracticeSession,includeNote:boolean,includeStats:boolean){
 const date=new Date(session.completedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
 return {recap:includeNote&&session.note?session.note:`Practiced ${session.drillTitle} on ${date}.`,
  evidence:includeStats?`Practiced ${date} · Self-rated proof ${session.rating}/5${session.elapsedSeconds?' · '+trainingTime(session.elapsedSeconds)+' timed':''}`:''}
}
