import {describe,expect,it} from 'vitest'
import {assignmentPracticeCalendar} from '../../mobile/src/assignment-practice-calendar'
import {readScorecardPractice,scorecardFocusOptions,matchTargetLimit} from '../level-up/scorecard-practice'
import {tiqSkills} from '../tiq-assessment-skills'
const assignment={title:'Return depth under pressure',focus:'Recover before the next shot.',dueDate:'2026-11-28',recorded:false,detail:'Five returns, then recover.',volume:'10 reps',tracker:['Call the target.'],prompt:'Name your first move.',expectedEvidence:'Count returns beyond the service line.'}
describe('coach assignment calendar seed',()=>{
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
