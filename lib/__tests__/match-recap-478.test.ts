import {expect,it} from 'vitest'
import {courtStory,courtRecapHtml,runThrough} from '../../mobile/src/court-recap'
import {captainTakeaways} from '../../mobile/src/season-performance'
import {seasonStats} from '../../mobile/src/team-season'
import type {TeamResults} from '../team-results-contract'
import type {ReviewCard} from '../../mobile/src/tiq-match-review'

it('shows the player perspective whether our side or the winner was listed first',()=>{
 const a=courtStory('6-4, 3-6, 10-7','Lost')
 expect(a).toEqual(courtStory('4-6, 6-3, 7-10','Lost'))
 expect(a?.sets[2]).toEqual({us:7,them:10,breaker:true})
 expect(courtStory('6-4, 3-6, 10-7','Won')?.comeback).toBe(false)
 expect(courtStory('6-4, 3-6, 7-10','Won')?.title).toBe('Comeback win')
 expect(courtRecapHtml('5-4','Lost')).toBe('')
 expect(courtRecapHtml('W-DEFAULT','Won')).toBe('')
 expect(courtRecapHtml('6-2 6-3','Won','singles',3)).toContain('3 straight singles wins')
})
const win=(d:number):ReviewCard=>({id:'win'+d,format:'doubles',match_date:'2026-12-2'+d,outcome:'Won',score:'6-2 6-2'})
it('recognizes same-format runs, excluding duplicates, unknown order, corrections and future results',()=>{
 const m={...win(4),calendar_match_id:'linked'},copy={...m,id:'copy'}
 const log=[win(5),m,copy,{...win(3),format:'singles' as const},win(2),win(1)]
 expect(runThrough(m,log)).toBe(3)
 expect(runThrough(copy,log)).toBe(0)
 expect(runThrough(m,[...log,{...win(2),id:'another'}])).toBe(1)
 expect(runThrough(m,[{...m,outcome:'Lost'},...log])).toBe(0)
 expect(runThrough(m,[m,{...win(3),score:'5-1'},win(1)])).toBe(1)
})
it('compares only played courts and needs a winning sample before suggesting a pair',()=>{
 const fixture=(n:number)=>({match:{date:'2026-12-2'+n,time:'12:00'},score:{
  won:2,lost:1,courtScores:['4-6, 6-3, 6-10','7-5, 6-2','W-DEFAULT'],
  courtPlayers:[[],[{name:'A',id:'one'},{name:'B',id:'two'}],[]]}})
 const read=(n:number)=>captainTakeaways(seasonStats({entries:Array.from({length:n},(_,i)=>fixture(i))} as unknown as TeamResults),id=>id)
 expect(read(1)).not.toContain('Pair again')
 expect(read(6)).toContain('Last 5 matches · 10 courts played')
 expect(read(6)).toContain('Pair again')
 expect(read(6)).toContain('0–5')
 expect(read(6)).toContain('Start the next practice')
})
