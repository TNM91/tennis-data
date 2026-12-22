function rate(marks){
 const present=marks.filter(m=>['Present','Late'].includes(m.status)).length
 return 100*present/marks.length
}
export function seasonPulse(d){
 if(d.me.role!=='coach'||!d.supervised||!d.matchDay)return null
 const names=new Map(d.roster.map(m=>[m.id,m.display]))
 const events=d.events.filter(e=>!e.cancelled).sort((a,b)=>a.starts.localeCompare(b.starts))
 const sessions=events.filter(e=>e.kind==='Practice'&&e.started)
  .map(e=>({...e,marks:e.attendance.filter(m=>names.has(m.student)&&['Present','Late','Excused','Absent'].includes(m.status))}))
  .filter(e=>e.marks.length).slice(-6)
 const trend=sessions.length===6?Math.round(rate(sessions.slice(3).flatMap(e=>e.marks))-rate(sessions.slice(0,3).flatMap(e=>e.marks))):null
 const bars=sessions.map(e=>({id:e.id,title:e.title,date:e.starts.slice(5,10).replace('-','/'),pct:Math.round(rate(e.marks)),count:e.marks.length}))
 const checks=[],gains=[]
 let reassessed=0
 for(const m of d.roster){
  const reasons=[],skills=[]
  const absent=sessions.slice(-3).filter(e=>e.marks.some(a=>a.student===m.id&&a.status==='Absent')).length
  if(absent>=2)reasons.push(absent+' missed practices')
  const records=d.records.filter(r=>r.student===m.id&&r.kind==='Assessment')
  let repeated=false
  for(const skill of d.development.skills){
   const levels=records.filter(r=>r.skill===skill).map(r=>d.development.levels.indexOf(r.level)).filter(n=>n>=0)
   if(levels.length<2)continue
   repeated=true
   if(levels[0]>levels.at(-1))skills.push(skill)
   if(levels[0]<levels[1])reasons.push('Revisit '+skill.toLowerCase())
  }
  if(repeated)reassessed++
  if(skills.length)gains.push({...m,skills})
  if(reasons.length)checks.push({...m,reasons,absent})
 }
 checks.sort((a,b)=>b.absent-a.absent||b.reasons.length-a.reasons.length)
 const results={Singles:[0,0],Doubles:[0,0]},pairs=new Map()
 const duals=events.filter(e=>e.kind==='Dual')
 for(const e of duals.filter(e=>e.dual?.final)){
  for(const line of e.dual.lines){
   const i=['Won','Lost'].indexOf(line.result)
   if(i<0)continue
   results[line.format][i]++
   if(line.format!=='Doubles'||!line.players.every(id=>names.has(id)))continue
   const ids=[...line.players].sort(),key=JSON.stringify(ids)
   const pair=pairs.get(key)||{names:ids.map(id=>names.get(id)),score:[0,0]}
   pair.score[i]++
   pairs.set(key,pair)
  }
 }
 const best=[...pairs.values()].filter(p=>p.score[0]>0&&p.score[0]+p.score[1]>=2)
  .sort((a,b)=>b.score[0]-a.score[0]||a.score[1]-b.score[1])[0]
 return {bars,trend,checks,gains,reassessed,results,best,next:duals.find(e=>!e.closed&&!e.dual?.final)}
}
