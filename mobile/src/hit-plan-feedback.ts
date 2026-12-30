import type {ChatHit} from '../../lib/chat-hit-contract'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {html} from './html'
import type {PersonalMatch} from './personal-match-data'
import {drillGamePlan} from './tiq-game-plan'
import type {GameFormat} from './tiq-match-focus'
import {hitPlansKey} from './tiq-progress-keys'

const answers={worked:'Yes',adjust:'No',skipped:'Didn’t try'} as const
type Answer=keyof typeof answers
type SeenPlan={hit:string;day:string;format:GameFormat;drill:string;alternate:boolean;card?:string;answer?:Answer}
const limit=48

// Device only. Store a reference to the opening that was actually displayed,
// without the partner's identity, schedule details, score or practice notes.
function read(owner:string):SeenPlan[]{
  const record=localStorage.getItem(hitPlansKey(owner))
  if(!record)return []
  let raw:unknown
  try{raw=JSON.parse(record)}catch{return []}
  if(!Array.isArray(raw))return []
  return raw.slice(-limit).filter(p=>p&&typeof p.hit==='string'&&p.hit&&typeof p.day==='string'&&isValidCalendarDate(p.day)&&
    (p.format==='singles'||p.format==='doubles')&&typeof p.drill==='string'&&drillGamePlan(p.drill,p.format)&&
    typeof p.alternate==='boolean'&&(p.answer===undefined&&p.card===undefined||
      typeof p.card==='string'&&typeof p.answer==='string'&&Object.hasOwn(answers,p.answer)))
}
function write(owner:string,rows:SeenPlan[]){
  if(rows.length)localStorage.setItem(hitPlansKey(owner),JSON.stringify(rows.slice(-limit)))
  else localStorage.removeItem(hitPlansKey(owner))
}

export function rememberHitPlan(owner:string,hit:ChatHit,format:GameFormat,drill:string,alternate:boolean){
  if(!owner||hit.status!=='accepted'||!(Date.parse(hit.startsAt)>Date.now())||!drillGamePlan(drill,format))return
  try{
    const rows=read(owner)
    const seen=rows.find(p=>p.hit===hit.id&&p.format===format)
    if(seen?.day===hit.date&&seen.drill===drill&&seen.alternate===alternate)return
    write(owner,[...rows.filter(p=>p!==seen),{hit:hit.id,day:hit.date,format,drill,alternate}])
  }catch{/* A player can still read the plan without device storage. */}
}

function lookup(rows:SeenPlan[],match:PersonalMatch){
  return rows.find(p=>p.hit===match.chat_hit_id&&p.day===match.match_date&&p.format===match.format&&
    (p.card===undefined||p.card===match.id))
}
export function seenHitPlan(owner:string,match:PersonalMatch){
  if(!owner||!match.chat_hit_id)return
  try{return lookup(read(owner),match)}catch{return undefined}
}
export function forgetHitPlan(owner:string,match:PersonalMatch){
  if(!match.chat_hit_id)return
  try{write(owner,read(owner).filter(p=>p.hit!==match.chat_hit_id))}catch{/* Device storage unavailable. */}
}
export function answerHitPlan(owner:string,match:PersonalMatch,seen:SeenPlan,answer:Answer){
  const rows=read(owner)
  const latest=lookup(rows,match)
  if(!latest||latest.drill!==seen.drill||latest.alternate!==seen.alternate||latest.answer!==seen.answer)return
  if(answer===latest.answer){
    delete latest.answer
    delete latest.card
  }else{
    latest.answer=answer
    latest.card=match.id
  }
  write(owner,rows)
  return latest
}

export function openingFeedback(owner:string,match:PersonalMatch){
  const seen=seenHitPlan(owner,match)
  if(!seen?.answer||seen.answer==='skipped')return
  return {id:seen.drill,alternate:seen.answer==='worked'?seen.alternate:!seen.alternate,
    label:seen.answer==='worked'?'Worked last time':'New opening'}
}

export function bindHitFeedback(host:HTMLElement,owner:string,match:PersonalMatch,active:()=>boolean,changed:()=>void){
  const plan=seenHitPlan(owner,match)
  if(!plan)return
  let seen=plan
  const cue=drillGamePlan(seen.drill,match.format,seen.alternate)!.first
  const box=document.createElement('div')
  box.className='hit-feedback'
  box.innerHTML=`<small>Your opening play</small><span>${html(cue)}</span>
    <b id="hit-plan-question">Did it work?</b>
    <div role="group" aria-labelledby="hit-plan-question">${Object.entries(answers).map(([value,title])=>
      `<button type="button" class="secondary" data-hit-answer="${value}">${title}</button>`).join('')}</div>
    <span role="status"></span>`
  host.before(box)
  const status=box.querySelector<HTMLElement>('[role=status]')!
  const buttons=box.querySelectorAll<HTMLButtonElement>('[data-hit-answer]')
  const render=()=>{
    for(const b of buttons)b.setAttribute('aria-pressed',String(seen.answer===b.dataset.hitAnswer))
    status.textContent=seen.answer?'Saved on this device · Tap again to clear':'Optional · Private on this device'
  }
  for(const b of buttons)b.onclick=()=>{
    if(!active()||!box.isConnected)return
    try{
      const saved=answerHitPlan(owner,match,seen,b.dataset.hitAnswer as Answer)
      if(!saved){status.textContent='Your plan changed. Reopen the scorecard.';return}
      seen=saved
    }catch{status.textContent='Couldn’t save your answer on this device.';return}
    render()
    changed()
  }
  render()
}
