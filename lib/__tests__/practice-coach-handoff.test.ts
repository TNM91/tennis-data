import {it,expect} from 'vitest'
import type {CoachAssignment} from '../coach-storage'
import type {PracticeSession} from '../practice-completion-contract'
import {currentCompletedPractice,practiceCoachChoices,practiceCoachPrefill,samePracticeForCoach,samePracticeCoachAssignment,type CompletedPracticeSnapshot} from '../../mobile/src/practice-coach-handoff'
const session:PracticeSession={id:'level-up-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',cardId:'serve-target-call',drillTitle:'Serve Target Call',rating:0,note:'My private practice note.',elapsedSeconds:180,completedAt:'2026-11-24T12:00:00Z'}
const assignment:CoachAssignment={id:'assignment',studentLinkId:'link',title:'Wide serves',focus:'Hit the wide target.',dueDate:'2026-11-25',status:'assigned',updatedAt:'2026-11-24T10:00:00Z',assignment:{cardId:session.cardId,expectedEvidence:'Count ten serves.'}}
const link={id:'link',status:'active',identitySlug:'relentless-competitor-4-0'}
const snapshot=():CompletedPracticeSnapshot=>({item:{id:'player-calendar-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Serve practice',date:'2026-11-24',time:'12:00',location:'Home courts',kind:'practice',recurrenceRule:'',availabilityStatus:'',createdAt:'2026-11-24T10:00:00Z',updatedAt:'2026-11-24T10:00:00Z',practiceFocus:{cardId:'serve-target-call',target:'Seven of ten.'}},completion:{state:'completed',sessionId:session.id,completedAt:session.completedAt},session:{...session},candidates:[]})
it('offers only open current assignments for the exact drill and an active connection',()=>{
 const eligible=practiceCoachChoices({links:[link],assignments:[assignment]},session)
 expect(eligible).toEqual([{assignment,link}])
 for(const patch of [{status:'completed' as const},{assignment:{cardId:'return-depth-lane'}},{updatedAt:'2026-11-24T12:00:01Z'},{updatedAt:'invalid'},{assignment:{cardId:session.cardId,playerCheckIn:{recap:'Already sent',evidence:'',completedAt:session.completedAt}}},{assignment:{cardId:session.cardId,levelUpPack:{}}},{assignment:{cardId:session.cardId,tiqGrowth:{}}}])expect(practiceCoachChoices({links:[link],assignments:[{...assignment,...patch}]},session)).toEqual([])
 expect(practiceCoachChoices({links:[{...link,status:'paused'}],assignments:[assignment]},session)).toEqual([])
 expect(practiceCoachChoices({links:[],assignments:[assignment]},session)).toEqual([])
})
it('keeps note and stats out of the proposed check-in until explicitly selected',()=>{
 const value=practiceCoachPrefill(session,false,false)
 expect(value.recap).toContain(session.drillTitle);expect(value.recap).not.toContain(session.note);expect(value.evidence).toBe('')
 expect(practiceCoachPrefill(session,true,false)).toMatchObject({recap:session.note,evidence:''})
 expect(practiceCoachPrefill(session,false,true).evidence).toContain('0/5')
 expect(practiceCoachPrefill(session,false,true).evidence).toContain('3m 0s timed')
})
it('preserves a full saved note and does not invent a timed duration',()=>{
 const value=practiceCoachPrefill({...session,note:'x'.repeat(700),elapsedSeconds:0},true,true)
 expect(value.recap).toHaveLength(700);expect(value.evidence).not.toContain('timed');expect(value.evidence.length).toBeLessThanOrEqual(300)
 expect(session.note).toBe('My private practice note.')
})
it('rejects changed completion, session, schedule and target snapshots before sharing',()=>{
 const original=snapshot();expect(currentCompletedPractice(original,session.id)).toBe(true);expect(samePracticeForCoach(original,snapshot(),session.id)).toBe(true)
 for(const alter of [(value:CompletedPracticeSnapshot)=>{value.completion={state:'changed',sessionId:session.id,completedAt:session.completedAt}},(value:CompletedPracticeSnapshot)=>{value.session!.note='Changed note'},(value:CompletedPracticeSnapshot)=>{value.item.location='Different court'},(value:CompletedPracticeSnapshot)=>{value.item.practiceFocus!.target='Changed target'},(value:CompletedPracticeSnapshot)=>{value.session=null}]){const next=snapshot();alter(next);expect(samePracticeForCoach(original,next,session.id)).toBe(false)}
 expect(currentCompletedPractice(original,'level-up-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')).toBe(false)
})
it('requires the same reviewed assignment and connection when opening the editor',()=>{
 expect(samePracticeCoachAssignment({assignment,link},{assignment:{...assignment},link:{...link}})).toBe(true)
 expect(samePracticeCoachAssignment({assignment,link},{assignment:{...assignment,focus:'New instruction'},link})).toBe(false)
 expect(samePracticeCoachAssignment({assignment,link},{assignment,link:{...link,status:'paused'}})).toBe(false)
})
