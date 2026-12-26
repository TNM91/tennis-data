import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {formatCalendarDay} from '../../lib/calendar-date'
import {maxTeamLineupCourts} from '../../lib/team-match-lineup-contract'
import {html} from './html'
import {nextMatchTime} from './team-match-time'
import {courtLabels} from './team-match-lineup'
import {teamMatchReadiness} from './team-match-readiness'

export const assignmentPrompt='Open Team → Next match to confirm your assignment or request a change.'

export type LineupCard={
 team:string;opponent:string;day:string;place:string;courts:{label:string;names:string}[]
}

// Construct a new, minimal export. Private edits, account suffixes, member IDs,
// availability, reserves and follow-up reasons stay in the captain's view.
export function lineupCard(team:string,match:ReviewedNextMatch,replies:TeamMatchReplies):LineupCard|undefined{
 const published=replies.sharedLineup,roster=replies.lineupRoster
 if(!published||!roster||!replies.rosterComplete||!replies.lineupReplies)return
 const ready=teamMatchReadiness(published.courts,replies)
 if(!ready.hasLineup||ready.open||ready.duplicates||ready.attention.length)return
 const assigned=new Set(published.courts.flatMap(c=>c.players))
 if(replies.lineupReplies.some(r=>r.version===published.version&&r.choice==='needs_change'&&assigned.has(r.profileId)))return
 const names=new Map(roster.map(p=>[p.id,p.name]))
 const labels=courtLabels(published.courts)
 return {team,opponent:match.opponent,day:formatCalendarDay(match.date)+' · '+(nextMatchTime(match)||'Time TBD'),
  place:match.facility||'Venue TBD',courts:published.courts.map((court,i)=>({
   label:labels[i],names:court.players.map(id=>names.get(id)).join(' & ')
  }))}
}

// A chat post can be edited or superseded. Treat it as a copy and open the
// live schedule independently. Never derive assignments or permissions from text.
export function chatLineupCard(body:string){
 const prefix='Lineup for our match vs '
 if(!body.startsWith(prefix)||!body.endsWith(assignmentPrompt)||body.length>2400)return ''
 const lines=body.split('\n')
 if(lines.length<5||lines.length>maxTeamLineupCourts+4||lines.at(-1)!==assignmentPrompt||lines.at(-2)!==''||lines[1]!=='')return ''
 const heading=lines[0].slice(prefix.length)
 const when=/ on (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Za-z]+ \d{1,2}\b/.exec(heading)
 if(!when?.index)return ''
 const tally={Singles:0,Doubles:0}
 const rows=[]
 for(const line of lines.slice(2,-2)){
  const entry=/^(Singles|Doubles) ([1-9]\d?) — (.+)$/.exec(line)
  if(!entry||!entry[3].trim())return ''
  const kind=entry[1] as keyof typeof tally
  if(++tally[kind]!==Number(entry[2]))return ''
  rows.push(`<span class="prep-chat-row"><small>${kind} ${entry[2]}</small><strong>${html(entry[3])}</strong></span>`)
 }
 return `<button type="button" class="secondary prep-chat-card" data-chat-lineup-copy>
  <span class="prep-chat-top"><small>Lineup copy</small><strong>vs ${html(heading.slice(0,when.index))}</strong></span>
  <span class="prep-chat-slot">${html(heading.slice(when.index+4))}</span>
  ${rows.join('')}<span class="prep-chat-link">Open latest match <span aria-hidden="true">→</span></span></button>`
}
