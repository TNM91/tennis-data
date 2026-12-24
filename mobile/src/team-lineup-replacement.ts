import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamLineupPlayer} from '../../lib/team-match-replies-contract'
import type {TeamResults} from '../../lib/team-results-contract'
import {backupComparison,type CoverPositions} from './team-day-insights'
import {html} from './html'
import {courtLabels,lineupNames} from './team-match-lineup'
import {availableLineupReserves} from './team-lineup-publication'
import {lineupSwapContext} from './team-lineup-swap'

export type LineupReplacementTarget={
 court:number;slot:number;player:string;preview?:string;accepted?:{stamp:string;version:string}
 cover?:{version:string;assigned:Set<string>;withdrawn:boolean}
}

export function lineupReplacementTarget(courts:MatchLineupCourt[],court:number,slot:number):LineupReplacementTarget|null{
 if(!Number.isInteger(court)||!Number.isInteger(slot)||court<0||slot<0||!courts[court]||slot>=courts[court].players.length)return null
 return {court,slot,player:courts[court].players[slot]}
}

export function lineupReplacementContext(courts:MatchLineupCourt[],roster:TeamLineupPlayer[],target:LineupReplacementTarget){
 const current=lineupReplacementTarget(courts,target.court,target.slot)
 if(!current||current.player!==target.player)return null
 const court=courts[target.court],names=lineupNames(roster)
 return {label:courtLabels(courts)[target.court],slot:target.slot+1,
  current:target.player?names.get(target.player)??'Player no longer on roster':'Open spot',
  partner:court.format==='doubles'?names.get(court.players[1-target.slot])??'Open spot':null,
  candidates:availableLineupReserves(courts,roster).filter(player=>!target.cover?.assigned.has(player.id))
   .map(player=>({...player,name:names.get(player.id)!}))}
}

export function replaceLineupPlayer(courts:MatchLineupCourt[],roster:TeamLineupPlayer[],target:LineupReplacementTarget,player:string){
 const context=lineupReplacementContext(courts,roster,target)
 if(!context)throw Error('This court changed. Return to your lineup and choose the spot again.')
 if(!context.candidates.some(candidate=>candidate.id===player))throw Error('That teammate is already assigned or is no longer marked In. Choose another teammate.')
 const next=structuredClone(courts)
 next[target.court].players[target.slot]=player
 return next
}

export function lineupReplacementHtml(courts:MatchLineupCourt[],roster:TeamLineupPlayer[],target:LineupReplacementTarget,complete:boolean,history?:TeamResults,fixtureId?:string,canInvite=false,positions?:CoverPositions){
 const context=lineupReplacementContext(courts,roster,target)
 if(!context)return ''
 const unavailable=[target.player,...roster.filter(p=>p.choice==='out').map(p=>p.id)]
 const players=courts[target.court].players,names=Object.fromEntries(lineupNames(roster))
 const proposed=context.candidates.find(p=>p.id===target.preview)
 if(proposed){
  const current={id:target.player,name:context.current}
  const comparison=backupComparison(history,players,[proposed,...(current.id?[current]:[])],unavailable,fixtureId,names,positions)
  const side=(label:string,player:typeof current)=>{
   const record=comparison.rows.find(row=>row.id===player.id)?.record
   return `<div><dt>${label}</dt><dd><strong>${html(player.name)}</strong>${record||''}</dd></div>`
  }
  return `<section class="team-lineup-replacement replacement-preview" aria-label="Replacement preview">
   <h3 tabindex="-1">${context.label} · Review change</h3>
   ${context.partner?`<div class="replacement-partner">${context.partner==='Open spot'?'Partner spot open':'Partner stays · '+html(context.partner)}</div>`:''}
   <dl>${side('Current',current)}${side('Proposed',proposed)}</dl>
   ${history?.more?'<small>Recent team results only</small>':''}
   <div class="replacement-scope">Only this spot changes. Your team sees the change after you publish.</div>
   ${canInvite?`<details class="sub-check"><summary>Ask ${html(proposed.name)} privately</summary>
    <p>Check availability for ${context.label}. A yes leaves the lineup unchanged until you publish.</p>
    <button type="button" class="secondary" data-invite-reserve>Send private invitation</button>
    <p aria-live="polite" tabindex="-1" data-invite-status></p></details>`:''}
   <button type="button" data-apply-replacement>Apply to draft</button>
   <button type="button" class="secondary" data-back-replacement>Back to players</button>
  </section>`
 }
 const comparison=backupComparison(history,players,context.candidates,unavailable,fixtureId,names,positions)
 const swaps=lineupSwapContext(courts,roster,target)
 const swapIntro=swaps&&!swaps.reason?'<p>Exchange assignments with a player on another court. Both players must be marked In.</p>':''
 return `<section class="team-lineup-replacement" aria-label="Available replacements">
  <h3 tabindex="-1">${context.label} · Player ${context.slot}</h3>
  <p>Current player · <strong>${html(context.current)}</strong>${context.partner?`<span>Partner stays · ${html(context.partner)}</span>`:''}</p>
  <h4>${target.player?'Replace player':'Choose player'}</h4>
  <p>Choose an unassigned teammate marked In. Your other courts stay as planned.</p>
  ${!complete?'<p>Only the teammates loaded here are shown.</p>':''}
  ${context.candidates.length?`
   ${history?`<p data-record-caption>${comparison.caption}</p>`:fixtureId?'<button type="button" class="secondary" data-compare-backups>Compare team records</button>':''}
   <ul data-backup-list>${comparison.rows.map((player,index)=>`<li><button type="button" class="secondary" data-choose-lineup-replacement="${html(player.id)}" aria-label="Choose ${html(player.name)} for ${context.label}" aria-describedby="backup-record-${index}">
    <span><strong>${html(player.name)}</strong><span id="backup-record-${index}" class="backup-record">${player.label}${player.record||'<small>In · Not assigned</small>'}</span></span><span aria-hidden="true">Review ›</span></button></li>`).join('')}</ul>`:
   '<p>No unassigned teammates are marked In.</p>'}
  ${target.player&&swaps?`<h4>Swap courts</h4>${swapIntro}
   ${swaps.reason?`<p>${html(swaps.reason)}</p>`:swaps.candidates.length?`<ul aria-label="Available court swaps">${swaps.candidates.map(player=>
    `<li><button type="button" class="secondary" data-review-lineup-swap="${html(player.id)}" aria-label="Review swap with ${html(player.name)} on ${player.label}"><span><strong>Review swap with ${html(player.name)}</strong><small>${player.label}${player.partner?' · Partner: '+html(player.partner):''}</small></span><span aria-hidden="true">›</span></button></li>`).join('')}</ul>`:
    '<p>No players on another court are marked In.</p>'}`:''}
  <p>Selections stay private until you review and publish the lineup.</p>
  <button type="button" class="secondary" data-cancel-lineup-replacement>Back to lineup</button>
 </section>`
}
