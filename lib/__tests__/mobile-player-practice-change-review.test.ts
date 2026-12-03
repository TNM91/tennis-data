import {it,expect} from 'vitest'
import type {PlayerPractice} from '../native-player-practice-contract'
import {practiceComparisonSnapshot,observedPracticeChanges,nextPracticeComparison,sameSavedPracticeReply,playerPracticeChangeReviewHtml} from '../../mobile/src/player-practice-change-review'
const p:PlayerPractice={id:'event',title:'Practice',date:'2030-06-09',time:'18:00:00',endTime:'19:00:00',facility:'Court 1',focus:'Return deep',status:'confirmed',updatedAt:'2026-12-03T12:00:00Z',capacity:2,inCount:1,waitlistCount:0,mine:{id:'person',name:'Private name',response:'in',displayStatus:'in',note:'Private RSVP note',confirmedAt:null,updatedAt:'2026-12-03T12:00:00Z'}}
it('retains only practice details and invitation identity in an in-memory comparison',()=>{
 const snapshot=practiceComparisonSnapshot(p)
 expect(Object.isFrozen(snapshot)).toBe(true)
 expect(JSON.stringify(snapshot)).not.toMatch(/Private name|Private RSVP note|confirmedAt|updatedAt/)
})
it('shows only observed detail changes, ignoring timestamp, counts, reply changes and database seconds',()=>{
 const same={...p,time:'18:00',endTime:'19:00',updatedAt:'later',inCount:2,mine:{...p.mine,note:'Changed elsewhere',response:'maybe' as const,displayStatus:'maybe' as const}}
 expect(observedPracticeChanges(practiceComparisonSnapshot(p),practiceComparisonSnapshot(same))).toEqual([])
 expect(observedPracticeChanges(practiceComparisonSnapshot(p),practiceComparisonSnapshot({...same,facility:'Court 2'})).map(c=>c.field)).toEqual(['facility'])
})
it('keeps the first observed baseline across refreshes and clears it when details revert or identity changes',()=>{
 const changed={...p,facility:'Court 2'},first=nextPracticeComparison(null,p,changed)
 expect(first).toEqual(practiceComparisonSnapshot(p))
 expect(nextPracticeComparison(first,changed,{...changed,updatedAt:'later'})).toEqual(first)
 expect(nextPracticeComparison(first,changed,p)).toBeNull()
 expect(nextPracticeComparison(first,changed,{...changed,id:'other'})).toBeNull()
 expect(nextPracticeComparison(first,changed,{...changed,mine:{...changed.mine,id:'other'}})).toBeNull()
 expect(nextPracticeComparison(first,undefined,changed)).toBeNull()
})
it('separates a changed saved reply or captain-confirmed spot from a timestamp-only update',()=>{
 expect(sameSavedPracticeReply(p,{...p,mine:{...p.mine,updatedAt:'later'}})).toBe(true)
 for(const mine of [{...p.mine,note:'Another note'},{...p.mine,response:'out' as const,displayStatus:'out' as const},{...p.mine,confirmedAt:'later'},{...p.mine,displayStatus:'waitlist' as const}])expect(sameSavedPracticeReply(p,{...p,mine})).toBe(false)
})
it('shows saved reply and calendar guidance without claiming a new reconfirmation or exporting private notes',()=>{
 const markup=playerPracticeChangeReviewHtml(practiceComparisonSnapshot(p),{...p,facility:'Court 2'})
 expect(markup).toContain('Your saved reply is In.')
 expect(markup).toContain('saved calendar event')
 expect(markup).not.toMatch(/Private name|Private RSVP note|reconfirmed/)
 expect(playerPracticeChangeReviewHtml(null,p)).toBe('')
 expect(playerPracticeChangeReviewHtml(practiceComparisonSnapshot(p),{...p,mine:{...p.mine,id:'other'}})).toBe('')
})
it('escapes changed titles and treats cancellation as a closed practice',()=>{
 const markup=playerPracticeChangeReviewHtml(practiceComparisonSnapshot(p),{...p,title:'<img onerror="bad">',status:'cancelled'})
 expect(markup).toContain('&lt;img');expect(markup).not.toContain('<img ')
 expect(markup).toContain('This practice is cancelled.')
 expect(markup).toContain('kept for reference')
 expect(markup).not.toContain('Your saved reply is In.')
})
