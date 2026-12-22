import test from 'node:test'
import assert from 'node:assert/strict'
import {courtScore,dualTotal} from './schools/dual-score.mjs'
const six=side=>Array(6).fill(side)
test('games become sets at 6–4, 7–5 and 7–6, never at 6–5',()=>{
 const five=[...Array(5).fill(0),...Array(5).fill(1)]
 assert.deepEqual(courtScore([...six(1).slice(0,4),...six(0)]).sets,[[6,4],[0,0]])
 assert.deepEqual(courtScore([...five,0]).wins,[0,0])
 assert.deepEqual(courtScore([...five,0,0]).wins,[1,0])
 assert.deepEqual(courtScore([...five,0,1,1]).sets,[[6,7],[0,0]])
})
test('three-set finish and undo recompute match and team outcome',()=>{
 const history=[...six(1),...six(0),...six(0)]
 const team=()=>dualTotal([{result:'Won'},{result:'Lost'},courtScore(history)])
 assert.equal(team().label,'Win')
 assert.equal(team().score,'2–1')
 assert.throws(()=>courtScore([...history,0]))
 history.pop()
 assert.equal(team().label,'Deciding court')
 assert.equal(team().final,false)
 assert.equal(courtScore([...six(1),...six(1)]).result,'Lost')
})
test('a clinch is not a final and an even split is a draw',()=>{
 assert.equal(dualTotal([{result:'Won'},{result:'Won'},{result:'Pending'}]).label,'Win secured')
 assert.equal(dualTotal([{result:'Won'},{result:'Lost'}]).label,'Draw')
 assert.equal(dualTotal([]).final,false)
})
