import {buildCoachAssignmentReview,getCoachAssignmentReview} from '../coach-storage'
import {coachMedalsHtml} from '../../mobile/src/coach-medals'
import {expect, it} from 'vitest'
import {readNativeCoach, readCoachCreate, readCoachReview} from '../native-coach-contract'
import {coachOwner, coachSnapshot, coachStudentDraft, coachAssignmentDraft, coachReviewDraft} from '../../tests/fixtures/native-coach'
it('bounds and sanitizes coach snapshots without private account/contact fields', () => {
 const raw = {...coachSnapshot('student-one'), ok: true, contact: 'private'}
 const snapshot = readNativeCoach(raw, coachOwner, 'student-one')
 expect(snapshot.detail?.assignments[0].updatedAt).toBe(coachReviewDraft.expectedUpdatedAt)
 expect(snapshot).not.toHaveProperty('contact')
 for (const patch of [{owner: 'other'}, {students: Array(101).fill(raw.students[0])}, {students: [raw.students[0], raw.students[0]]}, {checkedAt: 'bad'}]) expect(() => readNativeCoach({...raw, ...patch}, coachOwner, 'student-one')).toThrow()
 expect(() => readNativeCoach(raw, coachOwner, 'other')).toThrow()
 expect(() => readNativeCoach({...raw, detail: {...raw.detail, assignments: [{...raw.detail!.assignments[0], studentLinkId: 'other'}]}}, coachOwner, 'student-one')).toThrow()
})
it('rejects unknown fields, invalid dates, oversized notes and unreviewed status changes', () => {
 expect(readCoachCreate(coachStudentDraft)).toEqual(coachStudentDraft)
 expect(readCoachCreate(coachAssignmentDraft)).toEqual(coachAssignmentDraft)
 expect(readCoachReview(coachReviewDraft)).toEqual(coachReviewDraft)
 for (const draft of [{...coachStudentDraft, owner: 'other'}, {...coachStudentDraft, playerUserId: 'someone'}, {...coachStudentDraft, name: ''}, {...coachStudentDraft, id: 'not-a-new-uuid'}, {...coachAssignmentDraft, dueDate: '2026-02-30'}, {...coachAssignmentDraft, status: 'completed'}, {...coachAssignmentDraft, instructions: 'x'.repeat(2001)}]) expect(() => readCoachCreate(draft)).toThrow()
 for (const draft of [{...coachReviewDraft, note: '', nextFocus: ''}, {...coachReviewDraft, expectedUpdatedAt: 'bad'}, {...coachReviewDraft, status: 'completed'}, {...coachReviewDraft, note: 'x'.repeat(701)}]) expect(() => readCoachReview(draft)).toThrow()
})

it('preserves medals during older feedback edits and supports replacement and explicit removal',()=>{
 const review=readCoachReview({...coachReviewDraft,medal:'consistency'})
 const first=buildCoachAssignmentReview({},review)
 expect(first.coachReview.awardedAt).toBe(first.coachReview.reviewedAt)
 first.coachReview.awardedAt='2026-01-15T12:00:00Z'
 const second=buildCoachAssignmentReview(first,{note:'Updated feedback'})
 expect(second.coachReview.awardedAt).toBe('2026-01-15T12:00:00Z')
 expect(getCoachAssignmentReview(second)?.medal).toBe('consistency')
 const third=buildCoachAssignmentReview(second,readCoachReview({...review,medal:'performance'}))
 expect(third.coachReview.awardedAt).toBe(third.coachReview.reviewedAt)
 expect(buildCoachAssignmentReview(third,{note:'Removed',medal:null}).coachReview).not.toHaveProperty('awardedAt')
 expect(getCoachAssignmentReview(third)?.medal).toBe('performance')
 expect(getCoachAssignmentReview(buildCoachAssignmentReview(third,readCoachReview({...review,medal:null})))?.medal).toBeUndefined()
 for(const medal of ['unknown','__proto__',1,{}])expect(()=>readCoachReview({...review,medal})).toThrow()
})
it('medal cards only show recognized awards and escaped practice titles',()=>{
 const markup=coachMedalsHtml([{medal:'improvement',title:'<img>',note:'Private feedback'},{medal:'unknown',title:'Invalid'}])
 expect(markup).toContain('Most Improved')
 expect(markup).not.toMatch(/<img>|Private feedback|Invalid/)
})

it('allows quick entry only for one connected, unpaused and matching student',()=>{
 const one={...coachSnapshot('student-one'),ok:true,studio:{plan:'pro'}}
 const first=one.students[0]
 expect(readNativeCoach(one,coachOwner,'',true).detail?.student.id).toBe(first.id)
 expect(()=>readNativeCoach(one,coachOwner)).toThrow()
 for(const changes of [{moreStudents:true},{students:[first,{...first,id:'student-two'}]},
  {students:[{...first,status:'paused'}]},{students:[{...first,linked:false}]},
  {detail:{...one.detail,student:{...first,id:'student-two'}}},{studio:undefined}]){
  expect(()=>readNativeCoach({...one,...changes},coachOwner,'',true)).toThrow()
 }
 expect(readNativeCoach({...one,detail:null},coachOwner,'',true).detail).toBeNull()
})
