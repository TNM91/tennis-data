const stations=['return-depth-lane','serve-1-partner','crosscourt-consistency','volley-ready-split','approach-volley-close','30-30-pressure-game']
export function makeRotation(players,courts,minutes){
 if(!Number.isInteger(courts)||courts<1||courts>6||![60,75,90,120].includes(minutes))throw Error('Invalid practice settings')
 if(players.length<2||players.length>24||new Set(players.map(p=>p.id)).size!==players.length)throw Error('Choose 2–24 different players')
 // Distribute the two squads in a snake pattern. Each group visits every station.
 const count=Math.max(Math.ceil(players.length/4),Math.min(courts,Math.floor(players.length/2)))
 const groups=Array.from({length:count},()=>[])
 players.forEach((p,i)=>{
  const slot=i%count
  groups[Math.floor(i/count)%2?count-1-slot:slot].push(p)
 })
 const rounds=Math.ceil(3/count)*count
 const work=minutes-15
 return Array.from({length:rounds},(_,i)=>{
  const start=10+Math.floor(i*work/rounds)
  return {start,minutes:10+Math.floor((i+1)*work/rounds)-start,stations:groups.map((_,j)=>({
   court:j<courts?j+1:null,drill:j<courts?stations[(j+Math.floor(i/count)*count)%stations.length]:'split-step-rhythm',
   players:groups[(j+count-i%count)%count]
  }))}
 })
}
