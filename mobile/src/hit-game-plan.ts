import type {SupabaseClient} from '@supabase/supabase-js'
import type {ChatHit} from '../../lib/chat-hit-contract'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {chatHitWhen} from './chat-hit-times'
import {readTakeaway} from './daily-focus'
import {hitPractice} from './hit-recap'
import {rememberHitPlan} from './hit-plan-feedback'
import {html} from './html'
import {loadTrainingHistory} from './level-up-data'
import {openLevelUp} from './level-up-view'
import {loadRematchHistory,type PersonalMatch} from './personal-match-data'
import {matchDate} from './recent-results'
import {scorecardDrills,type ScorecardDrill} from './scorecard-drills'
import {drillGamePlan} from './tiq-game-plan'
import type {GameFormat} from './tiq-match-focus'

export function hitGamePlan(owner:string,cards:readonly PersonalMatch[],format:GameFormat){
  const scores=cards.filter(c=>c.format===format)
  const last=scores[0]
  const pick=last&&hitPractice(owner,scores,readTakeaway(owner,last.id))
  const id=pick?.id??(format==='singles'?'return-depth-lane':'doubles-return-first-move')
  const card=LEVEL_UP_CARDS.find(c=>c.id===id)!
  const alternate=pick?.alternate??false
  const cues=drillGamePlan(id,format,alternate)!
  return {id,title:card.title,last,cues,alternate,opening:pick?.fromPlan?pick.label:undefined,
    reason:pick?.fromPlan?'Practice this play':pick?.label??'Start with the return'}
}

function playHtml(plan:ReturnType<typeof hitGamePlan>,format:GameFormat){
  const {last,cues,title,reason}=plan
  const result=last?`<div class="hit-game-result">
    <span>Last saved · ${html(matchDate(last.match_date))}</span>
    <strong>${last.outcome} · ${html(last.score)}</strong></div>`:
    `<small>No recent ${format} score together. Try this opening pattern.</small>`
  return `${result}
    <div class="hit-game-plays">
      <div><b>Warm-up</b>${html(cues.warm)}</div>
      <div><b>First game${plan.opening?' · '+html(plan.opening):''}</b>${html(cues.first)}</div>
      <div><b>${format==='singles'?'Under pressure':'With your partner'}</b>${html(cues.reset)}</div>
    </div>
    <div class="hit-game-practice">
      <small>${html(reason)}</small>
      <strong>${html(title)}</strong>
      <div role="status" data-hit-evidence></div>
      <button type="button" data-plan-practice aria-haspopup="dialog">Open drill</button>
    </div>`
}

