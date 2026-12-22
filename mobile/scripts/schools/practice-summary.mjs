// Compare only the same player's ratings at the same drill.
export function practiceTrends(sessions,current){
 const key=(r,id)=>JSON.stringify([r.player.id,id])
 const records=new Map(),pending=new Map()
 for(const notes of sessions){
  for(const r of notes){
   const id=key(r,r.station)
   pending.delete(id)
   if(!records.has(id))records.set(id,[])
   records.get(id).push(r.rating)
  }
  // A new assignment requires a later session, even if the drill was rated today.
  for(const r of notes)if(r.follow)pending.set(key(r,r.follow),r)
 }
 const reviewed=[]
 for(const r of current){
  const id=key(r,r.station)
  const history=records.get(id)??[]
  const followUp=pending.delete(id)
  if(!history.length&&!followUp)continue
  const delta=r.rating-history.at(-1)
  const trend=!history.length?'First rating':delta>0?'Improved':delta<0?'Down':'Steady'
  reviewed.push({...r,trend,followUp,ratings:[...history.slice(-2),r.rating]})
 }
 reviewed.sort((a,b)=>a.rating-b.rating||a.player.display.localeCompare(b.player.display))
 return {reviewed,pending:[...pending.values()]}
}

// Only count people selected during the timed session. A missing check-in is not an absence.
export function practiceSummary(people,seen,selected,entries){
 const attended=people.filter(m=>seen.has(m.id))
 const current=new Set(selected)
 const left=attended.filter(m=>!current.has(m.id))
 const missing=people.filter(m=>!seen.has(m.id))
 const notes=entries.filter(r=>seen.has(r.player.id))
 const assessed=new Set(notes.map(r=>r.player.id))
 const unreviewed=attended.filter(m=>!assessed.has(m.id))
 const assignments=notes.filter(r=>r.follow)
 const honors=notes.filter(r=>r.honor)
 const focus=new Map()
 for(const r of notes){
  if(r.rating===2)continue
  if(!focus.has(r.station))focus.set(r.station,{station:r.station,players:[],needsReps:0})
  const item=focus.get(r.station)
  item.players.push(r.player)
  if(r.rating===0)item.needsReps++
 }
 const priorities=[...focus.values()].sort((a,b)=>b.needsReps-a.needsReps||b.players.length-a.players.length||a.station.localeCompare(b.station))
 return {attended,left,missing,notes,unreviewed,assignments,honors,priorities}
}
