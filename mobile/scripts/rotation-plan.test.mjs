import test from 'node:test'
import assert from 'node:assert/strict'
import {makeRotation,practicePhase,applyPracticeFocus} from './schools/rotation-plan.mjs'
test('next practice prioritizes reps over assignments and keeps every rotation playable',()=>{
 const player={id:'a',display:'A'}
 const summary={priorities:['big','work'].map(station=>({station,players:[player]})),assignments:['work','follow'].map(follow=>({follow,player}))}
 const drills=['big','work','follow'].map(id=>({id,players:id==='big'?4:2}))
 for(let n=2;n<=24;n++)for(let c=1;c<=6;c++){
  const rounds=makeRotation(Array.from({length:n},(_,i)=>({id:i===1?'a':i})),c,90)
  const picks=applyPracticeFocus(rounds,summary,drills)
  const large=rounds[0].stations.every(g=>g.players.length>=4)
  assert.equal(rounds[0].stations[0].drill,large?'big':'work')
  assert.equal(picks[0].reason,'More reps')
  assert.ok(rounds[0].stations[0].players.some(p=>p.id==='a'))
  assert.equal(new Set(rounds.map(r=>r.stations.findIndex(g=>g.players.some(p=>p.id==='a')))).size,rounds[0].stations.length)
  for(const round of rounds){
   const ids=round.stations.filter(g=>g.court).map(g=>g.drill)
   assert.equal(new Set(ids).size,ids.length)
   assert.ok(ids.every(Boolean))
   assert.ok(round.stations.every(g=>g.court||g.drill==='split-step-rhythm'))
  }
 }
})
test('all court and attendance combinations keep players together and equalize time',()=>{
 for(let n=2;n<=24;n++)for(let c=1;c<=6;c++)for(const minutes of [60,75,90,120]){
  const people=Array.from({length:n},(_,id)=>({id}))
  const plan=makeRotation(people,c,minutes)
  assert.equal(plan.reduce((sum,r)=>sum+r.minutes,15),minutes)
  const turns=people.map(()=>0)
  for(const r of plan){
   assert.equal(new Set(r.stations.flatMap(s=>s.players)).size,n)
   assert.equal(r.stations.flatMap(s=>s.players).length,n)
   const sizes=r.stations.map(s=>s.players.length)
   assert(Math.max(...sizes)<=4&&Math.min(...sizes)>=2&&Math.max(...sizes)-Math.min(...sizes)<=1)
   for(const s of r.stations)if(s.court){
    assert(s.court<=c)
    for(const p of s.players)turns[p.id]++
   }
  }
  assert.equal(new Set(turns).size,1)
 }
})
test('nineteen on six courts, no duplicate seats or invalid plans',()=>{
 const players=Array.from({length:19},(_,id)=>({id}))
 assert.deepEqual(makeRotation(players,6,90)[0].stations.map(s=>s.players.length).sort(),[3,3,3,3,3,4])
 for(const args of [[players,0,90],[players,6,0],[players.slice(0,1),1,90],[[players[0],players[0]],2,90]])assert.throws(()=>makeRotation(...args))
})
test('combined practice clock catches up and keeps elapsed time when reducing courts',()=>{
 const people=Array.from({length:19},(_,id)=>({id}))
 const six=makeRotation(people,6,90),five=makeRotation(people,5,90)
 const at=(m,rounds=six)=>practicePhase(rounds,m*60000)
 assert.equal(at(0).left,600000)
 assert.equal(at(10).index,0)
 assert.equal(at(22).index,1)
 assert.equal(at(23).left,12*60000)
 assert.equal(at(23,five).left,2*60000)
 assert.equal(at(25,five).index,1)
 assert.equal(at(85).name,'Cool-down')
 assert.equal(at(90).left,0)
 assert.equal(at(120).name,'Practice complete')
})
