import {it,expect} from 'vitest'
import {substituteOptions,substituteList} from '../../mobile/src/lineup-substitutes'
import {movePlayer} from '../../mobile/src/lineup-moves'
import {seasonStats} from '../../mobile/src/team-season'
import type {TeamResults} from '../team-results-contract'
import type {TeamLineupPlayer} from '../team-match-replies-contract'
import type {MatchLineupCourt} from '../team-match-lineup-contract'

const roster:TeamLineupPlayer[]=['a','b','c','d','e','f','g','h'].map(id=>({
 id,name:id,choice:id==='b'?'out':id==='f'?null:id==='g'?'maybe':'in'
}))
const courts:MatchLineupCourt[]=[{format:'doubles',players:['a','b']},{format:'singles',players:['c']}]
const history:TeamResults={canEdit:true,more:true,entries:['h','d','d'].map((id,i)=>({
 fixtureId:String(i),match:{date:'2026-12-10',opponent:'Club',facility:'',time:'',timeZone:'America/Chicago'},
 score:{revision:'v',won:1,lost:0,courtScores:[i?'W-DEFAULT':'6-3, 6-4'],courtPlayers:[['a',id].map(key=>({id:key,name:key}))]}
}))}
const training=[{ids:['a','e'],wins:2,played:2,losses:0,ties:0,won:12,total:14}]
it('orders eligible reserves by shared match wins then optional practice wins, excluding defaults',()=>{
 const rows=substituteOptions(courts,roster,0,1,history,seasonStats(history).starts,training)
 expect(rows.map(p=>p.id)).toEqual(['h','e','d'])
 expect(rows[2].format).toBe(0)
 expect(substituteList(rows,id=>id,history)).toContain('Recent results only')
 expect(movePlayer(courts,roster,rows[0].id,'0:1')?.map(c=>c.players)).toEqual([['a','h'],['c']])
 expect(courts[0].players).toEqual(['a','b'])
})
it('uses fewer starts for a vacated singles spot and never assigns someone twice',()=>{
 const next:MatchLineupCourt[]=[courts[0],{format:'singles',players:['removed']}]
 const rows=substituteOptions(next,roster,1,0,history,new Map([['c',2],['d',4],['h',1]]),training)
 expect(rows.map(p=>p.id)).toEqual(['e','h','c','d'])
 expect(rows.every(p=>!p.partner&&!p.training)).toBe(true)
 expect(substituteOptions(courts,roster,1,0)).toEqual([])
 expect(substituteOptions(courts,roster.slice(0,3),0,1)).toEqual([])
})
it('avoids partner claims when the other teammate has not replied',()=>{
 const rows=substituteOptions(courts,roster.map(p=>p.id==='a'?{...p,choice:null}:p),0,1,history,undefined,training)
 expect(rows.every(p=>!p.partner&&!p.training&&!p.together)).toBe(true)
 expect(substituteList(rows,()=>'<Player>',undefined,true)).toContain('&lt;Player&gt;')
})
