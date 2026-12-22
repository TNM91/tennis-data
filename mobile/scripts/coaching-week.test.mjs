import test from 'node:test'
import assert from 'node:assert/strict'
import {coachingWeek} from './schools/coaching-week.mjs'
const player={id:'p'}
const base={me:{role:'coach'},supervised:true,schoolDay:'2027-01-03',roster:[player],records:[],development:{skills:['Serve'],levels:['Learning','Ready']},events:[],drills:[]}
const jv={roster:[],events:[]}
const dual=day=>({kind:'Dual',starts:day+'T12:00',started:true,dual:{final:true,won:2,lost:1}})
test('rolling week spans a year boundary and ignores nonfinal, cancelled and future scores',()=>{
 const events=[dual('2026-12-27'),dual('2026-12-28'),dual('2027-01-03'),dual('2027-01-04'),
  {...dual('2027-01-01'),cancelled:true},{...dual('2027-01-02'),dual:{final:false}}]
 const report=coachingWeek({...base,events},jv)
 assert.equal(report.teams[0].won,2)
 assert.equal(report.teams[0].for,4)
 assert.equal(report.teams[1].won,0)
 assert.equal(coachingWeek({...base,supervised:false},jv),null)
 assert.equal(coachingWeek({...base,me:{role:'athlete'}},jv),null)
})
test('only marked attendance counts, two lates prompt follow-up, and cancelled practices are excluded',()=>{
 const events=['Excused',null,'Late','Late','Absent'].map((status,i)=>({
  kind:'Practice',started:true,starts:'2027-01-01T0'+i+':00',cancelled:i===4,attendance:status?[{student:'p',status}]:[]
 }))
 const {attendance}=coachingWeek({...base,events},jv)
 assert.deepEqual(attendance,{count:4,missing:1,excused:1,present:2,absent:0,concerns:[{player,absent:0,late:2}]})
})
test('assessment dates use school time, new ratings need a baseline, repeat gains count one player',()=>{
 const mark=(date,level)=>({student:'p',kind:'Assessment',skill:'Serve',at:Date.parse(date),level})
 const older=mark('2026-12-20T12:00Z','Learning')
 const early=mark('2026-12-28T03:00Z','Ready')
 const now=mark('2027-01-04T04:30Z','Ready')
 assert.equal(coachingWeek({...base,records:[older,early]},jv).gains.length,0)
 assert.equal(coachingWeek({...base,records:[now]},jv).gains.length,0)
 const sessions=[0,1,2].map(rating=>[{player,station:'return',rating}])
 const {gains}=coachingWeek({...base,records:[now,older]},jv,sessions)
 assert.equal(gains.length,1)
 assert.equal(gains[0].changes.length,2)
})
test('later today and the seventh day are included, closed events and later dates excluded',()=>{
 const upcoming=day=>({starts:'2027-01-'+day+'T15:00',answers:[]})
 const events=[upcoming('11'),upcoming('10'),{...upcoming('07'),closed:true},{...upcoming('03'),answers:[{actor:'p',answer:'Unavailable'}]}]
 assert.deepEqual(coachingWeek({...base,events},jv).upcoming.map(e=>e.waiting),[0,1])
})
