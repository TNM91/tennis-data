import test from 'node:test'
import assert from 'node:assert/strict'
import {buildLineup,lineReason,lines} from './schools/smart-lineup.mjs'
const roster=[...'abcdefgh'].map(id=>({id}))
const event={kind:'Dual',starts:'2027-04-20',answers:roster.slice(0,7).map(({id})=>({actor:id,answer:id==='g'?'Unavailable':'Going'}))}
const d={me:{role:'coach'},supervised:true,roster,matchDay:{ladder:{positions:[...'ghbacdef']}},
 events:[{starts:'2027-04-10',dual:{final:true,lines:[{format:'Doubles',players:['a','b'],result:'Won'}]}}]}
const empty=Array(6).fill('')
test('singles order skips missing and unavailable players, doubles first preserves a winning pair',()=>{
 const singles=buildLineup(d,event,empty)
 assert.deepEqual(singles.slice(0,2),['b','a'])
 assert.match(lineReason(d,event,lines(singles)[0]),/Ladder #3/)
 const pairs=buildLineup(d,event,empty,true)
 assert.deepEqual(pairs.slice(2,4),['a','b'])
 assert.match(lineReason(d,event,lines(pairs)[2]),/1–0 together/)
 assert.deepEqual(pairs.slice().sort(),[...'abcdef'])
})
test('manual positions survive fill and partial pairs take priority in a shortage',()=>{
 const manual=['c','','','a','','']
 const short={...event,answers:event.answers.slice(0,3)}
 assert.deepEqual(buildLineup(d,short,manual),['c','','b','a','',''])
 assert.deepEqual(buildLineup({...d,supervised:false},event,manual),manual)
 assert.deepEqual(buildLineup({...d,me:{role:'athlete'}},event,empty),empty)
 assert.deepEqual(buildLineup(d,{...event,cancelled:true},empty),empty)
})
