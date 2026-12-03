import type {PlayerPractice} from '../../lib/native-player-practice-contract'
import {practiceDetailChanges,practiceChangeRowsHtml,type PracticeDetailChange} from './practice-change-review'
import {html} from './html'

export type PracticeComparisonSnapshot=Readonly<Pick<PlayerPractice,'id'|'title'|'date'|'time'|'endTime'|'facility'|'focus'|'status'>&{personId:string}>
export function practiceComparisonSnapshot(p:PlayerPractice):PracticeComparisonSnapshot{
 return Object.freeze({id:p.id,title:p.title,date:p.date,time:p.time,endTime:p.endTime,facility:p.facility,focus:p.focus,status:p.status,personId:p.mine.id})
}
const status={proposed:'Proposed',confirmed:'Scheduled',completed:'Completed',cancelled:'Cancelled'}
const samePractice=(a:PracticeComparisonSnapshot,b:PracticeComparisonSnapshot)=>a.id===b.id&&a.personId===b.personId
export function observedPracticeChanges(before:PracticeComparisonSnapshot,after:PracticeComparisonSnapshot):PracticeDetailChange[]{
 if(!samePractice(before,after))return []
 const changes=practiceDetailChanges({...before,recurrence:''},{...after,recurrence:''})
 if(before.title!==after.title)changes.unshift({field:'title',label:'Practice',before:before.title,after:after.title})
 if(before.status!==after.status)changes.unshift({field:'status',label:'Status',before:status[before.status],after:status[after.status]})
 return changes
}
export function nextPracticeComparison(baseline:PracticeComparisonSnapshot|null,previous:PlayerPractice|undefined,current:PlayerPractice){
 if(!previous)return null
 const prior=practiceComparisonSnapshot(previous),fresh=practiceComparisonSnapshot(current)
 if(!samePractice(prior,fresh))return null
 const first=baseline&&samePractice(baseline,fresh)?baseline:prior
 return observedPracticeChanges(first,fresh).length?first:null
}
export function sameSavedPracticeReply(a:PlayerPractice,b:PlayerPractice){
 return a.id===b.id&&a.mine.id===b.mine.id&&a.mine.response===b.mine.response&&a.mine.note===b.mine.note&&a.mine.displayStatus===b.mine.displayStatus&&a.mine.confirmedAt===b.mine.confirmedAt
}
export function playerPracticeChangeReviewHtml(baseline:PracticeComparisonSnapshot|null,p:PlayerPractice){
 if(!baseline)return ''
 const changes=observedPracticeChanges(baseline,practiceComparisonSnapshot(p))
 if(!changes.length)return ''
 const reply={in:'In',out:'Out',maybe:'Maybe',unanswered:'No reply'}[p.mine.response]
 const context=p.status==='cancelled'?'This practice is cancelled. Your saved reply is kept for reference. Remove or update any saved calendar event.'
  :p.status==='completed'?'This practice is completed. Your saved reply is kept for reference.'
  :p.mine.response==='unanswered'?'Check the new details before choosing your RSVP or saving a calendar event.'
  :`Your saved reply is ${reply}. Review it for the new details and update any saved calendar event.`
 return `<section class="player-practice-change-notice" aria-label="Practice details changed"><h3>Practice details changed</h3><p>${html(context)}</p><details class="player-practice-change-review"><summary>See changes</summary>${practiceChangeRowsHtml(changes)}</details></section>`
}
