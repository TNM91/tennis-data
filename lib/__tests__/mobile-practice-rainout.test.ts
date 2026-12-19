import {expect,it} from 'vitest'
import {delayPractice,makeupDays,practiceDayTaken} from '../../mobile/src/practice-rainout'
import {practiceChangeTeamNote} from '../../mobile/src/practice-change-review'

const original={date:'2026-12-30',time:'18:45',endTime:'20:00',focus:'Serve',facility:'Court 1',recurrence:'weekly'}
it('keeps duration and prevents rollover or made-up times',()=>{
 expect(delayPractice(original,30)).toEqual({time:'19:15',endTime:'20:30'})
 expect(delayPractice({time:'23:00',endTime:'23:30'},30)).toBeNull()
 expect(delayPractice({time:'',endTime:''},60)).toBeNull()
 expect(delayPractice({time:'16:00',endTime:''},60)).toEqual({time:'17:00',endTime:''})
})
it('skips scheduled practices and includes cancelled dates across year boundaries',()=>{
 expect(makeupDays(original.date,[{date:'2026-12-31',status:'confirmed',roster:[]},{date:'2027-01-01',status:'cancelled',roster:[]}]).map(d=>d.date)).toEqual(['2027-01-01','2027-01-02','2027-01-03'])
})
it('only includes weather for an explicit change of venue, date or time',()=>{
 const moved={...original,facility:'Court 12'}
 expect(practiceChangeTeamNote(original,moved,true)).toContain('Weather update.')
 expect(practiceChangeTeamNote(original,moved)).not.toContain('Weather')
 expect(practiceChangeTeamNote(original,{...original,focus:'Volley'},true)).not.toContain('Weather')
})

it('warns about another practice without flagging this practice or a cancellation',()=>{
 const other={id:'b',date:original.date,status:'confirmed'}
 expect(practiceDayTaken(original.date,'a',[other])).toBe(true)
 expect(practiceDayTaken(original.date,'a',[{...other,id:'a'},{...other,status:'cancelled'}])).toBe(false)
})
