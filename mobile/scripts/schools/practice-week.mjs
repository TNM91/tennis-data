const library={
 Serve:['serve-target-call','second-serve-routine-reps'],
 Return:['return-depth-lane','return-plus-one-recover'],
 Groundstrokes:['basket-forehand-crosscourt','defense-neutral-attack-rally'],
 'Net play':['volley-ready-split','approach-volley-close'],
 Footwork:['split-step-rhythm','split-step-rhythm'],
 'Doubles positioning':['middle-ball-rule','switch-call-drill']
}

// Records arrive newest first. A later assessment supersedes an earlier one for that skill.
export function practiceWeek(d){
 if(d.me.role!=='coach'||!d.supervised)return []
 const start=Date.parse(d.schoolDay+'T00:00Z')
 const levels=d.development.levels
 const latest=new Map()
 for(const r of d.records){
  if(r.kind!=='Assessment'||!levels.includes(r.level)||!Object.hasOwn(library,r.skill))continue
  if(!latest.has(r.student))latest.set(r.student,new Map())
  const bySkill=latest.get(r.student)
  if(!bySkill.has(r.skill))bySkill.set(r.skill,r)
 }
 const focus=new Map()
 for(const [id,bySkill] of latest){
  const record=[...bySkill.values()].sort((a,b)=>levels.indexOf(a.level)-levels.indexOf(b.level))[0]
  const drill=d.drills.find(x=>x.id===library[record.skill][Number(levels.indexOf(record.level)>=2)])
  if(drill)focus.set(id,{skill:record.skill,drill})
 }
 return d.events.filter(e=>{
  const date=Date.parse(e.starts.slice(0,10)+'T00:00Z')
  return date>=start&&date<start+7*86400000&&e.kind==='Practice'&&!e.cancelled&&!e.closed&&!e.started
 }).map(event=>{
  const going=new Set(event.answers.filter(r=>r.role==='athlete'&&r.answer==='Going').map(r=>r.actor))
  const players=d.roster.filter(m=>going.has(m.id))
  const groups=new Map(),unassessed=[]
  for(const player of players){
   const rec=focus.get(player.id)
   if(!rec){unassessed.push(player);continue}
   if(!groups.has(rec.drill.id))groups.set(rec.drill.id,{...rec,players:[]})
   groups.get(rec.drill.id).players.push(player)
  }
  return {event,going:players.length,groups:[...groups.values()],unassessed}
 })
}

// Keep the same group together across blocks of the same size, even with gaps in court numbers.
export function liveGroups(ids,courts,minimum,index){
 const players=[...new Set(ids)].sort()
 const open=[...new Set(courts)].sort((a,b)=>a-b)
 if(!Number.isInteger(minimum)||minimum<1)return []
 const count=Math.min(open.length,Math.floor(players.length/minimum))
 if(!count)return []
 const groups=Array.from({length:count},(_,i)=>({court:open[(i+index)%open.length],players:[]}))
 players.forEach((id,i)=>groups[i%count].players.push(id))
 return groups.sort((a,b)=>a.court-b.court)
}
