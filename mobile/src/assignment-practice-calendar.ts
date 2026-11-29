import {readScorecardPractice,scorecardFocusOptions,type ScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {TrainingAssignmentRep} from './training-inbox-view'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {practiceCourtDisplayLocation,practiceCourtFromLocation} from './practice-court'
import {html} from './match-details'

export type AssignmentPracticeCalendar={cardId:ScorecardPractice['cardId'];title:string;target:string;sourceLabel:string;sourceText:string}
export type AssignmentPracticeReceipt=Pick<PlayerCalendarItem,'id'|'title'|'date'|'time'|'location'>&{practiceFocus:ScorecardPractice}

export function assignmentPracticeReceipt(item:PlayerCalendarItem,cardId:string):AssignmentPracticeReceipt|null{
 if(item.kind!=='practice'||item.recurrenceRule||item.practiceFocus?.cardId!==cardId)return null
 const {id,title,date,time,location}=item
 return {id,title,date,time,location,practiceFocus:{...item.practiceFocus}}
}

export function assignmentPracticeReceiptHtml(receipt:AssignmentPracticeReceipt|undefined,options:{onCourt?:boolean;directions?:boolean}={}){
 if(!receipt)return ''
 const content=`<small class="stat-eyebrow">Last confirmed schedule</small>
  <p>${html(receipt.title)}</p>
  <p class="training-scheduled-date"><time datetime="${html(receipt.date)}">${html(formatWeekdayDate(receipt.date))}</time> · ${html(formatCaptainPracticeTimeRange(receipt.time)||'All day')}</p>
  <p>${html(practiceCourtDisplayLocation(receipt.location)||'Location not set')}</p>
  <strong>Your practice target</strong><p data-assignment-schedule-target>${html(receipt.practiceFocus.target)}</p>`
 return options.onCourt
  ?`<details class="training-inbox-fold training-court-assignment-schedule" aria-label="Last confirmed practice plan" data-inbox-fold="court-assignment-schedule"><summary data-session-control="assignment-schedule">Your scheduled target<span aria-hidden="true">${html(receipt.practiceFocus.target)}</span></summary><div>${content}</div></details>`
  :`<section class="training-scheduled-practice" aria-label="Last confirmed practice plan">${content}${options.directions&&practiceCourtFromLocation(receipt.location)?'<button type="button" class="secondary" data-assignment-practice-directions aria-haspopup="dialog">Directions</button>':''}</section>`
}

export function assignmentPracticeCalendar(cardId:string,assignment:TrainingAssignmentRep|null,cue:string):AssignmentPracticeCalendar|null{
 const card=scorecardFocusOptions.find(option=>option.cardId===cardId)??tiqSkills.map(skill=>({cardId:skill.drill.id})).find(option=>option.cardId===cardId)
 if(!assignment||!card)return null
 const [sourceLabel,sourceText]=assignment.recorded&&cue.trim()?['Coach’s practice cue',cue]
  :assignment.expectedEvidence?['Coach’s proof target',assignment.expectedEvidence]
  :assignment.focus?['Coach focus',assignment.focus]
  :assignment.detail?['Coach’s instructions',assignment.detail]:['Your practice target','']
 let target=''
 try{target=readScorecardPractice({cardId:card.cardId,target:sourceText}).target}catch{/* Keep the complete source; the player writes a calendar-sized target. */}
 return {cardId:card.cardId,title:assignment.title,target,sourceLabel,sourceText}
}
