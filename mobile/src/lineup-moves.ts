import {formWeight} from './tiq-decisions'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamLineupPlayer} from '../../lib/team-match-replies-contract'
import type {seasonStats} from './team-season'

type Pairs=ReturnType<typeof seasonStats>['pairs']
export function partnerOptions(courts:MatchLineupCourt[],index:number,roster:TeamLineupPlayer[],pairs:Pairs){
 const court=courts[index]
 if(court?.format!=='doubles')return []
 const available=new Set(roster.filter(p=>p.choice==='in').map(p=>p.id))
 courts.forEach((other,i)=>{if(index!==i)for(const id of other.players)available.delete(id)})
 const required=court.players.filter(id=>available.has(id))
 if(required.length===2)return []
 return pairs.filter(p=>p.wins>0&&p.ids[0]!==p.ids[1]&&p.ids.every(id=>available.has(id))&&required.every(id=>p.ids.includes(id)))
  .sort((a,b)=>formWeight(b.wins,b.played)-formWeight(a.wins,a.played)||b.played-a.played)
  .map(p=>({...p,ids:required.length&&court.players.indexOf(required[0])!==p.ids.indexOf(required[0])?[...p.ids].reverse():p.ids}))
}

export function movePlayer(courts:MatchLineupCourt[],roster:TeamLineupPlayer[],player:string,destination:string){
 const source=courts.flatMap((c,i)=>c.players.map((id,j)=>({id,i,j}))).filter(s=>s.id===player)
 const eligible=(id:string)=>roster.some(p=>p.id===id&&p.choice!=='out')
 if(!player||source.length>1)return
 const next=structuredClone(courts),from=source[0]
 if(destination==='bench'){
  if(!from)return
  next[from.i].players[from.j]=''
  return next
 }
 if(!eligible(player)||!/^\d+:[01]$/.test(destination))return
 const [i,j]=destination.split(':').map(Number)
 const other=next[i]?.players[j]
 if(other===undefined||other===player)return
 if(from)next[from.i].players[from.j]=other&&eligible(other)?other:''
 next[i].players[j]=player
 return next
}

// Preserve every manual pick. Allocate only confirmed, unassigned teammates.
export function fillLineup(courts:MatchLineupCourt[],roster:TeamLineupPlayer[],stats:ReturnType<typeof seasonStats>,mode:'rotation'|'pairs'){
 const next=structuredClone(courts)
 const occupied=new Set(next.flatMap(c=>c.players))
 const pool=roster.filter(p=>p.choice==='in'&&!occupied.has(p.id))
  .sort((a,b)=>(stats.starts.get(a.id)??0)-(stats.starts.get(b.id)??0)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
 const open=next.flatMap(c=>c.players).filter(id=>!id).length
 const allowed=new Set((mode==='rotation'?pool.slice(0,open):pool).map(p=>p.id))
 const confirmed=roster.filter(p=>p.choice==='in').map(p=>p.id)
 const assign=(court:MatchLineupCourt,id:string)=>{
  const slot=court.players.indexOf('')
  if(slot>=0&&allowed.delete(id))court.players[slot]=id
 }
 // Complete a captain's half-filled pairs before starting new partnerships.
 for(const count of [1,0]){
  for(const court of next){
   if(court.format!=='doubles'||court.players.filter(Boolean).length!==count)continue
   const partner=court.players.find(Boolean)
   if(partner&&!confirmed.includes(partner))continue
   const pair=stats.pairs.find(p=>p.wins>0&&p.ids[0]!==p.ids[1]&&(!partner||p.ids.includes(partner))&&p.ids.every(id=>id===partner||allowed.has(id)))
   if(pair)for(const id of pair.ids)assign(court,id)
  }
 }
 for(const court of next){
  while(court.players.includes('')&&allowed.size)assign(court,allowed.values().next().value!)
 }
 return next
}
