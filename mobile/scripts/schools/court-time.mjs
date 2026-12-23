// Session keys make repeated recaps idempotent. No attendance or evaluation is inferred.
const practices=new Map()
export function recordPractice(id,ledger,attended=[]){
 practices.set(id,new Map([...Array.from(attended,key=>[key,0]),...ledger.totals]))
}
export function practiceParticipants(){
 return new Set([...practices.values()].flatMap(m=>[...m.keys()]))
}
export function removePractice(id){
 practices.delete(id)
}
export function practiceMinutes(id){
 let minutes=0,count=0
 for(const totals of practices.values()){
  const time=totals.get(id)
  if(time>0){minutes+=time;count++}
 }
 return {minutes:Math.round(minutes*10)/10,count}
}
export function opportunities(rows){
 return rows.map(p=>({...p,...practiceMinutes(p.id)})).sort((a,b)=>a.played-b.played||a.minutes-b.minutes||a.scheduled-b.scheduled||a.display.localeCompare(b.display))
}
