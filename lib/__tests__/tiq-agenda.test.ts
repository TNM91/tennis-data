import {describe,expect,it} from 'vitest'
import {newDrillPractice,drillSessionNote} from '../../mobile/src/drill-playbook'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {planWeek,practiceAgenda,weekComparison} from '../../mobile/src/tiq-agenda'
import {practiceAlarm} from '../../mobile/src/week-dates'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import type {NativeCalendar} from '../native-calendar-contract'
import type {PlayerCalendarItem} from '../player-calendar-items'
import type {GrowthPlan} from '../tiq-growth'

const stamp=new Date(2026,11,28,8).toISOString(),now=new Date(stamp)
const plan:GrowthPlan={createdAt:stamp,updatedAt:stamp,revision:'revision',sourceAssignment:null,version:1,
 target:'Add pressure · Deep to the backhand',id:'plan',skill:'serve',sessions:3,baseline:'baseline',state:'active',
 assessment:null,reviewDate:'2027-01-04',logs:[]}
const week=planWeek(plan)!
const item:PlayerCalendarItem={id:'practice',title:'Serve Target Call',kind:'practice',recurrenceRule:'',availabilityStatus:'',
 date:'2026-12-31',time:'14:00',createdAt:stamp,updatedAt:stamp,location:'Stadium Court',practiceFocus:week.focus}
const cal:NativeCalendar={owner:'player',range:week.range,coach:[],competitions:[],personal:[],warnings:[]}
const availability:PlayerCalendarItem={...item,kind:'availability',availabilityStatus:'available',practiceFocus:undefined,date:'2026-12-29',time:'12:45'}

describe('TiQ practice calendar',()=>{
 it('limits suggestions to seven-day personal plans across year boundaries',()=>{
  expect(planWeek({...plan,sourceAssignment:'coach'})).toBeUndefined()
  expect(planWeek({...plan,sessions:4})).toBeUndefined()
  expect(planWeek({...plan,reviewDate:'2027-01-05'})).toBeUndefined()
  expect(planWeek({...plan,target:'a'.repeat(158)+'🎾'.repeat(4)})?.focus.target).toBe('a'.repeat(158)+'…')
  expect(practiceAgenda(week,cal,now).suggestions.map(s=>s.date)).toEqual(['2026-12-28','2026-12-31','2027-01-03'])
  expect(practiceAgenda({...week,active:false},cal,now).suggestions).toEqual([])
  expect(practiceAgenda(week,cal,new Date(2027,0,4)).suggestions).toEqual([])
 })
 it('prefers marked availability, honors its time and avoids overlaps with play and unavailable notes',()=>{
  const booked={...cal,personal:[availability,{...item,kind:'match' as const,time:'',practiceFocus:undefined}]}
  const pick=practiceAgenda(week,booked,now).suggestions
  expect(pick[0]).toEqual({date:availability.date,time:availability.time,preferred:true})
  expect(pick.some(s=>s.date===item.date)).toBe(false)
  expect(practiceAgenda(week,booked,new Date(2026,11,29,12,15)).suggestions.some(s=>s.date===availability.date)).toBe(false)
  expect(practiceAgenda(week,{...cal,personal:[{...availability,date:week.start,availabilityStatus:'unavailable',recurrenceRule:'FREQ=DAILY'}]},now).suggestions).toEqual([])
 })
 it('shows matching entries despite partial data but never guesses an opening',()=>{
  const result=practiceAgenda(week,{...cal,warnings:['Missing matches'],personal:[item]},now)
  expect(result.items).toEqual([item])
  expect(result.suggestions).toEqual([])
  expect(practiceAgenda(week,{...cal,range:{...cal.range,from:week.start}},now).incomplete).toBe(true)
 })
 it('matches only single practices with this target and drill, never counts a booking as a log',()=>{
  const calendar={...cal,personal:[item,{...item,id:'other',practiceFocus:{...week.focus,target:'Different'}},
   {...item,id:'another',practiceFocus:{...week.focus,cardId:'return-depth-lane' as const}},
   {...item,id:'repeat',recurrenceRule:'FREQ=WEEKLY' as const}]}
  const result=practiceAgenda(week,calendar,now)
  expect(result.items).toEqual([item])
  expect(result.suggestions.map(s=>s.date)).toEqual([week.start,week.end])
  expect(week.logs).toHaveLength(0)
  const logged=planWeek({...plan,logs:[{id:'a',date:week.start,note:'serve'},{id:'b',date:plan.reviewDate,note:'later'}]})!
  expect(logged.logs).toHaveLength(1)
  expect(practiceAgenda(logged,calendar,now).suggestions.map(s=>s.date)).toEqual([week.end])
 })
 it('exports one private alert and excludes the practice target',()=>{
  const alarm=practiceAlarm(item,'America/Chicago')
  expect(alarm).toContain('TRIGGER:-PT30M')
  expect(alarm).toContain('Stadium Court')
  expect(alarm).not.toContain('backhand')
  expect(alarm.match(/BEGIN:VALARM/g)).toHaveLength(1)
  expect(()=>practiceAlarm({...item,time:''},'America/Chicago')).toThrow()
 })
})

describe('TiQ weekly recap',()=>{
 const drill=LEVEL_UP_CARDS.find(card=>card.id===week.focus.cardId)!
 function session(id:string,day:number,changes:Partial<TrainingSession>={}):TrainingSession{
  const practice=newDrillPractice(drill)!
  practice.results.fill('2')
  return {id:'level-up-'+id,cardId:drill.id,playerUserId:'player',focusId:drill.id,focusTitle:drill.title,drillTitle:drill.title,rating:3,
   completedAt:new Date(2026,11,day,11).toISOString(),note:drillSessionNote(drill,practice,''),elapsedSeconds:300,
   context:'alone',feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court',...changes}
 }
 const logged=planWeek({...plan,logs:[{id:'a',date:'2026-12-28',note:'mine'},{id:'b',date:'2026-12-29',note:'next'}]})!
 const compare=(second:TrainingSession)=>weekComparison(logged,'player',[session('a',28),second],new Date(2026,11,31))
 it('uses full, explicitly logged practices from the same player, date, drill and setting',()=>{
  expect(compare(session('b',29)).prior?.day).toEqual(week.start)
  for(const other of [session('b',29,{playerUserId:'peer'}),session('b',29,{note:'10/10'}),session('c',29),
    session('b',28),session('b',29,{context:'partner'}),session('b',29,{cardId:'different'})]){
   expect(compare(other).prior).toBeUndefined()
  }
 })
})
