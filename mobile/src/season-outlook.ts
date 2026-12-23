import {maxTeamLineupCourts,type MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {SeasonRow} from '../../lib/team-season-contract'
import {html} from './match-details'

const shortDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'})
const gapDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const day=(date:string)=>shortDate.format(new Date(date+'T12:00:00Z'))
const maxPlayers=maxTeamLineupCourts*2
export function seasonTarget(owner:string,room:string,courts:MatchLineupCourt[]=[]){
 const key='tiq:season:players:'+owner+':'+room
 const valid=(n:number)=>Number.isInteger(n)&&n>0&&n<=maxPlayers
 let saved=0
 try{saved=Number(localStorage.getItem(key))}catch{}
 const suggested=courts.reduce((n,c)=>n+(c.format==='singles'?1:2),0)
 return {
  count:valid(saved)?saved:valid(suggested)?suggested:0,
  fromLineup:!valid(saved)&&valid(suggested),
  save(count:number){
   if(!valid(count))return false
   try{localStorage.setItem(key,String(count));return true}catch{return false}
  }
 }
}

export function coverage(counts:number[],target:number){
 const [yes,maybe]=counts
 const short=Math.max(0,target-yes)
 return {short,label:!target?`${yes} in`:short?`Need ${short} more`:'Covered',
  followUp:short&&maybe>=short?'Check with maybes':short&&maybe?`With maybes, still ${short-maybe} short`:''}
}

export function seasonOverview(rows:SeasonRow[],target:number,filter:boolean,fromLineup:boolean){
 const gaps=target?rows.filter(row=>row.counts&&coverage(row.counts,target).short):[]
 const first=gaps[0]
 return `<div class="season-overview">
 <small>Season outlook</small>
 <strong aria-live="polite">${!rows.length?'Next match alerts':!target?'Check lineup numbers':gaps.length?`${gaps.length} of ${rows.length} short`:'Enough players for every date'}</strong>
 ${first?`<button class="secondary" type="button" data-first-gap>First gap · ${html(gapDate.format(new Date(first.match.date+'T12:00:00Z')))}</button>`:''}
 <label>Players per match<select data-player-target>${!target?'<option value="0" disabled selected>Choose number</option>':''}${Array.from({length:maxPlayers},(_,i)=>`<option ${target===i+1?'selected':''} value="${i+1}">${i+1}</option>`).join('')}</select></label>
 <span>${fromLineup?'Based on your current lineup. ':''}Only “In” counts.</span>
 ${target&&rows.length?`<button type="button" class="secondary" data-short-only aria-pressed="${filter}">Show gaps (${gaps.length})</button>`:''}
 </div>`
}

export function seasonSummary(row:SeasonRow,target:number,open:boolean){
 const [yes,maybe,out]=row.counts!
 const {short,label,followUp}=coverage(row.counts!,target)
 return `<button type="button" class="secondary season-score" data-date-toggle aria-expanded="${open}">
 <small>${row.match.side==='home'?'Home · ':row.match.side==='away'?'Away · ':''}${html(day(row.match.date))}</small>
 <strong>${html(row.match.opponent)}</strong>
 ${target?`<meter min="0" max="${target}" value="${Math.min(target,yes)}" aria-label="Players available" aria-valuetext="${yes} in, ${target} needed"></meter>
 <b class="${short?'short':'covered'}">${label}</b>`:''}
 <span>${yes} in · ${maybe} maybe · ${out} out</span>
 ${followUp?`<span>${followUp}</span>`:''}
 </button>`
}
