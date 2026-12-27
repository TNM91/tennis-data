import {isValidCalendarDate} from '../../lib/calendar-date'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import {teamReplyLabels,type TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {readTeamCourtScore,type TeamResults} from '../../lib/team-results-contract'
import {html} from './html'
import {pairKey,rankedPairs} from './season-history'
import {meetingRecord,opponentHistory,playedBefore} from './season-matchup'
import {courtLabels,lineupNames,matchLineupMessage} from './team-match-lineup'
import {nextMatchTime} from './team-match-time'
import {seasonStats} from './team-season'

type RecordLine={ids:string[];wins:number;played:number}
const record=(line:RecordLine)=>line.wins+'W · '+(line.played-line.wins)+'L'

// Use the same confirmed seat count as the lineup replacement picker.
// A name typed courtside without a linked player never contributes.
function singles(rows:TeamResults['entries']){
 const records=new Map<string,RecordLine>()
 for(const {score} of rows)score?.courtPlayers?.forEach((players,i)=>{
  const id=players.length===1&&players[0].id
  if(!id)return
  const result=readTeamCourtScore(score.courtScores?.[i])
  if(!result||result.defaulted)return
  const line=records.get(id)??{ids:[id],wins:0,played:0}
  line.played++
  if(result.won)line.wins++
  records.set(id,line)
 })
 return [...records.values()]
}

export function matchGamePlan(team:string,match:ReviewedNextMatch,revision:string,initial:MatchLineupCourt[],
 replies:TeamMatchReplies,history:TeamResults){
 const roster=replies.lineupRoster
 if(!roster||!history.canEdit||history.more)throw Error('Incomplete season or captain access')
 const entries=history.entries.filter(e=>e.fixtureId!==revision&&e.score&&playedBefore(e.match,match))
 const stats=seasonStats({...history,entries})
 const meetings=opponentHistory(match,stats)
 const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
 const day=(value:string)=>isValidCalendarDate(value)?date.format(new Date(value+'T12:00:00Z')):'Date to be confirmed'
 const summary=meetingRecord(meetings,day)
 const previous=new Map(meetings?.together)
 for(const line of singles(meetings?.rows??[]))previous.set(line.ids[0],line)
 const records=[...stats.pairs,...singles(stats.rows)]
 const overall=new Map(records.map(line=>[pairKey(line.ids),line]))
 const ranked=rankedPairs(records,previous).filter(p=>p.wins*2>p.played)
 const names=lineupNames(roster)
 const choices=new Map(roster.map(p=>[p.id,p.choice]))
 const courts=structuredClone(initial)
 const picks=initial.flatMap(c=>c.players).filter(Boolean)
 const occupied=new Set(picks)
 const duplicate=occupied.size!==picks.length
 const free=new Set(roster.filter(p=>p.choice==='in'&&!occupied.has(p.id)).map(p=>p.id))
 // Fill around manual choices first, then consider empty courts in the captain's order.
 // Never move a player, change court formats or make up a partnership.
 if(!duplicate)for(const locked of [1,0]){
  for(const court of courts){
   const current=court.players.filter(Boolean)
   if(current.length!==locked||current.length===court.players.length||current.some(id=>choices.get(id)!=='in'))continue
   const fit=ranked.find(p=>p.ids.length===court.players.length&&current.every(id=>p.ids.includes(id))&&
    p.ids.every(id=>current.includes(id)||free.has(id)))
   if(!fit)continue
   for(const id of fit.ids)if(free.delete(id))court.players[court.players.indexOf('')]=id
  }
 }
 const labels=courtLabels(courts)
 const rows=courts.map((court,i)=>{
  const ids=court.players
  const added=ids.filter((id,j)=>id&&!initial[i].players[j]).length
  const key=pairKey(ids)
  const season=overall.get(key),prior=previous.get(key)
  const pending=ids.some(id=>id&&choices.get(id)!=='in')
  const evidence=season?[record(season)+(ids.length===1?' in singles':' together'),prior?record(prior)+' vs this team':''].filter(Boolean).join(' · '):''
  const players=ids.map(id=>{
   if(!id)return 'Open spot'
   const choice=choices.get(id)
   if(choice===undefined)return 'Off roster'
   return names.get(id)+(choice==='in'?'':' ('+(choice?teamReplyLabels[choice]:'Awaiting')+')')
  })
  return {label:labels[i],players,added,evidence,pending,open:ids.includes('')}
 })
 const added=rows.reduce((n,row)=>n+row.added,0)
 const time=nextMatchTime(match)
 const when=day(match.date)+(time?' at '+time:'')
 const title=team+' vs '+match.opponent+' on '+when
 let message='',issue=''
 if(duplicate)issue='A player is on two courts. Fix the duplicate in your lineup first.'
 else if(rows.some(row=>row.pending))issue='Check the flagged picks in your lineup. Only players marked In can be shared in a game plan.'
 else if(courts.length&&!picks.length&&!added)issue='No available starters with a winning record for these courts. Pick players in the lineup editor.'
 else if(courts.length){
  try{
   const lineup=matchLineupMessage(courts,roster,title,'game-plan')
   const head=summary?'\n\nHead to head · '+summary.record+'\nLast meeting · '+summary.results[0].date+' · '+summary.results[0].tally:''
   const text=lineup+head+'\n\nCan you review these courts before I publish?'
   if(text.length<=2400)message=text
   else issue='This plan is too long for one message. Share the lineup separately.'
  }catch{issue='Check your lineup before sharing.'}
 }
 return {courts,rows,added,when,issue,message,opponent:match.opponent,summary,known:!!meetings}
}

export type MatchGamePlan=ReturnType<typeof matchGamePlan>

export function gamePlanHtml(plan:MatchGamePlan){
 const {rows,added,issue,summary}=plan
 const earlier=summary?.results.slice(1)??[]
 const result=({date,tally}:{date:string;tally:string})=>html(date)+' · <span class="gp-score">'+html(tally)+'</span>'
 return `<div class="gp-meetings">
   <div class="gp-art"><img src="./brand/tennis/lineup-v2.webp" alt="">
    <div><small>Head to head</small><strong>${summary?.record??'No record'}</strong></div>
   </div>
   <div class="gp-event"><h3>vs ${html(plan.opponent)}</h3><p>${html(plan.when)}</p>
    ${summary?`<p>Last meeting · ${result(summary.results[0])}</p>`:
     `<p>${plan.known?'No previous result against this team.':'Opponent to be confirmed.'} Using team results only.</p>`}
    ${earlier.length?`<details><summary>Earlier meetings · ${earlier.length}</summary>
     ${earlier.map(line=>'<p>'+result(line)+'</p>').join('')}</details>`:''}
   </div></div>
  ${rows.length?`<div class="gp-lines" role="group" aria-label="Court plan">
   <div class="gp-heading"><h3>Courts</h3><span>${added?added+' suggested':'Your picks'}</span></div>
   <ol>${rows.map(line=>`<li data-fit="${line.pending?'check':line.added?'pick':'keep'}">
    <div><small>${line.label}</small><span>${line.pending?'Check reply':line.added?'Suggested':line.open?'Open':'Kept'}</span></div>
    <strong>${line.players.map(html).join(' &amp; ')}</strong>
    ${line.evidence?`<p>${line.evidence}</p>`:''}</li>`).join('')}</ol>
   <details><summary>How suggestions work</summary>
    <p>Your picks stay put. Open spots go to players marked In with a winning singles or doubles record for that court format. Doubles partners must have won more than they lost together.</p>
    <p>Results against this opponent count twice when comparing options. Records show actual wins and losses. Defaults don’t count toward player records.</p></details>
   </div>`:'<p>Add singles or doubles courts to your lineup to see suggested starters.</p>'}
  ${issue?'<p class="gp-issue">'+html(issue)+'</p>':''}
  ${added?'<button type="button" data-plan-apply>Use suggestions in draft</button>':''}
  ${plan.message?'<button type="button" class="secondary" data-plan-share>Share with co-captain</button>':''}
  ${!rows.length?'<button type="button" data-plan-setup>Set up courts</button>':''}
  ${added||plan.message?'<p class="gp-foot">Private until you save or share. Only publishing updates the team.</p>':''}`
}
