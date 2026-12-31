import {html} from './html'
import {changeover,planSkills} from './game-plan-card'
import type {MatchWarmup} from './match-warmup'
import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import './game-plan-card.css'

function opener(plan:MatchWarmup){
 const {record,strength,first,focus,follow,reset}=plan
 const insight=strength?strength.name+' held up '+(strength.days===1?'in a review.':'on '+strength.days+' match days.'):''
 const calls=[
  {label:record?'First game · '+planSkills[focus]:'First game',cue:first},follow,
  {label:'Under pressure',cue:reset}
 ]
 return `<div class="gp-hero">
  <img alt="" src="./brand/tennis/match-v1.webp" width="1200" height="400">
  <small>${record?'Head to head':'Your focus'}</small>
  <strong>${record?record.wins+'W · '+record.losses+'L':planSkills[focus]}</strong>
  ${insight?`<span>${html(insight)}</span>`:''}
 </div>
 <ol aria-label="Opening strategy" role="list">${calls.map(({label,cue},i)=>`<li>
  <b aria-hidden="true">0${i+1}</b><div><h3>${html(label)}</h3><p>${html(cue)}</p></div>
 </li>`).join('')}</ol>`
}

export function mountGameCard(sheet:HTMLDialogElement,plan:MatchWarmup){
 const skills=Object.keys(planSkills) as TiqSkillId[]
 sheet.insertAdjacentHTML('beforeend',`<div class="gp-modes" role="group" aria-label="Game plan view">
   <button type="button" aria-pressed="true">Opening play</button>
   <button type="button" aria-pressed="false">Between sets</button>
  </div>
  <div class="gp-scroll" role="region" aria-label="Courtside cues" tabindex="0">
   <div data-opening>${opener(plan)}</div>
   <div data-between hidden>
    <h3>What needs a change?</h3>
    <div class="gp-options" role="group" aria-label="Choose an adjustment">
     ${skills.map(id=>`<button type="button" data-adjust="${id}">${planSkills[id]}</button>`).join('')}
    </div>
    <div class="gp-answer" role="status" aria-atomic="true"></div>
   </div>
  </div>`)
 const modes=sheet.querySelectorAll<HTMLButtonElement>('.gp-modes button')
 const scroll=sheet.querySelector<HTMLElement>('.gp-scroll')!
 const opening=sheet.querySelector<HTMLElement>('[data-opening]')!
 const between=sheet.querySelector<HTMLElement>('[data-between]')!
 const answer=between.querySelector<HTMLElement>('.gp-answer')!
 const options=between.querySelectorAll<HTMLButtonElement>('[data-adjust]')
 function showChange(id?:TiqSkillId){
  const tip=changeover(plan,id)
  for(const button of options)button.setAttribute('aria-pressed',String(button.dataset.adjust===tip.id))
  answer.innerHTML=`<div><small>${html(tip.source)}</small><h3>${planSkills[tip.id]} · Next two points</h3><p>${html(tip.cue)}</p></div>
    <div><h3>${plan.format==='doubles'?'With your partner':'Check after two points'}</h3><p>${html(tip.check)}</p></div>`
 }
 showChange()
 modes.forEach((button,i)=>button.onclick=()=>{
  modes.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
  opening.hidden=i===1
  between.hidden=i===0
  scroll.scrollTop=0
 })
 options.forEach((button,i)=>button.onclick=()=>{
  showChange(skills[i])
  const first=answer.firstElementChild!
  if(first.getBoundingClientRect().bottom>scroll.getBoundingClientRect().bottom)
   first.scrollIntoView({block:'nearest'})
 })
}
