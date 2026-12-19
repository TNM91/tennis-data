import {it,expect} from 'vitest'
import {comparePlans} from '../../mobile/src/lineup-comparison'
import type {TeamLineupPlayer} from '../team-match-replies-contract'
const roster:TeamLineupPlayer[]=['a','b','c','d','e'].map((id,i)=>({id,name:id,choice:i===3?'maybe':i===4?null:'in'}))
it('separates match records from practice scores and counts confirmed assignments only once',()=>{
 const view=comparePlans([{format:'doubles',players:['a','b']}],[{format:'doubles',players:['b','c']}],roster,id=>id,
  {starts:new Map([['a',2],['b',2]]),pairs:[{ids:['b','a'],played:2,wins:1}]},true,false,
  [{ids:['c','b'],played:3,wins:2,losses:0,ties:1,won:14,total:21}])
 expect(view).toContain('Loaded matches only')
 expect(view).toContain('Match · 1W 1L')
 expect(view).toContain('Practice · 2W 0L 1T')
 expect(view).toContain('0 / 1</strong> selected')
 expect(view).toContain('1 / 1</strong> selected')
 expect(view).toContain('No match record')
})
it('flags both duplicate slots, unavailable players and open courts without inventing history',()=>{
 const view=comparePlans([{format:'doubles',players:['a','d']},{format:'singles',players:['a']}],
  [{format:'doubles',players:['e','x']},{format:'singles',players:['']}],roster,()=>'<Sam>',undefined,false,true)
 expect(view.match(/Duplicate/g)).toHaveLength(2)
 for(const text of ['0 / 3','Maybe','Awaiting','Off roster','Open','Match history unavailable','&lt;Sam&gt;'])expect(view).toContain(text)
 expect(view).not.toContain('0 starts')
 expect(view).not.toContain('<Sam>')
})
