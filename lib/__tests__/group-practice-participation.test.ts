import {expect,it} from 'vitest'
import {readWeeklyPractice,type PracticeAttendance} from '../group-practice-contract'
import {practiceParticipation,weeklyAttendance} from '../../mobile/src/group-practice-weeks'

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
