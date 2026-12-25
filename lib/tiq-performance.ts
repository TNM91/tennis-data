import {isValidCalendarDate} from './calendar-date'
import {courtAccountId} from './native-court-result-contract'
import {inferTiqBestOfThreeWinner,validateTiqTennisMatchScore} from './tiq-scoring'

// Separate from both the survey and the historical directory rating. Rebuild
// from eligible first-party results on each request so a correction is reversible.
export type Format='singles'|'doubles'
export type CourtEvidence={fixture:string;court:number;day:string;format:Format;a:string[];b:string[];score:string;winner:'A'|'B'}
export type RatingStep={day:string;court:number;won:boolean;change:number;after:number;repeat:boolean;
 opposition:'stronger'|'similar'|'lower';close:boolean}
export type Confidence='Provisional'|'Developing'|'Established'|'High confidence'
export type FormatRating={value:number|null;confidence:Confidence;count:number;opponents:number;
 partners:number;recent:number;history:RatingStep[]}
export type Performance={version:2;asOf:string;limited:boolean;overall:number|null;singles:FormatRating;doubles:FormatRating}
const dayMs=86400000
const age=(date:string,now:string)=>(Date.parse(now)-Date.parse(date))/dayMs
const clamp=(v:number)=>Math.max(1,Math.min(10,v))
const round=(v:number)=>Math.round(v*100)/100
const average=(values:number[])=>values.reduce((sum,n)=>sum+n,0)/values.length
const legal=(r:CourtEvidence,now:string)=>{
 if(!r||!courtAccountId(r.fixture)||!Number.isInteger(r.court)||r.court<1||r.court>30||
  typeof r.day!=='string'||!isValidCalendarDate(r.day)||age(r.day,now)<0||age(r.day,now)>=365||
  (r.format!=='singles'&&r.format!=='doubles')||typeof r.score!=='string'||r.score.length>64||
  (r.winner!=='A'&&r.winner!=='B')||inferTiqBestOfThreeWinner(r.score)!==r.winner)return false
 const size=r.format==='singles'?1:2
 return [r.a,r.b].every(side=>Array.isArray(side)&&side.length===size&&side.every(courtAccountId))&&
  new Set([...r.a,...r.b]).size===2*size
}
function eligibleRows(rows:CourtEvidence[],now:string){
 // Exact retries count once. Ambiguous court versions or the same player
 // assigned twice in one fixture/format are excluded from both calculations.
 const map=new Map<string,CourtEvidence>(),ambiguous=new Set<string>()
 for(const r of rows){
  if(!r||!courtAccountId(r.fixture))continue
  const key=r.fixture+':'+r.court
  if(!legal(r,now)){ambiguous.add(key);continue}
  const old=map.get(key)
  if(old&&[old.day,old.format,old.a,old.b,old.score,old.winner].join('|')!==[r.day,r.format,r.a,r.b,r.score,r.winner].join('|'))ambiguous.add(key)
  map.set(key,r)
 }
 const seats=new Map<string,string>()
 for(const [key,row] of map){
  for(const person of [...row.a,...row.b]){
   const slot=row.fixture+row.format+person,previous=seats.get(slot)
   if(previous){ambiguous.add(key);ambiguous.add(previous)}
   seats.set(slot,key)
  }
 }
 return [...map].filter(([key])=>!ambiguous.has(key)).sort(([ka,a],[kb,b])=>a.day.localeCompare(b.day)||ka.localeCompare(kb)).map(([,r])=>r)
}

function rate(rows:CourtEvidence[],owner:string,format:Format,now:string){
 const points=new Map<string,number>(),history:RatingStep[]=[],meetings=new Map<string,number>()
 const opponents=new Set<string>(),partners=new Set<string>(),days=new Set<string>()
 let squaredError=0,forecasts=0
 const rating=(id:string)=>points.get(id)??5.5
 const key=(x:string,y:string)=>[x,y].sort().join('/')
 for(const r of rows){
  if(r.format!==format)continue
  const teamA=average(r.a.map(rating)),teamB=average(r.b.map(rating))
  const expected=1/(1+10**((teamB-teamA)/3))
  const win=r.winner==='A',a=r.a.includes(owner),mine=a||r.b.includes(owner)
  if(mine&&[...r.a,...r.b].every(id=>points.has(id))){
   squaredError+=(Number(win)-expected)**2
   forecasts++
  }
  const sets=validateTiqTennisMatchScore(r.score,r.winner).parsedSets.filter(s=>s.kind!=='match_tiebreak')
  const games=sets.reduce((g,s)=>g+s.sideAGames+s.sideBGames,0)
  const margin=Math.abs(sets.reduce((g,s)=>g+s.sideAGames-s.sideBGames,0))/games
  const pairs=r.a.flatMap(x=>r.b.map(y=>key(x,y)))
  const repeats=average(pairs.map(k=>meetings.get(k)??0))
  for(const k of pairs)meetings.set(k,(meetings.get(k)??0)+1)
  const weight=(format==='doubles' ? .48 : .64)*(.8+Math.min(.4,margin))*2**(-age(r.day,now)/180)/Math.sqrt(1+repeats)
  const delta=weight*(Number(win)-expected),before=rating(owner)
  for(const x of r.a)points.set(x,clamp(rating(x)+delta))
  for(const x of r.b)points.set(x,clamp(rating(x)-delta))
  if(!mine)continue
  const gap=a?teamB-teamA:teamA-teamB
  for(const id of a?r.b:r.a)opponents.add(id)
  for(const id of a?r.a:r.b)if(id!==owner)partners.add(id)
  days.add(r.day)
  history.push({day:r.day,court:r.court,won:a===win,after:round(rating(owner)),change:round(rating(owner)-before),
   opposition:gap>.25?'stronger':gap<-.25?'lower':'similar',repeat:repeats>0,close:margin<=.12})
 }
 const count=history.length,recent=history.filter(s=>age(s.day,now)<90).length
 const confidence:Confidence=count<3||opponents.size<2||days.size<2||!recent?'Provisional':
  count<8||opponents.size<4||days.size<4||recent<3||format==='doubles'&&partners.size<2?'Developing':
  count>=16&&opponents.size>=8&&days.size>=8&&recent>=6&&(format==='singles'||partners.size>=3)?'High confidence':'Established'
 const summary:FormatRating={value:count?round(rating(owner)):null,confidence,count,recent,partners:partners.size,
   opponents:opponents.size,history:history.slice(-12).reverse()}
 return {summary,forecasts,squaredError}
}

export function evaluatePerformance(rows:CourtEvidence[],owner:string,asOf:string,limited=false){
 if(!courtAccountId(owner)||!isValidCalendarDate(asOf)||!Array.isArray(rows)||rows.length>1001)throw Error('Invalid rating input')
 const records=eligibleRows(rows,asOf)
 const single=rate(records,owner,'singles',asOf),pair=rate(records,owner,'doubles',asOf)
 const singles=single.summary,doubles=pair.summary
 if(limited)for(const result of [singles,doubles])result.confidence='Provisional'
 const total=singles.count+doubles.count
 const overall=total?round(((singles.value??0)*singles.count+(doubles.value??0)*doubles.count)/total):null
 const report:Performance={version:2,asOf,limited,overall,singles,doubles}
 // Offline validation only. Compare forecasts made before each result against
 // the same matches predicted at even odds. Never return the network to a phone.
 const forecasts=single.forecasts+pair.forecasts
 return {report,validation:{forecasts,brier:forecasts?(single.squaredError+pair.squaredError)/forecasts:null,baseline:.25}}
}
