import {resize,standard} from './smart-lineup.mjs'

// Keep current squad members in place before filling from overflow or alternates.
export function allocateSquads(groups,size,varsity){
 if(!Number.isInteger(size)||!Number.isInteger(varsity)||size<2||size>groups.flat().length||varsity<1||varsity>size)throw Error('Choose a valid team size.')
 const limits=[varsity,size-varsity]
 const next=limits.map((n,i)=>groups[i].slice(0,n))
 const pool=[...groups[0].slice(varsity),...groups[1].slice(size-varsity),...groups[2]]
 next.forEach((s,i)=>s.push(...pool.splice(0,limits[i]-s.length)))
 return [...next,pool]
}

export function seasonLineup(saved,groups,rules){
 const plans=rules.map((rule,i)=>{
  const eligible=new Set(groups[i].map(m=>m.id))
  const existing=(saved?.plans[i]??[]).map(id=>eligible.has(id)?id:'')
  return resize(existing,saved?.rules[i]??standard,rule)
 })
 const changes=(saved?.plans.flat().filter(Boolean).length??0)-plans.flat().filter(Boolean).length
 return {draft:{plans,rules,available:new Set(saved?.available)},changes}
}

export function seasonDates(start,weeks=1){
 return Array.from({length:7*weeks},(_,i)=>new Date(Date.parse(start+'T00:00Z')+i*86400000).toISOString().slice(0,10))
}
export function practiceWindow(d){
 const remaining=d.expires-Date.parse(d.schoolDay+'T00:00Z')
 // A practice needs at least an hour, including on the final day.
 const days=Math.floor((remaining-3600000)/86400000)+1
 return seasonDates(d.schoolDay,Math.ceil(days/7)).slice(0,days)
}
export function practiceDrafts(d,groups,week,existing){
 const dates=seasonDates(d.schoolDay,week.weeks??1)
 const drafts=new Map([...existing].filter(([,p])=>!p.fromSetup))
 const kept=drafts.size
 const players=groups.slice(0,2).flat()
 const conflicts=[]
 for(const [index,date] of dates.entries()){
  if(!week.days.includes(dates[index%7])||drafts.has(date))continue
  const events=d.events.filter(e=>e.starts.startsWith(date)&&!e.cancelled&&!e.closed)
  const blocked=new Set(events.flatMap(e=>e.kind==='Practice'?e.answers.filter(a=>a.answer==='Unavailable').map(a=>a.actor):[]))
  const ids=players.filter(p=>!blocked.has(p.id)).map(p=>p.id)
  if(ids.length<2){conflicts.push({date,reason:'Too few available players'});continue}
  if(events.some(e=>e.kind==='Dual'))conflicts.push({date,reason:'Match day · Check times'})
  const station='return-depth-lane'
  drafts.set(date,{ids,station,skill:d.drills.find(x=>x.id===station).title,time:week.time,courts:week.courts,minutes:week.minutes,fromSetup:true})
 }
 return {drafts,kept,conflicts}
}
