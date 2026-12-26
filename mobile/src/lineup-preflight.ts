import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {privateLineupReview} from './team-lineup-private-review'
import {html} from './html'
import {sameSeasonCourts,type SeasonHandoff} from './season-handoff'
import {lineupNames} from './team-match-lineup'

function finalCourtReview(courts:MatchLineupCourt[],replies:TeamMatchReplies|null,origin?:SeasonHandoff){
 const roster=replies?.lineupRoster??[]
 const available=new Set(roster.filter(m=>m.choice==='in').map(m=>m.id))
 const picks=courts.flatMap(c=>c.players)
 const count=picks.filter(id=>available.has(id)).length
 const draft=origin?.captainDraft
 const matches=origin&&draft?.matches&&sameSeasonCourts(courts,origin.courts)&&count===picks.length
 const name=draft?.approvedBy&&lineupNames(roster).get(draft.approvedBy)
 const review=!draft?'':draft.approvedBy?matches?
  `<strong>Season draft approved${name?' by '+html(name):''}</strong>`:
  '<strong class="check-changed">Courts or availability changed after approval.</strong>':
  '<span>Season draft · No approval recorded</span>'
 return `<div class="final-court-review"><small>Final check</small>
  <span>${courts.length} ${courts.length===1?'court':'courts'} · ${picks.length} ${picks.length===1?'player':'players'}</span>
  ${review}</div>`
}

export function lineupChecks(courts:MatchLineupCourt[],replies:TeamMatchReplies|null){
 const roster=new Map(replies?.lineupRoster?.map(p=>[p.id,p.choice]))
 const ids=courts.flatMap(c=>c.players)
 const checks=privateLineupReview(courts,replies).rows.flatMap(row=>{
  const seen=new Set<number>()
  return row.issues.flatMap(({slot,detail})=>{
   if(seen.has(slot))return []
   seen.add(slot)
   const id=courts[row.court].players[slot]
   const duplicate=!!id&&ids.indexOf(id)!==ids.lastIndexOf(id)
   const blocked=!id||duplicate||!roster.has(id)||roster.get(id)==='out'
   return [{key:row.court+':'+slot,label:row.label,detail,blocked}]
  })
 })
 return checks.sort((a,b)=>Number(b.blocked)-Number(a.blocked))
}

export function lineupCheckHtml(courts:MatchLineupCourt[],replies:TeamMatchReplies|null,preview=false,disabled=false,origin?:SeasonHandoff){
 if(!courts.length)return ''
 const checks=lineupChecks(courts,replies).map(c=>origin?{...c,blocked:true}:c)
 const blocked=checks.filter(c=>c.blocked).length
 const title=checks.length?'Lineup check':preview?'Everyone is marked In':'Ready to review'
 const count=blocked?blocked+' to fix':checks.length+' to check'
 const hint=origin&&blocked?'Only players marked In can start this lineup. Tap a spot to change it.':
  blocked?(blocked<checks.length?'Fix required spots first. Other replies are optional.':'Tap a spot to edit its assignment.'):checks.length?
  'You can publish with pending replies. Tap a spot to change it.':
  (preview?'Court confirmations come after publishing.':'Everyone is marked In. Review will recheck availability.')
 return `<section class="lineup-check" aria-label="Publish readiness" data-state="${blocked?'fix':checks.length?'check':'ready'}">
  ${preview?finalCourtReview(courts,replies,origin):''}
  <div><strong>${title}</strong>${checks.length?`<span>${count}</span>`:'<span aria-hidden="true">✓</span>'}</div>
  <p>${hint}</p>
  ${checks.map(c=>`<button type="button" data-fix-spot="${c.key}" ${disabled?'disabled':''}><span><small>${html(c.label)} · ${c.blocked?'Fix':'Check'}</small>${html(c.detail)}</span><span aria-hidden="true">›</span></button>`).join('')}
 </section>`
}
