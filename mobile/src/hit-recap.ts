import type {SupabaseClient} from '@supabase/supabase-js'
import {courtStory} from './court-recap'
import {html} from './html'
import {loadHitHistory,MatchChanged,type PersonalMatch} from './personal-match-data'
import {matchDate} from './recent-results'

// A deciding match tiebreak counts points, not games. Keep it separate.
export function hitBreakdown(match:Pick<PersonalMatch,'score'|'outcome'>){
  const story=courtStory(match.score,match.outcome)
  if(!story)return
  let games=0,total=0
  for(const set of story.sets){
    if(set.breaker)continue
    games+=set.us
    total+=set.us+set.them
  }
  if(!total)return
  const breaker=story.sets.find(set=>set.breaker)
  return {games,total,breaker:breaker?`${breaker.us}–${breaker.them}`:undefined}
}

export function hitRecap(match:PersonalMatch,scorecard:string){
  const stat=hitBreakdown(match)
  const side=match.format==='singles'?'You':'Your team'
  return `<div class="hit-recap" role="region" aria-label="Private hit recap">
    <div class="hit-recap-score">${scorecard}
    ${stat?`<div class="hit-recap-games"><b>${side} won ${stat.games} of ${stat.total} games</b>
      ${stat.breaker?`<span>Match tiebreak · ${stat.breaker}</span>`:''}
      <progress aria-hidden="true" value="${stat.games}" max="${stat.total}"></progress></div>`:''}
    </div>
    <details><summary>History with this player</summary>
      <div data-hit-record role="status"></div>
      <button type="button" hidden class="secondary" data-hit-retry>Try again</button>
    </details>
    <button type="button" data-plan-rematch aria-haspopup="dialog">Plan another hit</button>
  </div>`
}

function recordHtml(cards:PersonalMatch[]){
  const wins=cards.filter(card=>card.outcome==='Won').length
  const format=cards[0].format
  return `<div class="hit-record-total"><span>Private · ${format}</span><b>${wins}W · ${cards.length-wins}L</b></div>
    <ol>${cards.map(card=>`<li><time datetime="${html(card.match_date)}">${html(matchDate(card.match_date))}</time>
      <span data-result="${card.outcome}">${card.outcome}</span><b>${html(card.score)}</b></li>`).join('')}</ol>
    <small>Saved ${format} scores from the last 10 hits in this chat, up to 60 days back.</small>`
}

export function bindHitHistory(host:HTMLElement,client:SupabaseClient,owner:string,match:PersonalMatch,active:()=>boolean){
  const details=host.querySelector<HTMLDetailsElement>('.hit-recap details')!
  const status=details.querySelector<HTMLElement>('[data-hit-record]')!
  const retry=details.querySelector<HTMLButtonElement>('[data-hit-retry]')!
  const current=()=>active()&&details.isConnected
  let loading=false,loaded=false
  const read=async()=>{
    if(!current()||!details.open||loading||loaded)return
    loading=true
    retry.hidden=true
    status.textContent='Checking your shared hits…'
    try{
      const cards=await loadHitHistory(client,owner,match,current)
      if(!current())return
      if(cards?.length)status.innerHTML=recordHtml(cards)
      else status.textContent='This hit is no longer linked to a confirmed plan on your calendar.'
      loaded=true
    }catch(error){
      if(!current())return
      const changed=error instanceof MatchChanged
      status.textContent=changed?'This scorecard changed. Reopen it from your match log.':'Couldn’t check your shared hits. Your scorecard is still saved.'
      retry.hidden=changed
    }finally{loading=false}
  }
  details.ontoggle=()=>{void read()}
  retry.onclick=()=>{details.querySelector('summary')?.focus({preventScroll:true});void read()}
}
