import type {MatchDay} from '../../lib/team-match-day'
import type {TeamResults} from '../../lib/team-results-contract'
import {compareCover,coverOptions,type CoverPositions} from './team-day-insights'
import {html} from './html'
import {canReviewWithdrawal,type Backups} from './match-backups'

export function dayBench(day:MatchDay,courts:{players:string[]}[]){
 if(!day.captain||day.draft)return []
 const used=new Set(courts.flatMap(c=>c.players))
 for(const invite of day.invitations??[])if(invite.reserve&&invite.state!=='unavailable')used.add(invite.reserve)
 return day.reserves.filter(p=>!used.has(p.id))
}

// Honor eligible saved picks across all courts before ranking the other gaps.
// No suggestion reserves a player or changes the shared lineup.
export function recoveryPlan(day:MatchDay,courts:{players:string[]}[],history?:TeamResults,revision?:string,positions?:CoverPositions,backups?:Backups){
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
 const saved=new Set<string>()
 for(const {player,candidates} of gaps){
  const reserve=backups?.get(player)
  if(!reserve||used.has(reserve))continue
  const match=candidates.find(p=>p.id===reserve)
  if(match){picks.set(player,match);used.add(reserve);saved.add(player)}
 }
 const ranked=gaps.flatMap(g=>g.candidates.map(candidate=>({player:g.player,candidate})))
 ranked.sort((a,b)=>compareCover(a.candidate,b.candidate))
 for(const {player,candidate} of ranked){
  if(picks.has(player)||used.has(candidate.id))continue
  picks.set(player,candidate)
  used.add(candidate.id)
 }
 const canSwap=canReviewWithdrawal(day)
 return gaps.map(({index,player,doubles})=>({index,player,doubles,pick:picks.get(player),
  saved:saved.has(player),missing:!!backups?.has(player)&&!saved.has(player),canSwap:canSwap&&saved.has(player)}))
}

export function recoveryHtml(plan:ReturnType<typeof recoveryPlan>,labels:string[],names:Record<string,string>,target?:string,
 alert?:{team:string;opponent:string;date:string;time:string},shared=false){
 if(!plan.length)return ''
 const unfilled=plan.filter(g=>!g.pick).length
 const order=target?[...plan].sort((a,b)=>Number(b.player===target)-Number(a.player===target)):plan
 const count=plan.length+' open '+(plan.length===1?'spot':'spots')
 return `<section class="match-signal recovery-plan" aria-label="Lineup recovery">
  ${alert?`<header class="cover-fixture"><small>${html(alert.team)}</small><strong>vs ${html(alert.opponent)}</strong>
    <span>${html(alert.date)} <span class="cover-time">· ${html(alert.time)}</span></span></header>${plan.length>1?`<small>${count}</small>`:''}`:
   `<header><small>Lineup recovery</small><strong>${count}</strong></header>`}
  ${order.map(({index,player,pick,doubles,saved,missing,canSwap})=>{
   const reason=pick?.partner&&pick.together?`${pick.pairWins}W ${pick.together-pick.pairWins}L with ${names[pick.partner]||'partner'}`:
    pick?.format?`${pick.wins}W ${pick.format-pick.wins}L in ${doubles?'doubles':'singles'}`:'Marked In · Unassigned'
   const focus=player===target?'data-focus-recovery tabindex="-1"':''
   if(saved&&pick){
    const partner=pick.partner?'<span>Partner · '+html(names[pick.partner])+'</span>':''
    const action=canSwap?'swap':'offer'
    return `<div class="saved-cover" ${focus}>
     <small>${html(labels[index])} · ${shared?'Shared':'Saved'} backup</small>
     <strong>${html(names[player])} <span aria-hidden="true">→</span><span class="sr-only"> could be replaced by </span> ${html(pick.name)}</strong>
     ${partner}<span>${canSwap?'Marked In · Review before publishing.':'Review a private request. The lineup updates if they accept.'}</span>
     <button type="button" data-day="${action}/${index+1}/${html(player)}/${html(pick.id)}">${canSwap?'Review swap':'Review request'}</button></div>`
   }
   return `<div ${focus}><small>${html(labels[index])} · ${html(names[player])} out</small>
    ${missing?'<span>Saved backup unavailable.'+(pick?' Try this teammate instead.':'')+'</span>':''}
    ${pick?`<strong>${html(pick.name)}</strong>${pick.position?`<span>Listed for ${pick.position}</span>`:''}<span>${html(reason)}</span>
     <button type="button" class="secondary" data-day="offer/${index+1}/${html(player)}/${html(pick.id)}">Review request</button>`:
     '<span>No other available reserve</span>'}</div>`
  }).join('')}
  ${unfilled===plan.length?'<span>Check with teammates who haven’t replied.</span>':''}
 </section>`
}
