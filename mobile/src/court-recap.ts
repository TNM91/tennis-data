import {inferTiqBestOfThreeWinner,validateTiqTennisMatchScore} from '../../lib/tiq-scoring'
import {isValidCalendarDate} from '../../lib/calendar-date'
import type {ReviewCard} from './tiq-match-review'
import {html} from './html'

// A winner-first score and a team-first score can describe the same match.
// Keep the original score intact and orient only the player's breakdown.
export function courtStory(score:string,outcome:string){
 const winner=inferTiqBestOfThreeWinner(score)
 if(!winner||!['Won','Lost'].includes(outcome))return
 const checked=validateTiqTennisMatchScore(score,winner)
 if(!checked.valid)return
 const won=outcome==='Won',first=(winner==='A')===won
 const sets=checked.parsedSets.map(s=>({
  us:first?s.sideAGames:s.sideBGames,them:first?s.sideBGames:s.sideAGames,breaker:s.kind==='match_tiebreak'
 }))
 const opener=sets[0].us>sets[0].them,third=sets[2]
 const comeback=won&&!opener
 const title=comeback?'Comeback win':third?.breaker?(won?'Match tiebreak win':'Match tiebreak'):
  third?(won?'Deciding set win':'Deciding set'):won?'Straight-sets win':'Straight sets'
 const tight=sets.some(s=>s.breaker||Math.max(s.us,s.them)===7)
 return {sets,won,title,comeback,tight}
}

// Count a run through this result only. A linked private copy cannot add a
// second win. Stop at incomplete scores and ambiguous same-day results.
export function runThrough(match:ReviewCard,history:readonly ReviewCard[]){
 const key=(c:ReviewCard)=>c.calendar_match_id||c.id
 const seen=new Set<string>()
 const rows=history.filter(c=>{
  if(seen.has(key(c)))return false
  seen.add(key(c))
  return c.format===match.format&&c.match_date<=match.match_date
 }).sort((a,b)=>b.match_date.localeCompare(a.match_date))
 if(rows[0]?.id!==match.id||rows[0].score!==match.score||match.outcome!=='Won')return 0
 let count=0
 for(const [i,c] of rows.entries()){
  if(c.outcome!=='Won'||!isValidCalendarDate(c.match_date)||rows[i+1]?.match_date===c.match_date||!inferTiqBestOfThreeWinner(c.score))break
  count++
 }
 return count
}

export function courtRecapHtml(score:string,outcome:string,format?:ReviewCard['format'],run=0){
 const story=courtStory(score,outcome)
 if(!story)return ''
 const side=format==='singles'?'You':'Us'
 const {sets,title}=story
 const line=(ours:boolean)=>`<tr><th scope="row">${ours?side:'Them'}</th>${sets.map(s=>{
  const n=ours?s.us:s.them
  return `<td data-took="${n>(ours?s.them:s.us)}">${n}</td>`
 }).join('')}</tr>`
 return `<div class="court-recap"><div><b>${title}</b>${run>=3?`<span>${run} straight ${html(format??'')} wins</span>`:''}</div>
  <table aria-label="Your match by set"><thead><tr><th scope="col">Side</th>
  ${sets.map((s,i)=>`<th scope="col">${s.breaker?'Match TB':'Set '+(i+1)}</th>`).join('')}</tr></thead>
  <tbody>${line(true)}${line(false)}</tbody></table></div>`
}
