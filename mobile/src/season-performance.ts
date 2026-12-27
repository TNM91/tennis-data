import {formatCalendarDay} from '../../lib/calendar-date'
import {maxTeamLineupCourts,type MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {readTeamCourtScore,type TeamResults} from '../../lib/team-results-contract'
import {html} from './html'
import {courtStory} from './court-recap'
import {courtLabels,lineupNames} from './team-match-lineup'
import type {seasonStats} from './team-season'
import {pairKey,rankedPairs,type OpponentPairs} from './season-history'

type Season=ReturnType<typeof seasonStats>
type Pair=Season['pairs'][number]
export type PairPlan={
 revision:string;version:string|null;ids:string[];wins:number;played:number;court:number;focusId?:string;against?:Pick<Pair,'wins'|'played'>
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

type PlayerLabel=(id:string)=>string

function pairRows(pairs:Pair[],form:Season['pairForm'],name:PlayerLabel,focus?:string){
 return `<ol>${pairs.map(pair=>{
  const history=form.get(pairKey(pair.ids))!
  const label=pair.ids.filter(id=>id!==focus).map(name).join(' &amp; ')
  return `<li><strong>${label}</strong>${record(pair.wins,pair.played)}${recent(history)}${trend(history)}</li>`
 }).join('')}</ol>`
}

function playerSummary(stats:Season,id:string,name:PlayerLabel){
 const history=stats.playerForm.get(id)!
 const played=history.length
 const dates:string[]=[]
 // Only confirmed court assignments from played scorecards contribute to form.
 for(const {match,score} of stats.rows){
  if(dates.length===5)break
  const index=score?.courtPlayers?.findIndex(line=>line.some(player=>player.id===id))??-1
  if(index<0)continue
  const court=readTeamCourtScore(score?.courtScores?.[index])
  if(!court||court.defaulted)continue
  const partner=score?.courtPlayers?.[index].find(p=>p.id&&p.id!==id)?.id
  dates.push(`<li><strong>vs ${html(match.opponent)}</strong>
   <span>${html(formatCalendarDay(match.date,false))} · Court ${index+1}${partner?' · With '+name(partner):''}</span>
   <span data-outcome="${court.won?'win':'loss'}">${court.won?'Won':'Lost'} · ${html(court.score)}</span></li>`)
 }
 return `<section class="sp-player-card" aria-label="Player form">
  <div class="sp-stat"><h4>${name(id)}</h4>${record(history.filter(Boolean).length,played)}</div>
  <p>${played} ${played===1?'start':'starts'} · ${played>5?'Last five, newest first':'Latest first'}</p>
  ${recent(history)}
  ${trend(history)||'<p>Form comparison after 6 starts.</p>'}
  <details class="sp-recent"><summary>Recent scores · ${dates.length}</summary><ol>${dates.join('')}</ol></details>
 </section>`
}

function teamBreakdown(stats:Season,name:PlayerLabel){
 const {pairs,starts,improved,courtForm,pairForm}=stats
 const rotation=[...starts].sort((a,b)=>a[1]-b[1])
 const peak=rotation.at(-1)?.[1]??1
 const lines=[...courtForm].sort(([a],[b])=>a-b)
 const count=lines.reduce((sum,[,list])=>sum+list.length,0)
 const view=pairs.length?'Pairs':'Courts'
 const views=['Pairs','Courts','Rotation']
 return `<div role="group" aria-label="Season breakdown" class="sp-toggle">
    ${views.map(key=>`<button type="button" data-performance-tab="${key}" aria-pressed="${key===view}">${key}</button>`).join('')}
   </div>
   <div data-performance-panel="Pairs"${view==='Pairs'?'':' hidden'}>
    ${pairs.length?`<h4>Doubles · most wins</h4><p>Last five · latest first</p>
    ${pairRows(pairs,pairForm,name)}`:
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
   </div>`
}

// Only these drill instructions can be copied into a team practice. Keep
// names, private notes, pair records and recent results out of the invite.
const practicePlans={
 decider:{
  title:'Match tiebreaks',minutes:15,
  drill:'Start at 6–6. Play to 10, win by two. Switch ends and repeat.',
 },
 pressure:{
  title:'30–30 pressure games',minutes:12,
  drill:'Play four games from 30–30. Alternate servers each game. Call your serve target before each point.',
 },
 pairs:{
  title:'Serve and first volley',minutes:10,
  drill:'Call the serve target and net move. Play four points, then swap roles with your partner.',
 },
}
export function teamPracticeFocus(key:string){
 if(!Object.hasOwn(practicePlans,key))return
 const plan=practicePlans[key as keyof typeof practicePlans]
 return `${plan.title} · ${plan.minutes} min\n${plan.drill}`
}

// Use the latest five posted fixtures for both the pressure record and the
// partnership suggestion. A missing scorecard never counts as a played court.
export function captainTakeaways(stats:Season,name:PlayerLabel){
 const window=stats.rows.slice(0,5)
 const pairs=new Map<string,{ids:string[];wins:number;played:number}>()
 let won=0,deciders=0,breakers=0,played=0,close=0,closeWins=0
 for(const {score} of window)score?.courtScores?.forEach((value,i)=>{
  const court=readTeamCourtScore(value)
  if(!court||court.defaulted)return
  const story=courtStory(value,court.won?'Won':'Lost')
  if(!story)return
  played++
  if(story.sets.length===3){deciders++;if(court.won)won++}
  if(story.sets[2]?.breaker)breakers++
  if(story.tight){close++;if(court.won)closeWins++}
  const ids=[...new Set((score.courtPlayers?.[i]??[]).flatMap(p=>p.id?[p.id]:[]))].sort()
  if(ids.length!==2)return
  const key=ids.join('/')
  const pair=pairs.get(key)??{ids,wins:0,played:0}
  pair.played++
  if(court.won)pair.wins++
  pairs.set(key,pair)
 })
 const pair=[...pairs.values()].filter(p=>p.wins>=2&&p.wins*2>p.played)
  .sort((a,b)=>b.wins-a.wins||a.played-b.played)[0]
 if(!played||(!close&&!deciders&&!pair))return ''
 const key=deciders>=2&&won*2<deciders?'decider':
  close>=2&&closeWins*2<close?'pressure':pair?'pairs':undefined
 const plan=key&&practicePlans[key]
 return `<section class="captain-match-read" aria-label="Match patterns">
  <small>Last ${window.length===1?'match':window.length+' matches'} · ${played} ${played===1?'court':'courts'} played</small>
  ${deciders?`<div><strong>${won}–${deciders-won}</strong> in ${deciders===breakers?'match tiebreaks':'deciders'}</div>`:''}
  ${close>breakers?`<div><strong>${closeWins}–${close-closeWins}</strong> with a 7–5 set or tiebreak</div>`:''}
  ${pair?`<p><b>Pair again</b> · ${pair.ids.map(id=>name(id)).join(' &amp; ')} · ${pair.wins}–${pair.played-pair.wins}</p>`:''}
  ${plan?`<div class="season-practice" role="group" aria-label="Suggested practice">
   <small>Practice · ${plan.minutes} min</small><strong>${plan.title}</strong>
   <span>${plan.drill}</span>
   <button type="button" class="secondary" hidden data-practice-plan="${key}" aria-haspopup="dialog">Plan this practice</button>
  </div>`:''}
 </section>`
}

export function performancePanel(data:TeamResults,stats:Season,selected=''){
 if(!data.canEdit||!stats.rows.length&&!(data.more&&data.record&&(data.record.wins||data.record.losses||data.record.ties)))return ''
 const {players,defaults}=stats
 const names=lineupNames([...players].map(([id,name])=>({id,name})))
 const name=(id:string)=>html(names.get(id)??'Player')
 const focus=names.has(selected)?selected:''
 const pairs=focus?stats.pairs.filter(pair=>pair.ids.includes(focus)):stats.pairs
 const scored=stats.rows.filter(row=>row.score?.courtScores?.length).length
 const coverage=scored===stats.rows.length
  ?scored+(scored===1?' scorecard':' scorecards')
  :scored+' of '+stats.rows.length+' with court scores'
 return `<details class="md-stats season-performance">
  <summary>Season performance</summary>
  <div class="sp-body">
   ${focus?'':captainTakeaways(stats,name)}
   ${focus?'':`<div class="season-impact" hidden>
    <button class="secondary" type="button" data-impact-toggle aria-expanded="false">Practice impact</button>
    <div data-impact-body hidden></div>
   </div>`}
   <p class="sp-sample">${data.more?'Loaded results only · ':''}${coverage}${defaults?' · '+defaults+' '+(defaults===1?'default':'defaults')+' excluded':''}</p>
   ${data.more?`<button type="button" class="secondary" data-full-season>Include earlier results</button>
    <span data-history-error role="alert"></span>`:''}
   ${names.size?`<label class="sp-filter">Player focus
    <select data-season-player><option value="">Whole team</option>
     ${[...names].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,label])=>
      `<option value="${html(id)}"${id===focus?' selected':''}>${html(label)}</option>`).join('')}
    </select></label>`:''}
   ${focus?playerSummary(stats,focus,name):''}
   ${!data.more&&pairs.some(p=>p.wins*2>p.played)?`<div class="sp-pick">
    <strong>Next lineup</strong>
    <p>${focus?'Find a winning partner for '+name(focus)+'.':'Find a winning pair available to play.'}</p>
    <button type="button" class="secondary" data-check-pair>Check next match</button>
    <div data-suggested-pair aria-live="polite"></div>
   </div>`:''}
   ${focus?`<div class="sp-partners"><h4>Doubles partners</h4>
    ${pairs.length?`<p>Records together · Latest results first</p>${pairRows(pairs,stats.pairForm,name,focus)}
    ${!data.more&&!pairs.some(p=>p.wins*2>p.played)?'<p>No winning record together yet. Check another player or the whole team.</p>':''}`:
    '<p>No confirmed doubles partners in these results.</p>'}</div>`:teamBreakdown(stats,name)}
  </div>
 </details>`
}

