import type {PracticeEditFields} from '../../lib/native-practice-edit'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {html} from './html'
import {practiceCourtDisplayLocation} from './practice-court'

type PracticeDetails=PracticeEditFields&{id:string;owner:string;updatedAt:string;status:string}
export type PracticeUpdateSeed=Readonly<{owner:string;eventId:string;expectedUpdatedAt:string;note:string}>
export type PracticeDetailChange={field:'date'|'time'|'facility'|'focus'|'recurrence'|'title'|'status';label:string;before:string;after:string}
export function practiceEditFieldsFrom(p:PracticeEditFields):PracticeEditFields{
 return {date:p.date,time:p.time.slice(0,5),endTime:p.endTime.slice(0,5),facility:p.facility,focus:p.focus,recurrence:p.recurrence}
}
const date=(value:string)=>formatCaptainPracticeDate(value)+(value?' · '+value.slice(0,4):'')
const time=(f:PracticeEditFields)=>f.time?formatCaptainPracticeTimeRange(f.time,f.endTime)+(f.endTime?'':' · End time not set'):'Time not set'
const repeat=(value:string)=>value==='weekly'?'Weekly':value==='biweekly'?'Every other week':'One time'
export function practiceDetailChanges(before:PracticeEditFields,after:PracticeEditFields):PracticeDetailChange[]{
 const a=practiceEditFieldsFrom(before),b=practiceEditFieldsFrom(after),changes:PracticeDetailChange[]=[]
 const add=(field:PracticeDetailChange['field'],label:string,oldValue:string,newValue:string)=>changes.push({field,label,before:oldValue,after:newValue})
 if(a.date!==b.date)add('date','Date',date(a.date),date(b.date))
 if(a.time!==b.time||a.endTime!==b.endTime)add('time','Time',time(a),time(b))
 if(a.facility!==b.facility)add('facility','Location',a.facility||'Not set',b.facility||'Not set')
 if(a.focus!==b.focus)add('focus','Practice focus',a.focus||'Not set',b.focus||'Not set')
 if(a.recurrence!==b.recurrence)add('recurrence','Repeats',repeat(a.recurrence),repeat(b.recurrence))
 return changes
}
export function practiceChangeRowsHtml(changes:PracticeDetailChange[]){
 const display=(change:PracticeDetailChange,value:string)=>html(change.field==='facility'?practiceCourtDisplayLocation(value):value)
 return `<dl class="practice-change-list">${changes.map(change=>`<div data-practice-change="${html(change.field)}"><dt>${html(change.label)}</dt><dd><span class="practice-change-before">Was: ${display(change,change.before)}</span><strong class="practice-change-after">Now: ${display(change,change.after)}</strong></dd></div>`).join('')}</dl>`
}
export function practiceChangeReviewHtml(before:PracticeEditFields,after:PracticeEditFields,saved=false){
 const changes=practiceDetailChanges(before,after)
 return changes.length?`<section class="practice-change-review" aria-label="Practice changes"><h2>${saved?'Saved changes':'What’s changing'}</h2>${practiceChangeRowsHtml(changes)}</section>`:''
}
export function practiceChangeTeamNote(before:PracticeEditFields,after:PracticeEditFields,weather=false){
 const changes=practiceDetailChanges(before,after)
 if(!changes.length)return ''
 const prefix=weather&&changes.some(c=>['date','time','facility'].includes(c.field))?'Weather update. ':''
 const reminder='Please review your RSVP and update any saved calendar event.'
 const details=changes.map(change=>change.field==='date'||change.field==='time'?`${change.label}: ${change.before} → ${change.after}`:change.label.toLowerCase()).join('; ')
 const note=`${prefix}Changed: ${details}. ${reminder}`.replace(/[\r\n]+/g,' ')
 return note.length<=300?note:`${prefix}Changed: ${changes.map(change=>change.label.toLowerCase()).join(', ')}. ${reminder}`
}
export function matchingPracticeUpdateNote(seed:PracticeUpdateSeed,p:Pick<PracticeDetails,'owner'|'id'|'updatedAt'|'status'>){
 return seed.owner===p.owner&&seed.eventId===p.id&&seed.expectedUpdatedAt===p.updatedAt&&['proposed','confirmed'].includes(p.status)&&
  Boolean(seed.note.trim())&&seed.note===seed.note.trim()&&seed.note.length<=300?seed.note:null
}
export function practiceUpdateFollowupHtml(seed:PracticeUpdateSeed|undefined,p:Pick<PracticeDetails,'owner'|'id'|'updatedAt'|'status'>){
 if(!seed||matchingPracticeUpdateNote(seed,p)===null)return ''
 return '<section class="practice-update-followup" aria-label="Practice update follow-up"><h3>Practice change saved</h3><p>Review a team update so players can check their RSVP and calendar.</p><button type="button" class="secondary" data-review-practice-update>Review team update</button></section>'
}
