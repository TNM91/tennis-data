import type {DrillPractice} from './drill-playbook'

const titles = {
 'serve-target-call':'Serve targets',
 'return-depth-lane':'Return targets',
 'crosscourt-consistency':'Crosscourt targets',
 'volley-ready-split':'Volley targets',
 'doubles-return-first-move':'Doubles positioning',
} as const
export function targetTrackerHtml(id:string){
 if(!Object.hasOwn(titles,id))return ''
 return `<section class="serve-tracker" aria-label="${titles[id as keyof typeof titles]}" data-serve-tracker></section>`
}
type Rally = {ad:boolean;target:number; shots:boolean[]; round:number}
const rounds=new WeakMap<DrillPractice,Rally>()

// Four units per foot. The far service box mirrors after five attempts.
export function court(id:string,ad:boolean,zones:number,target:number,demoLayer?:string){
 const serve=id==='serve-target-call',volley=id==='volley-ready-split',pair=id==='doubles-return-first-move'
 const middle=volley||(id!=='crosscourt-consistency'&&target===1)
 const width=serve?54/zones:36
 const x=serve?(ad?138-width*(target+1):30+width*target):middle?66:ad?96:36
 const y=serve?88:22,height=serve?84:60
 const startX=serve?(ad?62:106):volley?84:ad?46:122
 const startY=volley?227:337
 const player=(cx:number,cy:number,fill:string)=>`<circle cx="${cx}" cy="${cy}" r="7" fill="${fill}" stroke="#071b38" stroke-width="2"/>`
 return `<svg viewBox="0 0 168 348" aria-hidden="true" focusable="false">
  <rect x="12" y="16" width="144" height="312" rx="1" fill="#174fa2"/>
  ${serve?`<rect x="${ad?84:30}" y="88" width="54" height="84" fill="#3976c6"/>`:'<rect x="30" y="16" width="108" height="72" fill="#3167bc"/>'}
  <rect data-serve-zone x="${x}" y="${y}" width="${width}" height="${height}" fill="#b9ef46"/>
  <path d="M12 16H156V328H12Z M30 16V328 M138 16V328 M30 88H138 M30 256H138 M84 88V256 M84 16v4 M84 328v-4" fill="none" stroke="#effaff" stroke-width="2"/>
  <path d="M4 172H164" stroke="#06152c" stroke-width="7"/><path d="M4 170H164" stroke="#c4defc" stroke-width="2"/>
  ${demoLayer??`<path d="M${startX} ${startY}L${x+width/2} ${y+height/2}" stroke="#fff" stroke-width="2" stroke-dasharray="6 5"/>
  <circle cx="${x+width/2}" cy="${y+height/2}" r="6" stroke="#071b38" stroke-width="3" fill="#caff51"/>
  ${volley?'<path d="M84 256V237m-6 6 6-6 6 6" stroke="#fff" stroke-width="3" fill="none"/>':''}
  ${!serve?player(volley?60:ad?119:49,8,'#84cdff'):''}
  ${pair?player(ad?120:48,249,'#fff')+player(ad?45:123,131,'#84cdff'):''}
  ${player(startX,startY,'#fff')}`}
 </svg>`
}

