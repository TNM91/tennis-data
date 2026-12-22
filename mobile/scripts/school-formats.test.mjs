import test from 'node:test'
import assert from 'node:assert/strict'
import {buildLineup,capacity,lines,minimumPlayers,place,resize,standard} from './schools/smart-lineup.mjs'
import {courtScore} from './schools/dual-score.mjs'

const roster=Array.from({length:24},(_,i)=>({id:'athlete'+i}))
const d={me:{role:'coach'},supervised:true,roster,events:[]}
const event={kind:'Dual',answers:roster.map(p=>({actor:p.id,answer:'Going'}))}
test('every court mix fills with the minimum roster without repeating players in a discipline',()=>{
 for(let singles=0;singles<=8;singles++)for(let doubles=0;doubles<=8;doubles++){
  if(!singles&&!doubles)continue
  for(const both of [false,true]){
   const rule={singles,doubles,both}
   const n=minimumPlayers(rule)
   for(const first of [true,false]){
    const plan=buildLineup({...d,roster:roster.slice(0,n)},event,Array(capacity(rule)).fill(''),first,rule)
    assert(plan.every(Boolean))
    assert.equal(new Set(plan).size,n)
    assert.equal(new Set(plan.slice(singles)).size,2*doubles)
    assert.equal(new Set(plan.slice(0,singles)).size,singles)
    assert.deepEqual(lines(plan,rule).flatMap(r=>r.players),plan)
   }
  }
 }
})
test('changing format retains matching courts and manual moves enforce eligibility',()=>{
 const old=['a','b','c','d','e','f']
 const rule={...standard,both:true,singles:3,doubles:1}
 const plan=resize(old,standard,rule)
 assert.deepEqual(plan,['a','b','','c','d'])
 const next=place(plan,rule,'c',3,2)
 assert.deepEqual(next,['a','b','c','c','d'])
 assert.deepEqual(place(next,rule,'c',2,4),next)
 assert.deepEqual(resize(next,rule,{...rule,both:false}),['a','b','c','','d'])
 assert.deepEqual(place(next,rule,'c',2,1),['a','c','b','c','d'])
})
test('one-set and pro-set tiebreaks, win by two, undo and final score lock',()=>{
 for(const mode of ['one','pro']){
  const edge=Array.from({length:mode==='one'?5:7},()=>[0,1]).flat()
  assert.equal(courtScore([...edge,0],mode).result,'Pending')
  assert.equal(courtScore([...edge,0,0],mode).result,'Won')
  const tied=[...edge,0,1]
  assert.equal(courtScore([...tied,1],mode).result,'Lost')
  assert.equal(courtScore(tied,mode).result,'Pending')
  assert.throws(()=>courtScore([...tied,1,0],mode))
 }
 assert.throws(()=>courtScore([],'unknown'))
})
