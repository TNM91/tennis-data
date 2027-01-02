import {dayAction} from '../../lib/team-match-day'
import {readTeamCourtScore} from '../../lib/team-results-contract'
import {SET_SCORE_LABELS} from '../../lib/player-set-score-grid'
import {scorePairs,scoreText} from './team-score-sets'
import {sameDayScore} from './match-day-drafts'

const side=(cell:number)=>cell%2?'Them':'Us'
const set=(cell:number)=>Math.floor(cell/2)+1

export function scorePadState(value:string,live:boolean){
 const pairs=scorePairs(value)
 const result=readTeamCourtScore(value)
 const current=live&&dayAction({kind:'games',court:1,score:value,expected:null,prior:null})
 const valid=live?!!current:!!result&&!result.defaulted
 const cells=pairs?.flat()??[]
 const complete=pairs?.slice(0,2).map(([a,b])=>SET_SCORE_LABELS.some(label=>label===a+'–'+b||label===b+'–'+a))
 const split=!!complete?.every(Boolean)&&((cells[0]>cells[1])!==(cells[2]>cells[3]))
 const third=split||!!pairs?.[2].some(Boolean)
 const unfinished=complete?.findIndex(done=>!done)??-1
 const missing=cells.indexOf('')
 const next=unfinished>=0?unfinished*2+Number(!!cells[unfinished*2]&&!cells[unfinished*2+1]):
  split&&missing>=4?missing:0
 let message=''
 if(valid)message=live?'In play · '+value:(result?.won?'Won':'Lost')+' · '+result?.score
 else if(live&&result)message='Final score. Finish the court in Update court.'
 else if(!pairs)message='Use scores like 6-4, 7-5 or 6-4, 4-6, 10-8.'
 else if(split&&missing>=4)message=live?'Enter Set 3 games.':'Split sets. Enter Set 3 or the match tiebreak.'
 else if(third&&!split)message='Only split sets need a third set.'
 else if(unfinished>=0&&pairs[unfinished].every(Boolean))message='Check Set '+(unfinished+1)+' before continuing.'
 else if(missing>=0&&missing<4)message='Set '+set(next)+' · '+side(next)+' to enter'
 else message=live?'Check the games in each set.':'Check the completed sets and the winner.'
 return {valid,message,pairs,third,next}
}

export const scoreForms='form[data-final],form[data-board="games"],form[data-board="report"]'

// Mount only on expansion. Long lineups can have two score forms per court.
export function mountScorePads(host:HTMLElement){
 for(const form of host.querySelectorAll<HTMLFormElement>(scoreForms)){
  const section=form.closest('details')!
  let mounted=false
  section.addEventListener('toggle',()=>{
   if(!section.open)return
   if(!mounted){
    const live=form.closest('article')?.querySelector<HTMLElement>('[data-running-score]')?.dataset.runningScore
    mount(form,live)
    mounted=true
   }
   // Expanding at the bottom of the sheet should bring the pad into reach.
   section.scrollIntoView({block:'nearest'})
  })
 }
}

