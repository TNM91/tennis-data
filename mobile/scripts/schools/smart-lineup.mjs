import {suggestLines} from './lineup.mjs'

export const lines=slots=>[slots.slice(0,1),slots.slice(1,2),slots.slice(2,4),slots.slice(4,6)].map(players=>({
 format:players.length===1?'Singles':'Doubles',players,result:'Pending'
}))
export const offsets=[0,1,2,4]
export function singlesRank(d,id){
 return (d.matchDay?.ladder?.positions??[]).indexOf(id)+1
}
export function buildLineup(d,event,current,pairsFirst=false){
 if(!d.supervised||d.me.role!=='coach'||event.kind!=='Dual'||event.cancelled||event.dual?.final)return current.slice()
 const pool=d.roster.filter(m=>event.answers.some(a=>a.actor===m.id&&a.answer==='Going'))
 const slots=current.map((id,i)=>pool.some(m=>m.id===id)&&current.indexOf(id)===i?id:'')
 const order=pairsFirst?[2,3,0,1]:[0,1,2,3]
 // Finish partial pairs first, so a lone partner isn't stranded by a shortage.
 const partial=order.filter(i=>i>=2&&lines(slots)[i].players.filter(Boolean).length===1)
 for(const i of [...partial,...order]){
  const row=lines(slots)[i]
  if(row.players.every(Boolean))continue
  const roster=pool.filter(m=>!slots.includes(m.id)||row.players.includes(m.id))
  if(i<2){
   const ranked=roster.filter(m=>singlesRank(d,m.id)).sort((a,b)=>singlesRank(d,a.id)-singlesRank(d,b.id))
   if(ranked.length){slots[i]=ranked[0].id;continue}
  }
  const pick=suggestLines({...d,roster},event,[row])[0]
  if(pick)slots.splice(offsets[i],row.players.length,...pick.players)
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
