import {describe,expect,it} from 'vitest'
import {assignmentPracticeCalendar,packPracticeCalendar,assignmentPracticeReceipt,assignmentPracticeReceiptHtml,assignmentPracticeCompletionHtml,sameAssignmentPractice} from '../../mobile/src/assignment-practice-calendar'
import type {PlayerCalendarItem} from '../player-calendar-items'
import {stLouisHittingClubs} from '../hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'
import {readScorecardPractice,scorecardFocusOptions,matchTargetLimit} from '../level-up/scorecard-practice'
import {tiqSkills} from '../tiq-assessment-skills'
const assignment={title:'Return depth under pressure',focus:'Recover before the next shot.',dueDate:'2026-11-28',recorded:false,detail:'Five returns, then recover.',volume:'10 reps',tracker:['Call the target.'],prompt:'Name your first move.',expectedEvidence:'Count returns beyond the service line.'}
describe('coach assignment calendar seed',()=>{
 const pack={assignment:'Return and recover',title:'Split before the return',proof:'Land as the opponent makes contact.',position:2,total:4}
 it('seeds the exact pack drill and proof without substituting the pack-wide coach cue or copying unrelated context',()=>{
  const before=JSON.stringify(pack),seed=packPracticeCalendar('split-step-rhythm',pack,'Recover toward the center.')
  expect(seed).toEqual({cardId:'split-step-rhythm',title:pack.title,target:pack.proof,sourceLabel:'Pack drill target',sourceText:pack.proof})
  expect(JSON.stringify(pack)).toBe(before);expect(seed).not.toHaveProperty('assignment');expect(seed).not.toHaveProperty('position')
 })
 it('keeps full pack proof for the player to shorten and falls back to the cue only when that drill has no proof',()=>{
  for(const proof of ['Long target '.repeat(20),'First target\nSecond target'])expect(packPracticeCalendar('split-step-rhythm',{...pack,proof},'Short cue.')).toMatchObject({target:'',sourceLabel:'Pack drill target',sourceText:proof})
  expect(packPracticeCalendar('split-step-rhythm',{...pack,proof:' '},'Recover early.')).toMatchObject({target:'Recover early.',sourceLabel:'Coach’s practice cue'})
  expect(packPracticeCalendar('split-step-rhythm',{...pack,proof:''},'')).toMatchObject({target:'',sourceText:'',sourceLabel:'Your practice target'})
 })
 it('does not schedule a pack drill outside the calendar contract or invent missing pack context',()=>{
  expect(packPracticeCalendar('double-fault-reset',pack,'Cue.')).toBeNull();expect(packPracticeCalendar('retired-card',pack,'Cue.')).toBeNull();expect(packPracticeCalendar('split-step-rhythm',null,'Cue.')).toBeNull()
 })
 it('uses the active assignment’s proof target and keeps its title without changing source records',()=>{
  const before=JSON.stringify(assignment),seed=assignmentPracticeCalendar('split-step-rhythm',assignment,'Old feedback.')
  expect(seed).toEqual({cardId:'split-step-rhythm',title:assignment.title,target:assignment.expectedEvidence,sourceLabel:'Coach’s proof target',sourceText:assignment.expectedEvidence})
  expect(JSON.stringify(assignment)).toBe(before)
 })
 it('uses the recorded assignment’s own feedback cue, falling back to its original proof when no cue exists',()=>{
  const recorded={...assignment,recorded:true},cue='Recover toward the center after the return.'
  expect(assignmentPracticeCalendar('split-step-rhythm',recorded,cue)).toMatchObject({target:cue,sourceLabel:'Coach’s practice cue',sourceText:cue})
  expect(assignmentPracticeCalendar('split-step-rhythm',recorded,' ')).toMatchObject({target:assignment.expectedEvidence,sourceLabel:'Coach’s proof target'})
 })
 it('preserves long or multiline coach text intact and leaves the editable target empty instead of truncating or substituting',()=>{
  for(const sourceText of ['x'.repeat(matchTargetLimit+1),'First line\nSecond line','A target\twith a tab']){
   expect(assignmentPracticeCalendar('serve-target-call',{...assignment,expectedEvidence:sourceText},'')).toMatchObject({target:'',sourceText})
  }
  expect(assignmentPracticeCalendar('serve-target-call',{...assignment,expectedEvidence:'x'.repeat(matchTargetLimit)},'')?.target).toHaveLength(matchTargetLimit)
 })
 it('offers the available focus or instructions when proof is missing and never invents an empty target',()=>{
  expect(assignmentPracticeCalendar('serve-target-call',{...assignment,expectedEvidence:''},'')).toMatchObject({target:assignment.focus,sourceLabel:'Coach focus'})
  expect(assignmentPracticeCalendar('serve-target-call',{...assignment,expectedEvidence:'',focus:''},'')).toMatchObject({target:assignment.detail,sourceLabel:'Coach’s instructions'})
  expect(assignmentPracticeCalendar('serve-target-call',{...assignment,expectedEvidence:'',focus:'',detail:''},'')).toMatchObject({target:'',sourceText:'',sourceLabel:'Your practice target'})
 })
 it('only offers known calendar drills and validates every supported seed through the existing calendar contract',()=>{
  const ids=new Set([...scorecardFocusOptions.map(row=>row.cardId),...tiqSkills.map(row=>row.drill.id)])
  for(const id of ids){const seed=assignmentPracticeCalendar(id,assignment,'')!;expect(readScorecardPractice({cardId:seed.cardId,target:seed.target})).toEqual({cardId:id,target:assignment.expectedEvidence})}
  expect(assignmentPracticeCalendar('unknown-card',assignment,'')).toBeNull()
  expect(assignmentPracticeCalendar('double-fault-reset',assignment,'')).toBeNull()
  expect(assignmentPracticeCalendar('serve-target-call',null,'')).toBeNull()
 })
})

