import {makeRotation} from '../scripts/schools/rotation-plan.mjs'
import type {SessionPlan} from '../../lib/school-practice'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'

const patterns={
 serve:['serve-target-call','return-depth-lane','serve-1-partner'],
 rally:['crosscourt-consistency','return-depth-lane','approach-volley-close'],
 net:['volley-ready-split','volley-punch-target','approach-volley-close'],
 pressure:['30-30-pressure-game','second-serve-attack-or-build','return-step-in-game'],
}
export function schoolStations(focus:SessionPlan['focus']){
 return patterns[focus].map(id=>LEVEL_UP_CARDS.find(c=>c.id===id)!)
}

type Station={court:number|null;players:{id:string}[]}
type Round={start:number;minutes:number;wave?:number;waves?:number;stations:Station[]}
export function schoolRotation(plan:SessionPlan,keys:string[]){
 const rounds:Round[]=makeRotation(keys.map(id=>({id})),plan.courts,plan.minutes)
 const stations=schoolStations(plan.focus)
 return rounds.map((round,index)=>{
  const courts=round.stations.filter(g=>g.court!==null)
  // A court retains its station as groups rotate. For a single court, vary the drill.
  const cycle=round.wave?0:Math.floor(index/round.stations.length)
  return {start:round.start,minutes:round.minutes,wave:round.wave,waves:round.waves,
   courts:courts.map(({court,players},j)=>({court:court!,players:players.map(p=>p.id),
    drill:stations[(j+cycle*courts.length)%stations.length]}))}
 })
}
