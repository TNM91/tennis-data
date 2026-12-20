import {describe,it,expect} from 'vitest'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'
import {calendarCountdown,scheduleSummary,withCalendarAlerts} from '../../mobile/src/calendar-planner'

function match(key:string,time:string,extra:Partial<CalendarOccurrence>={}):CalendarOccurrence{
 return {key,id:key,source:'team',date:'2026-12-18',kind:'match',time,title:key,location:'',detail:'',readiness:'Scheduled',recurring:false,timeZone:'America/Chicago',...extra}
}
describe('Tennis schedule',()=>{
 it('uses venue time zones and only warns for tight changes of club',()=>{
  const first=match('a','17:00',{endTime:'18:00',location:'West Club - Court 2'})
  const second=match('b','19:00',{location:'East Club',timeZone:'America/New_York'})
  const check=(extra:Partial<CalendarOccurrence>)=>scheduleSummary([{...second,...extra},first]).warnings
  expect(check({}).get('a')?.label).toBe('No travel gap')
  expect(check({time:'19:10'}).get('b')?.label).toBe('10 min between events')
  expect(check({time:'19:30'}).size).toBe(0)
  for(const location of ['','Court 6','TBD','WEST club, court 3'])expect(check({location}).size).toBe(0)
  for(const readiness of ['Out','Proposed','Completed','No reply yet'])expect(check({readiness,time:'18:40'}).size).toBe(0)
 })
 it('describes unknown durations honestly and prioritizes overlaps',()=>{
  const a=match('a','17:00',{location:'West'})
  const b=match('b','17:20',{location:'East'})
  expect(scheduleSummary([a,b]).warnings.get('a')).toMatchObject({label:'Starts 20 min apart',other:b})
  const c=match('c','17:20')
  const {warnings}=scheduleSummary([a,b,c])
  expect(warnings.get('b')).toMatchObject({kind:'overlap',label:'Same start time',other:c})
  expect(warnings.get('c')?.other).toBe(b)
 })
 it('counts down to the venue start, skipping proposals, waitlists and unknown times',()=>{
  const now=new Date('2026-12-18T22:35:00Z')
  expect(calendarCountdown(match('a','17:00'),now)).toBe('In 25m')
  expect(calendarCountdown(match('a','17:00',{timeZone:'America/New_York'}),now)).toBe('')
  for(const readiness of ['Out','Waitlist','Proposed'])expect(calendarCountdown(match('b','17:00',{readiness}),now)).toBe('')
  expect(calendarCountdown(match('c',''),now)).toBe('')
 })
 it('compares real start instants, respects the end boundary and ignores declined dates',()=>{
  const {conflicts,play}=scheduleSummary([
   match('a','17:00',{endTime:'18:00'}),match('b','18:15',{timeZone:'America/New_York'}),
   match('c','18:00'),match('d','18:00',{readiness:'Can’t play'}),
   match('e','17:05',{kind:'availability'}),match('f','17:15',{teamStatus:'cancelled'}),
  ])
  expect(play).toBe(3)
  expect([...conflicts]).toEqual(['a','b'])
 })
 it('flags simultaneous starts without inventing a duration',()=>{
  const {conflicts}=scheduleSummary([match('a','17:00'),match('b','17:00'),match('c','17:01')])
  expect([...conflicts]).toEqual(['a','b'])
 })
 it('only adds alarms to timed events and leaves the default file alone',()=>{
  const file=['BEGIN:VCALENDAR','BEGIN:VEVENT','DTSTART;VALUE=DATE:20261218','END:VEVENT',
   'BEGIN:VEVENT','DTSTART;TZID=America/Chicago:20261219T183000','END:VEVENT','END:VCALENDAR',''].join('\r\n')
  expect(withCalendarAlerts(file,'')).toBe(file)
  expect(withCalendarAlerts(file,'99')).toBe(file)
  const result=withCalendarAlerts(file,'15')
  expect(result.match(/BEGIN:VALARM/g)).toHaveLength(1)
  expect(result).toContain('TRIGGER:-PT15M\r\nEND:VALARM\r\nEND:VEVENT')
  expect(result).toContain('20261218\r\nEND:VEVENT')
 })
})