describe('confirmed coach practice context',()=>{
 const saved:PlayerCalendarItem={id:'practice-1',title:'Return practice',date:'2026-12-16',time:'19:00',location:'',kind:'practice',recurrenceRule:'',availabilityStatus:'',createdAt:'2026-11-29T20:00:00Z',updatedAt:'2026-11-29T20:00:00Z',practiceFocus:{cardId:'split-step-rhythm',target:'Recover after six returns.'}}
 it('shows a separate next practice without changing the completed session or labeling the same or another drill as next',()=>{
  const receipt=assignmentPracticeReceipt(saved,'split-step-rhythm')!,next={...receipt,id:'practice-2',title:'Next <practice>',date:'2026-12-18'},session={drillTitle:'Split-Step Rhythm',rating:4,elapsedSeconds:90},before=JSON.stringify({receipt,next,session})
  const markup=assignmentPracticeCompletionHtml(receipt,true,session,next)
  expect(markup).toContain('View saved session');expect(markup).toContain('data-next-coach-practice-open');expect(markup).toContain('Open next practice');expect(markup).toContain('Next &lt;practice&gt;');expect(markup).toContain('Self-rated proof 4 / 5');expect(markup).toContain('Recover after six returns.');expect(markup).not.toContain('<practice>');expect(JSON.stringify({receipt,next,session})).toBe(before)
  for(const other of [receipt,{...next,practiceFocus:{...next.practiceFocus,cardId:'serve-target-call' as const}}])expect(assignmentPracticeCompletionHtml(receipt,true,session,other)).not.toContain('data-next-coach-practice-open')
 })
 it('shows the exact saved session proof and scheduled target without exposing private notes or claiming completion',()=>{
  const receipt=assignmentPracticeReceipt({...saved,practiceFocus:{...saved.practiceFocus!,target:'Recover <balanced>.'}},'split-step-rhythm')!,session={drillTitle:'Split <step>',rating:4,elapsedSeconds:90,note:'PRIVATE_NOTES',playerUserId:'PRIVATE_OWNER'},before=JSON.stringify({receipt,session})
  const markup=assignmentPracticeCompletionHtml(receipt,false,session)
  expect(markup).toContain('Session saved privately');expect(markup).toContain('Split &lt;step&gt;');expect(markup).toContain('Self-rated proof 4 / 5 · 1m 30s timed');expect(markup).toContain('Scheduled target<br>Recover &lt;balanced&gt;.');expect(markup).toContain('before marking the scheduled practice complete.');expect(markup).not.toMatch(/PRIVATE_NOTES|PRIVATE_OWNER|<step>|<balanced>|Practice marked completed\./)
  const completed=assignmentPracticeCompletionHtml(receipt,true,session);expect(completed).toContain('<strong>Practice completed</strong>');expect(completed).toContain('View saved session');expect(completed).toContain('Self-rated proof 4 / 5');expect(JSON.stringify({receipt,session})).toBe(before)
 })
 it('never invents session proof when no summary is available and keeps a full long target',()=>{
  const target='x'.repeat(160),receipt=assignmentPracticeReceipt({...saved,practiceFocus:{...saved.practiceFocus!,target}},'split-step-rhythm')!,markup=assignmentPracticeCompletionHtml(receipt)
  expect(markup).toContain(target);expect(markup).not.toMatch(/data-saved-practice-session|Self-rated proof|timed/);expect(markup).toContain('Review completion')
 })
 it('retains a saved-session shortcut through a title change and drops it for a different schedule or target',()=>{
  const receipt=assignmentPracticeReceipt(saved,'split-step-rhythm')!
  expect(sameAssignmentPractice(receipt,{...receipt,title:'Renamed practice'})).toBe(true)
  for(const changed of [{...receipt,id:'practice-2'},{...receipt,date:'2026-12-17'},{...receipt,time:'20:00'},{...receipt,location:'Court 5'},{...receipt,practiceFocus:{...receipt.practiceFocus,target:'A different target.'}},{...receipt,practiceFocus:{...receipt.practiceFocus,cardId:'serve-target-call' as const}}])expect(sameAssignmentPractice(receipt,changed)).toBe(false)
 })
 it('offers explicit completion review only for a saved session and keeps the on-court reminder read-only',()=>{
  const receipt=assignmentPracticeReceipt(saved,'split-step-rhythm')!
  expect(assignmentPracticeReceiptHtml(receipt)).not.toContain('data-assignment-practice-completion')
  const review=assignmentPracticeReceiptHtml(receipt,{reviewCompletion:true})
  expect(review).toContain('Review completion');expect(review).toContain('Your session is saved privately.');expect(review).not.toContain('Practice marked completed.')
  expect(assignmentPracticeReceiptHtml(receipt,{reviewCompletion:true,completed:true})).toContain('View saved session')
  expect(assignmentPracticeReceiptHtml(receipt,{onCourt:true,reviewCompletion:true})).not.toContain('data-assignment-practice-completion')
  expect(assignmentPracticeCompletionHtml({...receipt,title:'<script>bad()</script>'})).toContain('&lt;script&gt;bad()&lt;/script&gt;')
  expect(assignmentPracticeCompletionHtml(receipt)).not.toContain('Practice marked completed.')
  expect(assignmentPracticeCompletionHtml(receipt,true)).toContain('View saved session')
 })
 it('keeps a detached snapshot only for the same nonrecurring practice drill',()=>{
  const item=structuredClone(saved),receipt=assignmentPracticeReceipt(item,'split-step-rhythm')!
  item.practiceFocus!.target='A changed target.';item.date='2026-12-20'
  expect(receipt.practiceFocus.target).toBe(saved.practiceFocus!.target);expect(receipt.date).toBe(saved.date)
  expect(receipt).not.toHaveProperty('updatedAt');expect(receipt).not.toHaveProperty('practiceCompletion')
  for(const item of [{...saved,kind:'match' as const},{...saved,recurrenceRule:'FREQ=WEEKLY' as const},{...saved,practiceFocus:undefined}])expect(assignmentPracticeReceipt(item,'split-step-rhythm')).toBeNull()
  expect(assignmentPracticeReceipt(saved,'serve-target-call')).toBeNull()
 })
 it('escapes the saved title, target and location without interpreting them as markup',()=>{
  const receipt=assignmentPracticeReceipt({...saved,title:'<img src=x>',location:'<script>bad()</script>',practiceFocus:{cardId:'split-step-rhythm',target:'<svg onload=bad()>'}},'split-step-rhythm')!
  const text=assignmentPracticeReceiptHtml(receipt)
  expect(text).toContain('&lt;img src=x&gt;');expect(text).toContain('&lt;svg onload=bad()&gt;');expect(text).not.toContain('<script>');expect(text).not.toContain('data-assignment-practice-directions')
 })
 it('offers directions only for listed courts and only when requested, with clear unscheduled-location and all-day labels',()=>{
  const receipt=assignmentPracticeReceipt({...saved,time:''},'split-step-rhythm')!
  expect(assignmentPracticeReceiptHtml(receipt)).toContain('All day');expect(assignmentPracticeReceiptHtml(receipt)).toContain('Location not set')
  receipt.location=practiceCourtLocation(stLouisHittingClubs.find(club=>club.id==='vetta-west')!,'Court 4')
  expect(assignmentPracticeReceiptHtml(receipt,{directions:true})).toContain('data-assignment-practice-directions')
  expect(assignmentPracticeReceiptHtml(receipt)).not.toContain('data-assignment-practice-directions')
  expect(assignmentPracticeReceiptHtml(receipt,{onCourt:true})).toContain('Your scheduled target')
  expect(assignmentPracticeReceiptHtml(undefined)).toBe('')
 })
})
