import test from 'node:test'
import assert from 'node:assert/strict'
import {practiceSummary,practiceTrends} from './schools/practice-summary.mjs'

const players=['a','b','c','d'].map(id=>({id}))
const entry=(i,station,rating,extra={})=>({player:players[i],station,rating,...extra})
test('compare matching players and drills across gaps without counting missing evaluations as declines',()=>{
 const past=[[entry(0,'serve',0),entry(1,'serve',2),entry(2,'serve',1)],[],[entry(0,'serve',1)]]
 const {reviewed}=practiceTrends(past,[entry(0,'serve',2),entry(1,'serve',0),entry(2,'serve',1),entry(3,'serve',1),entry(0,'return',1)])
 assert.deepEqual(reviewed.map(r=>r.trend),['Down','Steady','Improved'])
 assert.deepEqual(reviewed[2].ratings,[0,1,2])
})
test('follow-ups require a later rating by the assigned player and clear once reviewed',()=>{
 const a=entry(0,'serve',1,{follow:'return'})
 const b=entry(1,'return',2,{follow:'return'})
 const past=[[a,b,entry(0,'return',0)],[],[a]]
 const current=[entry(1,'return',1),entry(0,'serve',2)]
 const t=practiceTrends(past,current)
 assert.deepEqual(t.pending,[a])
 assert.ok(t.reviewed[0].followUp)
 assert.deepEqual(practiceTrends([...past,current],[]).pending,[a])
 const first=practiceTrends([[a]],[entry(0,'return',1)])
 assert.equal(first.reviewed[0].trend,'First rating')
 assert.deepEqual(first.pending,[])
})
test('counts distinct players, retains early departures and excludes unconfirmed players',()=>{
 const result=practiceSummary(players,new Set(['a','b','c']),['b','c'],[
  entry(0,'serve',1,{follow:'return',honor:'Sportsmanship'}),
  entry(0,'return',2),entry(1,'serve',2),entry(3,'volley',0,{follow:'serve'})
 ])
 assert.deepEqual(result.left,[players[0]])
 assert.deepEqual(result.missing,[players[3]])
 assert.deepEqual(result.unreviewed,[players[2]])
 assert.equal(result.notes.length,3)
 assert.equal(result.assignments.length,1)
 assert.equal(result.honors.length,1)
 assert.deepEqual(result.priorities.map(p=>p.station),['serve'])
})
test('prioritizes needs reps then developing players and omits match ready',()=>{
 const s=practiceSummary(players,new Set(['a','b','c','d']),['a','b','c','d'],[
  entry(0,'serve',1),entry(1,'serve',1),entry(2,'volley',0),entry(3,'return',2)
 ])
 assert.deepEqual(s.priorities.map(p=>p.station),['volley','serve'])
 assert.equal(s.priorities[0].needsReps,1)
 assert.deepEqual(practiceSummary(players,new Set(),[],[]).priorities,[])
})
