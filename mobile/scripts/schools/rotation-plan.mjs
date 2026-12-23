import {maxPlayers,maxCourts} from './school-roster.mjs'

// Use elapsed wall time so a suspended WebView can catch up without replaying ticks.
export function practicePhase(rounds,elapsedMs){
 const last=rounds.at(-1)
 const cool=(last.start+last.minutes)*60000
 const elapsed=Math.max(0,elapsedMs)
 if(elapsed>=cool+300000)return {name:'Practice complete',left:0,index:null}
 if(elapsed>=cool)return {name:'Cool-down',left:cool+300000-elapsed,index:null}
 if(elapsed<600000)return {name:'Warm-up',left:600000-elapsed,index:0}
 const index=rounds.findIndex(r=>(r.start+r.minutes)*60000>elapsed)
 const r=rounds[index]
 return {name:'Round '+(index+1)+' of '+rounds.length,left:(r.start+r.minutes)*60000-elapsed,index}
}
const stations=['return-depth-lane','serve-1-partner','crosscourt-consistency','volley-ready-split','approach-volley-close','30-30-pressure-game','return-plus-one-recover','volley-punch-target','serve-target-call','defense-neutral-attack-rally']
// Each group visits every court. Pick drills that even the smallest group can run.
export function applyPracticeFocus(rounds,summary,drills){
 const groups=rounds[0].stations
 const minimum=Math.min(...groups.map(g=>g.players.length))
 const courts=groups.filter(g=>g.court).length
 const slots=rounds[0].wave?courts:courts*rounds.length/groups.length
 const picks=new Map()
 function add(id,players,reason){
  const drill=drills.find(d=>d.id===id)
  if(!drill||drill.players>minimum||(id==='split-step-rhythm'&&!summary.target)||picks.size>=slots&&!picks.has(id))return
  if(!picks.has(id))picks.set(id,{drill,reason,names:new Map()})
  const pick=picks.get(id)
  if(pick.reason===reason)for(const p of players)pick.names.set(p.id,p.display)
 }
 for(const item of summary.priorities)add(item.station,item.players,'More reps')
 for(const item of summary.assignments)add(item.follow,[item.player],'Follow-up')
 const sequence=[...new Set([...picks.keys(),...stations])]
 // Start the most relevant group at the first drill, preserving the full rotation.
 const first=picks.values().next().value
 const hits=groups.map(g=>g.players.filter(p=>first?.names.has(p.id)).length)
 const shift=hits.indexOf(Math.max(...hits))
 rounds.forEach((round,i)=>{
  const offset=round.wave?0:Math.floor(i/groups.length)*courts
  const teams=round.stations.map(g=>g.players)
  round.stations.forEach((g,j)=>{
   if(!round.wave)g.players=teams[(j+shift)%teams.length]
   if(g.court)g.drill=sequence[offset+g.court-1]
  })
 })
 return [...picks.values()]
}
export function makeRotation(players,courts,minutes){
 if(!Number.isInteger(courts)||courts<1||courts>maxCourts||![60,75,90,120].includes(minutes))throw Error('Invalid practice settings')
 if(players.length<2||players.length>maxPlayers||new Set(players.map(p=>p.id)).size!==players.length)throw Error('Choose 2–'+maxPlayers+' different players')
 // For large groups, keep players on court for consecutive turns in one wave.
 const waves=players.length>24?Math.ceil(players.length/(courts*4)):1
 // Spread extra players across waves before filling the next court in each wave.
 const count=waves>1?waves*courts:Math.max(Math.ceil(players.length/4),Math.min(courts,Math.floor(players.length/2)))
 const groups=Array.from({length:count},()=>[])
 players.forEach((p,i)=>{
  const slot=i%count
  const position=Math.floor(i/count)%2?count-1-slot:slot
  const group=waves>1?(position%waves)*courts+Math.floor(position/waves):position
  groups[group].push(p)
 })
 const work=minutes-15
 const turns=Math.min(courts,Math.max(1,Math.floor(work/(8*waves))))
 const rounds=waves>1?turns*waves:Math.ceil(3/count)*count
 return Array.from({length:rounds},(_,i)=>{
  const start=10+Math.floor(i*work/rounds)
  if(waves>1){
   const wave=Math.floor(i/turns),turn=i%turns
   return {wave:wave+1,waves,turns,start,minutes:10+Math.floor((i+1)*work/rounds)-start,
    stations:groups.map((_,j)=>{
     const active=j<courts
     const group=active?(j+turn)%courts:j
     return {court:active?j+1:null,drill:active?stations[j]:'split-step-rhythm',players:groups[(group+wave*courts)%count]}
    })}
  }
  return {start,minutes:10+Math.floor((i+1)*work/rounds)-start,stations:groups.map((_,j)=>({
   court:j<courts?j+1:null,drill:j<courts?stations[(j+Math.floor(i/count)*count)%stations.length]:'split-step-rhythm',
   players:groups[(j+count-i%count)%count]
  }))}
 })
}
