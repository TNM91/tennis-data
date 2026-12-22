import test from 'node:test'
import assert from 'node:assert/strict'
import {makeRotation} from './schools/rotation-plan.mjs'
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
