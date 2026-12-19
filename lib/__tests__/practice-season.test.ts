import {captainWeeklyReport} from '../../mobile/src/captain-practice-week'
import {it,expect} from 'vitest'
import {practiceLineupPairs,practiceSeason} from '../practice-season'
it('tracks partners across seat swaps and separates unmarked attendance and namesakes',()=>{
 const players=['Alex','Lee','Alex','Sam','Chris'].map((name,key)=>({name,key,present:key===1?null:key===2}))
 const result=practiceSeason({start:'2026-01-01',end:'2026-02-28',today:'2026-03-01',sessions:[
  {day:'2026-01-09',players,games:[{a:3,b:6,seats:[0,1,2,3]}]},
  {day:'2026-02-09',players,games:[{a:2,b:6,seats:[3,2,1,0]},{a:3,b:3,seats:[1,0]}]}
 ]})
 expect(result).toMatchObject({count:2,rounds:3,marked:8,present:2,months:[{marked:4},{marked:4}]})
 expect(result.pairs).toHaveLength(2)
 expect(result.pairs[0]).toMatchObject({name:'Alex & Lee',wins:1,losses:1,played:2})
 expect(result.players.filter(x=>x.name==='Alex')).toHaveLength(2)
 expect(result.players.find(x=>x.name==='Lee')).toMatchObject({marked:0,early:{won:3,total:9},late:{won:9,total:14},ties:1})
 expect(result.players.find(x=>x.name==='Chris')?.total).toBe(0)
})

it('only returns full pairs mapped to the requested roster and keeps ties separate',()=>{
 const players=[1,2,-1,3].map(key=>({name:'Sam',key,present:null}))
 const source={start:'2026-10-01',end:'2026-12-01',today:'2026-12-01',sessions:[
  {day:'2026-11-01',players,games:[{a:4,b:4,seats:[1,2,-1,3]},{a:6,b:3,seats:[3,-1,2,1]}]}
 ]}
 expect(practiceLineupPairs(source,['alex','morgan','casey'])).toEqual([
  {ids:['alex','morgan'],played:2,wins:0,ties:1,losses:1,won:7,total:17}
 ])
 expect(practiceSeason(source).pairs[0]).not.toHaveProperty('keys')
})

it('requires repeated scored doubles before recommending a pair to revisit',()=>{
 const players=['Sam','Lee','Kai','Pat'].map((name,key)=>({name,key,present:true}))
 const game={a:6,b:2,seats:[0,1,2,3]}
 const report=(games:typeof game[])=>captainWeeklyReport(practiceSeason({
  start:'2026-12-14',end:'2026-12-19',today:'2026-12-19',sessions:[{day:'2026-12-15',players,games}]
 }))
 expect(report([game])).not.toContain('Pair to revisit')
 expect(report([game,game])).toContain('75% of games won across 2 rounds')
 expect(report([game,game])).toContain('Sam &amp; Lee')
})
