import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {coachRecap} from './schools/match-recap.mjs'
import {syncFinal} from './schools/match-season.mjs'
import {recordTravelCheck,travelRoll} from './schools/travel-roll.mjs'

function fixture(){
 const d=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8')).coach
 const home=d.events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay)
 const away=d.events.find(e=>e.travel==='School bus')
 const [a,b,c]=d.roster.map(m=>m.id)
 const lines=[
  {format:'Singles',number:1,players:[a],side:0,result:'Lost'},
  {format:'Singles',number:2,players:[b],side:0,result:'Won'},
  {format:'Doubles',number:1,players:[b,c],side:0,result:'Lost'},
  {format:'Singles',number:1,players:[c],side:1,result:'Pending'}
 ]
 const read=(event=home,preview=false,side=0)=>coachRecap(d,event,side,lines,[],new Set([a,b,'other']),preview)
 return {d,home,away,lines,read}
}

test('Coach recap counts each player once and keeps the other squad independent',()=>{
 const {read,home,d}=fixture()
 const recap=read()
 assert.equal(recap.total.score,'1–2')
 assert.equal(recap.trip,null)
 assert.equal(recap.checked,2)
 assert.equal(recap.players.length,3)
 const player=recap.players[1]
 assert.deepEqual([player.won,player.lost],[1,1])
 assert.equal(player.lines[1].partner,d.roster[2].display)
 assert.deepEqual(recap.formats.map(f=>f.score),['1–1','0–1'])
 assert.deepEqual(recap.priorities.map(p=>p.pick.station),['switch-call-drill','30-30-pressure-game'])
 assert.equal(recap.priorities[1].pick.players[0].id,d.roster[0].id)
 assert.equal(read(home,false,1),null)
})

test('Correction updates the record and drill, reopening a line withdraws the final',()=>{
 const {read,lines,home}=fixture()
 const courts=lines.filter(l=>!l.side)
 try{
  syncFinal(home,0,courts)
  const loss=read()
  courts[2].result='Won'
  syncFinal(home,0,courts)
  const win=read()
  assert.equal(win.season.won,loss.season.won+1)
  assert.equal(win.season.lost,loss.season.lost-1)
  assert.equal(win.players[1].won,2)
  assert.deepEqual(win.priorities.map(p=>p.pick.station),['30-30-pressure-game'])
  courts[2].result='Pending'
  syncFinal(home,0,courts)
  assert.equal(read(),null)
 }finally{syncFinal(home,0,[])}
})

test('Coach recap rejects other fixtures, cancelled matches and non-coach roles',()=>{
 const {read,d,home,away}=fixture()
 assert.equal(read({...home}),null)
 assert.equal(read(away),null)
 home.cancelled=true
 assert.equal(read(),null)
 home.cancelled=false
 d.supervised=false
 assert.equal(read(),null)
 d.supervised=true
 for(const role of ['guardian','athlete']){
  d.me.role=role
  assert.equal(read(),null)
  assert.equal(read(away,true),null)
 }
})

test('Travel counts come from the same fixture and never substitute match arrivals for return checks',()=>{
 const {read,d,away}=fixture()
 const preview=read(away,true)
 assert.equal(preview.season,null)
 assert.equal(preview.trip.total,8)
 assert.equal(preview.trip.unverified,8)
 away.started=true
 d.schoolDay=away.starts.slice(0,10)
 const first=travelRoll(d,away,'departure').rows[0]
 const mark=(phase,row)=>recordTravelCheck(d,away,phase,null,{child:row.child,version:row.version,status:'bus'})
 assert.ok(mark('departure',first))
 const back=travelRoll(d,away,'return').rows.find(row=>row.child===first.child)
 assert.equal(read(away).trip.remaining,8)
 assert.ok(mark('return',back))
 const trip=read(away).trip
 assert.deepEqual([trip.remaining,trip.unverified,trip.bus,trip.pickup],[7,7,1,0])
 assert.equal(read().trip,null)
 assert.ok(Object.values(trip).every(value=>['number','boolean'].includes(typeof value)))
 assert.equal(travelRoll(d,away,'return').done,1)
})
