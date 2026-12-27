import {eventCalendarStart,formatCalendarDay} from '../../lib/calendar-date'
import type {CourtCheckInSnapshot} from '../../lib/native-team-court-check-in'
import type {TeamResults} from '../../lib/team-results-contract'
import type {Position} from './season-prep'
import {readTeamCourtScore} from '../../lib/team-results-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {html} from './html'
import {courtLabels} from './team-match-lineup'
import {courtArrivalLabels} from '../../lib/native-team-court-check-in'
import {matchForm} from './match-form'

export function kickoff(match:CourtCheckInSnapshot['match'],now=Date.now()){
 const start=eventCalendarStart(match.date,match.time,match.timeZone)
 if(!start)return 'Time to be confirmed'
 const minutes=Math.ceil((start.getTime()-now)/60000)
 if(minutes<0)return 'Scheduled start passed'
 if(minutes===0)return 'Starting now'
 if(minutes>=10080)return 'Scheduled'
 if(minutes>=1440)return 'In '+Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h'
 return 'In '+(minutes>=60?Math.floor(minutes/60)+'h ':'')+minutes%60+'m'
}

export function warmupPlan(lineup:CourtCheckInSnapshot['lineup'],owner:string){
 const court=lineup.courts.find(c=>c.players.includes(owner))
 if(!court)return ''
 const partner=court.players.find(id=>id!==owner)
 const tasks=partner?[
  'Agree with '+lineup.names[partner]+' on middle balls and serve signals.',
  'Trade six crosscourt returns each, then four first volleys.',
  'Serve wide and down the T. Call the planned net move before each serve.'
 ]:[
  'Hit eight relaxed crosscourt shots on each side.',
  'Return four serves deep through the middle.',
  'Serve twice to each box. Recover behind the baseline for the next ball.'
 ]
 return `<div class="md-warmup"><strong>${partner?'Doubles':'Singles'} warm-up</strong>
  ${tasks.map(task=>`<label><input type="checkbox"><span>${html(task)}</span></label>`).join('')}
  <p>First point · ${partner?'Return crosscourt and close the middle together.':'Aim deep crosscourt and change direction on a short ball.'}</p></div>`
}
export function matchPass(snap:CourtCheckInSnapshot,owner:string,changed:boolean,state='',status=''){
 const {match,lineup}=snap
 const i=lineup.courts.findIndex(c=>c.players.includes(owner))
 const partner=lineup.courts[i]?.players.find(p=>p!==owner)
 const board=lineup.tactics?.board
 const arrivals=snap.arrivals.team
 const statuses=new Map(arrivals?.map(a=>[a.player,a.status]))
 const assigned=lineup.courts.flatMap(c=>c.players)
 const attention=assigned.some(id=>statuses.get(id)==='running_late')?'View late court':
  assigned.some(id=>!statuses.has(id))?'Find missing check-in':'View courts'
 const start=eventCalendarStart(match.date,match.time,match.timeZone)
 return `<section class="md-pass">
  <div class="md-art"><img src="./brand/tennis/match-v1.webp" alt=""><small>${i<0?'Team match':'Your match'} · ${status?html(status):`<span data-kickoff>${kickoff(match)}</span>`}</small></div>
  <h3>vs ${html(match.opponent)}</h3>
  ${state}
  ${changed?'<strong class="md-change">Lineup updated · Review the new courts</strong>':''}
  ${i<0?'':`<strong>${courtLabels(lineup.courts)[i]}${partner?' · '+html(lineup.names[partner]):''}</strong>`}
  <p>${html(formatCalendarDay(match.date,match.date.slice(0,4)!==String(new Date().getFullYear())))}${start?' · '+html(start.toLocaleTimeString('en-US',{timeZone:match.timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'})):''}</p>
  ${match.facility.trim()?`<p>${html(match.facility)}</p>${/^(court|ct)\s*#?\d+$/i.test(match.facility.trim())?'':`<details><summary>Directions</summary><div class="md-pair"><button type="button" class="secondary" data-map="apple">Apple Maps</button><button type="button" class="secondary" data-map="google">Google Maps</button></div></details>`}`:'<p>Court to be confirmed</p>'}
  ${i>=0||arrivals?`<div class="md-pair md-shortcuts">
  ${i>=0?`<button type="button" class="secondary" data-my-arrival>My check-in${snap.arrivals.own?'<span class="arrival-state">'+courtArrivalLabels[snap.arrivals.own.status]+'</span>':''}</button><button type="button" class="secondary" data-ticket-calendar>Add to calendar</button>`:''}
   ${arrivals?`<button type="button" class="secondary" data-find-court>${attention}</button>`:''}
  </div>`:''}
  ${partner?'<button class="secondary" type="button" data-partner-chat>Message partner</button>':''}
  ${i>=0?`<details class="md-plan"><summary>Game plan &amp; warm-up</summary>
    ${board?`<strong>${html(board.name)}</strong><p>${html(board.focus)}</p><p>${html(board.note)}</p><button type="button" class="secondary" data-game-plan>View tactics board</button>`:''}
    ${warmupPlan(lineup,owner)}
   </details>`:''}
 </section>`
}

export function readiness(snap:CourtCheckInSnapshot,replies?:TeamMatchReplies){
 if(!snap.arrivals.team)return ''
 const checks=new Map(snap.arrivals.team.map(a=>[a.player,a.status]))
 const players=snap.lineup.courts.flatMap(c=>c.players)
 const count=(status?:string)=>players.filter(p=>checks.get(p)===status).length
 const confirmations=replies?.sharedLineup?.version===snap.lineup.version?replies.lineupReplies?.filter(r=>r.version===snap.lineup.version&&players.includes(r.profileId)):undefined
 const tally=(title:string,n:number)=>`<div><dt>${title}</dt><dd>${n}</dd></div>`
 return `<section class="md-ready" aria-label="Captain readiness"><small>Captain readiness</small>
 <h3>${count('here')} / ${players.length} here</h3>
 <progress aria-label="Players here" value="${count('here')}" max="${players.length}"></progress>
 <dl>${tally('En route',count('on_my_way'))}${tally('Late',count('running_late'))}${tally('No check-in',count())}</dl>
 ${confirmations?`<p>Lineup replies</p><dl>${tally('Confirmed',confirmations.filter(c=>c.choice==='confirmed').length)}${tally('Change',confirmations.filter(c=>c.choice==='needs_change').length)}${tally('Awaiting',players.length-confirmations.length)}</dl>`:'<p>Lineup replies unavailable</p>'}
 </section>`
}

export function recordInsights(data:TeamResults,owner:string){
 const rows=data.entries.flatMap(({score,match})=>{
  if(!score?.myCourt)return []
  const ix=score.myCourt-1, result=readTeamCourtScore(score.courtScores?.[ix])
  if(!result||result.defaulted)return []
  const pair=score.courtPlayers?.[ix]
  return [{date:match.date,won:result.won,partner:pair?.length===2?(pair.some(p=>p.id===owner)?pair.find(p=>p.id!==owner):{name:pair.map(p=>p.name).sort().join(' & ') }):undefined}]
 }).sort((a,b)=>b.date.localeCompare(a.date))
 if(!rows.length)return ''
 const partners=new Map<string,{name:string,w:number,l:number}>()
 for(const {partner,won} of rows){
  if(!partner)continue
  const key=partner.id??'pair:'+partner.name
  const stats=partners.get(key)??{name:partner.name,w:0,l:0}
  if(won)stats.w++;else stats.l++
  partners.set(key,stats)
 }
 const wins=rows.filter(r=>r.won).length
 return `<section class="md-ready"><small>Your courts · ${data.more?'Loaded results':'Team season'}</small>
 <h3>${wins}W · ${rows.length-wins}L</h3>${matchForm(rows.map(r=>r.won?'W':'L'))}
 ${partners.size?`<details><summary>Doubles history · by listed pair</summary>${[...partners.values()].map(p=>`<p>${html(p.name)} · ${p.w}W · ${p.l}L</p>`).join('')}</details>`:''}</section>`
}

export type CoverPositions=ReadonlyMap<string,Position>
type CoverRecord={id:string;name:string;format:number;together:number;wins:number;pairWins:number;partner?:string;position?:Position}
export function coverOptions(history:TeamResults|undefined,ids:string[],reserves:{id:string;name:string}[],out:string[],fixtureId?:string,positions?:CoverPositions):CoverRecord[]{
 const partner=ids.length===2?ids.find(id=>id&&!out.includes(id)):undefined
 const court=ids.length===2?'doubles':'singles'
 return reserves.map(member=>{
  let together=0,format=0,wins=0,pairWins=0
  for(const entry of history?.entries??[]){
   if(fixtureId&&entry.fixtureId===fixtureId)continue
   entry.score?.courtPlayers?.forEach((pair,i)=>{
    if(pair.length!==ids.length||!pair.some(p=>p.id===member.id))return
    const result=readTeamCourtScore(entry.score?.courtScores?.[i])
    if(!result||result.defaulted)return
    format++
    if(result.won)wins++
    if(partner&&pair.some(p=>p.id===partner)){
     together++
     if(result.won)pairWins++
    }
   })
  }
  const position:Position|undefined=positions?.get(member.id)===court?court:undefined
  return {...member,format,together,wins,pairWins,partner,position}
 }).sort(compareCover)
}

export function coverRecord(option:CoverRecord,names:Record<string,string>,doubles:boolean){
 const {format,together,wins,pairWins,partner,position}=option
 const pair=together&&partner?`With ${names[partner]||'partner'} · ${pairWins}W ${together-pairWins}L`:''
 const record=format?`${doubles?'Doubles':'Singles'} · ${wins}W ${format-wins}L`:''
 return [position?'Listed for '+position:'',pair,record].filter(Boolean).map(line=>`<small>${html(line)}</small>`).join('')
}

export function compareFit(a:CoverRecord,b:CoverRecord){
 return b.pairWins-a.pairWins||Number(!!b.position)-Number(!!a.position)
}
export function compareCover(a:CoverRecord,b:CoverRecord){
 return compareFit(a,b)||b.wins-a.wins||
  (a.together-a.pairWins)-(b.together-b.pairWins)||a.format-b.format
}

export function backupComparison(history:TeamResults|undefined,players:string[],candidates:{id:string;name:string}[],
 unavailable:string[],fixtureId:string|undefined,names:Record<string,string>,positions?:CoverPositions){
 const options=coverOptions(history,players,candidates,unavailable,fixtureId,positions)
 const doubles=players.length===2,hasResults=options.some(p=>p.format)
 const hasPosition=options.some(p=>p.position)
 const empty=hasResults?`<small>No ${history?.more?'recent ':''}${doubles?'doubles':'singles'} results${history?.more?'':' yet'}</small>`:''
 return {
  caption:!history?'Team results unavailable.':hasResults?(history.more?'Marked In · Recent results':'Marked In · Team results'):
   hasPosition?'Marked In · Roster positions':'No matching court results yet.',
  rows:options.map((p,index)=>{
   // Never imply that an alphabetical tie or simply having fewer losses is a recommendation.
   const second=options[1]
   const suggested=index===0&&!!(p.pairWins||p.position||p.wins)&&(!second||compareFit(p,second)<0||p.wins>second.wins)
   const label=suggested?`<small class="pair-edge">Suggested${p.pairWins?' · Won together':''}</small>`:''
   return {...p,label,record:coverRecord(p,names,doubles)||(history?empty:'')}
  }),
 }
}
