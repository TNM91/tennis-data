import {suggestedFollowUp} from '../../mobile/src/coach-follow-up'
import {vi} from 'vitest'
import {medalReceipts} from '../../mobile/src/coach-medals'
import {challengeFields,assignmentDrillId} from '../../mobile/src/coach-challenge'
import {expect, it} from 'vitest'
import type {CoachAssignment} from '../coach-storage'
import {coachSnapshot} from '../../tests/fixtures/native-coach'
import {coachPracticeCounts, filterCoachPractice, playerProgress} from '../../mobile/src/coach-practice-tracker'

const source = coachSnapshot('student-one').detail!.assignments[0]
const assignment = (id: string, status: CoachAssignment['status'], extra: Partial<CoachAssignment> = {}): CoachAssignment =>
  ({...source, id, status, assignment: {}, ...extra})
const checkedIn = (date: string) => ({playerCheckIn: {recap: 'Kept returns deep.', evidence: '8/10', completedAt: date}})
const rows = [
  assignment('later-check-in', 'completed', {assignment: checkedIn('2026-11-17T12:00:00Z')}),
  assignment('older-check-in', 'completed', {assignment: checkedIn('2026-11-12T12:00:00Z')}),
  assignment('reviewed', 'completed', {assignment: {...checkedIn('2026-11-13T12:00:00Z'), coachReview: {note: 'Earlier split step.', nextFocus: '', reviewedAt: '2026-11-14T12:00:00Z'}}}),
  assignment('recorded-complete', 'completed'),
  assignment('archived-proof', 'archived', {assignment: checkedIn('2026-11-01T12:00:00Z')}),
  assignment('assigned-no-date', 'assigned', {dueDate: null}),
  assignment('assigned-later', 'assigned', {dueDate: '2026-11-30'}),
  assignment('assigned-overdue', 'assigned', {dueDate: '2026-11-10'}),
  assignment('draft', 'draft'),
]

it('keeps submitted check-ins separate from recorded completions and past due work',()=>{
  const now=new Date(2026,10,18,12)
  const progress=playerProgress(rows,now)
  expect(progress).toMatchObject({completed:4,total:7,late:1})
  expect(progress.weeks.map(w=>w.count)).toEqual([0,0,2,1])
  expect(filterCoachPractice(rows,{status:'overdue',q:''},now).map(a=>a.id)).toEqual(['assigned-overdue'])
  expect(playerProgress([assignment('future','completed',{assignment:checkedIn('2026-11-19T12:00:00Z')})],now).weeks.every(w=>!w.count)).toBe(true)
})

it('counts actual assigned work and completed check-ins without treating archived proof as waiting feedback', () => {
  expect(coachPracticeCounts(rows)).toEqual({assigned: 3, review: 2, reviewed: 1})
  expect(filterCoachPractice(rows, {q: '', status: 'review'}).map(a => a.id)).toEqual(['older-check-in', 'later-check-in'])
})

it('places older reviews first and assigned practice in due-date order without changing the saved array', () => {
  const originalOrder = rows.map(a => a.id)
  expect(filterCoachPractice(rows, {q: '', status: 'all'}).slice(0, 5).map(a => a.id))
    .toEqual(['older-check-in', 'later-check-in', 'assigned-overdue', 'assigned-later', 'assigned-no-date'])
  expect(rows.map(a => a.id)).toEqual(originalOrder)
})

it('keeps completed records without player proof findable alongside reviewed work', () => {
  expect(filterCoachPractice(rows, {q: '', status: 'completed'}).map(a => a.id).sort())
    .toEqual(['later-check-in', 'older-check-in', 'recorded-complete', 'reviewed'])
  expect(filterCoachPractice(rows, {q: '', status: 'reviewed'}).map(a => a.id)).toEqual(['reviewed'])
  expect(filterCoachPractice(rows, {q: '', status: 'archived'}).map(a => a.id)).toEqual(['archived-proof'])
})

