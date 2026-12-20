import {describe,it,expect} from 'vitest'
import {courtPriorities} from '../../mobile/src/team-match-readiness'
import {dailyActivities,dailyFocus} from '../../mobile/src/daily-focus'

describe('daily tennis focus',()=>{
 const lost={id:'one',match_date:'2026-12-02',format:'singles',outcome:'Lost',score:'3-6 3-6'} as const
 it('uses the last takeaway ahead of a score pattern, ignoring stale or mismatched choices',()=>{
  const cards=[lost,lost,lost]
  expect(dailyFocus(cards,'2026-12-10',true,'serve-target-ladder').cardId).toBe('serve-target-ladder')
  expect(dailyFocus(cards,'2026-12-10',true,'doubles-return-first-move').cardId).toBe('wall-rally-rhythm')
  expect(dailyFocus(cards,'2027-01-01',true,'serve-target-ladder').cardId).toBe('return-depth-lane')
  expect(dailyFocus(cards,'2026-12-01',true,null).label).toBe('First four points')
 })
 it('orders matches by instant and leaves untimed events last, excluding pending replies',()=>{
  const base={id:'a',source:'team' as const,key:'a',title:'Team',date:'2026-12-10',kind:'match',time:'',detail:'',location:'',recurring:false,readiness:''}
  const rows=dailyActivities([base,{...base,time:'16:00',timeZone:'America/Los_Angeles',key:'west'},
   {...base,time:'17:00',timeZone:'America/New_York',key:'east'},{...base,matchNeedsReply:true,key:'pending'}])
  expect(rows.map(r=>r.key)).toEqual(['east','west','a'])
 })
 it('prioritizes actual gaps and distinguishes a duplicate player from a complete assignment',()=>{
  const rows=courtPriorities([{format:'singles',players:['a']},{format:'doubles',players:['b','']},{format:'singles',players:['c']},{format:'singles',players:['c']}],
   {own:null,lineupRoster:['a','b','c'].map(id=>({id,name:id,choice:'in'}))})
  expect(rows.map(r=>r.detail)).toEqual(['1 open','Double booked','Double booked','Players in'])
  expect(rows[3].label).toBe('Singles 1')
 })
})
