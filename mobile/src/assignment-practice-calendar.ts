import {readScorecardPractice,scorecardFocusOptions,type ScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {TrainingAssignmentRep} from './training-inbox-view'

export type AssignmentPracticeCalendar={cardId:ScorecardPractice['cardId'];title:string;target:string;sourceLabel:string;sourceText:string}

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
