import {suggestLines} from './lineup.mjs'

export const standard={singles:2,doubles:2,both:false,scoring:'best'}
export const capacity=r=>r.singles+2*r.doubles
export const minimumPlayers=r=>r.both?Math.max(r.singles,2*r.doubles):capacity(r)
export function lines(slots,r=standard){
 return Array.from({length:r.singles+r.doubles},(_,i)=>{
  const s=i<r.singles,offset=s?i:r.singles+2*(i-r.singles)
  return {format:s?'Singles':'Doubles',number:s?i+1:i-r.singles+1,offset,
   players:slots.slice(offset,offset+(s?1:2)),result:'Pending'}
 })
}
export function uniqueSlots(slots,r){
 const used=new Set()
 return slots.map((id,i)=>{
  const key=(r.both&&i>=r.singles?'D:':'S:')+id
  if(!id||used.has(key))return ''
  used.add(key)
  return id
 })
}
export function resize(slots,old,r){
 const take=(start,n,limit)=>Array.from({length:n},(_,i)=>i<limit?slots[start+i]:'')
 return uniqueSlots([...take(0,r.singles,old.singles),...take(old.singles,r.doubles*2,old.doubles*2)],r)
}
export function place(slots,r,id,from,to){
 if(!id||to<0||to>=slots.length||!Number.isInteger(to)||from>=0&&slots[from]!==id)return slots
 const next=slots.slice()
 const cross=r.both&&from>=0&&(from<r.singles)!==(to<r.singles)
 if(from>=0&&!cross)next[from]=slots[to]
 next[to]=id
 // A cross-discipline assignment keeps the player's other line.
 return uniqueSlots(next,r).every((v,i)=>v===next[i])?next:slots
}
export function singlesRank(d,id){
 return (d.matchDay?.ladder?.positions??[]).indexOf(id)+1
}
export function buildLineup(d,event,current,pairsFirst=false,r=standard,opportunities=false){
 if(!d.supervised||d.me.role!=='coach'||event.kind!=='Dual'||event.cancelled||event.dual?.final)return current.slice()
 const pool=d.roster.filter(m=>event.answers.some(a=>a.actor===m.id&&a.answer==='Going'))
 const slots=uniqueSlots(current.map(id=>pool.some(m=>m.id===id)?id:''),r)
 const rows=lines(slots,r)
 const order=pairsFirst?[...rows.slice(r.singles),...rows.slice(0,r.singles)]:rows
 // Finish partial pairs first, so a lone partner isn't stranded by a shortage.
 const partial=order.filter(row=>row.format==='Doubles'&&row.players.filter(Boolean).length===1)
 for(const row of new Set([...partial,...order])){
  if(row.players.every(Boolean))continue
  const single=row.format==='Singles'
  const used=!r.both?slots:single?slots.slice(0,r.singles):slots.slice(r.singles)
  const roster=pool.filter(m=>!used.includes(m.id)||row.players.includes(m.id))
  if(single&&!opportunities){
   const ranked=roster.filter(m=>singlesRank(d,m.id)).sort((a,b)=>singlesRank(d,a.id)-singlesRank(d,b.id))
   if(ranked.length){slots[row.offset]=ranked[0].id;continue}
  }
  const pick=suggestLines({...d,roster},event,[row],opportunities)[0]
  if(pick)slots.splice(row.offset,row.players.length,...pick.players)
 }
 return slots
}

export function lineReason(d,event,row){
 if(!row.players.every(Boolean))return ''
 const roster=d.roster.filter(m=>row.players.includes(m.id))
 const pick=suggestLines({...d,roster},event,[{...row,players:row.players.map(()=>'')}])[0]
 if(!pick)return ''
 if(row.format==='Doubles')return pick.reason
 const rank=singlesRank(d,row.players[0])
 return (rank?'Ladder #'+rank:'Unranked')+' · '+pick.reason
}
