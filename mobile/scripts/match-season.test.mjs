import test from 'node:test'
import assert from 'node:assert/strict'
import {seasonView,syncFinal,practicePick} from './schools/match-season.mjs'
import {lineReason} from './schools/smart-lineup.mjs'
const roster=['a','b','c'].map(id=>({id}))
const lines=[{format:'Singles',players:['a'],result:'Won'},{format:'Doubles',players:['b','c'],result:'Lost'}]
const event={kind:'Dual',id:'one',rev:1,starts:'2027-03-01',dual:{final:false}}
const d={me:{role:'coach'},supervised:true,roster,events:[event],matchDay:{}}
test('finals replace rather than accumulate, roster visibility and revision boundaries hold',()=>{
 assert.equal(syncFinal(event,0,lines),true)
 assert.equal(syncFinal(event,0,lines),false)
 const season=seasonView(d)
 assert.equal(season.matchDay.stats.tied,1)
 assert.equal(season.matchDay.personal.b.Doubles.Lost,1)
 assert.equal(season.matchDay.pairs[0].Lost,1)
 assert.equal(seasonView(d,1).matchDay.stats.tied,0)
 assert.equal(seasonView({...d,events:[{...event,rev:2}]}).matchDay.stats.tied,0)
 const athlete=seasonView({...d,me:{id:'b',role:'athlete'}})
 assert.deepEqual(Object.keys(athlete.matchDay.personal),['b'])
 assert.deepEqual(athlete.matchDay.pairs,[])
 assert.deepEqual(athlete.events[0].dual.lines,[{format:'Doubles',result:'Lost',number:undefined}])
 const next={kind:'Dual',starts:'2027-04-15',answers:roster.map(m=>({actor:m.id,answer:'Going'}))}
 assert.equal(lineReason(season,next,{...lines[1],result:'Pending'}),'0–1 together')
 syncFinal(event,0,[lines[0],{...lines[1],result:'Pending'}])
 assert.deepEqual(seasonView(d).matchDay.pairs,[])
 assert.equal(seasonView(d).matchDay.stats.tied,0)
 assert.equal(d.events[0].dual.final,false)
})
test('practice pick keeps a doubles pair together with a feeder and skips unfinished duals',()=>{
 assert.equal(practicePick([{result:'Pending'}],roster),null)
 const pick=practicePick(lines,roster)
 assert.deepEqual(pick.players.map(p=>p.id),['b','c','a'])
 assert.equal(pick.station,'switch-call-drill')
})
