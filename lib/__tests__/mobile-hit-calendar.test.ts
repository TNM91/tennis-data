import {describe,expect,it} from 'vitest'
import {hitCalendarSlots,hitCalendarWarning,laterHitTime} from '../../mobile/src/chat-hit-calendar'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'

const start=Date.parse('2026-11-19T00:00:00Z')
const event=(extra:Partial<CalendarOccurrence>={}):CalendarOccurrence=>({
  id:'private',key:'private',title:'Secret match',detail:'Secret partner',location:'Secret address',
  date:'2026-11-18',time:'18:00',timeZone:'America/Chicago',source:'team',kind:'match',readiness:'In',recurring:false,...extra,
})

describe('private hitting plan calendar check',()=>{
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
