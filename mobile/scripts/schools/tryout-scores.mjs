// No rating is inferred for a missing observation. Rank only complete ballots.
export function tryoutScores(roster,skills,staff,ballots){
 const rows=roster.map((player,i)=>{
  const votes=staff.map(c=>ballots.get(c.id)?.get(player.id)??[])
  const complete=votes.filter(v=>skills.every((_,j)=>[1,2,3,4].includes(v[j])))
  const ready=skills.length>0&&new Set(staff.map(c=>c.id)).size===2&&complete.length===2
  const total=ready?complete.reduce((sum,v)=>sum+skills.reduce((s,_,j)=>s+v[j],0),0):null
  const review=ready?skills.filter((_,j)=>Math.abs(votes[0][j]-votes[1][j])>=2):[]
  return {player,number:i+1,votes,ready,completed:complete.length,review,total,average:ready?total/(skills.length*2):null}
 }).sort((a,b)=>(b.total??0)-(a.total??0)||a.number-b.number)
 let rank=0
 rows.forEach((r,i)=>{
  if(r.ready){
   if(r.total!==rows[i-1]?.total)rank=i+1
   r.rank=rank
  }
 })
 return rows
}
