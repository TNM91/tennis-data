import {describe,it,expect} from 'vitest'
import {scheduledPracticeContext,scheduledPracticeContextHtml} from '../../mobile/src/scheduled-practice-context'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'
import {stLouisHittingClubs} from '../hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'

const focus={cardId:'serve-target-call' as const,target:'Call the wide target.'}
const event:CalendarOccurrence={key:'personal:one:2026-12-03',id:'one',source:'personal',title:'Serve practice',date:'2026-12-03',time:'18:30',location:'Vetta West',detail:'',kind:'practice',recurring:false,readiness:'Personal calendar',practiceFocus:focus}
describe('scheduled drill context',()=>{
 it('copies only schedule details for the exact private, non-repeating drill',()=>{
  expect(scheduledPracticeContext(event,focus)).toEqual({eventId:'one',date:'2026-12-03',time:'18:30',location:'Vetta West'})
  for(const changed of [{source:'team' as const},{kind:'match'},{recurring:true},{practiceFocus:undefined},{practiceFocus:{...focus,target:'Different target.'}},{practiceFocus:{...focus,cardId:'return-depth-lane' as const}}])expect(scheduledPracticeContext({...event,...changed},focus)).toBeUndefined()
  expect(scheduledPracticeContext(undefined,focus)).toBeUndefined()
 })
 it('preserves the saved calendar day, time and literal location',()=>{
  const context=scheduledPracticeContext({...event,location:'<img src=x onerror=alert(1)> & Court 2'},focus)!
  const markup=scheduledPracticeContextHtml(context,false,false)
  expect(markup).toContain('Dec 3');expect(markup).toContain('6:30 PM')
  expect(markup).toContain('&lt;img');expect(markup).toContain('&amp; Court 2');expect(markup).not.toContain('<img')
  expect(markup).toContain('Edit practice date')
  expect(markup).not.toContain('data-scheduled-practice-directions')
 })
 it('offers directions only for an exact listed club, before or after a private save',()=>{
  const context={...scheduledPracticeContext(event,focus)!,location:practiceCourtLocation(stLouisHittingClubs[0],'Court 2')}
  for(const fromCalendar of [false,true])for(const saved of [false,true]){
   const markup=scheduledPracticeContextHtml(context,fromCalendar,saved)
   expect(markup).toContain('data-scheduled-practice-directions aria-haspopup="dialog"')
   expect(markup).toContain(fromCalendar?'Back to Calendar':'Edit practice date')
  }
  for(const location of ['',stLouisHittingClubs[0].name,context.location+'\nDifferent place'])expect(scheduledPracticeContextHtml({...context,location},true,false)).not.toContain('data-scheduled-practice-directions')
 })
 it('keeps all-day and missing-location entries honest after a private session save',()=>{
  const markup=scheduledPracticeContextHtml({...scheduledPracticeContext(event,focus)!,time:'',location:''},true,true)
  expect(markup).toContain('All day');expect(markup).toContain('Location not set')
  expect(markup).toContain('Back to Calendar')
  expect(markup).toContain('Your TiQ and calendar entry are unchanged.')
  expect(markup).not.toContain('Edit practice date')
 })
})
