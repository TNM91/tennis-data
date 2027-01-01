import type {MatchLineupCourt, SavedTeamLineup} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {html} from './html'
import type {CaptainMatchStatus} from './captain-match-status'

export type TeamMatchSection='publication'|'availability'|'lineup'|'time'|'venue'|'add'

export function teamMatchReadiness(courts: MatchLineupCourt[] | undefined, replies: TeamMatchReplies | null) {
 const roster = replies?.lineupRoster
 const players = new Map(roster?.map(player => [player.id, player]))
 const selected = (courts ?? []).flatMap(court => court.players).filter(Boolean)
 const unique = [...new Set(selected)]
 const seats = (courts ?? []).reduce((total, court) => total + (court.format === 'singles' ? 1 : 2), 0)
 const attention = roster ? unique.flatMap(id => {
  const player = players.get(id)
  return player?.choice === 'in' ? [] : [{id, name: player?.name ?? (replies?.rosterComplete ? 'Player no longer on roster' : 'Assigned player'),
   reason: !player ? replies?.rosterComplete ? 'No longer on roster' : 'Not in loaded roster' : player.choice === 'out' ? 'Can’t play' : player.choice === 'maybe' ? 'Maybe' : 'Awaiting reply'}]
 }) : []
 return {seats, filled: selected.length, open: Math.max(0, seats - selected.length),
  duplicates: selected.length - unique.length, attention,
  confirmed: roster ? unique.filter(id => players.get(id)?.choice === 'in').length : null,
  awaiting: replies?.awaiting?.length ?? null, complete: replies?.rosterComplete === true,
  hasLineup: Boolean(courts?.length)}
}

export function courtPriorities(courts:MatchLineupCourt[],replies:TeamMatchReplies){
 const roster=new Map(replies.lineupRoster?.map(r=>[r.id,r.choice]))
 const shared=replies.sharedLineup
 const responses=new Map(replies.lineupReplies?.filter(r=>r.version===shared?.version).map(r=>[r.profileId,r.choice]))
 const selected=courts.flatMap(c=>c.players).filter(Boolean)
 const number={singles:0,doubles:0}
 return courts.map((c,index)=>{
  const players=c.players.filter(Boolean)
  const label=(c.format==='singles'?'Singles ':'Doubles ')+(++number[c.format])
  const gaps=(c.format==='singles'?1:2)-players.length
  // Derive the shortcut and its warning together when partners have different issues.
  const row=(detail:string,priority:number,target=players[0])=>({index,label,target,priority,attention:priority>0,detail})
  const booked=players.find(id=>selected.indexOf(id)!==selected.lastIndexOf(id))
  if(booked)return row('Double booked',3,booked)
  const missing=players.find(id=>!roster.has(id))
  if(missing)return row('Check roster',3,missing)
  const out=players.find(id=>roster.get(id)==='out')
  if(out)return row('Player out',3,out)
  const change=shared&&players.find(id=>responses.get(id)==='needs_change')
  if(change)return row('Change requested',3,change)
  if(gaps>0)return row(gaps+' open',3)
  const unsure=players.find(id=>roster.get(id)!=='in')
  if(unsure)return row('Check availability',2,unsure)
  const waiting=shared&&players.find(id=>responses.get(id)!=='confirmed')
  return waiting?row('Check confirmations',1,waiting):row(shared?'Confirmed':'Players in',0)
 }).sort((a,b)=>b.priority-a.priority)
}

// Keep this private summary free of names, even when it appears above team messages.
export function captainPrepSummary(replies:TeamMatchReplies,shownTitle?:string){
 const courts=(replies.sharedLineup??replies.savedLineup)?.courts
 if(!courts?.length||!replies.lineupRoster||!replies.rosterComplete||
    replies.sharedLineup&&!replies.lineupReplies)return ''
 const risks=courtPriorities(courts,replies).filter(c=>c.attention)
 const picked=new Set(courts.flatMap(c=>c.players))
 const reserves=replies.lineupRoster.filter(p=>p.choice==='in'&&!picked.has(p.id)).length
 const trouble=risks.filter(c=>c.priority>1)
 const title=trouble.length?trouble.length+(trouble.length===1?' court at risk':' courts at risk'):
  risks.length?'Waiting for confirmations':replies.sharedLineup?'All courts confirmed':'Draft covered'
 return `<div class="prep-overview" data-risk="${!!trouble.length}">
  <small>Match prep · ${replies.sharedLineup?'Published':'Private draft'}</small>
  ${title===shownTitle?'':`<strong>${title}</strong>`}
  ${risks.slice(0,2).map(c=>`<span>${c.label} · ${c.detail}</span>`).join('')}
  ${risks.length>2?`<span>+${risks.length-2} more to check</span>`:''}
  <span>${reserves?reserves+(reserves===1?' reserve':' reserves')+' marked In':'No reserves marked In'}</span>
 </div>`
}

