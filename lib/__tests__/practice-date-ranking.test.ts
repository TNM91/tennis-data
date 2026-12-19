import {it,expect} from 'vitest'
import {rankPracticeDates,practiceDateLabel,practiceQuestion,type ScheduleHistory} from '../../mobile/src/practice-date-ranking'
import type {TeamPoll} from '../team-poll-contract'

const today='2030-06-08'
const practice=(date:string,status:ScheduleHistory['status']='confirmed'):ScheduleHistory=>({date,status,roster:[]})
const poll:TeamPoll={id:'p',roomId:'t',revision:1,question:practiceQuestion,closed:false,total:7,canClose:true,mine:null,
 options:[{label:practiceDateLabel('2030-06-09'),count:5},{label:practiceDateLabel('2030-06-11'),count:2}]}

it('skips existing practice and match days even with votes, keeping cancellations available',()=>{
 const days=rankPracticeDates(today,[practice('2030-06-10'),practice('2030-06-11','cancelled')],'2030-06-09',poll)
 expect(days[0]).toMatchObject({date:'2030-06-11',votes:2})
 expect(days).toHaveLength(12)
 expect(days.at(-1)?.date).toBe('2030-06-22')
})
it('prefers team votes over past interest and ignores unrelated polls',()=>{
 const past=practice('2030-06-03','completed')
 past.roster=[{id:'1',name:'Alex',response:'in',displayStatus:'in',respondedAt:null,confirmedAt:null,updatedAt:''}]
 expect(rankPracticeDates(today,[past],'',{...poll,question:'Another question'})[0]).toMatchObject({date:'2030-06-10',average:1,sample:1})
 expect(rankPracticeDates(today,[past],'',poll)[0].date).toBe('2030-06-09')
 expect(rankPracticeDates(today,[{...past,date:'2029-06-04'}],'')[0].sample).toBe(0)
})
it('rolls over the year and offers no dates for a full fortnight',()=>{
 const weeks=rankPracticeDates('2026-12-31',[],'')
 expect(weeks[0].date).toBe('2027-01-01')
 expect(rankPracticeDates('2026-12-31',weeks.map(d=>practice(d.date)),'')).toEqual([])
})
