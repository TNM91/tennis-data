import {readTeamCourtScore,type TeamResults} from '../../lib/team-results-contract'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamLineupPlayer} from '../../lib/team-match-replies-contract'
import {html} from './html'
import {courtLabels,lineupNames} from './team-match-lineup'

export function seasonStats(data:TeamResults){
 const starts=new Map<string,number>(),pairs=new Map<string,{ids:string[];wins:number;played:number}>()
 const outcomes=new Map<string,boolean[]>(),players=new Map<string,string>()
 const rows=data.entries.filter(e=>e.score).sort((a,b)=>b.match.date.localeCompare(a.match.date))
 for(const {score} of rows)score?.courtPlayers?.forEach((members,i)=>{
  const result=readTeamCourtScore(score.courtScores?.[i])
  if(!result||result.defaulted)return
  for(const p of members)if(p.id&&!players.has(p.id))players.set(p.id,p.name)
  const ids=members.flatMap(p=>p.id?[p.id]:[]).sort()
  for(const id of ids){
   starts.set(id,(starts.get(id)??0)+1)
   const history=outcomes.get(id)??[]
   history.push(result.won)
   outcomes.set(id,history)
  }
  if(ids.length!==2)return
  const key=ids.join('/'),pair=pairs.get(key)??{ids,played:0,wins:0}
  pair.played++
  if(result.won)pair.wins++
  pairs.set(key,pair)
 })
 const form=rows.map(({score})=>score!.won>score!.lost?'W':score!.won===score!.lost?'T':'L')
 const streak=form.indexOf('L')===-1&&!form.includes('T')?form.length:form.findIndex(x=>x!=='W')
 const sweeps=rows.filter(e=>e.score!.won>0&&!e.score!.lost).length
 const gains=[...outcomes].flatMap(([id,history])=>{
  if(history.length<6)return []
  const recent=history.slice(0,3).filter(Boolean).length,prior=history.slice(3,6).filter(Boolean).length
  return recent>prior?[{id,recent,prior,gain:recent-prior}]:[]
 }).sort((a,b)=>b.gain-a.gain)
 const improved=gains.filter(g=>g.gain===gains[0].gain)
 return {starts,players,improved,pairs:[...pairs.values()].sort((a,b)=>b.wins-a.wins||b.played-a.played),form,streak,sweeps,rows}
}

export function seasonPanel(data:TeamResults){
 const {form,streak,sweeps,pairs,starts,players,improved}=seasonStats(data)
 const names=lineupNames([...players].map(([id,name])=>({id,name})))
 const name=(id:string)=>html(names.get(id)??'Player')
 const leaders=pairs.slice(0,5)
 const rotation=[...starts].sort((a,b)=>a[1]-b[1])
 const peak=rotation.at(-1)?.[1]??1
 const dashboard=data.canEdit&&rotation.length?`<details class="md-stats"><summary>Partnerships &amp; rotation</summary>
  <p>${data.more?'Loaded results only':'Posted results'} · Named players only. Defaults excluded.</p>
  ${leaders.length?`<h4>Doubles · most wins</h4><ol>${leaders.map(pair=>`<li><span>${pair.ids.map(name).join(' &amp; ')}</span><b>${pair.wins}W · ${pair.played-pair.wins}L</b></li>`).join('')}</ol>`:'<p>Record both doubles players to track partnerships.</p>'}
  <h4>Starts · fewest first</h4>
  ${rotation.map(([id,n])=>`<div class="md-starts"><span>${name(id)}</span><meter min="0" max="${peak}" value="${n}" aria-label="${name(id)} starts"></meter><b>${n}</b></div>`).join('')}
  <h4>Most improved · court wins</h4>
  ${improved.map(g=>`<p>${name(g.id)} · ${g.prior} of 3 → ${g.recent} of 3</p>`).join('')}
  <p>${improved.length?'Last three starts compared with the previous three.':rotation.some(([,n])=>n>=6)?'No increase over the previous three starts.':'Players need six recorded starts for a comparison.'}</p>
 </details>`:''

 if(!form.length)return ''
 return `<section class="md-season"><div class="md-art"><img src="./brand/tennis/results-v1.webp" alt=""><small>${data.more?'Recent form · loaded matches':'Team form'} · latest first</small></div>
  <div aria-label="Recent results">${form.slice(0,6).map(r=>`<b data-form="${r}" aria-label="${r==='W'?'Win':r==='L'?'Loss':'Tie'}">${r}</b>`).join('')}</div>
  ${streak>=2?`<strong>${streak}-match winning streak</strong>`:''}
  ${sweeps?`<p>Clean sweep · ${sweeps} ${sweeps===1?'match':'matches'}</p>`:''}
  ${data.record?.wins&&data.record.wins>=5?`<p>Team milestone · ${Math.floor(data.record.wins/5)*5} wins</p>`:''}
  ${dashboard}
  <button type="button" class="secondary" data-week-recap>Share weekly recap</button><p data-recap-status aria-live="polite" aria-atomic="true"></p></section>`
}