// Only offer an unoccupied doubles line. A captain must explicitly choose to
// add one, and the current assignment list is never reordered.
export function suggestPair(pairs:Pair[],revision:string,replies:TeamMatchReplies,against?:OpponentPairs,focusId?:string):PairPlan|undefined{
 if(!replies.lineupRoster)return
 const saved=replies.savedLineup
 const courts=saved?.courts??[]
 const assigned=new Set(courts.flatMap(c=>c.players))
 const available=new Set(replies.lineupRoster.filter(p=>p.choice==='in'&&!assigned.has(p.id)).map(p=>p.id))
 const index=courts.findIndex(c=>c.format==='doubles'&&c.players.every(id=>!id))
 const court=index<0?courts.length:index
 if(court>=maxTeamLineupCourts)return
 const candidates=focusId?pairs.filter(p=>p.ids.includes(focusId)):pairs
 const pair=rankedPairs(candidates,against).find(p=>p.wins*2>p.played&&p.ids.length===2&&p.ids[0]!==p.ids[1]&&p.ids.every(id=>available.has(id)))
 if(!pair)return
 const prior=against?.get(pairKey(pair.ids))
 return {revision,version:saved?.version??null,court,ids:[...pair.ids],wins:pair.wins,played:pair.played,
  ...(focusId?{focusId}:{}),...(prior?{against:{wins:prior.wins,played:prior.played}}:{})}
}

export function unavailablePair(replies:TeamMatchReplies,focusId?:string){
 const courts=replies.savedLineup?.courts??[]
 if(focusId){
  const player=replies.lineupRoster?.find(p=>p.id===focusId)
  if(!player)return 'This player isn’t on the next match roster.'
  const assigned=courts.findIndex(c=>c.players.includes(focusId))
  if(assigned!==-1)return player.name+' is already on '+courtLabels(courts)[assigned]+'. Your lineup is unchanged.'
  if(player.choice!=='in')return player.name+' hasn’t marked In for this match.'
 }
 if(courts.length>=maxTeamLineupCourts&&!courts.some(c=>c.format==='doubles'&&c.players.every(id=>!id)))return 'No open doubles court. Review the saved lineup.'
 return focusId?'No winning partner is free. Check who’s marked In and still needs a court.':
  'No available winning pair fits this lineup. Only unassigned players marked In qualify.'
}

export function tryPair(plan:PairPlan,pairs:Pair[],revision:string,replies:TeamMatchReplies,against?:OpponentPairs){
 const fresh=suggestPair(pairs,revision,replies,against,plan.focusId)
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
