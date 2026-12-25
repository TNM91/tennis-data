import type {Format,FormatRating} from '../../lib/tiq-performance'
import {formatCalendarDay} from '../../lib/calendar-date'
import {progressJourney,type Journey} from './tiq-journey'
import {tennisDna} from './tiq-dna'
import {evolution} from './tiq-evolution'
import type {ReviewCard} from './tiq-match-review'

const signed=(value:number)=>(value>0?'+':'')+value.toFixed(2)
const shortDay=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
const formatName=(f:Format)=>f==='singles'?'Singles':'Doubles'
type Step=Journey['steps'][number]
const result=(s:Step)=>s.won?'Win':'Loss'
const tag=(s:Step)=>s.crossed?'Reached '+s.crossed.toFixed(2):s.bestGain?'Largest gain':''
const readout=(s:Step)=>`${formatCalendarDay(s.day)}, court ${s.court}. ${result(s)}, ${signed(s.change)} to ${s.after.toFixed(2)}. ${tag(s)}`

function plot(j:Journey,f:Format){
 const {steps}=j
 const path=steps.map(s=>s.x+','+s.y).join(' ')
 return `<div class="journey-plot">
  <div class="journey-axis" aria-hidden="true"><span>${j.ceiling.toFixed(2)}</span><span>${j.floor.toFixed(2)}</span></div>
  <div class="journey-line" aria-hidden="true">
   <svg viewBox="0 0 100 100" preserveAspectRatio="none">
    <defs><linearGradient id="journey-blue" x2="0" y2="1"><stop stop-color="#4dc7ff" stop-opacity=".55"/><stop offset="1" stop-color="#2475fa" stop-opacity=".06"/></linearGradient></defs>
    <path d="M0 0H100M0 50H100M0 100H100" stroke="#5680ae" vector-effect="non-scaling-stroke" stroke-dasharray="4 4" fill="none"/>
    <polygon points="0,100 ${path} 100,100" fill="url(#journey-blue)"/>
    <polyline points="${path}" vector-effect="non-scaling-stroke" fill="none" stroke="#82deff" stroke-linejoin="round" stroke-width="3"/>
   </svg>
   ${steps.map(()=>'<i></i>').join('')}
  </div>
  <input aria-label="${formatName(f)} match timeline" type="range" min="0" max="${steps.length-1}" step="1" value="${steps.length-1}">
  <div class="journey-dates" aria-hidden="true"><span>${shortDay(steps[0].day)}</span><span>${shortDay(steps[steps.length-1].day)}</span></div>
 </div>`
}

