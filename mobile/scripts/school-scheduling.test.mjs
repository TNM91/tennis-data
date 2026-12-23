import {test} from 'node:test'
import assert from 'node:assert/strict'
import {accountForPlay,courtMinutes,schedules,coverageFor} from './schools/practice-schedule.mjs'
import {makeRotation} from './schools/rotation-plan.mjs'
import {tryoutScores} from './schools/tryout-scores.mjs'
import {recordPractice,removePractice,opportunities,practiceMinutes} from './schools/court-time.mjs'
const players=Array.from({length:125},(_,i)=>({id:String(i),display:'Player '+i}))
const inputs={start:15*60,staff:4,span:4,slots:2}
const teams=[players.slice(0,12),players.slice(12)]
test('A 125-player afternoon uses actual drill time and provides a full second session',()=>{
 const [full,split,squads]=schedules(players,10,90,teams,inputs)
 assert.deepEqual([full.minimum,full.maximum,full.required],[18,19,4])
 assert.equal(split.recommended,true)
 assert.deepEqual([split.minimum,split.maximum],[37,38])
 assert.deepEqual(split.blocks.map(b=>[b.players.length,b.at,b.end]),[[63,900,990],[62,1000,1090]])
 assert.deepEqual(squads.blocks.map(b=>b.players.length),[12,113])
 assert.equal(squads.minimum,25)
 assert.equal(schedules(players,10,90,teams,{...inputs,slots:1})[0].recommended,true)
 assert.ok(schedules(players,10,90,teams,{...inputs,staff:1}).every(p=>p.issue&&!p.recommended))
 assert.ok(schedules(players,10,90,teams,{...inputs,start:1360}).every(p=>p.issue))
})
test('Every checked player belongs to one block even with absences, alternates or an odd player',()=>{
 for(const count of [2,3,4,17,24,25,49,63,104,125])for(const courts of [1,4,10]){
  const present=players.slice(-count)
  const groups=[players.slice(0,7),players.slice(9,60),players.slice(70,81)]
  const plans=schedules(present,courts,60,groups,inputs)
  for(const p of plans){
   const ids=p.blocks.flatMap(b=>b.players.map(m=>m.id))
   assert.deepEqual(ids.sort(),present.map(m=>m.id).sort())
   if(p.blocks.some(b=>b.players.length<2))assert.ok(p.issue)
   assert.ok(p.blocks.every(b=>b.load<=100&&b.minimum>=0&&b.maximum<=45))
  }
 }
})
test('An off-court lead never doubles as a court lead and missing courts stay visible',()=>{
 const plan=coverageFor([1,3,4,7,8],players.slice(0,3),true,2)
 assert.deepEqual(plan.assignments.map(m=>m.courts),[[1,3],[4,7],[]])
 assert.equal(plan.assignments[2].zone,true)
 assert.deepEqual(plan.missing,[8])
})
test('Rebalances only count time already played and repeated recaps and corrections are idempotent',()=>{
 const first=makeRotation(players.slice(0,4),1,60)
 const later=makeRotation(players.slice(1,5),1,60)
 const ledger={totals:new Map(),through:0}
 accountForPlay(ledger,first,600000)
 assert.equal(ledger.totals.size,0)
 accountForPlay(ledger,first,15*60000)
 accountForPlay(ledger,later,60*60000)
 accountForPlay(ledger,later,60*60000)
 assert.deepEqual([...ledger.totals.values()],[5,45,45,45,40])
 recordPractice('a',ledger)
 recordPractice('a',ledger)
 assert.deepEqual(practiceMinutes('0'),{minutes:5,count:1})
 assert.equal(opportunities(players.slice(0,5).map(p=>({...p,played:1,scheduled:0})))[0].id,'0')
 removePractice('a')
 assert.equal(practiceMinutes('0').minutes,0)
 const totals=courtMinutes(makeRotation(players,10,90))
 assert.equal(totals.size,125)
 assert.ok([...totals.values()].every(m=>m===18||m===19))
})
test('Provisional rankings require two distinct complete ballots, preserve ties and flag scoring gaps',()=>{
 const roster=players.slice(0,4),staff=players.slice(5,7)
 const ballots=new Map([['5',new Map([['0',[1,4]],['1',[3,3]],['2',[1,1]],['3',[3]]])],['6',new Map([['0',[4,3]],['1',[3,3]],['2',[2,2]],['3',[3,4]]])]])
 const rows=tryoutScores(roster,['Serve','Rally'],staff,ballots)
 assert.deepEqual(rows.map(r=>r.rank),[1,1,3,undefined])
 assert.deepEqual(rows[0].review,['Serve'])
 assert.equal(rows[3].average,null)
 assert.equal(tryoutScores(roster,['Serve','Rally'],[staff[0],staff[0]],ballots).some(r=>r.ready),false)
})
