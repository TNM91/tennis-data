import {it, expect} from 'vitest'
import {coachAssignmentHtml, coachFeedbackReferenceHtml, coachPracticeSavedHtml, coachDraftPublishIntent} from '../../mobile/src/coach-workspace-view'
import {coachSnapshot} from '../../tests/fixtures/native-coach'
import {coachReviewQueue, coachReviewQueueHtml} from '../../mobile/src/coach-review-queue'
import {coachFollowUpFields, coachFollowUpHtml, coachFollowUpReferenceHtml} from '../../mobile/src/coach-follow-up'
import {readCoachCreate} from '../native-coach-contract'
it('assigns the same saved draft and revision without copying private metadata or mutating the source',()=>{
 const detail=coachSnapshot('student-one').detail!,student=detail.student,assignment={...detail.assignments[0],status:'draft' as const,assignment:{detail:'Five wide serves.',expectedEvidence:'3 of 5 wide.',privateMetadata:'DO_NOT_COPY'}},before=JSON.stringify({assignment,student})
 const intent=coachDraftPublishIntent(assignment,student)!
 expect(intent).toEqual({kind:'edit-assignment',id:assignment.id,student:student.id,expectedUpdatedAt:assignment.updatedAt,title:assignment.title,focus:assignment.focus,dueDate:assignment.dueDate,instructions:'Five wide serves.',evidence:'3 of 5 wide.',status:'assigned'})
 expect(Object.isFrozen(intent)).toBe(true);expect(JSON.stringify(intent)).not.toContain('DO_NOT_COPY');expect(JSON.stringify({assignment,student})).toBe(before)
 expect(coachDraftPublishIntent({...assignment,dueDate:null,assignment:{}},student)).toMatchObject({dueDate:null,instructions:'',evidence:''})
})
it('keeps draft publication unavailable for paused, mismatched, recorded, malformed and shared-block work',()=>{
 const detail=coachSnapshot('student-one').detail!,student=detail.student,assignment={...detail.assignments[0],status:'draft' as const,assignment:{}}
 expect(coachDraftPublishIntent(assignment,{...student,status:'paused'})).toBeNull();expect(coachDraftPublishIntent(assignment,{...student,id:'other-player'})).toBeNull()
 for(const status of ['assigned','completed','archived'] as const)expect(coachDraftPublishIntent({...assignment,status},student)).toBeNull()
 for(const key of ['tiqGrowth','playerCheckIn','coachReview'])expect(coachDraftPublishIntent({...assignment,assignment:{[key]:{}}},student)).toBeNull()
 expect(coachDraftPublishIntent({...assignment,title:' '},student)).toBeNull();expect(coachDraftPublishIntent({...assignment,dueDate:'2026-02-30'},student)).toBeNull()
})
it('keeps a saved draft private and escapes its exact recipient and title without copying old proof',()=>{
 const detail=coachSnapshot('student-one').detail!,student={...detail.student,name:'<img src=x>'},assignment={...detail.assignments[0],status:'draft' as const,title:'<script>Next practice</script>'},before=JSON.stringify({assignment,student})
 const markup=coachPracticeSavedHtml(assignment,student,'Saved to your Coach workspace.')
 expect(markup).toContain('Draft saved: &lt;script&gt;');expect(markup).toContain('For &lt;img');expect(markup).toContain('This draft stays in your Coach workspace.');expect(markup).toContain('Open draft');expect(markup).not.toContain('<script>');expect(markup).not.toContain('<img ');expect(markup).not.toContain('4/5');expect(markup).not.toContain('Four of five returns');expect(markup).not.toContain(student.notes);expect(markup).not.toContain('Available in');expect(JSON.stringify({assignment,student})).toBe(before)
})
it('describes confirmed practice availability honestly and omits another student or archived record',()=>{
 const detail=coachSnapshot('student-one').detail!,student=detail.student,assignment={...detail.assignments[0],status:'assigned' as const}
 expect(coachPracticeSavedHtml(assignment,student,'Saved.')).toContain('Available in the connected player’s app.')
 expect(coachPracticeSavedHtml(assignment,{...student,linked:false},'Saved.')).toContain('Connect their account to share this practice.')
 expect(coachPracticeSavedHtml(assignment,{...student,status:'paused'},'Saved.')).toContain('Resume this coaching connection')
 const completed=coachPracticeSavedHtml({...assignment,status:'completed',assignment:{}},student,'Saved.')
 expect(completed).toContain('This practice is marked completed.');expect(completed).not.toContain('has a player check-in')
 expect(coachPracticeSavedHtml(assignment,{...student,id:'another-student'},'Saved.')).toBe('');expect(coachPracticeSavedHtml({...assignment,status:'archived'},student,'Saved.')).toBe('')
})
it('renders player evidence as text and omits unrelated assignment metadata', () => {
 const a = coachSnapshot('student-one').detail!.assignments[0]
 a.title = '<img src=x onerror=alert(1)>'
 a.assignment.futurePrivateField = 'not-for-display'
 a.assignment.playerCheckIn = {recap: '<script>attack</script>', evidence: '4/5', completedAt: '2026-10-30T12:00:00Z'}
 const assignmentMarkup = [coachAssignmentHtml(a), coachAssignmentHtml(a, {review: true})]
 for (const markup of assignmentMarkup) expect(markup).toContain('&lt;img')
 for (const markup of [...assignmentMarkup, coachFeedbackReferenceHtml(a)]) {
  expect(markup).toContain('&lt;script&gt;')
  expect(markup).not.toContain('<script>'); expect(markup).not.toContain('<img '); expect(markup).not.toContain('not-for-display')
  expect(markup).toContain('4/5')
 }
})

