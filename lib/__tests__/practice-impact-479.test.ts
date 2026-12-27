import {expect,it} from 'vitest'
import {pastPractices,practiceImpact,practiceMetric,type PracticeMetric} from '../../mobile/src/practice-impact'
import {teamPracticeFocus} from '../../mobile/src/season-performance'
import type {NativePractice} from '../native-captain-practices'
import type {TeamResultEntry} from '../team-results-contract'

const day=(n:number)=>'2026-10-'+String(n).padStart(2,'0')
const match=(n:number,...scores:string[]):TeamResultEntry=>({
 fixtureId:String(n),
 match:{opponent:'Baseline',date:day(n),time:'18:00',facility:'North',timeZone:'America/Chicago'},
 score:{revision:String(n),won:1,lost:0,courtScores:scores},
})
const w='6-4 6-3',l='2-6 1-6'

it('matches unedited plans and lets custom practice text start from all courts',()=>{
 for(const key of ['decider','pairs','pressure']){
  const plan=teamPracticeFocus(key)!
  expect(practiceMetric('Practice focus: '+plan.replace('\n',' ')+'\nPlease mark In, Out, or Maybe.')).toBe(key)
  expect(practiceMetric(plan+' with changes')).toBe('all')
 }
 expect(practiceMetric('No match tiebreaks tonight')).toBe('all')
 expect(practiceMetric('')).toBe('all')
})

it('lists only earlier non-cancelled practices, newest first, without changing the original order',()=>{
 const practices=[
  {date:day(9),time:'15:00',status:'completed'},{date:day(9),time:'18:00',status:'confirmed'},
  {date:day(10),time:'12:00',status:'completed'},{date:day(8),time:'15:00',status:'cancelled'},
  {date:day(11),time:'11:00',status:'confirmed'},{date:'',time:'09:00',status:'confirmed'},
 ] as NativePractice[]
 expect(pastPractices(practices,day(10))).toEqual([practices[1],practices[0]])
})

it('uses the nearest five posted matches each way and leaves practice day and future scores out',()=>{
 const matches=[match(4,l),match(9,w),match(5,w),match(8,w),match(7,w),match(6,w),
  match(10,w,w,w),match(11,l),match(12,l),match(13,l),match(14,l),match(15,l),match(16,w)]
 const {before,after}=practiceImpact(matches,day(10),day(20),'all')
 expect(before).toEqual({won:5,played:5,percent:100})
 expect(after).toEqual({won:0,played:5,percent:0})
 expect(practiceImpact(matches,day(10),day(11),'all').after.played).toBe(1)
 expect(matches[0].match.date).toBe(day(4))
})

it('distinguishes missing results from a loss and never invents wins from totals or defaults',()=>{
 const matches=[match(8,'W-DEFAULT','L-DEFAULT','5-4',''),match(9),{...match(7,w),score:null},
  match(11,'6-4 2-6 10-8','5-7 1-6','4-6 6-4 3-6',w)]
 const read=(metric:Parameters<typeof practiceImpact>[3])=>practiceImpact(matches,day(10),day(12),metric)
 expect(read('all').before).toEqual({won:0,played:0,percent:null})
 expect(read('all').after).toEqual({won:2,played:4,percent:50})
 expect(read('pressure').after).toEqual({won:1,played:2,percent:50})
 expect(read('decider').after).toEqual({won:1,played:2,percent:50})
})

it('requires two distinct linked teammates for doubles',()=>{
 const entry=match(11,w,w,w,l)
 const a={id:'a',name:'One'},b={id:'b',name:'Two'}
 entry.score!.courtPlayers=[[a],[a,a],[a,{name:'Visitor'}],[a,b]]
 expect(practiceImpact([entry],day(10),day(12),'pairs').after).toEqual({won:0,played:1,percent:0})
})

const breakerLoss='4-6 6-3 7-10',breakerWin='6-4 3-6 10-8'
const next=(matches:TeamResultEntry[],metric:PracticeMetric='all',key='decider',more=false)=>
 practiceImpact(matches,day(10),day(18),metric,{notes:teamPracticeFocus(key)??key,more}).suggestion

it('requires repeated losses in separate matches and ignores defaults, future and same-day scores',()=>{
 const rows=[match(8,breakerLoss),match(10,breakerLoss),match(11,breakerLoss,breakerLoss),
  match(12,'L-DEFAULT','3-2'),match(19,breakerLoss)]
 expect(next(rows)).toBeUndefined()
 expect(next([...rows,match(11,breakerLoss)])).toBeUndefined()
 const pattern=[...rows,match(13,breakerWin,breakerLoss)]
 const suggestion=next(pattern)
 expect(suggestion?.key).toBe('finish')
 expect(suggestion?.reason).toContain('lost 3 of 4 deciders')
 expect(suggestion?.reason).toContain('2 matches')
 expect(next(pattern,'pairs')).toBeUndefined()
 expect(next(pattern,'decider','finish')?.key).toBe('decider')
 expect(next(pattern,'decider','Edited focus')?.key).toBe('decider')
 expect(next(pattern,'decider','decider',true)).toBeUndefined()
 expect(next([...pattern,match(14,w),match(15,w),match(16,w)])).toBeUndefined()
})

it('changes a drill only when the exact plan was practiced and recognizes each follow-up',()=>{
 const close=[match(11,'5-7 4-6'),match(12,'6-7 4-6')]
 expect(next(close,'pressure','pressure')?.key).toBe('returns')
 expect(next(close,'pressure','30–30 pressure games with custom instructions')?.key).toBe('pressure')
 const doubles=[match(11,l),match(12,l)]
 for(const row of doubles)row.score!.courtPlayers=[[{id:'one',name:'One'},{id:'two',name:'Two'}]]
 expect(next(doubles,'pairs','pairs')?.key).toBe('net')
 for(const [key,goal] of [['returns','pressure'],['finish','decider'],['net','pairs']]){
  const preset=teamPracticeFocus(key)!
  expect(practiceMetric(preset)).toBe(goal)
  expect(practiceMetric(preset+' edited')).toBe('all')
  expect(preset).not.toMatch(/lost|marked present|matches since/i)
 }
})

it('offers progression only for a practiced goal with enough evidence before and after',()=>{
 const earlier=[match(8,breakerLoss),match(9,breakerWin,breakerLoss)]
 const later=[match(11,breakerWin),match(12,breakerWin,breakerLoss)]
 const comparison=[...earlier,...later]
 expect(next(comparison)).toMatchObject({key:'finish',label:'Keep building'})
 expect(next(comparison)?.reason).toContain('2 of 3 deciders after practice, up from 1 of 3')
 expect(next(comparison,'pressure')).toBeUndefined()
 expect(next(comparison,'all','private notes')).toBeUndefined()
 expect(next([...earlier,match(11,breakerWin,breakerWin,breakerWin)])).toBeUndefined()
 expect(next([...earlier,match(11,breakerWin),match(12,breakerWin)])).toBeUndefined()
 expect(next([match(8,breakerLoss,breakerLoss,breakerWin),...later])).toBeUndefined()
 expect(next([match(8,breakerWin,breakerLoss),match(9,breakerWin),...later])).toBeUndefined()
})