it('searches title and focus literally with Unicode normalization, independently of private check-in text', () => {
  const practice = assignment('literal', 'assigned', {title: 'Ａｄ-side serve %_ pattern', focus: 'Backhand return'})
  expect(filterCoachPractice([practice], {q: ' ad-SIDE ', status: 'assigned'})).toEqual([practice])
  expect(filterCoachPractice([practice], {q: '%_', status: 'all'})).toEqual([practice])
  expect(filterCoachPractice([practice], {q: 'backHAND', status: 'all'})).toEqual([practice])
  expect(filterCoachPractice(rows, {q: 'Kept returns deep.', status: 'all'})).toEqual([])
  expect(filterCoachPractice([practice], {q: '.*', status: 'all'})).toEqual([])
})

it('uses a stable identifier to resolve equal or missing check-in times', () => {
  const a = assignment('a', 'completed', {assignment: checkedIn('not a timestamp')})
  const b = assignment('b', 'completed', {assignment: checkedIn('not a timestamp')})
  expect(filterCoachPractice([b, a], {q: '', status: 'review'}).map(a => a.id)).toEqual(['a', 'b'])
})

it('builds a seven-day challenge and tracks only marked assignments',()=>{
 const fields=challengeFields(2,9,new Date(2026,11,28,15))!
 expect(fields.dueDate).toBe('2027-01-04')
 expect(fields.instructions).toContain('9/10')
 expect(challengeFields(99,9)).toBeNull()
 expect(challengeFields(2,11)).toBeNull()
 const result=filterCoachPractice([assignment('one','assigned',{title:fields.title}),assignment('two','assigned',{title:'Crosscourt control'})],{status:'challenge',q:'crosscourt'})
 expect(result.map(a=>a.id)).toEqual(['one'])
})

it('links standard coach challenges without replacing custom drills',()=>{
 for(const [index,id] of ['serve-target-call','return-depth-lane','crosscourt-consistency','volley-ready-split'].entries()){
  const preset=challengeFields(index,8)!
  const row=assignment('one','assigned',{title:preset.title,focus:preset.focus,assignment:{detail:preset.instructions}})
  expect(assignmentDrillId(row)).toBe(id)
  expect(assignmentDrillId({...row,assignment:{detail:'Use your own drill.'}})).toBeUndefined()
  expect(assignmentDrillId({...row,assignment:{detail:preset.instructions,cardId:'custom'}})).toBe('custom')
 }
})

it('keeps coach medal receipts per player and medal across feedback edits',()=>{
 const values=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key),setItem:(key:string,value:string)=>values.set(key,value),removeItem:(key:string)=>values.delete(key)})
 try {
  const work=(medal:string,note='Private feedback')=>({links:[],assignments:[assignment('first','completed',{assignment:{coachReview:{medal,note,reviewedAt:'2026-12-15T12:00:00Z'}}})]})
  const player=medalReceipts('first-player')
  expect(player.unseen(work('performance'))).toHaveLength(1)
  expect(player.mark('first','performance')).toBe(true)
  expect(player.mark('first','performance')).toBe(false)
  expect(player.unseen(work('performance','Revised feedback'))).toHaveLength(0)
  expect(player.unseen(work('consistency'))).toHaveLength(1)
  expect(medalReceipts('second-player').unseen(work('performance'))).toHaveLength(1)
  expect([...values.values()].join('')).not.toContain('Private feedback')
  player.clear()
  expect(values.size).toBe(0)
 }finally{vi.unstubAllGlobals()}
})

it('suggests the latest saved focus only after current work and reviews are cleared',()=>{
  const ready=assignment('ready','completed',{assignment:{...checkedIn('2026-11-15T12:00:00Z'),coachReview:{note:'Good depth',nextFocus:'Split on contact',reviewedAt:'2026-11-16T12:00:00Z'}}})
  expect(suggestedFollowUp([rows[2],ready,rows[4]])).toBe(ready)
  for(const blocker of [rows[1],rows[5],rows[8]]) expect(suggestedFollowUp([ready,blocker])).toBeUndefined()
  expect(suggestedFollowUp([rows[2]])).toBeUndefined()
})
