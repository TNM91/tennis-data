import {html} from './html'
import {TrainingClock} from './training-clock'
import {warmupPhase,type MatchWarmup,type WarmupMinutes} from './match-warmup'
import './match-warmup.css'

import {mountGameCard} from './game-plan-card-view'

export const matchToolsHtml=`<div class="match-tools" role="group" aria-label="Match tools">
 <button type="button" class="secondary" data-match-warmup aria-haspopup="dialog" aria-label="Guided warm-up">
  <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
   <circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m6 2 2-2m-8 8 3-4"/>
  </svg>Warm-up</button>
 <button type="button" class="secondary" data-game-card aria-haspopup="dialog">
  <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
   <rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 17c0-6 8-3 8-10m-4 2 4-2 1 4"/>
  </svg>Game plan</button>
</div>`

const time=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')

export function bindMatchTools(host:HTMLElement,routine:MatchWarmup,active:()=>boolean){
 for(const trigger of host.querySelectorAll<HTMLButtonElement>('.match-tools button')){
  trigger.onclick=()=>openMatchTool(trigger,routine,active)
 }
}

export function openMatchTool(trigger:HTMLButtonElement,routine:MatchWarmup,active:()=>boolean,card=trigger.hasAttribute('data-game-card')){
 if(!active()||!trigger.isConnected||document.querySelector('dialog.match-warmup[open]'))return
 const sheet=document.createElement('dialog')
 sheet.className='match-warmup'
 sheet.toggleAttribute('data-game-plan',card)
 sheet.setAttribute('aria-label',card?'Game plan':'Guided warm-up')
 sheet.innerHTML=`<header><div><small>${routine.format}<span> · ${card?'Game plan':'Warm-up'}</span></small>
   <h2 tabindex="0">${routine.opponent?'vs. '+html(routine.opponent):'Match Day'}</h2></div>
   <button type="button" data-exit autofocus>Close</button></header>`
 const valid=()=>active()&&trigger.isConnected&&sheet.isConnected&&sheet.open
 const controller=new AbortController()
 const observer=new MutationObserver(()=>{
  if(!valid()||trigger.closest('dialog:not([open]),[hidden]'))close()
 })
 function close(){
  if(controller.signal.aborted)return
  controller.abort()
  observer.disconnect()
  sheet.close()
  sheet.remove()
  if(active()&&trigger.isConnected)trigger.focus({preventScroll:true})
 }
 sheet.querySelector<HTMLButtonElement>('[data-exit]')!.onclick=close
 sheet.onclose=close
 document.body.append(sheet)
 sheet.showModal()
 // A sign-out or a closed parent must also dismiss the private routine.
 for(let el:HTMLElement|null=trigger;el;el=el.parentElement)observer.observe(el,{childList:true,attributeFilter:['open','hidden']})
 if(card)mountGameCard(sheet,routine)
 else mountTimer(sheet,routine,controller.signal,valid,close,()=>{
  if(!valid())return
  close()
  openMatchTool(trigger,routine,active,true)
 })
}

function mountTimer(sheet:HTMLDialogElement,routine:MatchWarmup,signal:AbortSignal,valid:()=>boolean,close:()=>void,showCard:()=>void){
  sheet.insertAdjacentHTML('beforeend',`   <div class="mw-body" tabindex="0" role="region" aria-label="Warm-up steps">
    <div role="group" aria-label="Warm-up length" class="mw-length">
     <button type="button" data-length="2">2 min</button>
     <button type="button" data-length="5">5 min</button>
    </div>
    <div class="mw-board">
     <img src="./brand/tennis/timing-v1.webp" alt="" width="1200" height="400">
     <div class="mw-phase"></div><div role="timer" aria-label="Time left in this step"></div>
    </div>
    <div class="mw-steps" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="mw-call" role="status" aria-atomic="true"></div>
    <p class="mw-next"></p>
   </div>
   <footer><button type="button" data-toggle></button><button type="button" data-next></button></footer>`)
  const main=sheet.querySelector<HTMLButtonElement>('[data-toggle]')!
  const next=sheet.querySelector<HTMLButtonElement>('[data-next]')!
  const length=sheet.querySelector<HTMLElement>('.mw-length')!
  const body=sheet.querySelector<HTMLElement>('.mw-body')!
  const title=sheet.querySelector<HTMLElement>('.mw-phase')!
  const readout=sheet.querySelector<HTMLElement>('[role=timer]')!
  const call=sheet.querySelector<HTMLElement>('.mw-call')!
  const after=sheet.querySelector<HTMLElement>('.mw-next')!
  const clock=new TrainingClock(()=>performance.now())
  let minutes:WarmupMinutes=5,offset=0,started=false,last=-1
  let tick:number|undefined
  const phase=()=>warmupPhase(minutes,offset+clock.seconds())
  signal.addEventListener('abort',()=>{window.clearTimeout(tick);clock.pause()},{once:true})
  function updateTime(){
   const state=phase()
   if(!valid()||last!==state.index){paint();return}
   readout.textContent=time(state.remaining)
   tick=window.setTimeout(updateTime,1000)
  }
  function paint(){
   window.clearTimeout(tick)
   if(!valid()){close();return}
   const {index,remaining}=phase()
   const step=routine.steps[index],following=routine.steps[index+1]
   if(!step)clock.pause()
   const running=clock.running()
   length.hidden=started||offset>0
   for(const option of length.querySelectorAll('button'))option.setAttribute('aria-pressed',String(option.dataset.length===String(minutes)))
   title.textContent=step?(started&&!running?'Paused · '+(index+1)+'/3':'Step '+(index+1)+' of 3'):'Ready to play'
   readout.textContent=step?time(remaining):'Game on'
   main.textContent=!step?'Done':running?'Pause':started?'Resume':'Start timer'
   next.textContent=!step?'Restart':following?'Next step':'Finish'
   if(last!==index){
    last=index
    sheet.toggleAttribute('data-finished',!step)
    sheet.querySelectorAll('.mw-steps i').forEach((bar,i)=>bar.toggleAttribute('data-lit',i<=index))
    call.innerHTML=step?`<small>${html(step.label)}</small><h3>${html(step.title)}</h3><p>${html(step.cue)}</p>`:
     `<h3>First game</h3><p>${html(routine.first)}</p>`
    after.innerHTML=step?`<b>Up next</b> ${html(following?.title??'First point')}`:`<b>Under pressure</b> ${html(routine.reset)}`
    if(!step){
     after.insertAdjacentHTML('beforeend','<button type="button" data-after-warmup>Open game plan <span aria-hidden="true">→</span></button>')
     after.querySelector('button')!.onclick=showCard
    }
    body.scrollTop=0
   }
   if(running)tick=window.setTimeout(updateTime,1000)
  }
  for(const option of length.querySelectorAll('button'))option.onclick=()=>{
   if(started||offset)return
   minutes=option.dataset.length==='2'?2:5
   paint()
  }
  main.onclick=()=>{
   if(!routine.steps[last]){close();return}
   if(phase().index!==last){paint();return}
   started=true
   if(clock.running())clock.pause()
   else clock.start()
   paint()
  }
  next.onclick=()=>{
   const {index,end}=phase(),running=clock.running()
   if(index!==last){paint();return}
   clock.reset()
   if(index===routine.steps.length){
    offset=0
    started=false
    main.focus({preventScroll:true})
   }else{
    offset=end
    if(running)clock.start()
   }
   paint()
  }
  const pause=()=>{if(clock.running()){clock.pause();paint()}}
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')pause()},{signal})
  window.addEventListener('pagehide',pause,{signal})
  paint()
}
