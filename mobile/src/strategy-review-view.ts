import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {planSkills} from './game-plan-card'
import type {StrategyChange} from './strategy-review'
import './strategy-review.css'

export function mountStrategyReview(reflection:HTMLElement,review:HTMLDetailsElement,practice:HTMLElement,
 report:(change:StrategyChange)=>void,undo:()=>void){
 const editor=document.createElement('div')
 editor.className='strategy-review'
 editor.innerHTML=`<button type="button" data-switch aria-expanded="false"><span>I changed tactics</span><span>Back</span></button>
  <div class="strategy-body">
   <strong>What did you adjust?</strong>
   <div class="strategy-areas" role="group" aria-label="What did you adjust?">
    ${tiqSkills.map(({id})=>`<button type="button" class="secondary" data-area="${id}" aria-pressed="false">${planSkills[id]}</button>`).join('')}
   </div>
   <div class="strategy-verdict" hidden>
    <strong aria-live="polite"></strong>
    <div role="group" aria-label="Did the change help?">
     <button type="button" class="secondary" data-result="best">It helped</button>
     <button type="button" class="secondary" data-result="work">Needs work</button>
    </div>
   </div>
   <p>Your answer shapes your next drill.</p>
  </div>`
 const receipt=document.createElement('div')
 receipt.className='strategy-receipt'
 receipt.tabIndex=-1
 receipt.hidden=true
 receipt.innerHTML=`<div><small>Game plan · Private</small><strong></strong></div>
  <button type="button" class="secondary" aria-label="Undo strategy review">Undo</button>`
 practice.prepend(receipt)
 receipt.querySelector('button')!.onclick=undo
 const toggle=editor.querySelector<HTMLButtonElement>('[data-switch]')!
 const buttons=editor.querySelectorAll<HTMLButtonElement>('[data-area]')
 const verdict=editor.querySelector<HTMLElement>('.strategy-verdict')!
 let area:TiqSkillId|undefined,opener:TiqSkillId|undefined
 function reset(){
  area=undefined
  verdict.hidden=true
  for(const button of buttons)button.setAttribute('aria-pressed','false')
 }
 function expand(open:boolean){
  toggle.setAttribute('aria-expanded',String(open))
  editor.toggleAttribute('data-expanded',open)
  if(!open)reset()
  else editor.scrollIntoView({block:'nearest'})
 }
 toggle.onclick=()=>expand(!editor.hasAttribute('data-expanded'))
 buttons.forEach((button,index)=>button.onclick=()=>{
  area=tiqSkills[index].id
  for(const b of buttons)b.setAttribute('aria-pressed',String(b===button))
  verdict.hidden=false
  verdict.querySelector('strong')!.textContent=planSkills[area]+' · Did it help?'
  verdict.scrollIntoView({block:'nearest'})
 })
 for(const button of editor.querySelectorAll<HTMLButtonElement>('[data-result]'))button.onclick=()=>{
  if(!editor.hasAttribute('data-expanded')||!area||editor.hidden||!button.isConnected)return
  report({from:opener,area,result:button.dataset.result==='best'?'best':'work'})
 }
 return {
  receipt,
  update(available:boolean,from:TiqSkillId|undefined,change?:StrategyChange){
   receipt.hidden=!change
   if(change){
    const first=change.from&&change.from!==change.area?planSkills[change.from]+' → ':''
    receipt.querySelector('strong')!.textContent=first+planSkills[change.area]+(change.result==='best'?' · Helped':' · Needs work')
   }
   const target=reflection.hidden?review:reflection
   if(!available||editor.parentElement!==target||opener!==from){
    expand(false)
   }
   opener=from
   editor.hidden=!available
   if(available&&editor.parentElement!==target){
    if(target===reflection)reflection.querySelector('[data-skip-play]')!.before(editor)
    else review.querySelector('summary')!.after(editor)
   }
  }
 }
}
