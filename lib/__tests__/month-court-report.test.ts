import {expect,it} from 'vitest'
import {latestMonthReview,monthActivityHtml,monthCourtReport,monthFeedbackHtml,monthMatchHtml} from '../../mobile/src/month-court-report'
import {monthPerformance,monthPerformanceHtml} from '../../mobile/src/month-performance'
import type {TrainingCoachWork} from '../../mobile/src/training-inbox-data'

const now=new Date(2027,0,12,12)
const match=(date:string,won=true,score=won?'6-4 6-1':'2-6 4-6')=>({
 match_date:date,outcome:won?'Won' as const:'Lost' as const,format:'singles' as const,score,
 opponent:'Private opponent',court:'Private club'
})
const drills=(...days:string[])=>days.map(day=>({day,seconds:360}))
const empty:TrainingCoachWork={assignments:[],links:[]}
const ordinary=monthPerformance('owner',[],now,null)

it('deduplicates court days and compares the same elapsed days across January, including both formats',()=>{
 const d=monthCourtReport(drills('2027-01-02','2027-01-02','2027-01-04','2027-01-13','2026-12-30'),
  [match('2026-12-10'),match('2027-01-12',false),{...match('2027-01-02'),format:'doubles'},match('2027-01-13')],now,'','',empty)
 expect(d.totals).toEqual({sessions:3,minutes:18,matches:2,record:'1W · 1L',days:3})
 expect(d.outcomes).toEqual(['Won','Lost'])
 expect(d.comparison).toEqual({from:'2026-12-01',to:'2026-12-12',delta:2})
 expect(monthActivityHtml(d)).toContain('2 more active days vs Dec 1–12')
 expect(monthMatchHtml(d)).toContain('Doubles')
 expect(JSON.stringify(d)).not.toMatch(/Private opponent|Private club/)
})

it('keeps comparisons out when the previous month is shorter or either feed is incomplete',()=>{
 for(const [date,matchCut,trainingCut] of [[new Date(2028,2,30),'',''],[new Date(2028,2,8),'2028-02-02',''],[new Date(2028,2,7),'','2028-03-01']] as const){
  expect(monthCourtReport(drills('2028-02-02'),[],date,matchCut,trainingCut,empty).comparison).toBeNull()
 }
 expect(monthCourtReport(drills('2028-02-29'),[],new Date(2028,2,29),'','',empty).comparison?.delta).toBe(-1)
 const unavailable=monthCourtReport([],null,now,'','',null)
 expect(unavailable.limited).toBe(true)
 expect(monthActivityHtml(unavailable)).toContain('Match log unavailable')
 expect(monthActivityHtml(unavailable)).not.toContain('0W')
 expect(monthPerformanceHtml(ordinary,monthCourtReport([],[],now,'','',empty))).toBe('')
})

it('suggests a drill only from a complete calendar-month pattern and keeps incomplete scores out of set stats',()=>{
 const rows=[match('2027-01-02',false),match('2027-01-03',false),match('2027-01-04'),match('2027-01-05',false,'6-2')]
 const data=monthCourtReport([],rows,now,'','',empty)
 expect(data.form).toMatchObject({starts:1,scored:3})
 expect(monthPerformanceHtml(ordinary,data)).toContain('You dropped 2 opening sets')
 expect(monthMatchHtml(data)).toContain('complete best-of-three')
 expect(monthPerformanceHtml(ordinary,monthCourtReport([],rows,now,'2027-01-02','',empty))).not.toContain('You dropped')
 expect(monthPerformanceHtml(ordinary,monthCourtReport([],rows.slice(0,2),now,'','',empty))).not.toContain('You dropped')
})

it('labels the most recent eight results in order without losing earlier matches from the record',()=>{
 const rows=Array.from({length:10},(_,i)=>match('2027-01-'+String(i+1).padStart(2,'0'),i!==2))
 const data=monthCourtReport([],rows,now,'','',empty)
 expect(data.totals.record).toBe('9W · 1L')
 expect(data.outcomes).toHaveLength(8)
 expect(data.outcomes[0]).toBe('Lost')
 expect(monthMatchHtml(data)).toContain('Last 8')
 expect(monthMatchHtml(data)).toContain('Full month · 10 matches')
})

it('uses only active links with completed reviews in this month and includes no private words in the preview',()=>{
 const work:TrainingCoachWork={links:[{id:'link',identitySlug:'',status:'active'},{id:'paused',identitySlug:'',status:'paused'}],
  assignments:['2027-01-02','2027-01-09','2027-01-13','2026-12-28','invalid','2027-01-11','2027-01-12','2027-01-10'].map((date,i)=>({
   id:'a'+i,studentLinkId:i===5?'paused':i===6?'unlinked':'link',status:i===7?'assigned':'completed',
   title:'Private session',focus:'Private exercise',dueDate:null,updatedAt:now.toISOString(),
   assignment:{coachReview:{reviewedAt:date+'T09:00:00',note:'Keep this cue private',nextFocus:'Cover the line'}}
  }))}
 const data=monthCourtReport([],[],now,'','',work)
 expect(latestMonthReview(work,now)).toMatchObject({link:'link',date:'2027-01-09',id:'a1'})
 expect(monthFeedbackHtml(data)).toContain('Jan 9')
 expect(monthPerformanceHtml(ordinary,data)).not.toMatch(/Private session|Keep this cue|Cover the line/)
 work.links[0].status='paused'
 expect(latestMonthReview(work,now)).toBeUndefined()
 expect(latestMonthReview(null,now)).toBeUndefined()
})