export function weeklyRecap(data:TeamResults,team:string){
 const latest=seasonStats(data).rows
 if(!latest.length)return ''
 const date=latest[0].match.date,day=new Date(date+'T12:00:00Z')
 day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7)
 const monday=day.toISOString().slice(0,10)
 const week=latest.filter(e=>e.match.date>=monday)
 const wins=week.filter(r=>r.score!.won>r.score!.lost).length
 return [team+' · Week of '+monday,wins+' wins in '+week.length+' matches'+(data.more?' · loaded results':''),
  ...week.map(e=>e.match.date+' vs '+e.match.opponent+' · '+e.score!.won+'–'+e.score!.lost)].join('\n')
}

export function lineupInsights(data:TeamResults,roster:TeamLineupPlayer[],courts:MatchLineupCourt[],baseline?:MatchLineupCourt[]){
 const {starts,pairs}=seasonStats(data),names=lineupNames(roster)
 const assigned=courts.flatMap(c=>c.players).filter(Boolean)
 const available=roster.filter(p=>p.choice==='in').sort((a,b)=>(starts.get(a.id)??0)-(starts.get(b.id)??0))
 const active=new Set(available.map(p=>p.id))
 const label=(id:string)=>html(names.get(id)??(id?'Off roster':'Open'))
 const candidates=pairs.filter(p=>p.ids.every(id=>active.has(id))&&p.wins>0).slice(0,4)
 const issues=courts.flatMap(({players},i)=>{
  const reasons=new Set(players.flatMap(id=>!id?['Open spot']:assigned.indexOf(id)!==assigned.lastIndexOf(id)?['Double booked']:!active.has(id)?[label(id)+' · check availability']:[]))
  return reasons.size?['<p>'+courtLabels(courts)[i]+' · '+[...reasons].join(' · ')+'</p>']:[]
 })
 const compare=(a:MatchLineupCourt[],title:string)=>{
  const labels=courtLabels(a)
  return '<h4>'+title+'</h4>'+a.map((c,i)=>'<p>'+labels[i]+' · '+c.players.map(label).join(' &amp; ')+'</p>').join('')
 }
 return `<h4>Availability</h4>${issues.join('')||(assigned.length?'<p>All selected players marked In.</p>':'<p>Add your courts to check assignments.</p>')}
  <h4>Winning pairs · marked In</h4>
  ${candidates.map(p=>`<p>${p.ids.map(label).join(' &amp; ')} · ${p.wins}W ${p.played-p.wins}L${p.ids.some(id=>assigned.includes(id))?' · check court slots':''}</p>`).join('')||'<p>No recorded wins together yet.</p>'}
  <h4>Rotation · fewest starts first</h4><p>Based on ${data.more?'loaded':'posted'} courts with players listed. Defaults excluded.</p>
  ${available.map(p=>`<p>${label(p.id)} · ${starts.get(p.id)??0} starts${assigned.includes(p.id)?' · selected':''}</p>`).join('')||'<p>No teammates marked In yet.</p>'}
  ${baseline?compare(baseline,'Saved comparison')+compare(courts,'Working lineup'):''}`
}
