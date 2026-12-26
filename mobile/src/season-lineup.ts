import type {SeasonDesk,SeasonMember} from '../../lib/team-season-hub'
import {html} from './html'
import {courtLabels,lineupNames} from './team-match-lineup'
import {reviewCourts,type DateDraft} from './season-lineup-drafts'
import {nextMatchTime} from './team-match-time'
import type {TeamNextMatchSchedule} from './team-room-data'
import {sameSeasonCourts,type SeasonHandoff} from './season-handoff'
import {prepareDate,singlesOptions,type Position,type LineupHistory} from './season-prep'
import {compareCourts,meetingsHtml,opponentHistory,pairNote} from './season-matchup'

// Both the import checklist and Captain center use the same read-only snapshot.
export function lineupPreview(desk:SeasonDesk,positions:ReadonlyMap<string,Position>|undefined,history?:LineupHistory,limited=false,schedule?:TeamNextMatchSchedule){
 const labels=lineupNames(desk.members)
 const name=(m:SeasonMember)=>html(labels.get(m.id))
 const starts=(m:SeasonMember)=>history?.starts.get(m.id)??0
 return (id:string,target:number,singles:number,rotate:boolean,saved?:DateDraft):{html:string;draft?:SeasonHandoff;pairings?:SeasonHandoff['courts'];suggested?:SeasonHandoff['courts']}=>{
  const row=desk.rows.find(r=>r.id===id)
  if(!row)return {html:'<span>Refresh the schedule to check this match.</span>'}
  const day=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
  const locked=saved&&reviewCourts(desk,id,saved.courts)
  if(locked){
   target=locked.size
   singles=locked.courts.filter(c=>c.format==='singles').length
  }
  const options=singlesOptions(target)
  const count=options.includes(singles)?singles:options[0]
  const meetings=opponentHistory(row.match,history)
  const matchHistory=history&&meetings?{...history,pairs:meetings.pairs}:history
  const build=(rotation:boolean)=>prepareDate(desk,id,target,count,matchHistory,positions,rotation)
  const {courts,available,maybe,awaiting,bench:reserves,short:shortage}=build(!locked&&rotate)
  const assigned=new Set(locked?.courts.flatMap(c=>c.players))
  const bench=locked?available.filter(p=>!assigned.has(p.id)):reserves
  const short=locked?locked.size-locked.filled:shortage
  const canRotate=!locked&&!!target&&!!bench.length&&starts(available[0])!==starts(available[available.length-1])
  const rotation=rotate&&canRotate
  const player=(m:SeasonMember)=>name(m)+(rotation?` <b>(${starts(m)})</b>`:'')
  const reasons=({players,size,record}:typeof courts[number])=>{
   const matching=players.filter(p=>positions?.get(p.id)===(size===1?'singles':'doubles'))
   const format=size===1?'Singles':'Doubles'
   const fit=matching.length===2?'Both listed for doubles':matching.length===1?
    (players.length===2?name(matching[0])+' · Doubles':format+' on roster'):''
   return [pairNote(players.map(p=>p.id),meetings,record),fit].filter(Boolean).join(' · ')
  }
  const cards=locked?courtEditors(locked,available,labels):courts.map((court,i)=>{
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
    (meetings?.together.size?'Past results against this team count twice when ranking pairs.':
     positions?.size?'Roster positions and winning pairs first.':'Winning pairs first, then fewer starts.'):''
  ].filter(Boolean).join(' ')
  const eligible=locked?locked.filled>0:target>0&&available.length>0
  const asLineup=(source:typeof courts):SeasonHandoff['courts']=>source.map(({size,players})=>({
    format:size===1?'singles':'doubles',
    players:Array.from({length:size},(_,i)=>players[i]?.id??'')
   }))
  const suggested=target&&!locked?asLineup(courts):undefined
  const comparison=locked?compareCourts(locked.courts,asLineup(courts),labels,history,meetings,'My draft','Best fit'):
   canRotate&&suggested?compareCourts(suggested,asLineup(build(!rotation).courts),labels,history,meetings,
    rotation?'Rotate starts':'Best fit',rotation?'Best fit':'Rotate starts'):''
  const pairings=eligible?locked?.courts??suggested:undefined
  const shared=desk.sharedLineups?.find(s=>s.id===row.id)
  const captainDraft=shared&&pairings?{version:shared.version,approvedBy:shared.approvedBy,matches:sameSeasonCourts(shared.courts,pairings)}:undefined
  const draft:SeasonHandoff|undefined=pairings&&schedule&&!schedule.nextMatch&&desk.rows[0]===row?{
   row,expected:schedule.revision,courts:pairings,captainDraft
  }:undefined
  const next=!eligible?'':!schedule?'Refresh to check Match Day.':schedule.nextMatch?
   'Finish the current match before starting another.':desk.rows[0]!==row?'Only the earliest match can move to Match Day.':''
  return {draft,pairings,suggested,html:`<div class="lineup-plan">
   <div class="lineup-summary hub-opponent" tabindex="-1">
    <small>${day.format(new Date(row.match.date+'T12:00:00Z'))}${row.match.side==='home'?' · Home':row.match.side==='away'?' · Away':''}</small>
    <strong>${html(row.match.opponent)}</strong>
    <span>${html(nextMatchTime(row.match)||'Time TBD')}</span>
    <span class="${short?'hub-warning':''}">${locked?locked.filled+'/'+locked.size+' filled · '+available.length+' in':available.length+' in'+(target?short?' · '+short+' short':' · Covered':'')}</span>
   </div>
   ${row.match.facility?`<span>${html(row.match.facility)}</span>`:''}
   ${meetingsHtml(meetings)}
   ${locked?`<div class="season-local-info"><small>Private draft · This device</small>
    ${saved?.changed||locked.changed?'<span class="hub-warning">Availability changed. Check the open spots.</span>':''}
    <span>Changes save here automatically. Pick a starter to swap spots or a reserve to replace them.</span></div>
    ${comparison}${cards}
    ${bench.length?`<span>Reserves · ${bench.map(name).join(', ')}</span>`:''}`:target?`<div class="lineup-format" role="group" aria-label="Courts">
    <label>Singles<select data-singles>${options.map(n=>`<option ${n===count?'selected':''}>${n}</option>`).join('')}</select></label>
    <label>Doubles<select data-doubles>${[...options].reverse().map(n=>`<option ${n===count?'selected':''}>${(target-n)/2}</option>`).join('')}</select></label>
   </div>
   ${canRotate?`<div class="lineup-switch" role="group" aria-label="Lineup priority">
    <button type="button" data-hub="strategy" data-strategy="fit" aria-pressed="${!rotation}">Best fit</button>
    <button type="button" data-hub="strategy" data-strategy="rotate" aria-pressed="${rotation}">Rotate starts</button>
   </div>`:''}
   ${comparison}${notes?`<span>${notes}</span>`:''}${cards}
   ${bench.length?`<span>Reserves · ${bench.map(player).join(', ')}</span>`:''}`:
   '<span>Choose a lineup size for this preview.</span>'}
   ${maybe.length?`<span>Maybe · ${maybe.map(name).join(', ')}</span>`:''}
   ${awaiting.length?`<span>${awaiting.length} awaiting replies</span>`:''}
   ${draft?`<details class="lineup-handoff">
    <summary>Use in Match Day</summary>
    <strong>${html(row.match.opponent)} · ${day.format(new Date(row.match.date+'T12:00:00Z'))}</strong>
    ${captainDraft&&!captainDraft.matches?'<span class="hub-warning">These picks differ from the shared draft. Moving them won’t carry over approval.</span>':
     captainDraft?.approvedBy?'<span class="season-captain-tag">Matches the approved courts</span>':''}
    <span>This makes it your team’s next match and carries over replies. Your lineup stays private until you publish.</span>
    ${short?`<span>${short} open ${short===1?'spot':'spots'} to fill before saving.</span>`:''}
    <button type="button" class="primary" data-hub="carry-lineup">Make next match &amp; edit</button>
   </details>`:`<span>${next||(locked?'No assignments sent.':'Preview only. No assignments sent.')}</span>`}
  </div>`}
 }
}

function courtEditors(plan:DateDraft,available:SeasonMember[],names:Map<string,string>){
 const courts=courtLabels(plan.courts)
 const assigned=new Map<string,string>()
 plan.courts.forEach((c,i)=>c.players.forEach(id=>{if(id)assigned.set(id,courts[i])}))
 return plan.courts.map((court,i)=>`<div class="hub-court season-edit-court" data-open="${court.players.includes('')}">
  <small>${courts[i]}</small>
  ${court.players.map((pick,j)=>`<select data-season-spot="${i}:${j}" aria-label="${courts[i]}, player ${j+1}">
   <option value="">Open spot</option>
   ${available.map(({id})=>`<option value="${html(id)}" ${id===pick?'selected':''}>${html(names.get(id))}${id===pick?'':assigned.has(id)?' · Swap '+assigned.get(id):' · Reserve'}</option>`).join('')}
  </select>`).join('')}
 </div>`).join('')
}
