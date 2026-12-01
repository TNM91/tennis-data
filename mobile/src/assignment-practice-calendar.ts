import {readScorecardPractice,scorecardFocusOptions,type ScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {TrainingAssignmentRep,TrainingPackRep} from './training-inbox-view'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {practiceCourtDisplayLocation,practiceCourtFromLocation} from './practice-court'
import {html} from './match-details'
import {trainingTime} from './training-clock'
import type {TrainingSession} from './level-up-data'

export type AssignmentPracticeCalendar={cardId:ScorecardPractice['cardId'];title:string;target:string;sourceLabel:string;sourceText:string}
export type AssignmentPracticeReceipt=Pick<PlayerCalendarItem,'id'|'title'|'date'|'time'|'location'>&{practiceFocus:ScorecardPractice}

export function assignmentPracticeReceipt(item:PlayerCalendarItem,cardId:string):AssignmentPracticeReceipt|null{
 if(item.kind!=='practice'||item.recurrenceRule||item.practiceFocus?.cardId!==cardId)return null
 const {id,title,date,time,location}=item
 return {id,title,date,time,location,practiceFocus:{...item.practiceFocus}}
}

export function sameAssignmentPractice(a:AssignmentPracticeReceipt,b:AssignmentPracticeReceipt){
 return JSON.stringify([a.id,a.date,a.time,a.location,a.practiceFocus.cardId,a.practiceFocus.target])===JSON.stringify([b.id,b.date,b.time,b.location,b.practiceFocus.cardId,b.practiceFocus.target])
}

export function assignmentPracticeCompletionHtml(receipt:AssignmentPracticeReceipt,completed=false,session?:Pick<TrainingSession,'drillTitle'|'rating'|'elapsedSeconds'>,nextPractice?:AssignmentPracticeReceipt){
 const next=nextPractice&&nextPractice.id!==receipt.id&&nextPractice.practiceFocus.cardId===receipt.practiceFocus.cardId?nextPractice:undefined
 return `<section class="training-week-practice-receipt training-assignment-practice-receipt" aria-label="Saved coach practice"><strong>${completed?'Practice completed':'Session saved privately'}</strong>
  ${session?`<p data-saved-practice-session>${html(session.drillTitle)}<br>Self-rated proof ${session.rating} / 5 · ${trainingTime(session.elapsedSeconds)} timed</p>`:''}
  <p>${html(receipt.title)}<br>${html(formatWeekdayDate(receipt.date))} · ${html(formatCaptainPracticeTimeRange(receipt.time)||'All day')}</p>
  <p data-saved-practice-target>Scheduled target<br>${html(receipt.practiceFocus.target)}</p>
  <p>${completed?'Practice marked completed. Your TiQ is unchanged.':'Review this session before marking the scheduled practice complete.'}</p><button type="button" class="secondary" data-assignment-practice-completion aria-haspopup="dialog">${completed?'View saved session':'Review completion'}</button>
  ${next?`<p data-next-coach-practice>Next practice<br>${html(next.title)}<br>${html(formatWeekdayDate(next.date))} · ${html(formatCaptainPracticeTimeRange(next.time)||'All day')}</p><button type="button" class="secondary" data-next-coach-practice-open>Open next practice</button>`:''}</section>`
}

export function assignmentPracticeReceiptHtml(receipt:AssignmentPracticeReceipt|undefined,options:{onCourt?:boolean;directions?:boolean;reviewCompletion?:boolean;completed?:boolean}={}){
 if(!receipt)return ''
 const content=`<small class="stat-eyebrow">Last confirmed schedule</small>
  <p>${html(receipt.title)}</p>
  <p class="training-scheduled-date"><time datetime="${html(receipt.date)}">${html(formatWeekdayDate(receipt.date))}</time> · ${html(formatCaptainPracticeTimeRange(receipt.time)||'All day')}</p>
  <p>${html(practiceCourtDisplayLocation(receipt.location)||'Location not set')}</p>
  <strong>Your practice target</strong><p data-assignment-schedule-target>${html(receipt.practiceFocus.target)}</p>`
 return options.onCourt
  ?`<details class="training-inbox-fold training-court-assignment-schedule" aria-label="Last confirmed practice plan" data-inbox-fold="court-assignment-schedule"><summary data-session-control="assignment-schedule">Your scheduled target<span aria-hidden="true">${html(receipt.practiceFocus.target)}</span></summary><div>${content}</div></details>`
  :`<section class="training-scheduled-practice" aria-label="Last confirmed practice plan">${content}${options.reviewCompletion?`<p>${options.completed?'Practice marked completed. Your TiQ is unchanged.':'Your session is saved privately. Review it before marking this practice complete.'}</p><button type="button" class="secondary" data-assignment-practice-completion aria-haspopup="dialog">${options.completed?'View saved session':'Review completion'}</button>`:''}${options.directions&&practiceCourtFromLocation(receipt.location)?'<button type="button" class="secondary" data-assignment-practice-directions aria-haspopup="dialog">Directions</button>':''}</section>`
}

function practiceCalendarSeed(cardId:string,title:string,sourceLabel:string,sourceText:string):AssignmentPracticeCalendar|null{
 const card=scorecardFocusOptions.find(option=>option.cardId===cardId)??tiqSkills.map(skill=>({cardId:skill.drill.id})).find(option=>option.cardId===cardId)
 if(!card)return null
 let target=''
 try{target=readScorecardPractice({cardId:card.cardId,target:sourceText}).target}catch{/* Keep the complete source; the player writes a calendar-sized target. */}
 return {cardId:card.cardId,title,target,sourceLabel,sourceText}
}

export function assignmentPracticeCalendar(cardId:string,assignment:TrainingAssignmentRep|null,cue:string):AssignmentPracticeCalendar|null{
 if(!assignment)return null
 const [sourceLabel,sourceText]=assignment.recorded&&cue.trim()?['Coach’s practice cue',cue]
  :assignment.expectedEvidence?['Coach’s proof target',assignment.expectedEvidence]
  :assignment.focus?['Coach focus',assignment.focus]
  :assignment.detail?['Coach’s instructions',assignment.detail]:['Your practice target','']
 return practiceCalendarSeed(cardId,assignment.title,sourceLabel,sourceText)
}

export function packPracticeCalendar(cardId:string,pack:TrainingPackRep|null,cue:string):AssignmentPracticeCalendar|null{
 if(!pack)return null
 const [sourceLabel,sourceText]=pack.proof.trim()?['Pack drill target',pack.proof]
  :cue.trim()?['Coach’s practice cue',cue]:['Your practice target','']
 return practiceCalendarSeed(cardId,pack.title,sourceLabel,sourceText)
}
