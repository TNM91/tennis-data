import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readText,readFile} from './read.mjs'
import {infer,suggest,interpret,draft,check,samePlace,correctPlace} from './interpret.mjs'

function setup(text,order=''){
  const rows=readText(text)
  const base=infer(rows)
  const settings={...base,...suggest(rows,base.header,base.kind),order}
  return {settings,rows:interpret({rows},settings)}
}
test('title, quoted delimiter, escaped quote, embedded line break and extra column',()=>{
  const {settings,rows}=setup('\uFEFFSeason\r\nMatch date,Time,Location,Team,Unused\r\n2027-03-02,4:30 pm,"Club, ""West""",JV,"a\nb"')
  assert.equal(settings.header,1)
  assert.deepEqual(draft(rows,'schedule',true).rows,[{sourceRow:3,date:'2027-03-02',time:'16:30',venue:'Club, "West"',team:'JV'}])
})
test('no ambiguous date guesses, date-time conflicts, leap years, explicit correction',()=>{
  const text='Date;Start;Club;Opponent\n04/05/2028;4 PM;Park;A\n2027-02-29;16:00;Park;A\n2028-02-29 10:00;11:00;Park;A\n2028-02-29 00:00;;Park;B'
  const {rows}=setup(text)
  assert.equal(check(rows,'schedule').problems.length,3)
  assert.equal(rows[3].data.time,'00:00')
  assert.equal(setup(text,'dmy').rows[0].data.date,'2028-05-04')
  assert.equal(setup(text,'mdy').rows[0].data.date,'2028-04-05')
  assert.throws(()=>draft(rows,'schedule',true))
})
test('roster uses distinct names, rejects duplicate rows, removes ignored values, requires confirmation',()=>{
  const {settings,rows}=setup('First\tLast\tSquad\tPrivate\nAnn\tLane\tA\tsecret\nAnn\tLane\tA\tother\nAnn\tLane\tB\tmore')
  assert.equal(settings.kind,'roster')
  assert.equal(check(rows,'roster').problems.length,1)
  rows[1].skip=true
  assert.throws(()=>draft(rows,'roster',false))
  const result=draft(rows,'roster',true)
  assert.deepEqual(result.rows,[{sourceRow:2,player:'Ann Lane',team:'A'},{sourceRow:4,player:'Ann Lane',team:'B'}])
})
test('manual field remapping and inferring values in unknown columns',()=>{
  const {settings}=setup('Team,AAA,BBB\nA,2026-05-15,17:10\nB,2026-05-16,10 AM')
  assert.deepEqual(settings.guesses,[1,2])
  assert.throws(()=>interpret({rows:[]},{mapping:['player','player']}))
  assert.deepEqual(readText('A,B\nfoo,bar')[1].values,['foo','bar'])
})
test('unrecognized headings never discard the first record by default',()=>{
  const source=readText('2027-04-19,16:30,Park,A\n2027-04-20,17:00,Gym,B')
  const config=infer(source)
  assert.deepEqual(config,{header:-1,kind:'schedule'})
  const data=interpret({rows:source},{...config,mapping:['date','time','venue','opponent']})
  assert.equal(data.length,2)
  assert.equal(data[0].number,1)
})
test('reject oversized, misquoted, binary and unsupported files',async()=>{
  assert.throws(()=>readText('A,B\n"broken,cell'))
  assert.throws(()=>readText('A,B\n\0,cell'))
  assert.throws(()=>readText('a'.repeat(4200)))
  assert.throws(()=>readText('a,'.repeat(100)))
  await assert.rejects(readFile({size:6*1024*1024,name:'a.xlsx'}))
  await assert.rejects(readFile({size:0,name:'a.xls'}))
})
test('Excel date system, noon, and fictitious leap day',()=>{
  const sheet={rows:[{number:1,values:['Date','Time']},{number:2,values:[60,0.5]},{number:3,values:[44927,0]}]}
  const options={kind:'schedule',header:0,mapping:['date','time']}
  const rows=interpret(sheet,options)
  assert.equal(rows[0].data.date,'')
  assert.equal(rows[0].data.time,'12:00')
  assert.equal(rows[1].data.date,'2023-01-01')
  assert.equal(rows[1].data.time,'00:00')
  assert.equal(interpret({...sheet,is1904:true},options)[0].data.date,'1904-03-01')
})
test('location changes apply only to matching included venues and never change court numbers',()=>{
  const rows=['Park','Park','Park','Park','Other'].map((venue,i)=>({data:{venue,city:i===2?'Elsewhere':'Town',court:String(i+1)},skip:i===3}))
  const matches=samePlace(rows,rows[0])
  assert.deepEqual(matches,[rows[1]])
  assert.throws(()=>correctPlace(matches,{}))
  correctPlace(matches,{venue:'Park Courts',address:'4 Example St',city:'Town'})
  assert.equal(rows[1].data.court,'2')
  assert.equal(rows[1].data.address,'4 Example St')
  assert.equal(rows[3].data.venue,'Park')
})