it('labels missing proof and an invalid check-in date without inventing evidence or changing the record', () => {
 const a = coachSnapshot('student-one').detail!.assignments[0]
 a.assignment.playerCheckIn = {recap: 'Practised the deep return.', evidence: '', completedAt: 'unavailable'}
 const before = JSON.stringify(a)
 for (const markup of [coachAssignmentHtml(a, {review: true}), coachFeedbackReferenceHtml(a)]) {
  expect(markup).toContain('No proof added.'); expect(markup).toContain('Check-in date unavailable.')
  expect(markup).not.toContain('<time'); expect(markup).not.toContain('Invalid Date')
 }
 expect(coachFeedbackReferenceHtml({...a, assignment:{futurePrivateField:'not-for-display'}})).toBe('')
 expect(JSON.stringify(a)).toBe(before)
})

it('reviews the oldest check-in first even when its assignment was edited later', () => {
 const next = coachSnapshot('student-one').detail!.assignments[0]
 const older = {...next, id: 'older', updatedAt: '2026-11-10T00:00:00Z', assignment: {...next.assignment,
  playerCheckIn: {recap: 'Earlier practice', evidence: '8/10', completedAt: '2026-10-29T12:00:00Z'}}}
 const rows = [next, older], before = JSON.stringify(rows)
 expect(coachReviewQueue(rows).map(row => row.id)).toEqual(['older', next.id])
 expect(JSON.stringify(rows)).toBe(before)
})

it('excludes drafts, incomplete work, archived proof and check-ins that already have feedback', () => {
 const next = coachSnapshot('student-one').detail!.assignments[0]
 const rows = [next, {...next, id: 'reviewed', assignment: {...next.assignment, coachReview: {note: 'Reviewed', nextFocus: 'Depth'}}},
  {...next, id: 'no-check-in', assignment: {}}, ...(['assigned', 'draft', 'archived'] as const).map(status => ({...next, id: status, status}))]
 expect(coachReviewQueue(rows).map(row => row.id)).toEqual([next.id])
 expect(coachReviewQueueHtml(rows.slice(1))).toBe('')
})

it('places undated check-ins last and breaks date ties consistently', () => {
 const next = coachSnapshot('student-one').detail!.assignments[0]
 const undated = (id: string) => ({...next, id, assignment: {...next.assignment, playerCheckIn: {recap: 'Practice', completedAt: 'unavailable'}}})
 expect(coachReviewQueue([undated('z'), {...next, id: 'b'}, undated('x'), {...next, id: 'a'}]).map(row => row.id)).toEqual(['a', 'b', 'x', 'z'])
})

it('escapes the review preview, omits unrelated metadata and labels a partial assignment list', () => {
 const next = coachSnapshot('student-one').detail!.assignments[0]
 next.title = '<img src=x>'
 next.assignment = {...next.assignment, futurePrivateField: 'not-for-preview',
  playerCheckIn: {recap: '<script>attack</script>', completedAt: '2026-10-30T12:00:00Z'}}
 const markup = coachReviewQueueHtml([next], true)
 expect(markup).toContain('1 awaiting feedback in the latest 100 assignments')
 expect(markup).toContain('&lt;img'); expect(markup).toContain('&lt;script&gt;')
 expect(markup).not.toContain('<img '); expect(markup).not.toContain('<script>')
 expect(markup).not.toContain('not-for-preview')
})

it('starts follow-up practice from the next focus without copying old proof, deadlines or completion', () => {
 const source = coachSnapshot('student-one').detail!.assignments[0]
 source.assignment.coachReview = {note: 'Good depth.', nextFocus: 'Recover behind the baseline.'}
 const before = JSON.stringify(source), fields = coachFollowUpFields(source)!
 expect(fields).toEqual({title: 'Follow-up: Deep return under pressure', focus: 'Recover behind the baseline.',
  instructions: 'Recover behind the baseline.', dueDate: '', evidence: ''})
 expect(JSON.stringify(source)).toBe(before)
 expect(fields).not.toHaveProperty('playerCheckIn')
 expect(fields).not.toHaveProperty('coachReview')
})

it('requires completed player work and a saved next focus before offering follow-up practice', () => {
 const source = coachSnapshot('student-one').detail!.assignments[0]
 expect(coachFollowUpFields(source)).toBeNull()
 source.assignment.coachReview = {note: 'Good depth.', nextFocus: ' '}
 expect(coachFollowUpFields(source)).toBeNull()
 source.assignment.coachReview = {note: '', nextFocus: 'Recover first.'}
 for (const status of ['assigned', 'archived', 'draft'] as const) expect(coachFollowUpFields({...source, status})).toBeNull()
 expect(coachFollowUpFields({...source, assignment: {coachReview: source.assignment.coachReview}})).toBeNull()
 expect(coachFollowUpHtml(undefined)).toBe('')
})

