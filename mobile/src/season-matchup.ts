import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import {formatCalendarDay} from '../../lib/calendar-date'
import {html} from './html'
import {seasonStats} from './team-season'
import {courtLabels} from './team-match-lineup'
import {pairKey,rankedPairs} from './season-history'
import type {LineupHistory} from './season-prep'

const opponentKey=(value:string)=>value.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
type Pair=LineupHistory['pairs'][number]
const record=(pair:Pair)=>pair.wins+'W · '+(pair.played-pair.wins)+'L'

export function playedBefore(prior:ReviewedNextMatch,match:ReviewedNextMatch){
 return prior.date<match.date||prior.date===match.date&&prior.timeZone===match.timeZone&&
  !!prior.time&&!!match.time&&prior.time<match.time
}

export function opponentHistory(match:ReviewedNextMatch,history?:LineupHistory){
 const key=opponentKey(match.opponent)
 if(!history?.rows||!key||/^(?:t\.?b\.?[ad]\.?|unknown|opponent|pending|bye|to be (?:announced|determined))$/.test(key))return
 // Same team room and exact opponent label. Never assume a similarly named
 // team is the same opponent or use a later result to preview an earlier date.
 const rows=history.rows.filter(({match:prior,score})=>score&&opponentKey(prior.opponent)===key&&playedBefore(prior,match))
 const stats=seasonStats({canEdit:true,more:false,entries:rows})
 const together=new Map(stats.pairs.map(p=>[pairKey(p.ids),p]))
 // Preserve roster position rules and winning season records. Prior wins
 // against this team only affect the order of eligible partnerships.
 const pairs=rankedPairs(history.pairs,together)
 return {rows:stats.rows,together,pairs}
}

type Meetings=ReturnType<typeof opponentHistory>
export function meetingRecord(meetings:Meetings,day:(date:string)=>string=formatCalendarDay){
 if(!meetings?.rows.length)return
 const rows=meetings.rows
 const wins=rows.filter(r=>r.score!.won>r.score!.lost).length
 const losses=rows.filter(r=>r.score!.won<r.score!.lost).length
 const ties=rows.length-wins-losses
 const results=rows.map(({match,score})=>{
  const result=score!.won>score!.lost?'Won':score!.won===score!.lost?'Tied':'Lost'
  return {date:day(match.date),tally:`${result} ${score!.won}–${score!.lost}`}
 })
 return {record:`${wins}W · ${losses}L${ties?' · '+ties+'T':''}`,results}
}

export function meetingsHtml(meetings:Meetings){
 if(!meetings)return ''
 const summary=meetingRecord(meetings)
 const rows=meetings.rows
 if(!summary)return '<span class="season-unseen">No previous result against this team.</span>'
 const line=(i:number)=>'<span>'+html(summary.results[i].date+' · '+summary.results[i].tally)+'</span>'
 const headline=`<small>Head to head</small><strong>${summary.record}</strong>`
 return `<div class="season-opponent">${headline}${line(0)}
  ${rows.length>1?`<details><summary>Earlier meetings (${rows.length-1})</summary>
   ${rows.slice(1).map((_,i)=>line(i+1)).join('')}</details>`:''}
 </div>`
}

export function pairNote(ids:string[],meetings:Meetings,overall?:string){
 const pair=meetings?.together.get(pairKey(ids))
 if(!pair)return overall?overall+' together':''
 return (overall&&overall!==record(pair)?overall+' together · ':'')+record(pair)+' vs this team'
}

export function compareCourts(current:MatchLineupCourt[],other:MatchLineupCourt[],labels:Map<string,string>,
 history:LineupHistory|undefined,meetings:Meetings,left:string,right:string){
 const titles=courtLabels(current)
 const records=new Map(history?.pairs.map(p=>[pairKey(p.ids),p]))
 const side=(label:string,court:MatchLineupCourt)=>{
  const ids=court.players
  const names=ids.map(id=>id?html(labels.get(id)??'Teammate'):'Open spot').join(' + ')
  const pair=records.get(pairKey(ids))
  const starts=ids.filter(Boolean).map(id=>history?.starts.get(id)??0)
  const note=pair?pairNote(ids,meetings,record(pair)):ids.every(Boolean)&&ids.length===2?'No recorded starts together':''
  const info=history?[note,starts.length?'Season starts · '+starts.join(' + '):''].filter(Boolean):[]
  return `<div><small>${label}</small><strong>${names}</strong>${info.map(text=>'<span>'+text+'</span>').join('')}</div>`
 }
 const changes=current.flatMap((court,i)=>{
  const alt=other[i]
  if(!alt||court.format!==alt.format||pairKey(court.players)===pairKey(alt.players))return []
  return [`<div class="season-difference"><b>${titles[i]}</b>${side(left,court)}${side(right,alt)}</div>`]
 })
 if(!changes.length)return '<span class="season-same">'+left+' and '+right+' have the same courts.</span>'
 return `<details class="season-compare">
  <summary>Compare lineups · ${changes.length} ${changes.length===1?'court differs':'courts differ'}</summary>
  ${changes.join('')}
 </details>`
}
