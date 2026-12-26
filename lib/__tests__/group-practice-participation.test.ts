import {expect,it} from 'vitest'
import {readWeeklyPractice,type GroupPractice,type PracticeAttendance} from '../group-practice-contract'
import {practiceOverview,practiceParticipation,weeklyAttendance} from '../../mobile/src/group-practice-weeks'

const players=[crypto.randomUUID(),crypto.randomUUID()]
const name='Alex <Ace> & Co'
const records:PracticeAttendance[]=[
  {id:crypto.randomUUID(),court:'North',startsAt:'2026-12-12T18:00:00Z',players:[
    {id:players[0],name,attended:true},{id:players[1],name,attended:null},
  ]},
  {id:crypto.randomUUID(),court:'South',startsAt:'2026-12-05T18:00:00Z',players:[
    {id:players[1],name,attended:false},
  ]},
]

it('keeps same-name players separate without counting unmarked sign-ups as absences',()=>{
  const {counts,players:list}=practiceParticipation(records)
  expect(counts).toEqual({here:1,missed:1,unmarked:1})
  expect(list).toHaveLength(2)
  expect(list.find(p=>p.id===players[0])?.dates.map(d=>d.attended)).toEqual([true])
  expect(list.find(p=>p.id===players[1])?.dates.map(d=>d.attended)).toEqual([null,false])
  const markup=weeklyAttendance(records)
  expect(markup).toContain('Alex &lt;Ace&gt; &amp; Co')
  expect(markup).not.toContain('<Ace>')
  expect(markup).toContain('data-review-practice="'+records[1].id+'"')
})

it('renders no player history when management access is missing and rejects duplicate attendance',()=>{
  const value={later:[],attendance:records}
  expect(weeklyAttendance(readWeeklyPractice(value,null,false).attendance)).toBe('')
  expect(()=>readWeeklyPractice({...value,attendance:[records[0],records[0]]},null,true)).toThrow()
  const duplicate={...records[0],players:[...records[0].players,records[0].players[0]]}
  expect(()=>readWeeklyPractice({...value,attendance:[duplicate]},null,true)).toThrow()
})

const practice:GroupPractice={
  id:crypto.randomUUID(),startsAt:'2026-12-19T18:00:00Z',court:'West <court> & club',
  capacity:4,inCount:3,players:[],mine:null,
  queue:{waiting:1,held:1,mine:{ticket:crypto.randomUUID(),position:1,until:'2026-12-19T17:55:00Z'}},
}
const later:GroupPractice={...practice,id:crypto.randomUUID(),startsAt:'2026-12-26T18:00:00Z',mine:'in',queue:undefined}

it('keeps the selected week in date order and does not offer reserved spots twice',()=>{
  const panel=practiceOverview(later,{later:[practice],attendance:records},false)
  expect(panel.indexOf(practice.id)).toBeLessThan(panel.indexOf(later.id))
  expect(panel).toContain('1 spot held for you')
  expect(panel).toContain('3 of 4 in · 1 held')
  expect(panel).toContain('West &lt;court&gt; &amp; club')
  expect(panel).toContain('data-overview-date="'+later.id+'" aria-current="true"')
  expect(panel).not.toMatch(/unmarked|data-overview-attendance|Alex|<court>/)
  const full=practiceOverview({...practice,queue:{waiting:2,held:1,mine:null}},{later:[later],attendance:[]},false)
  expect(full).toContain('Full')
  expect(full).toContain('1 joined')
})

it('accounts for unnamed sign-ups without exposing attendance names or offering an empty toggle',()=>{
  const weeks={later:[later],attendance:records}
  expect(practiceOverview(practice,weeks,false)).not.toContain('data-overview-players')
  const panel=practiceOverview({...practice,players:[{id:players[0],name:'Taylor & Co'}]},weeks,false)
  expect(panel).toContain('Playing · Taylor &amp; Co +2 more')
  expect(panel).not.toMatch(/Alex|\+3 more/)
})

it('counts marks only for the organizer and skips a redundant overview for a single session',()=>{
  expect(practiceOverview(later,{later:[],attendance:records},false)).toBe('')
  expect(practiceOverview(later,{later:[],attendance:[]},true)).toBe('')
  const panel=practiceOverview(later,{later:[],attendance:records},true)
  expect(panel).toContain('1 here · 1 missed · 1 unmarked')
  expect(panel).toContain('Finish attendance')
  expect(panel).not.toContain('Alex')
})