export type ReadinessAction = {key: 'time' | 'venue' | 'availability' | 'lineup' | 'publication' | 'reload'; label: string}
export function teamReadinessHtml(replies: TeamMatchReplies | null, courts: MatchLineupCourt[] | undefined, editing = false, actions: ReadinessAction[] = [], status?:CaptainMatchStatus) {
 const ready = teamMatchReadiness(courts, replies)
 const selected = ready.confirmed === null ? 'Not checked' : ready.hasLineup ? `${ready.confirmed} of ${ready.seats}` : 'Not planned'
 const priorities=status&&status.state!=='unchecked'&&replies?.lineupRoster&&courts?courtPriorities(courts,replies):[]
 const actionHtml=(items:ReadinessAction[],primary=false)=>items.length?`<div class="team-readiness-actions${primary?' team-readiness-primary':''}">${items.map(action=>`<button type="button" class="secondary" data-readiness-action="${action.key}">${html(action.label)}<span aria-hidden="true">›</span></button>`).join('')}</div>`:''
 return `<section class="team-readiness" aria-label="${editing ? 'Lineup readiness' : 'Match readiness'}">
  <h3>${editing ? 'Check your court plan' : 'Match readiness'}</h3>
  ${status?`<p class="team-readiness-status" data-match-readiness-state="${status.state}"><strong>${html(status.label)}</strong></p><p>${html(status.detail)}</p>`:''}
  ${status?actionHtml(actions.slice(0,1),true):''}
  ${priorities.length?`<div class="court-priorities"><small>Captain · ${status?.published?'Published':'Private'} courts</small>
   ${priorities.map(c=>`<button type="button" class="secondary" data-prep-court="${c.index}" data-attention="${c.attention}">
     <span>${c.label}</span><b>${c.detail}</b><span aria-hidden="true">›</span></button>`).join('')}</div>`:''}
  <dl><div><dt>${status?status.published?'Published players In':'Private players In':'Assigned players in'}</dt><dd>${selected}</dd></div><div><dt>${status?'Assignment confirmations':'Awaiting replies'}</dt><dd>${status?html(status.confirmations):ready.awaiting ?? 'Not checked'}</dd></div></dl>
  ${status&&ready.awaiting!==0?`<p>Awaiting team availability replies · ${ready.awaiting ?? 'Not checked'}</p>`:''}
  ${ready.complete ? '' : `<p class="team-readiness-caveat">${replies ? 'Availability covers the teammates loaded here.' : 'Reload the match to check availability.'}</p>`}
  ${ready.hasLineup ? `<p>${ready.seats} playing ${ready.seats === 1 ? 'spot' : 'spots'} in ${editing ? 'this court plan' : status?status.published?'the published lineup':'your private lineup':'the saved lineup'}. Availability can change.</p>` : ready.confirmed === null ? '<p>Court assignments haven’t been checked.</p>' : '<p>No court assignments saved yet.</p>'}
  ${ready.open ? `<p class="team-readiness-warning">${ready.open} playing ${ready.open === 1 ? 'spot needs' : 'spots need'} a teammate.</p>` : ''}
  ${ready.duplicates ? '<p class="team-readiness-warning">A teammate is assigned more than once. Use each player once.</p>' : ''}
  ${ready.attention.length ? `<ul class="team-readiness-attention" aria-label="Assigned players to review">${ready.attention.map(player =>
   `<li><strong>${html(player.name)}</strong><span>${player.reason}</span></li>`).join('')}</ul>` : ''}
  ${actionHtml(status?actions.slice(1):actions)}
 </section>`
}

export function ownSharedCourtHtml(lineup: SavedTeamLineup | undefined, owner: string, arrivalControls = '', compact = false) {
 if (!lineup) return ''
 let singles = 0, doubles = 0
 const assignment = lineup.courts.map(court => ({court, label: court.format === 'singles' ? `Singles ${++singles}` : `Doubles ${++doubles}`}))
  .find(({court}) => court.players.includes(owner))
 return `<section class="team-own-court" aria-label="Your shared court"><h3 tabindex="-1">Your court</h3>${assignment ?
  `<p><strong>${assignment.label}</strong>${assignment.court.format === 'doubles' ? `<span>Partner · ${assignment.court.players.filter(id => id !== owner).map(id => html(lineup.names[id] || 'Teammate')).join(' &amp; ')}</span>` : compact ? '' : '<span>Singles</span>'}</p>` :
  '<p>You don’t have a court assignment in this shared plan. Check with your captain.</p>'}${compact?'':'<p>From your captain’s shared lineup.</p>'}${assignment?arrivalControls:''}</section>`
}
