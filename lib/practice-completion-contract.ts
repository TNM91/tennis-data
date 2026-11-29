import {calendarId,calendarObject,calendarRevision,calendarText,firstPartyPersonalCalendarId} from './native-calendar-contract'

export const practiceCompletionHeader='X-TenAceIQ-Practice-Completion'
export type PracticeCompletionSummary={state:'completed'|'changed';sessionId:string;completedAt:string}|{state:'unavailable'}
export type PracticeSession={id:string;cardId:string;drillTitle:string;rating:number;note:string;elapsedSeconds:number;completedAt:string}
export type PracticeCompletionWrite={eventId:string;sessionId:string;expectedUpdatedAt:string}
export function practiceEventId(value:unknown){const id=calendarId(value);if(!firstPartyPersonalCalendarId(id))throw Error('Choose a private practice.');return id}
export function practiceSessionId(value:unknown){const id=calendarText(value,120);if(!/^level-up-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('Choose a saved session.');return id}
export function readPracticeCompletionWrite(value:unknown):PracticeCompletionWrite{
 const row=calendarObject(value)
 if(Object.keys(row).some(key=>!['eventId','sessionId','expectedUpdatedAt'].includes(key)))throw Error('Review the practice again.')
 return {eventId:practiceEventId(row.eventId),sessionId:practiceSessionId(row.sessionId),expectedUpdatedAt:calendarRevision(row.expectedUpdatedAt)}
}
export function readPracticeSession(value:unknown):PracticeSession{
 const r=calendarObject(value),rating=r.rating,elapsedSeconds=r.elapsedSeconds
 if(!Number.isInteger(rating)||Number(rating)<0||Number(rating)>5||!Number.isInteger(elapsedSeconds)||Number(elapsedSeconds)<0||Number(elapsedSeconds)>7200)throw Error('Saved session unavailable.')
 const row={id:practiceSessionId(r.id),cardId:calendarText(r.cardId,120),drillTitle:calendarText(r.drillTitle,240),rating:rating as number,note:calendarText(r.note,700),elapsedSeconds:elapsedSeconds as number,completedAt:calendarRevision(r.completedAt)}
 if(!row.cardId||!row.drillTitle)throw Error('Saved session unavailable.')
 return row
}
export function readPracticeCompletionSummary(value:unknown):PracticeCompletionSummary{
 const row=calendarObject(value)
 if(row.state==='unavailable')return {state:'unavailable'}
 if(row.state!=='completed'&&row.state!=='changed')throw Error('Completion unavailable.')
 return {state:row.state,sessionId:practiceSessionId(row.sessionId),completedAt:calendarRevision(row.completedAt)}
}