export function mountJourney(host:HTMLElement,r:FormatRating,f:Format){
 const data=progressJourney(r)
 if(!data)return
 const {steps,net,target}=data
 const last=steps.length-1
 host.innerHTML=`<div class="journey-stats">
   <div><small>${formatName(f)} · ${last?'Last '+steps.length:'First result'}</small><strong data-sign="${Math.sign(net)}">${signed(net)}</strong></div>
   <div><small>${target?'Next mark':'Top of scale'}</small><strong>${(target??10).toFixed(2)}</strong></div>
  </div>
  ${last?plot(data,f):''}
  <div class="journey-scrub">
   ${last?'<button type="button" data-step-back class="secondary" aria-label="Previous rated match">‹</button>':''}
   <div data-step-label aria-live="polite" aria-atomic="true"></div>
   ${last?'<button type="button" data-step-forward class="secondary" aria-label="Next rated match">›</button>':''}
  </div>
  <div data-step-reason></div>
  <details><summary>How your score moved</summary>
   <p>${formatName(f)} · ${data.opening.toFixed(2)} before these results · High ${data.high.toFixed(2)} after play.</p>
   <div class="journey-history">${steps.slice().reverse().map(s=>`<button type="button" class="secondary" data-pick-step="${s.index}" aria-label="${readout(s)}">
    <span>${shortDay(s.day)} · ${result(s)}${tag(s)?`<small>${tag(s)}</small>`:''}</span><span>${signed(s.change)} → <b>${s.after.toFixed(2)}</b></span></button>`).join('')}</div>
  </details>`
 const range=host.querySelector('input')
 const back=host.querySelector<HTMLButtonElement>('[data-step-back]')
 const forward=host.querySelector<HTMLButtonElement>('[data-step-forward]')
 const dots=host.querySelectorAll<HTMLElement>('.journey-line i')
 dots.forEach((dot,i)=>{dot.style.left=steps[i].x+'%';dot.style.top=steps[i].y+'%'})
 const label=host.querySelector<HTMLElement>('[data-step-label]')!
 const reason=host.querySelector<HTMLElement>('[data-step-reason]')!
 const rows=host.querySelectorAll<HTMLButtonElement>('[data-pick-step]')
 let index=last
 function select(i:number){
  const s=steps[i]
  if(!s)return
  index=i
  if(range){
   range.value=String(i)
   range.setAttribute('aria-valuetext',`Match ${i+1} of ${steps.length}. ${readout(s)}`)
   dots.forEach((dot,n)=>dot.classList.toggle('selected',i===n))
  }
  // Keep focus on the tapped arrow even when reaching an endpoint.
  back?.setAttribute('aria-disabled',String(i===0))
  forward?.setAttribute('aria-disabled',String(i===last))
  for(const row of rows)row.setAttribute('aria-pressed',String(Number(row.dataset.pickStep)===i))
  label.innerHTML=`<span>${shortDay(s.day)} · Court ${s.court}${last?' · '+(i+1)+'/'+steps.length:''}</span>
    <strong>${result(s)} · ${signed(s.change)}</strong><span>${s.before.toFixed(2)} → ${s.after.toFixed(2)}</span>`
  reason.innerHTML=`${tag(s)?`<b>${tag(s)} · </b>`:''}${s.opposition==='similar'?'Both sides were rated similarly.':s.opposition==='stronger'?'You faced a higher-rated side.':'You faced a lower-rated side.'} ${s.close?'A tight game margin softened the change.':''} ${s.repeat?'Repeat opponents carry less weight.':''}`
 }
 if(range)range.oninput=()=>select(range.valueAsNumber)
 if(back)back.onclick=()=>select(index-1)
 if(forward)forward.onclick=()=>select(index+1)
 for(const row of rows)row.onclick=()=>{
  select(Number(row.dataset.pickStep))
  host.querySelector('details')!.open=false
  const focus=range??host.querySelector('summary')!
  focus.focus({preventScroll:true})
  host.querySelector('.journey-scrub')!.scrollIntoView({block:'center'})
 }
 select(last)
}

// These signals are about the player's own descriptions, independent of
// the league estimate. Keep the handoff useful when the rating is unavailable.
export function mountJourneyReview(host:HTMLElement,owner:string,cards:readonly ReviewCard[],today:string,f:Format,open:()=>void){
 const dna=tennisDna(owner,cards,today,f)
 if(!dna.played)return
 const shift=evolution(owner,cards,today,f)?.shift
 const highlight=shift?`${shift.previous.skill} → ${shift.current.skill}`:dna.style?.skill
 const focus=dna.priority??(dna.work?dna.focus:undefined)
 host.innerHTML=`<button type="button" class="secondary" data-review-journey>
  <span><small>Private reviews · ${formatName(f)}</small>
   ${highlight?`<strong>${shift?'Top strength':'Strength'} · ${highlight}</strong>`:''}
   ${focus?`<span>Next focus · ${focus.skill}</span>`:''}
   ${!highlight&&!focus?`<strong>${dna.reviewed} of ${dna.played} reviewed</strong>`:''}
   <span>${dna.missing?'Review a match':'See my patterns'}</span></span><b aria-hidden="true">›</b>
 </button>`
 host.querySelector('button')!.onclick=open
}
