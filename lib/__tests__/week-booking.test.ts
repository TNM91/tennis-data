import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {calendarRequest,type CalendarOccurrence} from '../../mobile/src/calendar-data'
import {loadCalendarSources} from '../../mobile/src/calendar-practices-data'
import {loadTrainingCoachWork} from '../../mobile/src/training-inbox-data'
import {bookWeek,weekDraft,pickPracticeTime,validPracticeTime,type WeekEntry} from '../../mobile/src/week-booking'

vi.mock('../../mobile/src/calendar-data',async original=>({
 ...await original<typeof import('../../mobile/src/calendar-data')>(),calendarRequest:vi.fn()
}))
vi.mock('../../mobile/src/calendar-practices-data',()=>({loadCalendarSources:vi.fn()}))
vi.mock('../../mobile/src/training-inbox-data',async original=>({
 ...await original<typeof import('../../mobile/src/training-inbox-data')>(),loadTrainingCoachWork:vi.fn()
}))

const start='2026-12-28',now=new Date(2026,11,28,13,0),updatedAt=now.toISOString()
const request=vi.mocked(calendarRequest)
const dates=vi.mocked(loadCalendarSources)
const week={owner:'player',range:{from:start,to:'2027-01-04'},personal:[],competitions:[],coach:[],practices:[],warnings:[]}
const slot=(date='2026-12-29'):WeekEntry=>({
 date,id:'player-calendar-'+crypto.randomUUID(),title:'Serve Target Call',target:'Call wide',minutes:10,
 cardId:'serve-target-call',chosen:true,time:'17:00',saved:false
})
function options(entries:WeekEntry[]){
 return {client:{} as SupabaseClient,owner:'player',current:()=>true,start,times:{},entries,progress:vi.fn()}
}
beforeEach(()=>{
 vi.useFakeTimers()
 vi.setSystemTime(now)
 vi.resetAllMocks()
 request.mockResolvedValue({practiceFocusVersion:2})
 dates.mockResolvedValue(week)
})
afterEach(()=>vi.useRealTimers())
it('chooses available times before routines, skips past times and avoids late-night defaults',()=>{
 const events=[{date:start,availabilityStatus:'available',time:'19:00:00'},{date:start,availabilityStatus:'available',time:'11:00'}] as CalendarOccurrence[]
 expect(pickPracticeTime(start,events,'14:00',now)).toBe('19:00')
 expect(pickPracticeTime(start,[],'14:00',now)).toBe('14:00')
 expect(pickPracticeTime('2027-01-02',[],'',now)).toBe('09:00')
 expect(pickPracticeTime(start,[],'',new Date(2026,11,28,22,0))).toBe('')
 expect(validPracticeTime(start,'13:00',now)).toBe(false)
 expect(validPracticeTime(start,'25:00',now)).toBe(false)
})
it('leaves private metadata out of the calendar and stops on an incomplete snapshot',async()=>{
 const one={...slot(),coach:{id:'private',updatedAt}}
 expect(Object.keys(weekDraft(one)).sort()).toEqual(['availabilityStatus','date','id','kind','location','practiceFocus','recurrenceRule','time','title','venueDirectoryId','venuePreferenceId'])
 dates.mockResolvedValue({...week,warnings:['Team schedule unavailable']})
 expect((await bookWeek(options([one])))?.message).toContain('Some dates')
 expect(request).toHaveBeenCalledTimes(1)
 expect(loadTrainingCoachWork).not.toHaveBeenCalled()
})
it('rechecks the exact assignment revision before creating any individual entries',async()=>{
 const one=slot(),two={...slot('2026-12-30'),coach:{id:'a',updatedAt}}
 vi.mocked(loadTrainingCoachWork).mockResolvedValue({
  links:[{id:'coach',identitySlug:'player',status:'active'}],
  assignments:[{id:'a',title:two.title,studentLinkId:'coach',focus:'Placement',dueDate:'2026-12-30',status:'assigned',
   assignment:{cardId:two.cardId,expectedEvidence:two.target},updatedAt:'2026-12-28T13:00:31Z'}]
 })
 const problem=await bookWeek(options([one,two]))
 expect(problem?.entry).toBe(two)
 expect(problem?.message).toContain('assignment changed')
 expect(request).toHaveBeenCalledTimes(1)
})
it('reconciles an uncertain write on retry using the same ID and never reposts it',async()=>{
 const one=slot(),two=slot('2026-12-30')
 const opts=options([one,two])
 request.mockResolvedValueOnce({practiceFocusVersion:2}).mockRejectedValueOnce(Error('timeout')).mockRejectedValueOnce(Error('offline'))
 expect((await bookWeek(opts))?.entry).toBe(one)
 expect(request).toHaveBeenCalledTimes(3)
 dates.mockResolvedValue({...week,personal:[{...weekDraft(one),createdAt:updatedAt,updatedAt}]})
 request.mockResolvedValueOnce({practiceFocusVersion:2}).mockResolvedValueOnce({item:{...weekDraft(two),createdAt:updatedAt,updatedAt}})
 expect(await bookWeek(opts)).toBeUndefined()
 expect(one.saved&&two.saved).toBe(true)
 expect(request.mock.calls.flatMap(call=>call[4]?[call[4]]:[])).toEqual([one,two].map(e=>({action:'create',item:weekDraft(e),expectedUpdatedAt:''})))
})
it('stops when the owner changes, including between two private creates',async()=>{
 const first=slot(),second=slot('2026-12-30')
 let active=true
 const opts={...options([first,second]),current:()=>active,progress:()=>{active=false}}
 request.mockResolvedValueOnce({practiceFocusVersion:2}).mockResolvedValueOnce({item:{...weekDraft(first),createdAt:updatedAt,updatedAt}})
 await bookWeek(opts)
 expect(request).toHaveBeenCalledTimes(2)
 expect(first.saved).toBe(true)
 expect(second.saved).toBe(false)
})
