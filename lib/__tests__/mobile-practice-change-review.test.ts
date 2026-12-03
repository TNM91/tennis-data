import {it,expect} from 'vitest'
import {practiceDetailChanges,practiceChangeReviewHtml,practiceChangeTeamNote,matchingPracticeUpdateNote} from '../../mobile/src/practice-change-review'
import {stLouisHittingClubs} from '../hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'
const before={date:'2030-06-09',time:'18:00:00',endTime:'19:00:00',facility:'Old private address',focus:'Focus shared with this team',recurrence:'weekly'}
it('ignores database seconds and unchanged fields rather than creating an empty edit',()=>{
 expect(practiceDetailChanges(before,{...before,time:'18:00',endTime:'19:00'})).toEqual([])
 expect(practiceChangeReviewHtml(before,before)).toBe('')
 expect(practiceChangeTeamNote(before,before)).toBe('')
})
it('groups start/end changes and shows only the edited details with readable old and new values',()=>{
 const after={...before,time:'19:00',endTime:'20:00',facility:'New club · Court 3'}
 const changes=practiceDetailChanges(before,after)
 expect(changes.map(c=>c.field)).toEqual(['time','facility'])
 expect(changes[0]).toMatchObject({before:'6:00 PM–7:00 PM',after:'7:00 PM–8:00 PM'})
 expect(practiceChangeReviewHtml(before,after)).toContain('What’s changing')
 expect(practiceChangeReviewHtml(before,after,true)).toContain('Saved changes')
})
it('keeps update notes bounded and asks players to review their reply and external calendar without sharing old addresses or focus',()=>{
 const after={date:'2031-07-10',time:'12:30',endTime:'23:59',facility:'New address',focus:'Private captain draft wording',recurrence:'biweekly'}
 const note=practiceChangeTeamNote(before,after)
 expect(note).toContain('Date:');expect(note).toContain('Time:')
 expect(note).toContain('location');expect(note).toContain('review your RSVP');expect(note).toContain('saved calendar')
 expect(note).not.toContain(before.facility);expect(note).not.toContain(after.facility);expect(note).not.toContain(after.focus)
 expect(note.length).toBeLessThanOrEqual(300)
 expect(practiceDetailChanges(before,{...before,endTime:''})[0].after).toContain('End time not set')
})
it('escapes user text in both sides of a change review',()=>{
 const markup=practiceChangeReviewHtml({...before,facility:'<script>'},{...before,facility:'<img onerror="bad">'})
 expect(markup).toContain('&lt;script&gt;');expect(markup).toContain('&lt;img')
 expect(markup).not.toContain('<script>');expect(markup).not.toContain('<img ')
})
it('shows a listed club and court compactly while retaining a manual address',()=>{
 const club=stLouisHittingClubs[0],location=practiceCourtLocation(club,'Court 3')
 const markup=practiceChangeReviewHtml({...before,facility:location},{...before,facility:'School courts, 123 Main St'})
 expect(markup).toContain(club.name+' · Court 3')
 expect(markup).not.toContain(club.destination)
 expect(markup).toContain('School courts, 123 Main St')
})
it('binds a suggested update to the saved account, practice and revision and refuses closed or changed practices',()=>{
 const p={id:'event',owner:'owner',updatedAt:'revision',status:'confirmed'},seed={owner:p.owner,eventId:p.id,expectedUpdatedAt:p.updatedAt,note:'Changed: time. Please review your RSVP.'}
 expect(matchingPracticeUpdateNote(seed,p)).toBe(seed.note)
 for(const change of [{owner:'other'},{id:'other'},{updatedAt:'later'},{status:'cancelled'},{status:'completed'}])expect(matchingPracticeUpdateNote(seed,{...p,...change})).toBeNull()
 expect(matchingPracticeUpdateNote({...seed,note:'x'.repeat(301)},p)).toBeNull()
})
