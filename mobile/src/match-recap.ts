import type {ReviewCard} from './tiq-match-review'
import {reviewWindow} from './tiq-match-review'
import {hitBreakdown} from './hit-recap'
import {courtStory} from './court-recap'
import {html} from './html'

// A scored match can tell us how many games were won, not why a point was lost.
// Compare player-side games with the previous scored matches in this format.
// Same-day order is unknown. A match tiebreak counts points, never games.
export function recapGames(match:ReviewCard,history:readonly ReviewCard[]){
 const now=hitBreakdown(match)
 if(!now)return
 const prior=reviewWindow(history.filter(card=>
  card.match_date<match.match_date&&card.id!==match.id&&
  (!match.calendar_match_id||card.calendar_match_id!==match.calendar_match_id)
 ).sort((a,b)=>b.match_date.localeCompare(a.match_date)),match.format)
 let games=0,total=0,count=0
 for(const card of prior){
  const sample=hitBreakdown(card)
  if(!sample)continue
  games+=sample.games
  total+=sample.total
  count++
 }
 return {...now,percent:Math.round(100*now.games/now.total),
  previous:count>=2?{count,percent:Math.round(100*games/total)}:undefined}
}

export function recapGamesHtml(match:ReviewCard,history:readonly ReviewCard[]){
 const data=recapGames(match,history)
 if(!data)return ''
 const {games,total,percent,previous,breaker}=data
 return `<div class="recap-games">
  <div><span>Games won · ${games} of ${total}</span><strong>${percent}%</strong></div>
  <progress aria-hidden="true" max="${total}" value="${games}"></progress>
  ${previous?`<small>Previous ${previous.count} ${match.format} matches · ${previous.percent}% of games won</small>`:''}
  ${breaker?`<small>Match tiebreak · ${html(breaker)} points</small>`:''}
 </div>`
}

// The renderer receives an explicit allowlist. Never forward the original
// scorecard, opponent, club, notes or any text mixed into the score field.
export function shareableResult(match:ReviewCard){
 const story=courtStory(match.score,match.outcome)
 if(!story)return
 const raw=match.score.trim().replace(/–/g,'-').split(/[,\s]+/)
 const score=story.sets.map(({us,them},i)=>{
  const tb=raw[i]?.match(/\((\d{1,2})(?:-(\d{1,2}))?\)$/)
  const suffix=tb?(tb[2]?Math.min(Number(tb[1]),Number(tb[2])):Number(tb[1])):null
  return us+'-'+them+(suffix!==null?'('+suffix+')':'')
 }).join(' ')
 return {match_date:match.match_date,format:match.format,outcome:match.outcome,score}
}
