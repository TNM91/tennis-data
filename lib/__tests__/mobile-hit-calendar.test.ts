import {describe,expect,it} from 'vitest'
import {hitCalendarSlots,hitCalendarWarning,hitRescheduleOptions,laterHitTime} from '../../mobile/src/chat-hit-calendar'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'

const start=Date.parse('2026-11-19T00:00:00Z')
const event=(extra:Partial<CalendarOccurrence>={}):CalendarOccurrence=>({
  id:'private',key:'private',title:'Secret match',detail:'Secret partner',location:'Secret address',
  date:'2026-11-18',time:'18:00',timeZone:'America/Chicago',source:'team',kind:'match',readiness:'In',recurring:false,...extra,
})

describe('private hitting plan calendar check',()=>{
  const hit={id:'original',room:'r',status:'accepted' as const,proposedBy:'me',date:'2026-11-18',time:'18:00',clubId:'vetta-west',startsAt:new Date(start).toISOString()}
  const dates={from:hit.date,to:'2026-11-21'}
  it('protects only the invitation being considered and leaves room after practice',()=>{
    const practice=event({key:'rsvp',readiness:'No reply yet',kind:'practice',endTime:'19:45'})
    const other=event({key:'separate',readiness:'No reply yet',matchNeedsReply:true,time:'20:30'})
    const events=[practice,other,event({source:'chat',chatHit:{...hit,partner:'Secret'}})]
    const picks=hitRescheduleOptions(events,dates,hit,'rsvp',start-3600000)
    expect(picks.map(p=>[p.date,p.time])).toEqual([[hit.date,'20:30'],['2026-11-19','18:00']])
    expect(hitCalendarSlots(events,'rsvp')).toHaveLength(2)
    const review=hitCalendarSlots(events,'rsvp')
    expect(hitCalendarWarning(review,start+120*60000,'original')?.label).toBe('Less than 30 min between plans')
    expect(hitCalendarWarning(review,start+135*60000,'original')).toBeUndefined()
    expect(hitCalendarSlots(events)).toHaveLength(1)
    expect(JSON.stringify(picks)).not.toMatch(/Secret|original|private|rsvp/)
  })
  it('keeps edits inside the loaded window and skips busy days, stale hits and short notice',()=>{
    const events=[event({time:'15:00',endTime:'21:00'}),event({date:'2026-11-19',time:'18:00'})]
    expect(hitRescheduleOptions(events,{...dates,to:hit.date},hit,undefined,start-1000)).toEqual([])
    expect(hitRescheduleOptions(events,dates,hit,undefined,start-1000).map(p=>p.date)).toEqual(['2026-11-20','2026-11-21'])
    expect(hitRescheduleOptions([],dates,{...hit,status:'proposed'},undefined,start-1000)).toEqual([])
    expect(hitRescheduleOptions([],dates,hit,undefined,start)).toEqual([])
  })
  it('preserves Central club times across the spring clock change',()=>{
    const spring={...hit,date:'2027-03-13',startsAt:'2027-03-14T00:00:00Z'}
    const picks=hitRescheduleOptions([],{from:'2027-03-13',to:'2027-03-14'},spring,undefined,start)
    expect(picks[1]).toEqual({date:'2027-03-14',time:'18:00',start:new Date('2027-03-14T23:00:00.000Z')})
  })
  it('checks a practice across time zones, except at the exact end',()=>{
    const slots=hitCalendarSlots([event({kind:'practice',time:'18:30',endTime:'19:30',timeZone:'America/New_York'})])
    expect(hitCalendarWarning(slots,start)).toMatchObject({label:'Schedule overlap',event:{label:'Practice'}})
    expect(hitCalendarWarning(slots,start+30*60000)).toBeUndefined()
    expect(JSON.stringify(slots)).not.toMatch(/Secret|private/)
  })
  it('gives a known overlap priority over nearby starts without inventing a match length',()=>{
    const nearby=event({time:'17:30'})
    expect(hitCalendarWarning(hitCalendarSlots([nearby]),start)?.label).toBe('Starts 30 min apart')
    const lesson=event({kind:'lesson',source:'coach',timeZone:'UTC',date:'2026-11-19',time:'00:00'})
    expect(hitCalendarWarning(hitCalendarSlots([nearby,lesson]),start)).toMatchObject({label:'Same start time',event:{label:'Lesson'}})
    expect(hitCalendarWarning(hitCalendarSlots([lesson]),start+3600000)).toBeUndefined()
    expect(hitCalendarWarning(hitCalendarSlots([nearby]),start+3600000)).toBeUndefined()
  })
  it('ignores the confirmation being moved, but keeps other partners and team matches',()=>{
    const chat=event({source:'chat',chatHit:{id:'original',room:'r',partner:'Secret name',status:'accepted',proposedBy:'me',
      date:'2026-11-18',time:'18:00',clubId:'vetta-west',startsAt:'2026-11-19T00:00:00Z'}})
    const slots=hitCalendarSlots([chat])
    expect(hitCalendarWarning(slots,start,'original')).toBeUndefined()
    expect(hitCalendarWarning(slots,start,'different')?.event.label).toBe('Hitting plan')
    expect(hitCalendarWarning(hitCalendarSlots([chat,event()]),start,'original')?.event.label).toBe('Match')
  })
  it('offers only a nearby same-day edit outside the original conflict and any later one',()=>{
    const now=start-60000
    const plan=event()
    const slots=hitCalendarSlots([event({kind:'lesson'})])
    expect(laterHitTime(slots,plan,undefined,now)?.time).toBe('19:00')
    expect(laterHitTime([...slots,...hitCalendarSlots([event({time:'19:30'})])],plan,undefined,now)).toBeUndefined()
    expect(laterHitTime(slots,{...plan,time:'21:00'},undefined,now)).toBeUndefined()
    expect(laterHitTime([...slots,{...slots[0],start:start+3600000,hitId:'confirmed'}],plan,'confirmed',now)?.time).toBe('19:30')
  })
  it('skips reminders, availability notes, proposals, pending replies and non-playing dates',()=>{
    expect(hitCalendarSlots([
      event({kind:'reminder'}),event({kind:'availability'}),event({teamStatus:'cancelled'}),event({time:''}),
      event({matchNeedsReply:true}),...['Out','Completed','Proposed','Waitlist','Can’t play','No reply yet'].map(readiness=>event({readiness})),
    ])).toEqual([])
  })
})
