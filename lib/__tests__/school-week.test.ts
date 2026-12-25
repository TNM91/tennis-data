import {expect,it} from 'vitest'
import {weekSummary,weekView,type SchoolWeek} from '../school-week'

const asOf='2028-03-10T14:00:00Z'
const handle='b31d02f8-0123-4123-9123-123456789012'
const blank:SchoolWeek={asOf,finals:[],pending:[],form:[],pairs:[],sessions:[],missed:[]}
it('separates court results from squad scores and compares rates across uneven schedules',()=>{
 const row={post:handle,starts:asOf,sw:1,sl:0,dw:1,dl:2}
 const summary=weekSummary({...blank,finals:[{...row,squad:'varsity'},{...row,squad:'jv',dw:0}],
  sessions:[{post:handle,starts:asOf,here:0,away:0}],
  form:[{handle,won:2,lost:0,previous_wins:3,previous_losses:1},
   {handle,won:3,lost:3,previous_wins:1,previous_losses:1},{handle,won:2,lost:3,previous_wins:1,previous_losses:1}]})
 expect(summary.gains).toHaveLength(1)
 expect(summary.gains[0].won).toBe(2)
 expect(summary.squads).toMatchObject([{squad:'varsity',won:0,lost:0,tied:1},{squad:'jv',won:0,lost:1,tied:0}])
 expect(summary.suggestion.focus).toBe('net')
 expect(summary.here+summary.away).toBe(0)
})
it('rejects unlinked handles, invalid dates and records outside the authorized scope',()=>{
 const empty={teams:[],players:[]}
 const row={post:handle,starts:asOf,total:2,remaining:1}
 expect(weekView(blank,empty,true,true)).toEqual(blank)
 for(const patch of [
  {pending:[{...row,remaining:3}]},{pending:[{...row,starts:'2028-03-01T14:00:00Z'}]},
  {pending:[{...row,starts:'2028-03-11T14:00:00Z'}]},
  {form:[{handle,won:2,lost:1,previous_wins:2,previous_losses:2}]},
  {pairs:[{a:handle,b:handle,won:2,lost:1}]},{missed:[{handle,post:handle,misses:2}]}
 ])expect(()=>weekView({...blank,...patch},empty,true,true)).toThrow()
 expect(()=>weekView({...blank,pending:[row]},empty,false,true)).toThrow()
 expect(()=>weekView({...blank,sessions:[{...row,here:1,away:0}]},empty,true,false)).toThrow()
})
