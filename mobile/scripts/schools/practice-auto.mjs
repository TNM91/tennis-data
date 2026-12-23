import {makeRotation,applyPracticeFocus} from './rotation-plan.mjs'
import {playerInsights,targets} from './player-insights.mjs'

export const themes={auto:'Player needs',serve:'Serve & return',net:'Net play',doubles:'Doubles movement',pressure:'Pressure points'}
const stationSets={
 serve:['serve-target-call','return-depth-lane','serve-1-partner','return-plus-one-recover'],
 net:['volley-ready-split','volley-punch-target','approach-volley-close'],
 doubles:['doubles-return-first-move','switch-call-drill','middle-ball-rule','volley-ready-split','return-depth-lane'],
 pressure:['30-30-pressure-game','second-serve-attack-or-build','return-step-in-game']
}

// Votes come only from the selected athletes. Open goals take precedence
// over assessments. No ratings are inferred from a missing evaluation.
export function rotationNeeds(d,players,sessions,theme='auto'){
 if(d.me.role!=='coach'||!d.supervised||!Object.hasOwn(themes,theme))return null
 const votes=new Map()
 for(const p of players){
  const info=playerInsights(d,p.id,sessions(p))
  const weak=info.trends.filter(t=>t.direction==='Needs attention'||t.now<t.levels.length-1)
    .sort((a,b)=>a.now-b.now)[0]
  const station=info.current?.stage!=='reviewed'&&info.current?.station||
   (d.records.find(r=>r.kind==='Assignment'&&r.student===p.id&&!r.completed)?.drill)||
   targets.find(([key])=>key===weak?.title)?.[1]||weak&&info.drill?.id
  if(!station)continue
  if(!votes.has(station))votes.set(station,{station,players:[],weight:0})
  const entry=votes.get(station)
  entry.players.push(p)
  entry.weight+=info.current?.stage==='assigned'?3:1
 }
 const ranked=[...votes.values()].sort((a,b)=>b.weight-a.weight)
 const priority=(station)=>votes.get(station)??{station,players:[]}
 return {assignments:[],priorities:theme==='auto'?ranked:
  [...stationSets[theme].map(priority),...ranked.filter(r=>!stationSets[theme].includes(r.station))]}
}

export function autoRounds(d,players,courts,minutes,needs){
 const rounds=makeRotation(players,courts,minutes)
 const focus=applyPracticeFocus(rounds,needs,d.drills)
 return {rounds,focus}
}
