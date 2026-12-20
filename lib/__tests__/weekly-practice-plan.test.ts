import {expect,it} from 'vitest'
import {practicePlan} from '../../mobile/src/weekly-practice-plan'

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
