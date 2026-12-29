import {expect,it} from 'vitest'
import {practicePlan,weekAssignments} from '../../mobile/src/weekly-practice-plan'

const start='2026-12-28'
const serve={id:'serve-target-call',target:'Call wide'}
const other={id:'return-depth-lane',target:'Return deep'}
const scheduled={date:'2026-12-30',time:'11:00',kind:'practice',source:'personal' as const,title:'Serve',practiceFocus:{cardId:'serve-target-call' as const,target:'Call wide'}}
it('spaces a private plan across the year boundary without using busy or completed dates',()=>{
 const plan=practicePlan(start,start,'08:00',4,[start],[scheduled,{...scheduled,date:'2027-01-02',source:'competition'}],[serve,serve,other])
 expect(plan.booked).toEqual([scheduled])
 expect(plan.suggestions).toEqual([{date:'2026-12-29',drill:other},{date:'2027-01-03',drill:serve}])
 expect(plan.shortfall).toBe(0)
})
it('ignores passed bookings, never moves beyond Sunday and leaves the input unchanged',()=>{
 const drills=[serve,other]
 const plan=practicePlan(start,scheduled.date,'12:00',7,[],[scheduled],drills)
 expect(plan.booked).toEqual([])
 expect(plan.shortfall).toBe(3)
 expect(plan.suggestions.at(-1)?.date).toBe('2027-01-03')
 expect(drills).toEqual([serve,other])
})
it('keeps planned practices when the goal is reduced and counts two drills saved on the same day',()=>{
 const plan=practicePlan(start,start,'08:00',2,[start,start],[scheduled],[serve])
 expect(plan.booked).toEqual([scheduled])
 expect(plan.suggestions).toEqual([])
 expect(plan.shortfall).toBe(0)
})
const assignment={id:'a',title:'Serve',studentLinkId:'coach',focus:'Placement',dueDate:'2026-12-30',status:'assigned' as const,
 assignment:{cardId:serve.id,expectedEvidence:serve.target},updatedAt:'2026-12-27T12:00:00Z'}
const link={id:'coach',identitySlug:'player',status:'active'}
const now=new Date(2026,11,28,12)
it('keeps match days clear without counting a match as a training session',()=>{
 const plan=practicePlan(start,start,'08:00',2,[],[],[serve,other],[],[start,start])
 expect(plan.suggestions.map(slot=>slot.date)).toEqual(['2026-12-29','2027-01-03'])
 expect(plan.shortfall).toBe(0)
})
it('keeps a completed coach drill available for check-in without claiming another open date',()=>{
 const work=weekAssignments({links:[link],assignments:[assignment]},now,'2027-01-03')
 work[0].stats={drillTitle:'Serve',rating:4,elapsedSeconds:300,completedAt:now.toISOString()}
 const plan=practicePlan(start,start,'12:00',2,[start],[],[serve,other],work)
 expect(plan.coach[0].date).toBeUndefined()
 expect(plan.coach[0].stats).toEqual(work[0].stats)
 expect(plan.suggestions).toEqual([{date:'2026-12-29',drill:other}])
})
it('includes only actionable work from active coaches through Sunday',()=>{
 const work=weekAssignments({links:[link,{...link,id:'paused',status:'paused'}],assignments:[assignment,
  {...assignment,id:'paused',studentLinkId:'paused'},{...assignment,id:'done',status:'completed'},
  {...assignment,id:'later',dueDate:'2027-01-04'},{...assignment,id:'late',dueDate:'2026-12-26'}]},now,'2027-01-03')
 expect(work.map(a=>a.id)).toEqual(['late','a'])
 const plan=practicePlan(start,start,'08:00',3,[start],[],[serve,other],work)
 expect(plan.coach.map(a=>a.date)).toEqual([undefined,'2026-12-29'])
 expect(plan.suggestions).toEqual([{date:'2026-12-30',drill:other}])
})
it('matches a practice by drill and target once without changing its completion state',()=>{
 const work=weekAssignments({links:[link],assignments:[assignment,{...assignment,id:'second'}]},now,'2027-01-03')
 const plan=practicePlan(start,start,'08:00',1,[],[scheduled],[serve,other],work)
 expect(plan.coach.filter(a=>a.booking)).toHaveLength(1)
 expect(plan.booked).toHaveLength(0)
 expect(plan.suggestions).toHaveLength(0)
 expect(practicePlan(start,start,'08:00',1,[],[{...scheduled,practiceFocus:{...scheduled.practiceFocus,target:'T'}}],[serve],work).booked).toHaveLength(1)
})
