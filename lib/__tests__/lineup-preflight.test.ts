import {expect,it} from 'vitest'
import {lineupChecks,lineupCheckHtml} from '../../mobile/src/lineup-preflight'
import type {MatchLineupCourt} from '../team-match-lineup-contract'
import type {TeamMatchReplies} from '../team-match-replies-contract'
const replies:TeamMatchReplies={own:null,rosterComplete:true,lineupRoster:[
 {id:'a',name:'Alex',choice:'in'},{id:'b',name:'Blair',choice:'maybe'},
 {id:'c',name:'<Casey>',choice:'out'},{id:'d',name:'Drew',choice:null}
]}
const courts:MatchLineupCourt[]=[{format:'doubles',players:['b','d']},{format:'doubles',players:['c','']},{format:'singles',players:['removed']}]
it('orders required fixes ahead of replies and escapes player labels',()=>{
 const list=lineupChecks(courts,replies)
 expect(list.map(row=>row.key)).toEqual(['1:0','1:1','2:0','0:0','0:1'])
 expect(list.map(row=>row.blocked)).toEqual([true,true,true,false,false])
 expect(lineupCheckHtml(courts,replies)).toContain('&lt;Casey&gt;')
})
it('counts duplicate assignments once per spot even when also unavailable',()=>{
 const rows=lineupChecks([{format:'doubles',players:['c','c']}],replies)
 expect(rows).toHaveLength(2)
 expect(rows.every(r=>r.blocked)).toBe(true)
})
it('distinguishes reviewing the draft from rechecked availability and keeps uncertain replies visible',()=>{
 const ready:MatchLineupCourt[]=[{format:'singles',players:['a']}]
 expect(lineupCheckHtml(ready,replies)).toContain('Ready to review')
 expect(lineupCheckHtml(ready,replies,true)).toContain('Everyone is marked In')
 expect(lineupCheckHtml(ready,null)).not.toContain('Ready to review')
 expect(lineupCheckHtml([courts[0]],replies,true)).toContain('Awaiting reply')
 expect(lineupCheckHtml([],replies)).toBe('')
})
