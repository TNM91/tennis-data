import type {SeasonDesk,SeasonMember} from '../../lib/team-season-hub'
import {html} from './html'
import {lineupNames} from './team-match-lineup'
import {nextMatchTime} from './team-match-time'
import type {TeamNextMatchSchedule} from './team-room-data'
import type {SeasonHandoff} from './season-handoff'
import {prepareDate,singlesOptions,type Position,type LineupHistory} from './season-prep'

// Both the import checklist and Captain center use the same read-only snapshot.
export function lineupPreview(desk:SeasonDesk,positions:ReadonlyMap<string,Position>|undefined,history?:LineupHistory,limited=false,schedule?:TeamNextMatchSchedule){
 const labels=lineupNames(desk.members)
 const name=(m:SeasonMember)=>html(labels.get(m.id))
 const starts=(m:SeasonMember)=>history?.starts.get(m.id)??0
 return (id:string,target:number,singles:number,rotate:boolean):{html:string;draft?:SeasonHandoff;pairings?:SeasonHandoff['courts']}=>{
  const row=desk.rows.find(r=>r.id===id)
  if(!row)return {html:'<span>Refresh the schedule to check this match.</span>'}
  const day=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
  const options=singlesOptions(target)
  const count=options.includes(singles)?singles:options[0]
  const {courts,available,maybe,awaiting,bench,short}=prepareDate(desk,id,target,count,history,positions,rotate)
  const canRotate=!!target&&!!bench.length&&starts(available[0])!==starts(available[available.length-1])
  const rotation=rotate&&canRotate
  const player=(m:SeasonMember)=>name(m)+(rotation?` <b>(${starts(m)})</b>`:'')
  const reasons=({players,size,record}:typeof courts[number])=>{
   const matching=players.filter(p=>positions?.get(p.id)===(size===1?'singles':'doubles'))
   const format=size===1?'Singles':'Doubles'
   const fit=matching.length===2?'Both listed for doubles':matching.length===1?
    (players.length===2?name(matching[0])+' · Doubles':format+' on roster'):''
   return [record&&record+' together',fit].filter(Boolean).join(' · ')
  }
  const cards=courts.map((court,i)=>{
   const {size,players}=court
   const open=players.length<size
   const caption=reasons(court)
   return `<div class="hub-court" data-open="${open}">
    <small>${size===1?'Singles '+(i+1):'Doubles '+(i-count+1)}</small>
    <strong>${[...players.map(player),...Array(size-players.length).fill('<em>Open</em>')].join(' + ')}</strong>
    ${caption?`<span>${caption}</span>`:''}</div>`
  }).join('')
  const notes=[
   !positions?'Roster positions unavailable.':'',
   !history?'Match history unavailable.':limited?'Based on recent results.':'',
   rotation?'Fewer starts first. Starts shown in parentheses.':canRotate?
    (positions?.size?'Roster positions and winning pairs first.':'Winning pairs first, then fewer starts.'):''
  ].filter(Boolean).join(' ')
  const eligible=target>0&&available.length>0
  const pairings:SeasonHandoff['courts']|undefined=eligible?courts.map(({size,players})=>({
    format:size===1?'singles':'doubles',
    players:Array.from({length:size},(_,i)=>players[i]?.id??'')
   })):undefined
  const draft:SeasonHandoff|undefined=pairings&&schedule&&!schedule.nextMatch&&desk.rows[0]===row?{
   row,expected:schedule.revision,courts:pairings
  }:undefined
  const next=!eligible?'':!schedule?'Refresh to check Match Day.':schedule.nextMatch?
   'Finish the current match before starting another.':desk.rows[0]!==row?'Only the earliest match can move to Match Day.':''
  return {draft,pairings,html:`<div class="lineup-plan">
   <div class="lineup-summary hub-opponent" tabindex="-1">
    <small>${day.format(new Date(row.match.date+'T12:00:00Z'))}${row.match.side==='home'?' · Home':row.match.side==='away'?' · Away':''}</small>
    <strong>${html(row.match.opponent)}</strong>
    <span>${html(nextMatchTime(row.match)||'Time TBD')}</span>
    <span class="${short?'hub-warning':''}">${available.length} in${target?short?' · '+short+' short':' · Covered':''}</span>
   </div>
   ${row.match.facility?`<span>${html(row.match.facility)}</span>`:''}
   ${target?`<div class="lineup-format" role="group" aria-label="Courts">
    <label>Singles<select data-singles>${options.map(n=>`<option ${n===count?'selected':''}>${n}</option>`).join('')}</select></label>
    <label>Doubles<select data-doubles>${[...options].reverse().map(n=>`<option ${n===count?'selected':''}>${(target-n)/2}</option>`).join('')}</select></label>
   </div>
   ${canRotate?`<div class="lineup-switch" role="group" aria-label="Lineup priority">
    <button type="button" data-hub="strategy" data-strategy="fit" aria-pressed="${!rotation}">Best fit</button>
    <button type="button" data-hub="strategy" data-strategy="rotate" aria-pressed="${rotation}">Rotate starts</button>
   </div>`:''}
   ${notes?`<span>${notes}</span>`:''}${cards}
   ${bench.length?`<span>Reserves · ${bench.map(player).join(', ')}</span>`:''}`:
   '<span>Choose a lineup size for this preview.</span>'}
   ${maybe.length?`<span>Maybe · ${maybe.map(name).join(', ')}</span>`:''}
   ${awaiting.length?`<span>${awaiting.length} awaiting replies</span>`:''}
   ${draft?`<details class="lineup-handoff">
    <summary>Use in Match Day</summary>
    <strong>${html(row.match.opponent)} · ${day.format(new Date(row.match.date+'T12:00:00Z'))}</strong>
    <span>This makes it your team’s next match and carries over replies. Your lineup stays private until you publish.</span>
    ${short?`<span>${short} open ${short===1?'spot':'spots'} to fill before saving.</span>`:''}
    <button type="button" class="primary" data-hub="carry-lineup">Make next match &amp; edit</button>
   </details>`:`<span>${next||'Preview only. No assignments sent.'}</span>`}
  </div>`}
 }
}
