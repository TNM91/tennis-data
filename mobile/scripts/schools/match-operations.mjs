// One physical court pool for both squads. A wave is a projection, never a start time.
const pending=line=>line.result==='Pending'
// Pick only a court the coach can actually score. Queued lines keep their place.
export function matchShortcut(state,totals){
 if(state.paused)return {action:'weather'}
 const open=state.lines.filter(pending)
 if(!open.length)return {action:'recap'}
 const ready=open.filter(l=>state.spots.get(l.key)?.wave===0&&!state.waiting?.has(l.key))
 const deciding=l=>totals[l.side].remaining===1&&totals[l.side].won===totals[l.side].lost
 const rank=l=>(deciding(l)?2:0)+Number(state.spots.get(l.key).active)
 const first=ready.sort((a,b)=>rank(b)-rank(a))[0]
 if(!first)return {action:'scores'}
 return {action:'court',line:first,spot:state.spots.get(first.key),deciding:deciding(first)}
}
export function courtPlan(lines,count,locks,first='Singles',previous=new Map(),waiting=new Set()){
 const open=lines.filter(pending)
 const spots=new Map(),waves=[]
 function seat(line,wave,court){
  const row=waves[wave]??={players:new Set(),courts:new Set()}
  row.courts.add(court)
  line.players.forEach(id=>row.players.add(id))
  spots.set(line.key,{wave,court,active:locks.has(line.key)})
 }
 for(const line of open){
  if(locks.has(line.key))seat(line,0,locks.get(line.key))
 }
 const queue=open.filter(l=>!locks.has(l.key))
 // Interleave varsity and JV so a full varsity card never monopolizes the courts.
 const bySide=[0,1].map(side=>queue.filter(l=>l.side===side)
  .sort((a,b)=>Number(b.format===first)-Number(a.format===first)||a.number-b.number))
 const order=Array.from({length:Math.max(...bySide.map(q=>q.length))},(_,i)=>bySide.map(q=>q[i])).flat().filter(Boolean)
 const ready=l=>previous.get(l.key)?.wave===0
 order.sort((a,b)=>Number(waiting.has(b.key))-Number(waiting.has(a.key))||Number(ready(b))-Number(ready(a)))
 for(const line of order){
  let wave=0
  while(waves[wave]&&(waves[wave].courts.size>=count||line.players.some(id=>waves[wave].players.has(id))))wave++
  const used=waves[wave]?.courts
  let court=previous.get(line.key)?.court
  if(!court||court>count||used?.has(court)){
   court=1
   while(used?.has(court))court++
  }
  seat(line,wave,court)
 }
 for(const line of open){
  const spot=spots.get(line.key)
  if(spot.wave===1){
   spot.after=open.filter(l=>spots.get(l.key).wave===0&&l.players.some(id=>line.players.includes(id))).map(l=>spots.get(l.key).court)
  }
 }
 return spots
}
export function canReopen(line,lines,locks,count){
 const court=locks.get(line.key)
 return !!court&&court<=count&&!lines.some(l=>l.key!==line.key&&pending(l)&&locks.has(l.key)&&
  (locks.get(l.key)===court||line.players.some(id=>l.players.includes(id))))
}

// Use only finished lines. A previously finished dual may also appear in the live session.
export function playingTime(groups,past,today=[]){
 const rows=new Map(groups.flatMap((group,side)=>group.map(p=>[p.id,{...p,side,played:0,singles:0,doubles:0,varsity:0,jv:0,scheduled:0}])))
 for(const line of [...past,...today]){
  for(const id of line.players){
   const row=rows.get(id)
   if(!row)continue
   if(pending(line)){row.scheduled++;continue}
   if(!['Won','Lost'].includes(line.result))continue
   row.played++
   row[line.format==='Singles'?'singles':'doubles']++
   row[line.side?'jv':'varsity']++
  }
 }
 return [...rows.values()].sort((a,b)=>a.played-b.played||a.scheduled-b.scheduled||a.display.localeCompare(b.display))
}

export function replacements({lines,out,side,locks,rows,going,arrived,scratched,pairs=[]}){
 const affected=lines.filter(l=>l.side===side&&l.players.includes(out)&&pending(l)&&!locks.has(l.key))
 const partners=affected.flatMap(l=>l.players.filter(id=>id!==out))
 const choices=[],conflicts=[]
 for(const row of rows){
  const id=row.id
  if(id===out||row.side!==side&&row.side!==2)continue
  // Reserve the entire dual for a substitute. Even a completed line can affect eligibility.
  const other=lines.find(l=>l.players.includes(id))
  const reason=scratched.has(id)?'Already out':other?(other.side?'JV':'Varsity')+' · '+other.format+' '+other.number:
   !going.has(id)?'No availability confirmed':''
  if(reason){conflicts.push({...row,reason});continue}
  const wins=pairs.filter(p=>p.ids.includes(id)&&partners.some(m=>p.ids.includes(m))).reduce((n,p)=>n+p.Won,0)
  choices.push({...row,here:arrived.has(id),wins})
 }
 choices.sort((a,b)=>Number(b.here)-Number(a.here)||b.wins-a.wins||a.played-b.played||a.display.localeCompare(b.display))
 return {affected,choices:affected.length?choices:[],conflicts}
}
