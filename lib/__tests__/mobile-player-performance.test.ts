import {describe,expect,it} from 'vitest'
import {matchPatterns,periodTotals} from '../../mobile/src/player-performance'

const lost={match_date:'2026-11-01',score:'6-3 6-2',outcome:'Lost',format:'singles'} as const
describe('Personal tennis report',()=>{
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
 it('counts distinct active dates inside inclusive boundaries',()=>{
  const dates=['2026-10-31','2026-11-01','2026-11-01','2026-11-06','2026-11-07'].map(day=>({day,seconds:120}))
  expect(periodTotals(dates,[lost,{...lost,match_date:'2026-11-07'}],'2026-11-01','2026-11-06'))
   .toEqual({sessions:3,minutes:6,matches:1,record:'0W · 1L',days:2})
 })
})
