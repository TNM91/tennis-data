import test from 'node:test'
import assert from 'node:assert/strict'
import views from './schools/varsity-demo.json' with {type:'json'}
import {autoRounds,rotationNeeds,themes} from './schools/practice-auto.mjs'
import {standard,capacity} from './schools/smart-lineup.mjs'
import {compareLineups,tactics} from './schools/lineup-lab.mjs'
import {seasonView} from './schools/match-season.mjs'
import {combinedRoster} from './schools/school-roster.mjs'
import {courtsFor} from './schools/program-coverage.mjs'

const d=seasonView(views.coach)
const people=combinedRoster(d)
const event=d.events.find(e=>!e.started&&e.kind==='Dual')
const blank=Array(capacity(standard)).fill('')
const denied=[views.guardian,views.athlete,{...d,supervised:false}]

test('ten school courts respect a smaller indoor venue and explicit court bookings',()=>{
 const school={venue:'School courts',schoolCourts:10}
 assert.equal(courtsFor(school).length,10)
 assert.deepEqual(courtsFor({...school,firstCourt:8,lastCourt:10}),[8,9,10])
 assert.deepEqual(courtsFor({...school,venue:'Indoor tennis center'}),[1,2,3])
})

test('rotation recommendations and lineup comparisons require a supervised coach',()=>{
 for(const viewer of denied){
  assert.equal(rotationNeeds(viewer,people,()=>[]),null)
  assert.equal(compareLineups(viewer,event,standard,blank),null)
 }
 for(const changes of [{cancelled:true},{dual:{final:true}},{kind:'Practice'}]){
  assert.equal(compareLineups(d,{...event,...changes},standard,blank),null)
 }
})

test('every group has an appropriate station and equal turns, from 2 through 24 players',()=>{
 for(let n=2;n<=24;n++){
  const players=people.slice(0,n)
  for(const theme in themes){
   const needs=rotationNeeds(d,players,()=>[],theme)
   for(let courts=1;courts<=10;courts++)for(const minutes of [60,75,90,120]){
    const {rounds}=autoRounds(d,players,courts,minutes,needs)
    let elapsed=10
    const turns=new Map(players.map(p=>[p.id,0]))
    for(const round of rounds){
     assert.equal(round.start,elapsed)
     elapsed+=round.minutes
     const ids=[]
     for(const station of round.stations){
      assert(station.players.length<=4)
      assert((d.drills.find(x=>x.id===station.drill)?.players??Infinity)<=station.players.length)
      for(const p of station.players){
       ids.push(p.id)
       if(station.court)turns.set(p.id,turns.get(p.id)+1)
      }
     }
     assert.equal(ids.length,n)
     assert.equal(new Set(ids).size,n)
    }
    assert.equal(elapsed+5,minutes)
    assert.equal(new Set(turns.values()).size,1)
    assert(Math.min(...turns.values())>0)
   }
  }
 }
})

test('large practices have no duplicate or skipped players, with equal turns and at most one minute difference by wave',()=>{
 const pool=combinedRoster(d,125)
 assert.equal(pool.length,125)
 assert.equal(people.length,24)
 for(let n=25;n<=125;n++){
  const players=pool.slice(0,n)
  const needs=rotationNeeds(d,players,()=>[])
  for(let courts=1;courts<=10;courts++)for(const minutes of [60,75,90,120]){
   const {rounds}=autoRounds(d,players,courts,minutes,needs)
   const time=new Map(players.map(p=>[p.id,0]))
   const turns=new Map(time)
   let elapsed=10
   for(const r of rounds){
    assert.equal(r.start,elapsed)
    elapsed+=r.minutes
    const ids=r.stations.flatMap(row=>row.players.map(p=>p.id))
    assert.equal(ids.length,n)
    assert.equal(new Set(ids).size,n)
    for(const s of r.stations){
     assert(s.players.length>=2&&s.players.length<=4)
     assert((d.drills.find(x=>x.id===s.drill)?.players??Infinity)<=s.players.length)
     if(s.court)for(const p of s.players){
      time.set(p.id,time.get(p.id)+r.minutes)
      turns.set(p.id,turns.get(p.id)+1)
     }
    }
   }
   assert.equal(elapsed+5,minutes)
   assert.equal(new Set(turns.values()).size,1)
   if(rounds[0].wave){
    const sizes=rounds.map(r=>r.stations.filter(s=>s.court).flatMap(s=>s.players).length)
    assert(Math.max(...sizes)-Math.min(...sizes)<=1)
   }
   assert(Math.min(...time.values())>0)
   assert(Math.max(...time.values())-Math.min(...time.values())<=1)
   if(n===125&&courts===10&&minutes===90){
    assert.equal(rounds[0].waves,4)
    assert.equal(Math.min(...time.values()),18)
    assert.equal(Math.max(...time.values()),19)
   }
  }
 }
})

test('practice choices use only attending players and specific themes override automatic priorities',()=>{
 const person=people[0]
 const coach={...d,records:[{kind:'Assignment',student:person.id,drill:'serve-target-call'}]}
 const settings=rotationNeeds(coach,people,()=>[])
 assert.deepEqual(settings.priorities.map(s=>s.station),['serve-target-call'])
 assert.deepEqual(rotationNeeds(coach,people.slice(1),()=>[]).priorities,[])
 const net=rotationNeeds(coach,people,()=>[],'net')
 assert.equal(autoRounds(coach,people,6,90,net).rounds[0].stations[0].drill,'volley-ready-split')
})

test('what-if absence excludes the selected player without changing availability or the saved lineup',()=>{
 const original=structuredClone(event)
 const initial=compareLineups(d,event,standard,blank)
 const saved=initial.a.slots.slice()
 assert(saved.every(Boolean))
 for(const strategy in tactics){
  const next=compareLineups(d,event,standard,saved,saved[0],strategy)
  assert(next.changed>0)
  assert(!next.b.slots.includes(saved[0]))
  assert.deepEqual(next.a.slots,initial.a.slots)
  assert.deepEqual(saved,initial.a.slots)
  assert(next.b.slots.filter(Boolean).every(id=>event.answers.some(a=>a.actor===id&&a.answer==='Going')))
  assert.equal(next.b.rows.length,standard.singles+standard.doubles)
 }
 assert.deepEqual(event,original)
})
