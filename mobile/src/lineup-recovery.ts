import type {MatchDay} from '../../lib/team-match-day'
import type {TeamResults} from '../../lib/team-results-contract'
import {compareCover,coverOptions,type CoverPositions} from './team-day-insights'
import {html} from './html'

export function dayBench(day:MatchDay,courts:{players:string[]}[]){
 if(!day.captain||day.draft)return []
 const used=new Set(courts.flatMap(c=>c.players))
 for(const invite of day.invitations??[])if(invite.reserve&&invite.state!=='unavailable')used.add(invite.reserve)
 return day.reserves.filter(p=>!used.has(p.id))
}

// Give proven partnerships first choice across courts, then fill the remaining
// openings. A suggestion never reserves a player or changes the shared lineup.
export function recoveryPlan(day:MatchDay,courts:{players:string[]}[],history?:TeamResults,revision?:string,positions?:CoverPositions){
 if(!day.captain||day.draft)return []
 const used=new Set<string>()
 const bench=dayBench(day,courts)
 const out=day.requests.map(r=>r.player)
 const gaps=courts.flatMap(({players},index)=>{
  const phase=day.progress.find(p=>p.court===index+1)?.phase
  if(phase==='playing'||phase==='finished')return []
  const open=players.filter(player=>day.requests.some(r=>r.player===player&&!r.pending&&!r.offered))
  if(!open.length)return []
  const candidates=coverOptions(history,players,bench,out,revision,positions)
  return open.map(player=>({player,index,candidates,doubles:players.length===2}))
 })
 const picks=new Map<string,ReturnType<typeof coverOptions>[number]>()
 const ranked=gaps.flatMap(g=>g.candidates.map(candidate=>({player:g.player,candidate})))
 ranked.sort((a,b)=>compareCover(a.candidate,b.candidate))
 for(const {player,candidate} of ranked){
  if(picks.has(player)||used.has(candidate.id))continue
  picks.set(player,candidate)
  used.add(candidate.id)
 }
 return gaps.map(({index,player,doubles})=>({index,player,doubles,pick:picks.get(player)}))
}

export function recoveryHtml(plan:ReturnType<typeof recoveryPlan>,labels:string[],names:Record<string,string>){
 if(!plan.length)return ''
 const missing=plan.filter(g=>!g.pick).length
 return `<section class="match-signal recovery-plan" aria-label="Lineup recovery">
  <header><small>Lineup recovery</small><strong>${plan.length} open ${plan.length===1?'spot':'spots'}</strong></header>
  ${plan.map(({index,player,pick,doubles})=>{
   const reason=pick?.partner&&pick.together?`${pick.pairWins}W ${pick.together-pick.pairWins}L with ${names[pick.partner]||'partner'}`:
    pick?.format?`${pick.wins}W ${pick.format-pick.wins}L in ${doubles?'doubles':'singles'}`:'Marked In · Unassigned'
   return `<div><small>${html(labels[index])} · ${html(names[player])} out</small>
    ${pick?`<strong>${html(pick.name)}</strong>${pick.position?`<span>Listed for ${pick.position}</span>`:''}<span>${html(reason)}</span>
     <button type="button" class="secondary" data-day="offer/${index+1}/${html(player)}/${html(pick.id)}">Review request</button>`:
     '<span>No other available reserve</span>'}</div>`
  }).join('')}
  ${missing===plan.length?'<span>Check with teammates who haven’t replied.</span>':''}
 </section>`
}
