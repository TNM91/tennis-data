import test from 'node:test'
import assert from 'node:assert/strict'
import {teamDevelopment} from './schools/team-development.mjs'
const levels=['Learning','Building','Ready']
const roster=['a','b','c'].map(id=>({id}))
const marks=[2,0,1].map((level,i)=>({student:i===2?'b':'a',skill:'Serve',level:levels[level]}))
const rate=(i,station,rating)=>({player:roster[i],station,rating})
test('latest assessment per player wins and missing ratings stay separate',()=>{
 const report=teamDevelopment(roster,marks,levels,[])
 assert.deepEqual(report.unrated,[roster[2]])
 assert.deepEqual(report.groups[0].players,[roster[1]])
})
test('a later drill in the same skill replaces the old rating without counting anyone twice',()=>{
 const notes=[rate(1,'serve-1-partner',0),rate(1,'serve-target-call',2),rate(0,'return-depth-lane',1),rate(0,'return-step-in-game',1),rate(2,'split-step-rhythm',0)]
 const {groups}=teamDevelopment(roster,marks,levels,notes)
 assert.deepEqual(groups.map(g=>g.skill),['Footwork','Return'])
 assert.deepEqual(groups[1].players,[roster[0]])
 assert.deepEqual(teamDevelopment(roster.slice(0,2),marks,levels,notes).groups.map(g=>g.skill),['Return'])
})
