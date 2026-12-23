import {makeRotation} from './rotation-plan.mjs'

// The preview and the live clock both use the same station intervals.
// Only count on-court time, even when a roster changes halfway through a round.
export function courtMinutes(rounds,from=0,until=Infinity){
 const minutes=new Map()
 for(const {start,minutes:length,stations} of rounds){
  const time=Math.max(0,Math.min(until,start+length)-Math.max(start,from))
  for(const {players,court} of stations)for(const {id} of players)
   minutes.set(id,(minutes.get(id)??0)+(court?time:0))
 }
 return minutes
}
export function accountForPlay(ledger,rounds,elapsed){
 const until=Math.max(ledger.through,elapsed/60000)
 for(const [id,time] of courtMinutes(rounds,ledger.through,until)){
  if(time)ledger.totals.set(id,(ledger.totals.get(id)??0)+time)
 }
 ledger.through=until
}
const names=['Varsity','JV','Development']
export function schedules(players,courts,minutes,squads,{start,staff,slots,span}){
 if(!players.length||players.length<2||!courts)return []
 if(![start,staff,slots,span].every(Number.isInteger)||start<0||start>=1440||staff<1||span<1||slots<1)return []
 const pool=new Map(players.map(p=>[p.id,p]))
 const teams=squads.map((members,i)=>{
  const list=members.filter(m=>pool.delete(m.id))
  return {name:names[i],players:list}
 })
 teams.push({name:'Extra group',players:[...pool.values()]})
 const options=[['full','Full team',[{name:'All players',players}]]]
 if(players.length>=4){
  const half=Math.ceil(players.length/2)
  options.push(['split','Two sessions',[{name:'Group A',players:players.slice(0,half)},{name:'Group B',players:players.slice(half)}]])
 }
 const distinct=teams.filter(g=>g.players.length)
 if(distinct.length>1)options.push(['squads','By squad',distinct])
 const plans=options.map(([key,title,groups])=>{
  const blocks=groups.map(({name,players:list},i)=>{
   const at=start+i*(minutes+10)
   const common={name,at,end:at+minutes,players:list}
   if(list.length<2)return {...common,minimum:0,maximum:0,load:0,required:0,issue:'Needs a hitting partner'}
   const rounds=makeRotation(list,courts,minutes)
   const times=[...courtMinutes(rounds).values()]
   const active=rounds[0].stations.filter(s=>s.court).length
   const off=list.length>active*4||rounds[0].stations.some(s=>!s.court)
   const required=Math.ceil(active/span)+Number(off)
   const load=Math.round(times.reduce((a,b)=>a+b,0)*100/(4*courts*(minutes-15)))
   return {...common,active,off,required,load,minimum:Math.min(...times),maximum:Math.max(...times)}
  })
  const required=Math.max(...blocks.map(b=>b.required))
  const issue=blocks.some(b=>b.issue)?'A group needs a partner':blocks.length>slots?'Needs more time slots':
   blocks.at(-1).end>1440?'Ends after midnight':required>staff?'Short by '+(required-staff)+' staff':''
  return {key,title,blocks,issue,required,minimum:Math.min(...blocks.map(b=>b.minimum)),maximum:Math.max(...blocks.map(b=>b.maximum))}
 })
 // Prefer more playing time for the least-served player. Ties use fewer sessions.
 const best=plans.filter(p=>!p.issue).sort((a,b)=>b.minimum-a.minimum||a.blocks.length-b.blocks.length)[0]
 if(best)best.recommended=true
 return plans
}

export function coverageFor(open,coaches,off,span){
 const assignments=coaches.map(c=>({...c,courts:[],zone:false}))
 const missing=[]
 if(off&&assignments.length)assignments.at(-1).zone=true
 const available=assignments.filter(a=>!a.zone)
 open.forEach((court,i)=>{
  const person=available[Math.floor(i/span)]
  if(person)person.courts.push(court)
  else missing.push(court)
 })
 return {assignments,missing}
}
