import type {SupabaseClient} from '@supabase/supabase-js'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {scorecardFocusOptions} from '../../lib/level-up/scorecard-practice'
import {courtStory} from './court-recap'
import {html} from './html'
import {loadHitHistory,MatchChanged,type PersonalMatch} from './personal-match-data'
import {matchDate} from './recent-results'
import type {DrillLookup} from './scorecard-drills'
import {readReview,scorecardRecommendation,type ReviewDrill} from './tiq-match-review'
import {bindHitFeedback,openingFeedback} from './hit-plan-feedback'
import {drillGamePlan} from './tiq-game-plan'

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

// Newest first, through the open scorecard. Compare equal groups of scored
// hits and weight each game equally, even when one match went three sets.
export function hitComparison(cards:readonly PersonalMatch[]){
  const rows:{games:number;total:number}[]=[]
  for(const card of cards.slice(0,6)){
    const row=hitBreakdown(card)
    if(!row||card.format!==cards[0].format)break
    rows.push(row)
  }
  const count=Math.floor(rows.length/2)
  if(!count)return
  function share(start:number){
    let games=0,total=0
    for(const row of rows.slice(start,start+count)){
      games+=row.games
      total+=row.total
    }
    return {games,total,percent:Math.round(100*games/total)}
  }
  return {count,previous:share(count),recent:share(0)}
}

export function hitPractice(owner:string,cards:readonly PersonalMatch[],warmup:string|null){
  const match=cards[0]
  if(!match)return
  const choice=scorecardFocusOptions.find(c=>c.cardId===warmup&&(!('doublesOnly' in c)||match.format==='doubles'))
  const scored=hitBreakdown(match)
  if(!choice&&!scored)return
  const feedback=scored&&openingFeedback(owner,match)
  const review=readReview(owner,match)
  const {next,reason,fromReview,fromPattern}=scorecardRecommendation(owner,match,cards,review)
  // A specific focus chosen after the match wins. A change of drill within
  // the same skill can still use the player's preferred opening.
  const direct=review?.work||review?.best||review?.pressure==='Rushed'
  const focus=choice?.cardId??(direct?next?.drill.id:undefined)
  if(feedback&&(!focus||drillGamePlan(focus,match.format)?.skill===drillGamePlan(feedback.id,match.format)?.skill)){
    const drill=LEVEL_UP_CARDS.find(c=>c.id===(focus??feedback.id))
    if(drill)return {id:drill.id,title:drill.title,label:feedback.label,alternate:feedback.alternate,fromPlan:true,
      cue:drillGamePlan(drill.id,match.format,feedback.alternate)!.first}
  }
  if(choice){
    const drill=LEVEL_UP_CARDS.find(c=>c.id===choice.cardId)
    if(drill)return {id:drill.id,title:drill.title,label:'Your warm-up',cue:choice.target,alternate:false}
  }
  if(!next)return
  const cue=fromReview||fromPattern?reason:next.target
  return {...next.drill,label:fromReview?'Your review':'TiQ practice',cue,alternate:false}
}

function comparisonHtml(cards:PersonalMatch[]){
  const data=hitComparison(cards)
  if(!data)return cards.length===1&&hitBreakdown(cards[0])?
    '<small>Log another '+cards[0].format+' score together to compare games won.</small>':''
  const {count,previous,recent}=data
  const stat=(label:string,row:typeof recent)=>`<div><span>${label}</span><b>${row.percent}%</b>
    <span>${row.games} of ${row.total}</span></div>`
  return `<div class="hit-trend" role="group" aria-label="Games won">
    <strong>${cards[0].format==='doubles'?'Team games won':'Games won'}</strong>
    ${stat(count===1?'Previous':'Previous '+count,previous)}
    ${stat(count===1?'This hit':'Latest '+count,recent)}
  </div>`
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
      <button type="button" hidden class="secondary" data-hit-drill aria-haspopup="dialog"></button>
      <div data-hit-list></div>
      <button type="button" hidden class="secondary" data-hit-retry>Try again</button>
    </details>
    <button type="button" data-plan-rematch aria-haspopup="dialog">Plan another hit</button>
  </div>`
}

function recordHtml(cards:PersonalMatch[]){
  const wins=cards.filter(card=>card.outcome==='Won').length
  const format=cards[0].format
  return `<div class="hit-record-total"><span>Private · ${format}</span><b>${wins}W · ${cards.length-wins}L</b></div>
    ${comparisonHtml(cards)}`
}

function scoreList(cards:PersonalMatch[]){
  return `<ol>${cards.map(card=>`<li><time datetime="${html(card.match_date)}">${html(matchDate(card.match_date))}</time>
      <span data-result="${card.outcome}">${card.outcome}</span><b>${html(card.score)}</b></li>`).join('')}</ol>
    <small>Saved ${cards[0].format} scores from the last 10 hits in this chat, up to 60 days back.</small>`
}

export function bindHitHistory(host:HTMLElement,client:SupabaseClient,owner:string,match:PersonalMatch,active:()=>boolean,
  options:{practice?:ReviewDrill;goal?:DrillLookup;warmup:()=>string|null}){
  const details=host.querySelector<HTMLDetailsElement>('.hit-recap details')!
  const status=details.querySelector<HTMLElement>('[data-hit-record]')!
  const retry=details.querySelector<HTMLButtonElement>('[data-hit-retry]')!
  const drill=details.querySelector<HTMLButtonElement>('[data-hit-drill]')!
  const list=details.querySelector<HTMLElement>('[data-hit-list]')!
  const current=()=>active()&&details.isConnected
  let history:PersonalMatch[]=[]
  const refresh=()=>{
    const {practice}=options
    if(!current()||!practice||!history.length)return
    const pick=hitPractice(owner,history,options.warmup())
    drill.hidden=!pick
    if(!pick)return
    drill.innerHTML=`<span>${html(pick.label)}</span><b>${html(pick.title)}</b><small>${html(pick.cue)}</small>`
    drill.onclick=()=>{
      if(current()&&details.open&&!drill.hidden)practice(pick.id,options.goal?.(pick.id,match.format),drill)
    }
  }
  let loading=false,loaded=false
  const read=async()=>{
    if(!current()||!details.open||loading||loaded)return
    loading=true
    retry.hidden=true
    status.textContent='Checking your shared hits…'
    try{
      const cards=await loadHitHistory(client,owner,match,current)
      if(!current())return
      if(cards?.length){
        history=cards
        status.innerHTML=recordHtml(cards)
        list.innerHTML=scoreList(cards)
        refresh()
      }else status.textContent='This hit is no longer linked to a confirmed plan on your calendar.'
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
  if(hitBreakdown(match))bindHitFeedback(details,owner,match,active,refresh)
  return refresh
}
