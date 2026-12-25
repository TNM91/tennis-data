// Local synthetic exercise only. There is no database, file or network input.
import assert from 'node:assert/strict'
import {evaluatePerformance,replaySeason,type CourtEvidence,type Format} from '../lib/tiq-performance'

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const day=(week:number)=>new Date(Date.UTC(2026,6,2+week*7)).toISOString().slice(0,10)
const players=Array.from({length:24},(_,i)=>i+1)
const modes=['steady','changing','even'] as const
const weeks=24

// Generate games from relative skill, independently of TiQ and its weights.
// Repeat pairings on alternate dates to exercise both partner cohorts.
function generate(mode:typeof modes[number]){
 let seed=741029
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/2**32
 }
 function shuffle<T>(input:T[]){
  const list=input.slice()
  for(let i=list.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1))
   const item=list[j];list[j]=list[i];list[i]=item
  }
  return list
 }
 const courts:CourtEvidence[]=[]
 let pairs:number[][]=[]
 for(let week=0;week<weeks;week++){
  const ability=(n:number)=>{
   const base=(n-12.5)/12
   if(mode==='even')return 0
   if(mode==='changing'&&week>=weeks/2)return Math.max(-1,Math.min(1,base+(n%2?1:-1)))
   return base
  }
  function play(a:number[],b:number[]){
   const strength=(side:number[])=>side.reduce((sum,n)=>sum+ability(n),0)/side.length
   const chance=.5+.105*(strength(a)-strength(b))
   let wins=0,losses=0
   const sets:string[]=[]
   while(wins<2&&losses<2){
    let left=0,right=0
    do{if(random()<chance)left++;else right++}
    while(Math.max(left,right)<6||Math.abs(left-right)<2&&Math.max(left,right)<7)
    sets.push(left+'-'+right)
    if(left>right)wins++;else losses++
   }
   courts.push({fixture:id(1000+courts.length),court:1,day:day(week),format:a.length===1?'singles':'doubles',
    a:a.map(id),b:b.map(id),score:sets.join(' '),winner:wins===2?'A':'B'})
  }
  const singles=shuffle(players)
  for(let i=0;i<players.length;i+=2)play([singles[i]],[singles[i+1]])
  if(week%2===0){
   const roster=shuffle(players)
   pairs=Array.from({length:12},(_,i)=>roster.slice(i*2,i*2+2))
  }
  pairs=shuffle(pairs)
  for(let i=0;i<pairs.length;i+=2)play(pairs[i],pairs[i+1])
 }
 return courts
}

function example(rows:CourtEvidence[],format:Format){
 const member=id(9)
 const matches=rows.filter(r=>r.format===format&&[...r.a,...r.b].includes(member))
 const change=matches[7]
 const correction:CourtEvidence={...change,winner:change.winner==='A'?'B':'A',
  score:change.score.split(' ').map(s=>s.split('-').reverse().join('-')).join(' ')}
 const revised=rows.map(r=>r===change?correction:r)
 return matches.map((m,i)=>{
  // Replay each week's then-current estimate, retaining the earlier snapshots.
  const original=evaluatePerformance(rows,member,m.day).report[format]
  const fixed=evaluatePerformance(revised,member,m.day).report[format]
  assert.equal(original.count,i+1)
  assert.equal(fixed.count,i+1)
  if(i<7)assert.deepEqual(original,fixed)
  if(i===7)assert.notEqual(original.value,fixed.value)
  const sideA=m.a.includes(member)
  return {week:i+1,score:sideA?m.score:m.score.split(' ').map(s=>s.split('-').reverse().join('-')).join(' '),
   win:original.history[0].won,tiq:original.value,corrected:fixed.value,confidence:original.confidence}
 })
}

const reports=modes.map(mode=>{
 const rows=generate(mode),asOf=day(weeks-1)
 const replay=replaySeason(rows,asOf)
 assert.deepEqual(replaySeason([...rows].reverse(),asOf),replay)
 assert.deepEqual(replaySeason([...rows,...rows],asOf),replay)
 for(const format of ['singles','doubles'] as const){
  const r=replay[format],courts=players.length/(format==='singles'?2:4)
  assert.equal(r.courts,weeks*courts)
  assert.equal(r.coldStarts,courts)
  assert.equal(r.early.forecasts+r.regular.forecasts+r.experienced.forecasts,r.forecasts)
  if(format==='doubles'){
   assert.ok(r.newPair?.forecasts&&r.returning?.forecasts)
   assert.equal(r.newPair.forecasts+r.returning.forecasts,r.forecasts)
  }
 }
 return {mode,...replay}
})
if(process.argv.includes('--example')){
 const rows=generate('changing')
 console.log(JSON.stringify({singles:example(rows,'singles'),doubles:example(rows,'doubles')}))
}else console.log(JSON.stringify(reports,null,2))