export function bindDrillTargets(form:HTMLFormElement,practice:DrillPractice,active:()=>boolean){
 const host=form.querySelector<HTMLElement>('[data-serve-tracker]')
 if(!host)return
 const id=practice.cardId,pressure=practice.version==='pressure'
 const serve=id==='serve-target-call',pair=id==='doubles-return-first-move'
 const rally=id==='crosscourt-consistency',volley=id==='volley-ready-split'
 const zones=serve?(pressure?['Wide','Body','T']:['Wide','T']):rally?['Deuce','Ad']:volley?[]:['Crosscourt','Middle']
 const cue=pair?'Call it. Hit deep. Recover together. Replay faults and lets.':
  rally?'Hit deep and recover. Count only your own shots.':
  volley?'Split on the feed. Volley deep and finish balanced.':
  serve?'Call the target before serving. A fault counts as a miss.':
  'Hit deep and recover. Replay faults and lets.'
 const state=rounds.get(practice)??{ad:false,target:0,shots:[],round:-1}
 rounds.set(practice,state)
 const fields=Array.from(form.querySelectorAll<HTMLInputElement>('[data-drill-result]'))
 const blank=()=>fields.findIndex(field=>!field.value&&!field.validity.badInput)
 const paint=()=>{
  const index=blank()
  if(state.round!==index){state.round=index;state.shots=[]}
  const count=state.shots.length,hits=state.shots.filter(Boolean).length
  const ad=pair?state.ad:rally?state.target===1:count>=5,finished=count===10
  const side=volley?(pressure?'Mixed feeds':count<5?'Forehand':'Backhand'):(ad?'Ad':'Deuce')+(serve?' side':'')
  const unit=serve?'Serve':'Rep'
  const focus=host.querySelector<HTMLElement>(':focus')?.dataset.serve
  host.hidden=index<0
  if(index<0){state.shots=[];return}
  host.classList.toggle('placement-tracker',!serve)
  host.innerHTML=`<div class="serve-live" role="status"><span>Round ${index+1} · ${side}</span><span>${finished?'Complete':unit+' '+(count+1)+'/10'}</span></div>
   <div class="serve-map">${court(id,ad,zones.length,state.target)}
    <div><strong>${hits} / ${count}</strong><small>${pair?'Coordinated':volley?'Balanced':serve?'On target':'Deep &amp; ready'}</small>
     ${pair?`<button type="button" class="secondary" data-serve="side" ${count||fields.some(field=>field.value)?'disabled hidden':''}>Switch side</button>`:''}
     ${volley?'<small>Deep middle</small>':''}
     ${zones.map((name,i)=>`<button type="button" class="secondary" data-serve="${i}" aria-pressed="${i===state.target}" ${finished||(!serve&&count)?'disabled':''}>${name}</button>`).join('')}
    </div>
   </div>
   <div class="serve-track" aria-hidden="true">${Array.from({length:10},(_,i)=>`<span class="${i>=count?'':state.shots[i]?'on-target':'off-target'}">${i>=count?'·':state.shots[i]?'✓':'×'}</span>`).join('')}</div>
   <div class="serve-buttons">${finished?`<button type="button" data-serve="log">Log round · ${hits}/10</button>`:'<button type="button" data-serve="hit">Hit</button><button type="button" class="secondary" data-serve="miss">Miss</button>'}
   <button type="button" class="secondary" data-serve="undo" ${count?'':'disabled'}>Undo</button></div>`
  host.insertAdjacentHTML('beforeend',`<p class="target-cue">${cue}</p>`)
  if(focus) (host.querySelector<HTMLButtonElement>(`[data-serve="${focus}"]:enabled`)??host.querySelector<HTMLButtonElement>('[data-serve="log"],[data-serve="hit"]'))?.focus({preventScroll:true})
 }
 host.onclick=event=>{
  const button=event.target instanceof Element?event.target.closest<HTMLButtonElement>('button[data-serve]'):null
  if(!button||button.disabled||!active())return
  const action=button.dataset.serve,index=blank()
  if(index<0)return
  if(action==='side')state.ad=!state.ad
  else if(action==='undo')state.shots.pop()
  else if(action==='log'&&state.shots.length===10){
   fields[index].value=String(state.shots.filter(Boolean).length)
   state.shots=[]
   fields[index].dispatchEvent(new Event('input',{bubbles:true}))
   if(blank()<0)fields[index].focus()
   return
  }else if(action==='hit'||action==='miss'){
   if(state.shots.length<10)state.shots.push(action==='hit')
  }else if(zones[Number(action)])state.target=Number(action)
  paint()
 }
 form.addEventListener('input',event=>{
  if(event.target instanceof HTMLInputElement&&fields.includes(event.target))paint()
 })
 paint()
}
