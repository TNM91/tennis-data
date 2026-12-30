import {it,expect} from 'vitest'
import type {NativeCalendar} from '../native-calendar-contract'
import type {PlayerCalendarItem} from '../player-calendar-items'
import {practiceDates} from '../../mobile/src/month-practice'
import {weeklySkip} from '../../mobile/src/calendar-skips'
import {monthlyDrill,monthPerformance} from '../../mobile/src/month-performance'
import {monthCourtReport} from '../../mobile/src/month-court-report'
import {readScorecardPractice} from '../level-up/scorecard-practice'

const now=new Date(2026,11,20,11)
const day=(n:number)=>'2026-12-'+n
const note=(n:number,fields:Partial<PlayerCalendarItem>={}):PlayerCalendarItem=>({
 id:'slot-'+n,title:'Calendar event',kind:'practice',location:'',date:day(n),time:'',recurrenceRule:'',
 availabilityStatus:'',createdAt:now.toISOString(),updatedAt:now.toISOString(),...fields
})
const calendar=(personal:PlayerCalendarItem[]=[]):NativeCalendar=>({
 owner:'p',range:{from:day(20),to:'2027-01-02'},personal,coach:[],competitions:[],warnings:[]
})
const log=(n:number,hour=18)=>({playerUserId:'p',completedAt:new Date(2026,11,n,hour,12).toISOString(),elapsedSeconds:720})
const available=(n:number,time='')=>note(n,{kind:'availability',availabilityStatus:'available',time})

it('offers the evening practice when the player skips just the morning',()=>{
 const data=calendar([{...available(21,'09:00'),recurrenceRule:'FREQ=WEEKLY'},
  {...available(21,'18:00'),id:'later',recurrenceRule:'FREQ=WEEKLY'},note(21,weeklySkip(day(21),'09:00'))])
 expect(practiceDates('p',[],data,now).slots[0]).toEqual({date:day(21),time:'18:00',reason:'available'})
})

it('uses explicit availability ahead of open dates and excludes repeated or clashing bookings',()=>{
 const data=calendar([note(14,{recurrenceRule:'FREQ=WEEKLY'}),available(22),note(22,{id:'other',kind:'availability',availabilityStatus:'unavailable'}),available(25,'17:30')])
 data.coach.push({id:'coach',date:day(24),time:'11:00',title:'Lesson',kind:'lesson',location:'',detail:''})
 const {slots}=practiceDates('p',[],data,now)
 expect(slots[0]).toEqual({date:day(25),time:'17:30',reason:'available'})
 expect(slots.map(s=>s.date).sort()).toEqual([day(23),day(25),day(26)])
})

it('uses repeated half-hour habits only for this player on similar days',()=>{
 const sessions=[log(11),log(11),{...log(10),playerUserId:'other'},log(22)]
 expect(practiceDates('p',sessions,calendar(),now).slots[0].time).toBe('')
 const weekdays=practiceDates('p',[...sessions,log(15)],calendar(),now)
 expect(weekdays.slots[0]).toEqual({date:day(21),time:'18:00',reason:'routine'})
 const weekends=practiceDates('p',[log(12,14),log(13,14)],calendar(),now)
 expect(weekends.slots[0]).toEqual({date:day(20),time:'14:00',reason:'routine'})
 expect(weekends.slots.find(s=>s.date===day(21))?.time).toBe('')
})

it('avoids today for completed sessions or short notice, respects the plan end and handles year boundaries',()=>{
 expect(practiceDates('p',[log(20,8)],calendar([available(20,'15:00')]),now).slots[0].date).toBe(day(21))
 expect(practiceDates('p',[],calendar([available(20,'12:00')]),now,day(20)).slots).toEqual([])
 expect(practiceDates('p',[],calendar(),now,day(21)).slots).toEqual([{date:day(21),time:'',reason:'open'}])
 const data=calendar(Array.from({length:11},(_,i)=>note(i+21)))
 expect(practiceDates('p',[],data,now).slots.map(s=>s.date)).toEqual(['2027-01-01','2027-01-02'])
})

it('never invents free days for partial, stale, full or cross-account calendars',()=>{
 for(const data of [calendar([note(20,{recurrenceRule:'FREQ=DAILY'})]),{...calendar(),warnings:['Teams not loaded']},
  {...calendar(),practicesUnavailable:true},{...calendar(),owner:'another'},{...calendar(),range:{from:day(19),to:day(27)}}]){
  expect(practiceDates('p',[],data,now).slots).toEqual([])
 }
})

it('keeps private evidence out of the editable drill target for match-based recommendations',()=>{
 const report=monthPerformance('p',[],now,null)
 const rows=[1,2,3].map(n=>({match_date:day(10+n),score:'3-6 1-6',format:'singles' as const,outcome:'Lost' as const}))
 const court=monthCourtReport([],rows,now,'','',null)
 const recommended=monthlyDrill(report,court)!
 expect(recommended.reason).toContain('dropped 3')
 const focus=readScorecardPractice({cardId:recommended.id,target:recommended.target})
 expect(focus.target).not.toMatch(/dropped|TiQ|opponent/i)
 expect(monthlyDrill(report,{...court,partialMatches:true})).toBeUndefined()
})
