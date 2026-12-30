import {describe,expect,it} from 'vitest'
import {calendarIntent,type NativeCalendar} from '../native-calendar-contract'
import type {PlayerCalendarItem} from '../player-calendar-items'
import {calendarOccurrences} from '../../mobile/src/calendar-data'
import {canSkipStart,weeklyTimeRows} from '../../mobile/src/calendar-availability'
import {isWeeklySkip,weeklySkip} from '../../mobile/src/calendar-skips'
import {hitCalendarSlots,hitCalendarWarning,preferredHitTimes} from '../../mobile/src/chat-hit-calendar'

const stamp='2026-12-10T15:00:00.000Z'
const regular:PlayerCalendarItem={
 id:'player-calendar-'+crypto.randomUUID(),title:'Available to play',date:'2026-12-12',time:'09:00',kind:'availability',
 availabilityStatus:'available',recurrenceRule:'FREQ=WEEKLY',createdAt:stamp,updatedAt:stamp,location:'',
}
const skip={...weeklySkip('2026-12-19','09:00'),createdAt:stamp,updatedAt:stamp}
const dates=['2026-12-12','2026-12-19','2026-12-26','2027-01-02']
const calendar:NativeCalendar={
 owner:'me',range:{from:dates[0],to:dates[3]},personal:[regular,skip],competitions:[],coach:[],warnings:[],
}

describe('Skip this week',()=>{
 it('round-trips the private exception through the existing native calendar contract',()=>{
  const item=weeklySkip('2026-12-19','09:00:00')
  expect(calendarIntent({action:'create',item})).toEqual({action:'create',item,expectedUpdatedAt:''})
  expect(isWeeklySkip({...item,createdAt:stamp,updatedAt:stamp})).toBe(true)
  expect(isWeeklySkip({...skip,id:regular.id})).toBe(false)
  expect(isWeeklySkip({...skip,title:'Client work'})).toBe(false)
  expect(isWeeklySkip({...skip,location:'School'})).toBe(false)
  expect(isWeeklySkip({...skip,recurrenceRule:'FREQ=WEEKLY'})).toBe(false)
  expect(isWeeklySkip({...skip,availabilityStatus:'available'})).toBe(false)
 })
 it('removes the skipped start only and protects it from default chat suggestions',()=>{
  const other={...regular,id:'other',time:'18:00'}
  const events=calendarOccurrences({...calendar,personal:[regular,other,skip]})
  expect(events.filter(e=>e.id===regular.id).map(e=>e.date)).toEqual([dates[0],dates[2],dates[3]])
  expect(events.filter(e=>e.id===other.id).map(e=>e.date)).toEqual(dates)
  const starts=preferredHitTimes(events).map(p=>p.start.getTime())
  const skipped=new Date(2026,11,19,9).getTime()
  expect(starts).not.toContain(skipped)
  expect(starts).toContain(new Date(2026,11,19,18).getTime())
  expect(hitCalendarWarning(hitCalendarSlots(events),skipped)?.label).toBe('Marked unavailable')
  expect(hitCalendarWarning(hitCalendarSlots(events),skipped+60000)).toBeUndefined()
  expect(calendarOccurrences({...calendar,personal:[regular]}).map(e=>e.date)).toEqual(dates)
 })
 it('only offers a skip on an actual future occurrence and never advances a stale action',()=>{
  const before=new Date(2026,11,19,8,59)
  expect(canSkipStart(regular,dates[1],before)).toBe(true)
  expect(canSkipStart(regular,dates[1],new Date(2026,11,19,9))).toBe(false)
  expect(canSkipStart(regular,'2026-12-20',before)).toBe(false)
  expect(canSkipStart(regular,dates[3],before)).toBe(true)
  expect(canSkipStart({...regular,date:dates[2]},dates[1],before)).toBe(false)
  expect(canSkipStart({...regular,kind:'practice'},dates[1],before)).toBe(false)
  expect(canSkipStart({...regular,recurrenceRule:''},dates[1],before)).toBe(false)
 })
 it('preserves an all-day block and never offers Undo on an unrelated unavailability note',()=>{
  const personal=[regular,{...skip,id:'manual'},{...skip,id:'travel',date:dates[2],time:''}]
  const rows=weeklyTimeRows(personal,calendarOccurrences({...calendar,personal}),dates,new Date(2026,11,17))
  expect(rows).toContain('Dec 19 · Unavailable')
  expect(rows).toContain('Dec 26 · Unavailable')
  expect(rows).not.toContain('Undo skip')
  expect(rows).not.toContain('Dec 12')
  expect(rows).toContain('Jan 2')
 })
})
