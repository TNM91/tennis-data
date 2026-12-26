import {formatCalendarDay} from '../../lib/calendar-date'
import {maxTeamLineupCourts,type MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import type {TeamResults} from '../../lib/team-results-contract'
import {html} from './html'
import {courtLabels,lineupNames} from './team-match-lineup'
import type {seasonStats} from './team-season'
import {pairKey,rankedPairs,type OpponentPairs} from './season-history'

type Season=ReturnType<typeof seasonStats>
type Pair=Season['pairs'][number]
export type PairPlan={
 revision:string;version:string|null;ids:string[];wins:number;played:number;court:number;against?:Pick<Pair,'wins'|'played'>
}

function recent(history:boolean[]){
 const results=history.slice(0,5).map(won=>won?'W':'L')
 return `<span class="sp-form" role="img" aria-label="Latest first · ${results.map(r=>r==='W'?'Win':'Loss').join(', ')}">${results.map(r=>`<i aria-hidden="true" data-result="${r}">${r}</i>`).join('')}</span>`
}
function record(wins:number,played:number){
 return `<b class="sp-record">${wins}W · ${played-wins}L</b>`
}
function trend(values:boolean[]){
 if(values.length<6)return ''
 const recent=values.slice(0,3).filter(Boolean).length,prior=values.slice(3,6).filter(Boolean).length
 return `<span class="sp-trend">Won ${recent} of the last 3 · Previously ${prior} of 3</span>`
}

export function performancePanel(data:TeamResults,stats:Season){
 if(!data.canEdit||!stats.rows.length&&!(data.more&&data.record&&(data.record.wins||data.record.losses||data.record.ties)))return ''
 const {pairs,players,starts,improved,courtForm,pairForm,defaults}=stats
 const names=lineupNames([...players].map(([id,name])=>({id,name})))
 const name=(id:string)=>html(names.get(id)??'Player')
 const rotation=[...starts].sort((a,b)=>a[1]-b[1])
 const peak=rotation.at(-1)?.[1]??1
 const lines=[...courtForm].sort(([a],[b])=>a-b)
 const count=lines.reduce((sum,[,list])=>sum+list.length,0)
 const scored=stats.rows.filter(row=>row.score?.courtScores?.length).length
 const coverage=scored===stats.rows.length
  ?scored+(scored===1?' scorecard':' scorecards')
  :scored+' of '+stats.rows.length+' with court scores'
 const view=pairs.length?'Pairs':'Courts'
 const views=['Pairs','Courts','Rotation']
 return `<details class="md-stats season-performance">
  <summary>Season performance</summary>
  <div class="sp-body">
   <p class="sp-sample">${data.more?'Loaded results only · ':''}${coverage}${defaults?' · '+defaults+' '+(defaults===1?'default':'defaults')+' excluded':''}</p>
   ${data.more?`<button type="button" class="secondary" data-full-season>Include earlier results</button>
    <span data-history-error role="alert"></span>`:pairs.some(p=>p.wins*2>p.played)?`<div class="sp-pick">
    <strong>Next lineup</strong>
    <p>Find a winning pair available to play.</p>
    <button type="button" class="secondary" data-check-pair>Check next match</button>
    <div data-suggested-pair aria-live="polite"></div>
   </div>`:''}
   <div role="group" aria-label="Season breakdown" class="sp-toggle">
    ${views.map(key=>`<button type="button" data-performance-tab="${key}" aria-pressed="${key===view}">${key}</button>`).join('')}
   </div>
   <div data-performance-panel="Pairs"${view==='Pairs'?'':' hidden'}>
    ${pairs.length?`<h4>Doubles · most wins</h4><p>Last five · latest first</p>
    <ol>${pairs.map(pair=>`<li><strong>${pair.ids.map(name).join(' &amp; ')}</strong>
     ${record(pair.wins,pair.played)}${recent(pairForm.get(pair.ids.join('/'))!)}</li>`).join('')}</ol>`:
     '<p>Confirm both doubles players in Team results to see their record together.</p>'}
   </div>
   <div data-performance-panel="Courts"${view==='Courts'?'':' hidden'}>
    ${count?`<h4>${count} ${count===1?'court':'courts'} played</h4><p>By scorecard position · latest first</p>
    ${lines.map(([number,history])=>`<div class="sp-court"><strong>Court ${number}</strong>
      ${record(history.filter(Boolean).length,history.length)}${recent(history)}${trend(history)}</div>`).join('')}`:
      '<p>Add individual court scores to see where your team is winning. Defaults don’t count as played courts.</p>'}
   </div>
   <div data-performance-panel="Rotation" hidden>
    ${rotation.length?`<h4>Starts · fewest first</h4><p>Players with recorded starts only</p>
     ${rotation.map(([id,n])=>`<div class="md-starts"><span>${name(id)}</span><meter min="0" max="${peak}" value="${n}" aria-label="${name(id)} starts"></meter><b>${n}</b></div>`).join('')}
     <h4>Most improved · court wins</h4>
     ${improved.map(g=>`<p>${name(g.id)} · ${g.prior} of 3 → ${g.recent} of 3</p>`).join('')}
     <p>${improved.length?'Last three starts compared with the previous three.':peak>=6?'No increase over the previous three starts.':'Players need six recorded starts for a comparison.'}</p>`:
     '<p>Confirm who played to start tracking rotations.</p>'}
   </div>
  </div>
 </details>`
}

// Only offer an unoccupied doubles line. A captain must explicitly choose to
// add one, and the current assignment list is never reordered.
export function suggestPair(pairs:Pair[],revision:string,replies:TeamMatchReplies,against?:OpponentPairs):PairPlan|undefined{
 if(!replies.lineupRoster)return
 const saved=replies.savedLineup
 const courts=saved?.courts??[]
 const assigned=new Set(courts.flatMap(c=>c.players))
 const available=new Set(replies.lineupRoster.filter(p=>p.choice==='in'&&!assigned.has(p.id)).map(p=>p.id))
 const index=courts.findIndex(c=>c.format==='doubles'&&c.players.every(id=>!id))
 const court=index<0?courts.length:index
 if(court>=maxTeamLineupCourts)return
 const pair=rankedPairs(pairs,against).find(p=>p.wins*2>p.played&&p.ids.length===2&&p.ids[0]!==p.ids[1]&&p.ids.every(id=>available.has(id)))
 if(!pair)return
 const prior=against?.get(pairKey(pair.ids))
 return {revision,version:saved?.version??null,court,ids:[...pair.ids],wins:pair.wins,played:pair.played,
  ...(prior?{against:{wins:prior.wins,played:prior.played}}:{})}
}

export function tryPair(plan:PairPlan,pairs:Pair[],revision:string,replies:TeamMatchReplies,against?:OpponentPairs){
 const fresh=suggestPair(pairs,revision,replies,against)
 if(!fresh||plan.revision!==revision||plan.version!==fresh.version||plan.court!==fresh.court||
    plan.against?.wins!==fresh.against?.wins||plan.against?.played!==fresh.against?.played||
    plan.ids.join('/')!==fresh.ids.join('/')||plan.wins!==fresh.wins||plan.played!==fresh.played)return
 const courts:MatchLineupCourt[]=structuredClone(replies.savedLineup?.courts??[])
 courts[fresh.court]={format:'doubles',players:fresh.ids}
 return courts
}

export function pairPreview(plan:PairPlan,replies:TeamMatchReplies,opponent:string,date:string){
 const names=lineupNames(replies.lineupRoster??[])
 const courts=[...replies.savedLineup?.courts??[]]
 const add=plan.court===courts.length
 courts[plan.court]={format:'doubles',players:plan.ids}
 return `<span>vs ${html(opponent)} · ${html(formatCalendarDay(date,false))}</span>
  <strong>${plan.ids.map(id=>html(names.get(id))).join(' &amp; ')}</strong>
  <span>${record(plan.wins,plan.played)} ${plan.against?.played===plan.played?'vs this team':'together'} · Both in</span>
  ${plan.against&&plan.against.played!==plan.played?`<span>${record(plan.against.wins,plan.against.played)} vs this team</span>`:''}
  <button type="button" data-try-pair>${add?'Add':'Fill'} ${courtLabels(courts)[plan.court]} in draft</button>
  <span>Private until you publish. Keeps your picks.</span>`
}
