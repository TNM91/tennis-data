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
 const seats=new Map<string,string>()
 for(const r of rows){
  if(!r||!courtAccountId(r.fixture))continue
  const key=r.fixture+':'+r.court
  if(!legal(r,now)){ambiguous.add(key);continue}
  const old=map.get(key)
  if(old&&[old.day,old.format,old.a,old.b,old.score,old.winner].join('|')!==[r.day,r.format,r.a,r.b,r.score,r.winner].join('|'))ambiguous.add(key)
  // Check every version. The last row received cannot erase a conflict
  // between an earlier version and a different court in the same fixture.
  map.set(key,r)
  for(const person of [...r.a,...r.b]){
   const slot=r.fixture+r.format+person,previous=seats.get(slot)
   if(previous&&previous!==key){ambiguous.add(key);ambiguous.add(previous)}
   seats.set(slot,key)
  }
 }
 return [...map].filter(([key])=>!ambiguous.has(key)).sort(([ka,a],[kb,b])=>a.day.localeCompare(b.day)||ka.localeCompare(kb)).map(([,r])=>r)
}

function rate(rows:CourtEvidence[],owner:string|null,format:Format,now:string){
 const points=new Map<string,number>(),history:RatingStep[]=[],meetings=new Map<string,number>()
 const opponents=new Set<string>(),partners=new Set<string>(),days=new Set<string>()
 const rating=(id:string)=>points.get(id)??5.5
 const expectation=(gap:number)=>1/(1+10**(gap/3))
 const key=(x:string,y:string)=>[x,y].sort().join('/')
 for(const r of rows){
  if(r.format!==format)continue
  const teamA=average(r.a.map(rating)),teamB=average(r.b.map(rating))
  const expected=expectation(teamB-teamA)
  const win=r.winner==='A'
  const sets=validateTiqTennisMatchScore(r.score,r.winner).parsedSets.filter(s=>s.kind!=='match_tiebreak')
  const games=sets.reduce((g,s)=>g+s.sideAGames+s.sideBGames,0)
  // The match winner can trail in total games. Never credit that deficit
  // as a dominant win, particularly after a deciding match tiebreak.
  const difference=sets.reduce((g,s)=>g+s.sideAGames-s.sideBGames,0)
  const margin=Math.max(0,win?difference:-difference)/games
  const pairs=r.a.flatMap(x=>r.b.map(y=>key(x,y)))
  const repeats=average(pairs.map(k=>meetings.get(k)??0))
  for(const k of pairs)meetings.set(k,(meetings.get(k)??0)+1)
  const weight=(format==='doubles' ? .48 : .64)*(.8+Math.min(.4,margin))*2**(-age(r.day,now)/180)/Math.sqrt(1+repeats)
  const delta=weight*(Number(win)-expected),before=owner?rating(owner):0
  for(const x of r.a)points.set(x,clamp(rating(x)+delta))
  for(const x of r.b)points.set(x,clamp(rating(x)-delta))
  if(!owner)continue
  const a=r.a.includes(owner)
  if(!a&&!r.b.includes(owner))continue
  const gap=a?teamB-teamA:teamA-teamB
  for(const id of a?r.b:r.a)opponents.add(id)
  for(const id of a?r.a:r.b)if(id!==owner)partners.add(id)
  days.add(r.day)
  history.push({day:r.day,court:r.court,won:a===win,after:round(rating(owner)),change:round(round(rating(owner))-round(before)),
   opposition:gap>.25?'stronger':gap<-.25?'lower':'similar',repeat:repeats>0,close:Math.abs(difference)/games<=.12})
 }
 const count=history.length,recent=history.filter(s=>age(s.day,now)<90).length
 const confidence:Confidence=count<3||opponents.size<2||days.size<2||!recent?'Provisional':
  count<8||opponents.size<4||days.size<4||recent<3||format==='doubles'&&partners.size<2?'Developing':
  count>=16&&opponents.size>=8&&days.size>=8&&recent>=6&&(format==='singles'||partners.size>=3)?'High confidence':'Established'
 const summary:FormatRating={value:count&&owner?round(rating(owner)):null,confidence,count,recent,partners:partners.size,
   opponents:opponents.size,history:history.slice(-12).reverse()}
 return {summary,forecast:(r:CourtEvidence)=>expectation(average(r.b.map(rating))-average(r.a.map(rating)))}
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
 return {report}
}

// Offline only. The route calls evaluatePerformance and never runs a season
// replay or returns forecasts. Each replay input represents one bounded season.
export function replaySeason(rows:CourtEvidence[],asOf:string){
 if(!isValidCalendarDate(asOf)||!Array.isArray(rows)||rows.length>1001)throw Error('Invalid season')
 const records=eligibleRows(rows,asOf)
 function review(format:Format){
  const matches=records.filter(r=>r.format===format)
  const starts=new Map<string,number>(),wins=new Map<string,number>()
  const pairs=new Set<string>()
  const key=(side:string[])=>side.slice().sort().join('/')
  const record=(id:string)=>((wins.get(id)??0)+2)/((starts.get(id)??0)+4)
  const bucket=()=>({n:0,tiq:0,record:0})
  const total=bucket(),early=bucket(),regular=bucket(),experienced=bucket(),newPair=bucket(),returning=bucket()
  for(let i=0;i<matches.length;){
   const start=i,day=matches[i].day
   while(i<matches.length&&matches[i].day===day)i++
   const today=matches.slice(start,i)
   // Use the rating as of the match date. Even the first match of a
   // doubleheader stays out of the history used for the second.
   const {forecast}=rate(matches.slice(0,start),null,format,day)
   for(const r of today){
    const least=Math.min(...[...r.a,...r.b].map(id=>starts.get(id)??0))
    if(!least)continue
    const expected=forecast(r),actual=Number(r.winner==='A')
    const a=average(r.a.map(record)),b=average(r.b.map(record))
    const baseline=a*(1-b)/(a*(1-b)+b*(1-a))
    const cohorts=[total,least<5?early:least<12?regular:experienced]
    if(format==='doubles')cohorts.push(pairs.has(key(r.a))&&pairs.has(key(r.b))?returning:newPair)
    for(const c of cohorts){
     c.n++
     c.tiq+=(actual-expected)**2
     c.record+=(actual-baseline)**2
    }
   }
   for(const r of today){
    for(const id of [...r.a,...r.b])starts.set(id,(starts.get(id)??0)+1)
    for(const id of r.winner==='A'?r.a:r.b)wins.set(id,(wins.get(id)??0)+1)
    if(format==='doubles'){pairs.add(key(r.a));pairs.add(key(r.b))}
   }
  }
  const result=(c:ReturnType<typeof bucket>)=>({
   forecasts:c.n,brier:c.n?c.tiq/c.n:null,record:c.n?c.record/c.n:null,even:c.n ? .25 : null
  })
  return {...result(total),courts:matches.length,coldStarts:matches.length-total.n,
   early:result(early),regular:result(regular),experienced:result(experienced),
   ...(format==='doubles'?{newPair:result(newPair),returning:result(returning)}:{})}
 }
 return {singles:review('singles'),doubles:review('doubles')}
}