// Keep the entire plan in a separate, owner-only dialog. Nothing here is
// appended to the conversation, its drafts or a shared calendar item.
export function openHitGamePlan(client:SupabaseClient,owner:string,hit:ChatHit,trigger:HTMLElement,current:()=>boolean){
  const dialog=document.createElement('dialog')
  dialog.className='hit-game-dialog'
  dialog.setAttribute('aria-labelledby','hit-game-title')
  dialog.innerHTML=`<div class="hit-game-top">
    <h2 id="hit-game-title" tabindex="-1">My game plan</h2>
    <button type="button" class="secondary" data-plan-done>Done</button></div>
    <div role="status" data-plan-status></div>
    <button type="button" hidden class="secondary" data-plan-retry>Try again</button>
    <div hidden data-plan-body>
      <div class="hit-game-banner"><small>Only you</small><strong></strong><span></span></div>
      <div role="group" aria-label="Playing format">
        <button type="button" data-mode="singles">Singles</button>
        <button type="button" data-mode="doubles">Doubles</button>
      </div>
      <div data-plan-plays></div>
    </div>`
  const title=dialog.querySelector('h2')!
  const status=dialog.querySelector<HTMLElement>('[data-plan-status]')!
  const retry=dialog.querySelector<HTMLButtonElement>('[data-plan-retry]')!
  const body=dialog.querySelector<HTMLElement>('[data-plan-body]')!
  const plays=dialog.querySelector<HTMLElement>('[data-plan-plays]')!
  let training:ReturnType<typeof openLevelUp>|undefined
  let plans:Record<GameFormat,ReturnType<typeof hitGamePlan>>|undefined
  let format:GameFormat='singles'
  let goals:Map<string,ScorecardDrill>|undefined
  let checking=false,request=0
  const active=()=>dialog.open&&current()
  const goal=()=>goals?.get(format+'/'+plans?.[format].id)
  const dispose=()=>{
    if(!dialog.open)return
    dialog.close()
    training?.dispose()
    dialog.remove()
    plans=undefined
    goals=undefined
    if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})
  }
  const back=()=>{if(training?.isOpen())training.back();else dispose()}
  const evidence=()=>{
    const slot=plays.querySelector<HTMLElement>('[data-hit-evidence]')
    if(!slot||!active())return
    const recent=goal()?.latest
    if(checking)slot.textContent='Checking practice…'
    else if(!goals){
      slot.innerHTML='Practice history unavailable. <button type="button" class="secondary">Retry practice</button>'
      slot.querySelector('button')!.onclick=()=>{plays.querySelector<HTMLButtonElement>('[data-plan-practice]')!.focus({preventScroll:true});void loadPractice()}
    }else if(recent){
      slot.innerHTML=`<span>Last 28 days · ${html(recent.label)}</span><div>
        ${recent.prior?'<span>Prior <b>'+html(recent.prior)+'</b></span>':''}
        <span>Latest <b>${html(recent.score)}</b></span></div>`
    }else slot.textContent='Finish all rounds to track your next practice here.'
  }
  async function loadPractice(){
    if(!active()||!plans)return
    const ids=Array.from(new Set([plans.singles.id,plans.doubles.id]))
    const token=++request
    const valid=()=>active()&&token===request
    checking=true
    goals=undefined
    evidence()
    try{
      const rows=await loadTrainingHistory(client,owner,valid)
      const now=new Date()
      if(valid())goals=scorecardDrills(owner,rows,now,{ids,since:now.getTime()-28*86400000})
    }catch{/* The player can still use the court cues and open the drill. */}
    finally{if(valid()){checking=false;evidence()}}
  }
  const render=()=>{
    if(!plans||!active())return
    for(const button of body.querySelectorAll<HTMLButtonElement>('[data-mode]')){
      button.setAttribute('aria-pressed',String(button.dataset.mode===format))
    }
    const plan=plans[format]
    plays.innerHTML=playHtml(plan,format)
    rememberHitPlan(owner,hit,format,plan.id,plan.alternate)
    const practice=plays.querySelector<HTMLButtonElement>('[data-plan-practice]')!
    practice.onclick=()=>{
      if(!active()||training?.isOpen()||!practice.isConnected)return
      practice.focus({preventScroll:true})
      const target=goal()
      training=openLevelUp(client,owner,active,'catalog',{cardId:plan.id,identitySlug:'',
        pressure:target?.pressure,medalTarget:target?.medalTarget,onSaved:()=>void loadPractice()})
    }
    evidence()
  }
  async function load(){
    retry.hidden=true
    title.focus({preventScroll:true})
    status.textContent='Checking your confirmed hit…'
    try{
      const result=await loadRematchHistory(client,owner,hit,active)
      if(!active())return
      if(!result){status.textContent='This hit changed or has started. Check your calendar for the latest plan.';return}
      plans={singles:hitGamePlan(owner,result.cards,'singles'),doubles:hitGamePlan(owner,result.cards,'doubles')}
      format=result.cards[0]?.format??'singles'
      body.querySelector('.hit-game-banner strong')!.textContent='Hit with '+result.source.partner
      body.querySelector('.hit-game-banner span')!.textContent=chatHitWhen(result.source)
      status.textContent=''
      body.hidden=false
      void loadPractice()
      render()
    }catch{
      if(!active())return
      status.textContent='Couldn’t check this hit. Try again when you’re connected.'
      retry.hidden=false
    }
  }
  for(const button of body.querySelectorAll<HTMLButtonElement>('[data-mode]')){
    button.onclick=()=>{
      format=button.dataset.mode==='doubles'?'doubles':'singles'
      render()
    }
  }
  dialog.querySelector<HTMLButtonElement>('[data-plan-done]')!.onclick=dispose
  retry.onclick=()=>void load()
  dialog.oncancel=e=>{e.preventDefault();back()}
  document.body.append(dialog)
  dialog.showModal()
  void load()
  return {dispose,back,isOpen:()=>dialog.open}
}