it('fits legacy feedback to assignment limits without splitting an emoji at the title boundary', () => {
 const source = coachSnapshot('student-one').detail!.assignments[0]
 source.title = '🎾'.repeat(150)
 source.assignment.coachReview = {note: '', nextFocus: 'Recover '.repeat(500)}
 const fields = coachFollowUpFields(source)!
 expect(fields.title.length).toBeLessThanOrEqual(180)
 expect(fields.title).not.toMatch(/[\uD800-\uDBFF]$/)
 expect(fields.focus.length).toBeLessThanOrEqual(300)
 expect(fields.instructions.length).toBeLessThanOrEqual(2000)
 expect(() => readCoachCreate({kind: 'assignment', id: '55555555-5555-4555-8555-555555555555', student: source.studentLinkId,
  expectedUpdatedAt: source.updatedAt, ...fields, dueDate: null, status: 'assigned'})).not.toThrow()
})

it('renders a paused follow-up as unavailable and escapes the saved cue', () => {
 const source = coachSnapshot('student-one').detail!.assignments[0]
 source.title = '<img src=x>'
 source.assignment.coachReview = {note: 'Not part of the planning card', nextFocus: '<script>Recover</script>'}
 const markup = coachFollowUpHtml(source, true)
 expect(markup).toContain('disabled')
 expect(markup).toContain('Resume this connection')
 expect(markup).toContain('&lt;img'); expect(markup).toContain('&lt;script&gt;')
 expect(markup).not.toContain('<script>'); expect(markup).not.toContain('<img ')
 expect(markup).not.toContain('Not part of the planning card')
})

it('keeps complete shared proof and saved feedback available without copying other assignment data into the follow-up',()=>{
 const source=coachSnapshot('student-one').detail!.assignments[0],recap='A'.repeat(700),evidence='Self-rated proof 4/5\nBuild control · 8/20 deep returns · 2 of 3 rounds logged.',nextFocus='Full saved cue '.repeat(80)
 source.assignment.playerCheckIn={recap,evidence,completedAt:'2026-10-30T12:00:00Z'}
 source.assignment.coachReview={note:'Good depth.\nRecover early.',nextFocus,reviewedAt:'2026-10-31T15:00:00Z'}
 source.assignment.futurePrivateField='DO_NOT_COPY_PRIVATE_METADATA'
 const before=JSON.stringify(source),markup=coachFollowUpReferenceHtml(source,'Alex Rivera')
 expect(markup).toContain(recap);expect(markup).toContain(evidence);expect(markup).toContain(nextFocus.trim())
 expect(markup).toContain('2026-10-30T12:00:00.000Z');expect(markup).toContain('2026-10-31T15:00:00.000Z');expect(markup).toContain('Follow-up for');expect(markup).toContain('Alex Rivera')
 expect(markup).not.toContain('DO_NOT_COPY_PRIVATE_METADATA');expect(markup).not.toMatch(/<input|<textarea|<form/);expect(JSON.stringify(source)).toBe(before)
 expect(coachFollowUpFields(source)?.evidence).toBe('');expect(coachFollowUpFields(source)?.dueDate).toBe('')
})

it('escapes every follow-up reference text and labels missing evidence and recorded dates honestly',()=>{
 const source=coachSnapshot('student-one').detail!.assignments[0]
 source.title='<img src=x>';source.assignment.playerCheckIn={recap:'<script>recap</script>',evidence:'',completedAt:'missing'}
 source.assignment.coachReview={note:'<svg onload=bad()>',nextFocus:'<iframe>focus</iframe>',reviewedAt:'missing'}
 const markup=coachFollowUpReferenceHtml(source,'<img> player')
 expect(markup).toContain('&lt;img');expect(markup).toContain('&lt;script&gt;');expect(markup).toContain('&lt;svg');expect(markup).toContain('&lt;iframe&gt;')
 expect(markup).not.toMatch(/<img|<script|<svg|<iframe|<time/);expect(markup).not.toContain('Invalid Date');expect(markup).toContain('Check-in date unavailable.');expect(markup).toContain('Feedback date unavailable.');expect(markup).toContain('No proof added.')
})

it('omits follow-up references for unrelated or ineligible work',()=>{
 const source=coachSnapshot('student-one').detail!.assignments[0]
 expect(coachFollowUpReferenceHtml(source,'Alex')).toBe('');expect(coachFollowUpReferenceHtml(undefined,'Alex')).toBe('')
 source.assignment.coachReview={note:'Good.',nextFocus:'Recover first.'}
 for(const status of ['assigned','draft','archived'] as const)expect(coachFollowUpReferenceHtml({...source,status},'Alex')).toBe('')
 expect(coachFollowUpReferenceHtml({...source,assignment:{coachReview:source.assignment.coachReview}},'Alex')).toBe('')
})
