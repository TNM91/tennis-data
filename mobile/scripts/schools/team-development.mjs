// First drill in each family is playable with a pair on a single court.
const families={
 'Footwork':['split-step-rhythm'],
 'Serve':['serve-target-call','serve-1-conditioning','serve-target-ladder','second-serve-routine-reps','serve-1-partner','serve-location-call'],
 'Return':['return-depth-lane','return-1-conditioning','second-serve-attack-or-build','return-plus-one-recover','return-step-in-game'],
 'Net play':['volley-ready-split','volley-punch-target','approach-volley-close','reaction-volley-wall'],
 'Groundstrokes':['crosscourt-consistency','basket-forehand-crosscourt','basket-backhand-crosscourt','defense-neutral-attack-rally','wall-rally-rhythm'],
 'Doubles positioning':['switch-call-drill','doubles-return-first-move','poach-timing-shadow','middle-ball-rule'],
 'Pressure points':['30-30-pressure-game']
}
export function teamDevelopment(people,records,levels,notes){
 const latest=new Map(people.map(p=>[p.id,new Map()]))
 // Season assessments arrive newest first. Practice notes follow in session order.
 for(const r of records){
  const skills=latest.get(r.student),level=levels.indexOf(r.level)
  if(skills&&level>=0&&families[r.skill]&&!skills.has(r.skill))skills.set(r.skill,Math.min(level,2))
 }
 for(const r of notes){
  const skill=Object.keys(families).find(key=>families[key].includes(r.station))
  if(skill)latest.get(r.player.id)?.set(skill,r.rating)
 }
 const rated=people.filter(p=>latest.get(p.id).size)
 const groups=Object.entries(families).map(([skill,[station]])=>{
  const players=rated.filter(p=>latest.get(p.id).get(skill)<2)
  const urgent=players.filter(p=>latest.get(p.id).get(skill)===0)
  return {skill,station,players,urgent}
 }).filter(g=>g.players.length).sort((a,b)=>b.urgent.length-a.urgent.length||b.players.length-a.players.length)
 return {rated,groups,unrated:people.filter(p=>!latest.get(p.id).size)}
}
