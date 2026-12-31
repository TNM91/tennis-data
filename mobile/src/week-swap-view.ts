import {html} from './match-details'
import {weekSwaps,type DrillSwap,type PlanDrill,type SwapSetup} from './weekly-drill-swap'

const setupLabels:Record<SwapSetup,string>={court:'Solo court',partner:'Partner',group:'Doubles',wall:'Wall',home:'Home'}

type SwapHost={
 current:()=>boolean
 quickOnly?:boolean
 priorities:PlanDrill[]
 blocked:()=>Set<string>
 keep:(value:DrillSwap|undefined)=>void
 bind:(value:DrillSwap|undefined)=>void
}

// Only the unsaved suggestion is replaced. Calendar still uses its regular
// review and explicit save flow, including the original proposed date.
export function mountWeekSwap(root:HTMLElement,original:PlanDrill,title:string,stamp:string,host:SwapHost,draft?:DrillSwap){
 const originalMarkup=root.innerHTML
 const focus=(button:HTMLElement)=>{
  button.focus({preventScroll:true})
  button.scrollIntoView({block:'nearest'})
 }
 const render=(value?:DrillSwap,restore=false)=>{
  root.classList.remove('choosing-swap')
  const name=value?.title??title
  if(value){
   const when=root.dataset.planDate
   root.innerHTML=`<div class="swap-summary"><small>${when?`<time datetime="${when}">${stamp}</time>`:'Next practice'} · ${value.short?5:10} min</small>
     <button type="button" class="swap-undo" data-swap-undo>Undo</button></div>
    <strong>${html(name)}</strong>
    <span class="plan-reason">${html(value.reason)}${value.pressure?' · Pressure':''}</span>
    <span class="plan-cue">${html(value.tip)}</span>
    <button type="button" data-progress-control="week-pick-next" data-card="${html(value.id)}"
     data-history-version="${value.pressure?'pressure':'control'}" data-skill-cue="${html(value.short?value.target:value.tip)}"
     data-repeat-setting="${value.setup==='group'?'doubles':value.setup==='partner'?'partner':'alone'}">Open drill</button>
    <button type="button" class="secondary" data-recap-book aria-haspopup="dialog" aria-label="Schedule ${html(name)}${stamp?' on '+stamp:''}">Schedule</button>
    <div data-week-receipt role="status"></div>`
  }else if(restore)root.innerHTML=originalMarkup
  const schedule=root.querySelector<HTMLButtonElement>('[data-recap-book]')!
  const actions=document.createElement('div')
  actions.className='week-swap-actions'
  schedule.replaceWith(actions)
  actions.append(schedule)
  const trigger=document.createElement('button')
  trigger.type='button'
  trigger.className='swap-trigger'
  trigger.setAttribute('aria-label','Swap '+name+(stamp?' on '+stamp:''))
  trigger.innerHTML='<span aria-hidden="true">⇄</span> Swap'
  actions.append(trigger)
  const present=()=>host.current()&&root.isConnected&&!schedule.disabled
  const apply=(pick?:DrillSwap)=>{
   if(!present())return
   host.keep(pick)
   render(pick,true)
  }
  const undo=root.querySelector<HTMLButtonElement>('[data-swap-undo]')
  if(undo)undo.onclick=()=>apply()
  trigger.onclick=()=>{
   if(!present())return
   const panel=document.createElement('div')
   panel.className='week-swap-panel'
   panel.innerHTML=`<small>${stamp||'Next practice'}</small>
    <strong tabindex="-1">Swap drill</strong>
    <span>Replacing ${html(name)}</span>
    <div class="swap-length" role="group" aria-label="Practice length">
     <button type="button" data-length="10" ${host.quickOnly?'disabled':''}>10 min</button>
     <button type="button" data-length="5">5 min</button>
    </div>
    <label>Practice setup<select data-swap-setup><option value="any">Any setup</option>
     ${Object.entries(setupLabels).map(([key,label])=>`<option value="${key}">${html(label)}</option>`).join('')}
    </select></label>
    <span role="status" class="swap-caption"></span>
    <div class="swap-picks"></div>
    <button type="button" class="swap-cancel">Cancel</button>`
   root.append(panel)
   root.classList.add('choosing-swap')
   const controls=panel.querySelectorAll<HTMLButtonElement>('[data-length]')
   const setup=panel.querySelector<HTMLSelectElement>('select')!
   const picks=panel.querySelector<HTMLElement>('.swap-picks')!
   const caption=panel.querySelector<HTMLElement>('[role=status]')!
   let short=host.quickOnly||!!value?.short
   const show=()=>{
    controls.forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.length==='5')===short)))
    const place=setup.value as SwapSetup|'any'
    const options=weekSwaps(value??original,host.priorities,host.blocked(),place,short)
    const shown=setup.value==='any'?options.slice(0,3):options
    if(!shown.length){
     const reserved=weekSwaps(value??original,host.priorities,new Set(),place,short)
     caption.textContent=reserved.length?'Already planned or assigned. Try another setup.':host.quickOnly?'No other five-minute drills fit. Try another setup.':'No other drills fit. Try another setup or length.'
    }else caption.textContent=(short?'One round · ':'')+(options.length>shown.length?'Top picks':shown.length+' option'+(shown.length===1?'':'s'))
    picks.innerHTML=shown.map(p=>`<button type="button" data-swap-pick="${html(p.id)}">
     <b>${html(p.title)}</b><span>${html(p.reason)}${p.pressure?' · Pressure':''}</span>
     ${p.sameFocus?'<small>Same focus</small>':''}</button>`).join('')
    picks.querySelectorAll<HTMLButtonElement>('button').forEach((b,i)=>{
     b.onclick=()=>{
      if(host.blocked().has(shown[i].id)){show();return}
      apply(shown[i])
     }
    })
   }
   const close=()=>{
    panel.remove()
    root.classList.remove('choosing-swap')
    focus(trigger)
   }
   controls.forEach(b=>b.onclick=()=>{short=b.dataset.length==='5';show()})
   setup.onchange=show
   panel.querySelector<HTMLButtonElement>('.swap-cancel')!.onclick=close
   panel.onkeydown=e=>{if(e.key==='Escape'&&e.target!==setup){e.preventDefault();e.stopPropagation();close()}}
   show()
   panel.querySelector('strong')!.focus({preventScroll:true})
   root.scrollIntoView({block:'start'})
  }
  host.bind(value)
  if(restore){
   root.querySelector<HTMLElement>('[data-week-receipt]')!.textContent=value?'Drill changed. Schedule to save.':'Original drill restored.'
   focus(trigger)
  }
 }
 render(draft)
}