function mount(form:HTMLFormElement,running?:string){
 const live=form.dataset.board==='games'
 const input=form.querySelector('input')!
 const field=input.closest('label')!
 const submit=form.querySelector<HTMLButtonElement>('button[type=submit]')!
 const initial=scorePadState(input.value,live)
 let typing=!initial.pairs,active=initial.next
 const carry=!live&&!input.defaultValue&&running&&scorePairs(running)?running:''
 const edits:{value:string;active:number}[]=[]
 const control=document.createElement('div')
 control.className='score-pad'
 control.innerHTML=`<div class="score-entry-mode" role="group" aria-label="Score entry">
  <button type="button" data-mode="sets">By set</button><button type="button" data-mode="text">Type score</button>
 </div>
 <div class="score-taps">
  ${carry?'<button type="button" data-carry></button>':''}
  <div class="score-cells" role="group" aria-label="${live?'Live games':'Final score'} by set">
   <span></span><span>Set 1</span><span>Set 2</span><span data-decider>Set 3</span>
   ${[0,1].map(s=>`<b>${side(s)}</b>${[s,s+2,s+4].map(i=>`<button type="button" data-cell="${i}"></button>`).join('')}`).join('')}
  </div>
  <div class="score-keys" role="group" aria-label="Enter games">
   ${Array.from({length:11},(_,i)=>`<button type="button" data-games="${i}">${i}</button>`).join('')}
   <button type="button" data-extended aria-label="11+ · Type a longer tiebreak">11+</button>
  </div>
  <div class="score-tools">
   <button type="button" data-undo>Undo</button>
   <button type="button" data-swap>Swap sides</button>
   <button type="button" data-clear>Clear</button>
  </div>
 </div>`
 field.before(control)
 const useLive=control.querySelector<HTMLButtonElement>('[data-carry]')
 if(useLive)useLive.textContent='Use live score · '+carry
 const hint=document.createElement('span')
 hint.className='score-readout'
 hint.setAttribute('aria-live','polite')
 submit.before(hint)
 const all=(selector:string)=>control.querySelectorAll<HTMLButtonElement>(selector)
 const taps=control.querySelector<HTMLElement>('.score-taps')!
 const modes=all('[data-mode]'),cells=all('[data-cell]'),extras=all('[data-games="8"],[data-games="9"],[data-games="10"],[data-extended]')
 const undo=all('[data-undo]')[0],tools=all('[data-clear],[data-swap]')
 const decider=control.querySelector('[data-decider]')!,keys=control.querySelector('.score-keys')!
 // Keep the unchanged cells and live region intact when entering games.
 const text=(el:Element,value:string)=>{if(el.textContent!==value)el.textContent=value}
 const attr=(el:Element,name:string,value:string)=>{if(el.getAttribute(name)!==value)el.setAttribute(name,value)}
 const remember=()=>{
  if(edits.length>=30)edits.shift()
  edits.push({value:input.value,active})
 }
 function paint(state=scorePadState(input.value,live)){
  const {pairs,valid,message,third}=state
  const unchanged=valid&&!!form.querySelector('.day-compare')&&sameDayScore(input.value,input.defaultValue)
  input.setCustomValidity('')
  field.toggleAttribute('hidden',!typing)
  input.toggleAttribute('required',typing)
  taps.toggleAttribute('hidden',typing)
  submit.toggleAttribute('disabled',!valid||unchanged)
  const label=unchanged?'Current score · Edit to correct':message
  attr(hint,'data-valid',String(valid&&!unchanged))
  modes.forEach(button=>{
   const isText=button.dataset.mode==='text'
   attr(button,'aria-pressed',String(isText===typing))
   button.toggleAttribute('disabled',!isText&&!pairs)
  })
  if(typing||!pairs){text(hint,label);return}
  useLive?.toggleAttribute('disabled',input.value===carry)
  const deciding=pairs[2].some(value=>Number(value)>7)
  text(decider,deciding?'TB':'Set 3')
  if(!third&&active>=4)active=0
  const values=pairs.flat()
  cells.forEach(button=>{
   const i=Number(button.dataset.cell)
   const value=values[i]
   text(button,value||'–')
   attr(button,'aria-label',(deciding&&i>=4?'Match tiebreak':'Set '+set(i))+', '+side(i)+', '+(value||'empty'))
   attr(button,'aria-pressed',String(i===active))
   button.toggleAttribute('disabled',i>=4&&!third)
  })
  extras.forEach(button=>button.toggleAttribute('hidden',active<4||live))
  undo.toggleAttribute('disabled',!edits.length)
  tools.forEach(button=>button.toggleAttribute('disabled',!input.value))
  const target='Set '+set(active)+' · '+side(active)
  attr(keys,'aria-label',target)
  text(hint,!valid&&!third&&values[active]===''?target+' to enter':label)
 }
 input.addEventListener('input',()=>{edits.length=0;paint()})
 form.addEventListener('reset',()=>{
  input.value=input.defaultValue
  edits.length=0
  const state=scorePadState(input.value,live)
  typing=!state.pairs;active=state.next
  paint(state)
 })
 control.onclick=e=>{
  const button=(e.target as Element).closest('button')
  if(!button||button.disabled)return
  const previous=input.value
  const {mode,cell,games}=button.dataset
  const state=scorePadState(input.value,live)
  let next:ReturnType<typeof scorePadState>|undefined
  const pairs=state.pairs
  if(mode){
   typing=mode==='text'
   active=state.next
  }else if(!pairs)return
  else if(cell!==undefined)active=Number(cell)
  else if(button.hasAttribute('data-undo')){
   const last=edits.pop()
   if(!last)return
   input.value=last.value;active=last.active
  }else if(button.hasAttribute('data-extended')){
   typing=true
   paint(state)
   input.focus()
   const prefix=scoreText(pairs.slice(0,2))+', '
   input.value=prefix+pairs[2].join('-')
   const start=prefix.length+(active===5?pairs[2][0].length+1:0)
   input.setSelectionRange(start,start+pairs[2][active%2].length)
   paint()
   if(previous!==input.value)input.dispatchEvent(new Event('scoretap'))
   return
  }else{
   remember()
   if(button.hasAttribute('data-carry')){
    input.value=carry;next=scorePadState(carry,live);active=next.next
   }else if(games!==undefined){
    pairs[set(active)-1][active%2]=games
    input.value=scoreText(pairs)
    next=scorePadState(input.value,live)
    if(next.next>active||!next.valid&&next.next<4&&next.pairs?.flat()[next.next]==='')active=next.next
   }else if(button.hasAttribute('data-swap')){
    input.value=scoreText(pairs.map(([us,them])=>[them,us]))
    next=scorePadState(input.value,live);active=next.next
   }else if(button.hasAttribute('data-clear')){
    input.value='';active=0
   }
  }
  paint(next??(input.value===previous?state:undefined))
  if(previous!==input.value)input.dispatchEvent(new Event('scoretap'))
  if(typing)input.focus()
 }
 paint(initial)
}
