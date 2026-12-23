import test from 'node:test'
import assert from 'node:assert/strict'
import {practiceAchievements} from './schools/practice-achievements.mjs'
import {targets} from './schools/player-insights.mjs'

const coach={me:{role:'coach'},supervised:true}
const athlete={me:{role:'athlete',id:'a'}}
const observation=(hits,extras={})=>({player:{id:'a'},station:'return-depth-lane',rating:1,goalId:1,hits,...extras})
const sessions=(...counts)=>counts.map(n=>[observation(n)])
const earned=rows=>practiceAchievements(coach,'a',rows).filter(m=>m.practice)
const keys=rows=>earned(rows).map(m=>m.key)

test('only the supervised coach and the individual athlete can see practice medals',()=>{
 const rows=sessions(4,7,8)
 assert.deepEqual(practiceAchievements(athlete,'a',rows),earned(rows))
 for(const d of [{me:{role:'guardian',id:'a'}},{...coach,supervised:false},{me:{role:'athlete',id:'b'}}]){
  assert.deepEqual(practiceAchievements(d,'a',rows),[])
 }
 assert.deepEqual(practiceAchievements(coach,'b',rows),practiceAchievements(coach,'b',[]))
})

test('each match drill uses its own target and only a recorded count can earn it',()=>{
 for(const [,station,,needed,total] of targets){
  assert.ok(needed>0&&needed<=total)
  const mark=hits=>keys([[observation(hits,{station})]])
  assert.deepEqual(mark(needed),['target'])
  assert.deepEqual(mark(total),['target'])
  for(const n of [needed-1,-1,total+1,NaN,null,undefined,needed+0.25,String(needed)])assert.deepEqual(mark(n),[])
 }
 assert.deepEqual(keys([[observation(10,{goalId:undefined}),observation(9,{station:'other'})]]),[])
})

test('corrected scores, a plateau and new goals cannot manufacture sustained improvement',()=>{
 const rows=sessions(4,7,8)
 assert.deepEqual(earned(rows).map(m=>[m.key,m.practice]),[['target',2],['progress',3],['regular',3]])
 rows[2].push(observation(6))
 assert.deepEqual(keys(rows),['target','regular'])
 rows[1].push(observation(3))
 rows[2].push(observation(4))
 assert.deepEqual(keys(rows),['regular'])
 for(const override of [{goalId:2},{station:'serve-target-call'},{player:{id:'b'}}]){
  const series=sessions(0,1,2)
  series[1][0]=observation(1,override)
  assert.ok(!keys(series).includes('progress'))
 }
 assert.deepEqual(keys(sessions(0,1,1)),['regular'])
 assert.deepEqual(keys(sessions(0,1,null,2)),['progress','regular'])
})

test('one medal per type survives reassignment, rerenders and later declines',()=>{
 const rows=sessions(4,7,8,8,9,10,0)
 rows.push([observation(10,{goalId:2})])
 assert.deepEqual(earned(rows),earned(sessions(4,7,8)))
 assert.deepEqual(earned(rows),earned(rows))
})

test('multiple evaluations in one practice count once and manual honors stay independent',()=>{
 const drills=targets.map(([,station])=>observation(null,{station,honor:'Practice standout'}))
 assert.deepEqual(keys([drills]),[])
 assert.deepEqual(keys([drills,[],drills]),[])
 assert.deepEqual(keys([drills,[],drills,drills]),['regular'])
 assert.equal(drills[0].honor,'Practice standout')
})
