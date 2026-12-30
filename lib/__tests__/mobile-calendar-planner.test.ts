import {describe,it,expect} from 'vitest'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'
import {calendarCountdown,scheduleSummary,withCalendarAlerts} from '../../mobile/src/calendar-planner'

function match(key:string,time:string,extra:Partial<CalendarOccurrence>={}):CalendarOccurrence{
 return {key,id:key,source:'team',date:'2026-12-18',kind:'match',time,title:key,location:'',detail:'',readiness:'Scheduled',recurring:false,timeZone:'America/Chicago',...extra}
}
describe('Tennis schedule',()=>{
 it('checks a pending practice against a later lesson without treating the invite as booked',()=>{
  const request=match('practice','18:00',{kind:'practice',endTime:'19:30',readiness:'No reply yet'})
  const lesson=match('lesson','20:15',{source:'coach',kind:'lesson',timeZone:'America/New_York'})
  const summary=scheduleSummary([lesson,request],{reviewReplies:true})
  expect(summary.replyWarnings.get(request.key)).toEqual({kind:'overlap',label:'Schedule overlap',other:lesson})
  expect(summary.replyWarnings.has(lesson.key)).toBe(false)
  expect(summary.conflicts.size+summary.warnings.size).toBe(0)
  expect(scheduleSummary([lesson,request]).replyWarnings.size).toBe(0)
 })
 it('keeps unanswered season, league and tournament dates separate from one another',()=>{
  const requests=[
   match('season','18:00',{readiness:'No reply yet'}),
   match('league','18:00',{source:'competition',kind:'league',matchNeedsReply:true,readiness:'No reply yet'}),
   match('draw','18:00',{source:'competition',kind:'tournament',matchNeedsReply:true,readiness:'Schedule changed · Reply again'}),
  ]
  const other=match('personal','18:00',{source:'personal'})
  const review=(...events:CalendarOccurrence[])=>scheduleSummary([...requests,...events],{reviewReplies:true}).replyWarnings
  expect(review().size).toBe(0)
  expect([...review(other).values()].map(w=>w.label)).toEqual(Array(3).fill('Same start time'))
  for(const readiness of ['Out','Out · Captain-confirmed','Proposed','Completed','Cancelled','Maybe','No reply yet','Waitlist','Can’t play']){
   expect(review({...other,readiness}).size).toBe(0)
  }
  expect(review({...other,time:''},{...other,kind:'reminder'},{...other,teamStatus:'cancelled'}).size).toBe(0)
 })
 it('prefers a real overlap to a nearby start and checks travel on either side of a reply',()=>{
  const request=match('invite','17:00',{endTime:'18:00',location:'West',readiness:'No reply yet'})
  const previous=match('previous','16:45',{location:'East'})
  const following=match('following','18:10',{location:'East'})
  const review=(...events:CalendarOccurrence[])=>scheduleSummary([request,...events],{reviewReplies:true}).replyWarnings.get(request.key)
  expect(review(previous)).toMatchObject({label:'Starts 15 min apart',kind:'travel'})
  expect(review(following)).toMatchObject({label:'10 min between events',kind:'travel'})
  expect(review({...previous,endTime:'17:00'})).toMatchObject({label:'No travel gap'})
  expect(review({...following,time:'18:30'})).toBeUndefined()
  expect(review({...following,location:'West · Court 2'})).toBeUndefined()
  for(const location of ['West · Courts 2 and 3','West Courts 2–4','West, Cts 2, 3 & 4','Courts 1-3']){
   expect(review({...following,location})).toBeUndefined()
  }
  expect(review({...following,location:'East · Courts 2 and 3'})?.kind).toBe('travel')
  expect(review(previous,{...following,time:'17:59'})?.kind).toBe('overlap')
  const long=match('long','16:05',{endTime:'17:10'})
  expect(review(long,previous)?.other).toBe(long)
 })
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
