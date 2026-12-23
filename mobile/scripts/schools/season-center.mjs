import {dualTotal} from './dual-score.mjs'

// Three returning players in the fictional season. These station notes stay with the coach.
const trials=[
 {id:'jv4',serve:8,returns:7,observation:'Calls the switch early and covers the middle after a lob.'},
 {id:'jv5',serve:5,returns:8,observation:'Consistent deep returns. Give the second serve another look.'},
 {id:'jv6',serve:7,returns:6,observation:'Recovers quickly after wide balls. Check the first volley under pressure.'}
]
// Demo placements follow the player between Tryout Day and their coach profile.
const placements=new Map()
export function confirmTryout(id,side){
 placements.set(id,side)
}
export function tryoutRows(groups,decisions=placements){
 return trials.flatMap(trial=>{
  const side=groups.findIndex(group=>group.some(p=>p.id===trial.id))
  if(side===-1)return []
  const player=groups[side].find(p=>p.id===trial.id)
  const last=decisions.get(player.id)
  return [{...trial,player,side,changed:last!==undefined&&last!==side,reviewed:last===side}]
 })
}

export function placementPreview(groups,player,destination){
 if(!Number.isInteger(destination)||!groups[destination])return null
 const side=groups.findIndex(g=>g.some(p=>p.id===player.id))
 if(side<0)return null
 const next=groups.map(g=>g.slice())
 if(side!==destination){
  const from=next[side]
  next[destination].push(...from.splice(from.findIndex(p=>p.id===player.id),1))
 }
 return {next,moving:side!==destination}
}

export function seasonPriority({live,lines,shortcut,ready,open,due}){
 const teams=[0,1].map(i=>dualTotal(lines.filter(l=>l.side===i)))
 const active=teams.filter(t=>t.remaining)
 if(live&&active.length){
  const paused=shortcut?.action==='weather'||live.rainDelay
  const action=paused?'Review restart options':shortcut?.deciding?'Open deciding court':shortcut?.line?'Open court '+shortcut.spot.court:'Open Match Day'
  return {key:'live',action,title:paused?'Rain delay':live.title,
   detail:teams.map((t,i)=>lines.some(l=>l.side===i)?(i?'JV ':'Varsity ')+t.score+(t.final?' final':''):'').filter(Boolean).join('  ·  ')}
 }
 if(ready.length)return {key:'review',action:'Review player goal',title:ready[0].display,detail:ready.length+' ready for feedback'}
 if(open.some(n=>n>0))return {key:'lineup',action:'Build lineup',title:'Next dual',detail:open.map((n,i)=>(i?'JV ':'Varsity ')+(n?n+' open':'filled')).join(' · ')}
 if(due)return {key:'trials',action:'Review placements',title:'Tryout Day',detail:due+' left to review'}
 return {key:'weekly',action:'Open weekly report',title:'Plan the week',detail:'Review results, attendance and training priorities.'}
}
