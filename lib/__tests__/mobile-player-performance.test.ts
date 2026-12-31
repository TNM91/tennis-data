import {describe,expect,it} from 'vitest'
import {weeklyDrill,activeDayChallenge,remainingActiveDays,matchPatterns,monthBests,monthlyMilestones,periodTotals} from '../../mobile/src/player-performance'

const lost={match_date:'2026-11-01',score:'6-3 6-2',outcome:'Lost',format:'singles'} as const
describe('Personal tennis report',()=>{
 it('prioritizes a compatible takeaway, then match form, then a less practiced TiQ skill',()=>{
  const answers={serve:1,return:1,rally:2,movement:3,net:2,points:2} as const
  const sessions=[{cardId:'serve-target-call'},{cardId:'return-depth-lane'},{cardId:'serve-target-call'}]
  const pattern=matchPatterns([lost,lost,lost]).suggestion
  expect(weeklyDrill('return-depth-lane','singles',pattern,answers,sessions)).toMatchObject({id:'return-depth-lane',completed:1})
  expect(weeklyDrill('doubles-return-first-move','singles',pattern,answers,sessions)?.id).toBe('wall-rally-rhythm')
  expect(weeklyDrill(null,undefined,null,answers,sessions)?.id).toBe('return-depth-lane')
  expect(weeklyDrill(null,undefined,null,undefined,[])).toBeUndefined()
 })
 it('interprets winner-first scores and ignores incomplete sets',()=>{
  const form=matchPatterns([lost,{...lost,score:'2-6 4-6'},{...lost,outcome:'Won'},{...lost,score:'4-1'},{...lost,score:'W/O'}])
  expect(form).toMatchObject({scored:3,starts:1,deciders:0,suggestion:{id:'wall-rally-rhythm'}})
  expect(matchPatterns([lost,lost]).suggestion).toBeNull()
 })
 it('uses a pressure drill for recurring decider losses',()=>{
  const close={...lost,format:'doubles' as const,score:'6-4 3-6 4-6'}
  const form=matchPatterns([close,close,lost])
  expect(form).toMatchObject({deciders:2,closed:0,starts:2,suggestion:{id:'30-30-pressure-game'}})
  expect(form.formats.map(x=>x.record)).toEqual(['0W · 1L','0W · 2L'])
 })
 it('combines match and drill days across a daylight saving change and ignores future sessions',()=>{
  const dates=['2026-10-31','2026-11-02','2026-11-02','2026-11-03','2026-11-05','2026-11-08'].map((day,i)=>({day,seconds:[900,40,100,600,300,1200][i]}))
  expect(monthBests(dates,[lost,lost],'2026-11-06')).toEqual({streak:3,longestSeconds:600})
  expect(monthBests([],[],'2026-11-06')).toEqual({streak:0,longestSeconds:0})
 })
 it('counts only this month’s wins, compares complete months and handles January',()=>{
  const dates=['2026-12-31','2027-01-02','2027-01-03'].map(day=>({day,seconds:30}))
  const won={...lost,outcome:'Won' as const,match_date:'2027-01-01'}
  const results=[won,won,won,{...won,match_date:'2027-01-09'}]
  const medals=monthlyMilestones(dates,results,'2027-01-04','')
  expect(medals.map(m=>[m.count,m.target])).toEqual([[3,3],[3,2],[3,3]])
  expect(monthlyMilestones(dates,results,'2027-01-04','2026-12-10')[1].target).toBe(0)
 })
 it('offers reachable goals across short months and leap days',()=>{
  expect(remainingActiveDays('2026-12-30',false)).toBe(2)
  expect(remainingActiveDays('2026-12-30',true)).toBe(1)
  expect(remainingActiveDays('2028-02-28',true)).toBe(1)
  expect(remainingActiveDays('2027-02-28',true)).toBe(0)
  expect(activeDayChallenge('2028-02-28',5,true,5)?.target).toBe(6)
  expect(activeDayChallenge('2027-02-28',5,true,5)).toBeNull()
  expect(activeDayChallenge('2026-12-31',2,false,20)?.target).toBe(3)
  expect(activeDayChallenge('2026-12-01',0,false,null)?.target).toBe(4)
  expect(activeDayChallenge('2026-12-01',2,false,8)?.target).toBe(9)
 })
 it('counts distinct active dates inside inclusive boundaries',()=>{
  const dates=['2026-10-31','2026-11-01','2026-11-01','2026-11-06','2026-11-07'].map(day=>({day,seconds:120}))
  expect(periodTotals(dates,[lost,{...lost,match_date:'2026-11-07'}],'2026-11-01','2026-11-06'))
   .toEqual({sessions:3,minutes:6,matches:1,record:'0W · 1L',days:2})
 })
})
