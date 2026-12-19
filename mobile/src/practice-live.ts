import {html} from './html'
import type {PlayerPractice,LivePractice} from '../../lib/native-player-practice-contract'
import type {PracticeCourt} from './practice-rotations'

export function livePractice(value:unknown):LivePractice|undefined{
 const v=value as LivePractice
 if(!v||!Number.isInteger(v.round)||v.round<1||v.round>6||typeof v.finished!=='boolean')return
 if(!v.finished&&!(typeof v.endsAt==='number'&&Number.isSafeInteger(v.endsAt)&&v.endsAt>0&&v.pausedMs==null)&&
  !(typeof v.pausedMs==='number'&&Number.isSafeInteger(v.pausedMs)&&v.pausedMs>0&&v.pausedMs<=5400000&&v.endsAt==null))return
 return {round:v.round,finished:v.finished,endsAt:v.endsAt,pausedMs:v.pausedMs}
}
export function remainingLabel(ms:number){
 const seconds=Math.max(0,Math.ceil(ms/1000))
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}
export function bindPracticeClock(root:HTMLElement){
 const clock=root.querySelector<HTMLElement>('[data-round-end]')
 if(!clock)return ()=>{}
 const deadline=Number(clock.dataset.roundEnd)
 function tick(){
  if(!clock?.isConnected){window.clearInterval(timer);return}
  if(document.hidden)return
  const remaining=deadline-Date.now()
  clock.textContent=remainingLabel(remaining)
  if(remaining<=0){
   const label=root.querySelector<HTMLElement>('[data-live-state]')
   if(label)label.textContent='Time’s up'
   const pause=root.querySelector<HTMLButtonElement>('[data-control=pause]')
   if(pause)pause.hidden=true
   window.clearInterval(timer)
  }
 }
 const timer=window.setInterval(tick,1000)
 tick()
 return ()=>window.clearInterval(timer)
}
function headline(live:LivePractice,total:number){
 if(live.finished)return '<strong>Practice finished</strong>'
 if(!total)return '<strong>Sign-ups changed</strong><p>Check the roster before continuing.</p>'
 return `<div class="live-label"><b>Round ${live.round} of ${total}</b><small data-live-state>${live.pausedMs?'Paused':'Live'}</small></div>
 <strong class="round-clock" ${live.endsAt?'data-round-end="'+live.endsAt+'"':''}>${remainingLabel(live.pausedMs??((live.endsAt??0)-Date.now()))}</strong>`
}
export function personalLive(p:PlayerPractice){
 const {live,rounds,court,side}=p.mine
 if(!court)return ''
 const rows=rounds||[{court,side}]
 if(!live||!rows[live.round-1])return ''
 const current=rows[live.round-1],next=rows[live.round]
 return `<section class="round-live">${headline(live,rows.length)}
  ${live.finished?'':`<strong>Now · Court ${current.court} · ${html(current.side||'')}</strong>
  <span>${next?'Next · Court '+next.court+' · '+html(next.side||''):'Final round'}</span>
  <button type="button" class="secondary" data-live-refresh>Refresh round</button>`}
 </section>`
}
export function captainLive(live:LivePractice,rounds:PracticeCourt[][],ending:boolean){
 const display=(courts:PracticeCourt[])=>courts?.map(c=>{
  const names=c.players.map(p=>html(p.name))
  return `<div><small>Court ${c.number}</small><p>${names.length===4?names.slice(0,2).join(' &amp; ')+' vs '+names.slice(2).join(' &amp; '):names.join(names.length===2?' vs ':' · ')}</p></div>`
 }).join('')||''
 return `<section class="round-live">${headline(live,rounds.length)}
 ${live.finished?'':ending?`<p>End this practice timer for everyone? The court schedule stays available.</p>
 <button data-control="finish">End timer for everyone</button><button class="secondary" data-end-cancel>Keep going</button>`:`
 ${display(rounds[live.round-1])}
 ${live.round<rounds.length?`<button data-control="next">Start round ${live.round+1}</button>`:''}
 ${!rounds.length?'':live.pausedMs?'<button data-control="resume">Resume timer</button>':'<button class="secondary" data-control="pause">Pause timer</button>'}
 ${rounds[live.round]?'<details><summary>Up next · Round '+(live.round+1)+'</summary>'+display(rounds[live.round])+'</details>':''}
 <button class="secondary" data-end-live>Finish practice</button>`}
 </section>`
}
