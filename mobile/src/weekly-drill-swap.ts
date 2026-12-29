import type {LevelUpCard} from '../../lib/level-up/level-up-types'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {keys,menu,quickTip,quickTarget,setups,type SwapSetup} from '../../lib/level-up/weekly-drill-options'
import {pressurePrefix} from './tiq-development'

export type {SwapSetup}
export type PlanDrill={id:string;reason:string;tip:string;target:string;pressure:boolean}

// Keep the original card ID and evidence format. History reads against the
// full playbook, so a short session never qualifies as a full benchmark.
export function practiceCardForTarget(card:LevelUpCard,target?:string):LevelUpCard{
 const id=keys.find(id=>id===card.id)
 const book=card.playbook
 if(!id||!book||menu[id].fullOnly||target!==quickTarget(menu[id]))return card
 const [control,pressure]=book.versions
 return {...card,durationMinutes:5,playbook:{...book,rest:undefined,versions:[
  {...control,rounds:1,steps:[...control.steps.slice(0,-1),'Stop after one round. Record a score only if you finished all ten attempts.']},
  pressure
 ]}}
}

export type DrillSwap=PlanDrill&{title:string;setup:SwapSetup;short:boolean;sameFocus:boolean}
export function weekSwaps(original:PlanDrill,priorities:PlanDrill[],unavailable:Set<string>,place:SwapSetup|'any',short:boolean){
 const originalId=keys.find(id=>id===original.id)
 const options:DrillSwap[]=[]
 const rank=(id:string)=>{const i=priorities.findIndex(row=>row.id===id);return i<0?priorities.length:i}
 for(const id of keys){
  const setup=menu[id]
  if(unavailable.has(id)||short&&setup.fullOnly)continue
  const selected=place==='any'?setup.places[0]:place
  if(!setup.places.includes(selected))continue
  const card=LEVEL_UP_CARDS.find(item=>item.id===id)
  if(!card?.playbook)continue
  const pressure=!short&&priorities.some(row=>row.id===id&&row.pressure)&&
   (!card.playbook.versions[1].requiresPartner||selected==='partner'||selected==='group')
  const tip=short?quickTip(setup):setup.cue
  if(id===original.id&&short===(original.target===quickTarget(setup))&&pressure===original.pressure)continue
  const sameFocus=!!originalId&&setup.focus===menu[originalId].focus
  options.push({id,title:card.title,setup:selected,short,sameFocus,reason:setups[selected],
   tip,target:short?quickTarget(setup):pressure?pressurePrefix+tip:tip,pressure})
 }
 return options.sort((a,b)=>Number(b.sameFocus)-Number(a.sameFocus)||Number(b.id===original.id)-Number(a.id===original.id)||rank(a.id)-rank(b.id))
}
