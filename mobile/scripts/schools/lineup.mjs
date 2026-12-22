import {seasonStats} from './season-stats.mjs'
// Use the coach's existing squad view only. Nothing is published by this helper.
export function suggestLines(d,event,rows,opportunities=false){
 if(d.me.role!=='coach'||!d.supervised||event.kind!=='Dual'||event.cancelled||event.dual?.final)return []
 const confirmed=new Set(event.answers.filter(a=>a.answer==='Going').map(a=>a.actor))
 const pool=d.roster.map(m=>m.id).filter(id=>confirmed.has(id))
 const records={Singles:new Map(),Doubles:new Map(),pairs:new Map()}
 const pairKey=(a,b)=>JSON.stringify([a,b].sort())
 const strengths=new Map()
 for(const r of d.records||[]){
  if(r.kind!=='Assessment'||!['Net play','Return','Groundstrokes'].includes(r.skill))continue
  const key=r.student+'/'+r.skill
  if(!strengths.has(key))strengths.set(key,['Match ready','Under pressure'].includes(r.level))
 }
 const balance=(a,b)=>strengths.get(a+'/Net play')&&(strengths.get(b+'/Return')||strengths.get(b+'/Groundstrokes'))
 function record(table,id){
  if(!table.has(id))table.set(id,{won:0,lost:0})
  return table.get(id)
 }
 for(const e of d.events){
  if(!e.dual?.final||e.cancelled||e.starts>=event.starts)continue
  for(const line of e.dual.lines){
   const result=line.result==='Won'?'won':'lost'
   for(const id of line.players)record(records[line.format],id)[result]++
   if(line.format==='Doubles')record(records.pairs,pairKey(...line.players))[result]++
  }
 }
 // A neutral starting record keeps one win from outweighing a strong season.
 const rating=r=>(r.won+2)/(r.won+r.lost+4)
 const display=r=>r.won+'–'+r.lost
 const form=new Map(pool.map(id=>[id,seasonStats(d,id,event.starts)]))
 function recent(id){
  const {form:r,attendance:a}=form.get(id)
  return (r.won+2)/(r.played+4)*.16+(a.total?a.present/a.total:.5)*.04
 }
 const used={Singles:new Set(),Doubles:new Set()}
 rows.forEach(row=>row.players.filter(Boolean).forEach(id=>used[row.format].add(id)))
 const proposals=[]
 // Fill a missing partner before allocating complete pairs.
 const order=rows.map((row,index)=>({row,index,empty:row.players.filter(id=>!id).length}))
 for(const {row,index,empty} of order.sort((a,b)=>a.empty-b.empty)){
  if(!empty||row.result!=='Pending'||row.players.some(id=>id&&!confirmed.has(id)))continue
  const available=pool.filter(id=>!used[row.format].has(id))
  const workload=id=>{
   const s=record(records.Singles,id),d=record(records.Doubles,id)
   return s.won+s.lost+d.won+d.lost+Number(used.Singles.has(id))+Number(used.Doubles.has(id))
  }
  const load=new Map(pool.map(id=>[id,workload(id)]))
  const fixed=row.players.find(Boolean)
  let best
  function consider(a,b){
   const ra=record(records[row.format],a)
   let score=rating(ra),reason=ra.won+ra.lost?display(ra)+' singles':'No singles results yet'
   if(b){
    const rb=record(records.Doubles,b)
    const pair=records.pairs.get(pairKey(a,b))
    score=(score+rating(rb))/2
    if(pair)score=score*0.6+rating(pair)*0.4
    reason=pair?display(pair)+' together':ra.won+ra.lost+rb.won+rb.lost?'New pairing · '+display(ra)+' and '+display(rb)+' in doubles':'New pairing · No doubles results yet'
    if(balance(a,b)||balance(b,a)){score+=0.04;reason+=' · Complementary net and baseline skills'}
   }
   // For equal scores, spread opportunities across the squad. A fixed partner is constant.
   score=score*.8+(b?(recent(a)+recent(b))/2:recent(a))
   const appearances=(load.get(a)||0)+(load.get(b)||0)
   const preferLoad=best&&opportunities&&appearances!==best.appearances
   if(!best||(preferLoad?appearances<best.appearances:score>best.score||score===best.score&&appearances<best.appearances)){
    best={score,appearances,reason,players:b?[a,b]:[a]}
   }
  }
  available.forEach((id,i)=>{
   if(row.format==='Singles')consider(id)
   else if(fixed){if(row.players[0])consider(fixed,id);else consider(id,fixed)}
   else for(let j=i+1;j<available.length;j++)consider(id,available[j])
  })
  if(!best)continue
  best.players.forEach(id=>used[row.format].add(id))
  proposals.push({index,players:best.players,reason:best.reason})
 }
 return proposals.sort((a,b)=>a.index-b.index)
}
