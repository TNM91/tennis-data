import {maxTeamLineupCourts,type MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import {teamReplyLabels,type TeamLineupPlayer} from '../../lib/team-match-replies-contract'
import type {TeamResults} from '../../lib/team-results-contract'
import {html} from './html'
import {courtLabels,lineupNames} from './team-match-lineup'
import {seasonStats} from './team-season'
import {movePlayer,partnerOptions} from './lineup-moves'
import './lineup-board.css'

export function openLineupBoard(parent:HTMLDialogElement,initial:MatchLineupCourt[],roster:TeamLineupPlayer[],
 load:()=>Promise<TeamResults>,apply:(next:MatchLineupCourt[])=>void){
 const board=document.createElement('dialog')
 board.className='lineup-board'
 board.setAttribute('aria-label','Lineup board')
 board.innerHTML=`<div class="lb-head"><img src="./brand/tennis/lineup-v1.webp" alt=""><button type="button" data-exit aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div><small>Private draft</small><h2>Lineup board</h2></div></div>
 <div class="lb-body"></div>
 <div class="lb-foot"><p aria-live="polite" data-feedback></p><div><button type="button" data-undo>Undo</button><button type="button" data-apply>Use lineup</button></div></div>`
 parent.append(board)
 const body=board.querySelector<HTMLElement>('.lb-body')!
 const feedback=board.querySelector<HTMLElement>('[data-feedback]')!
 const undo=board.querySelector<HTMLButtonElement>('[data-undo]')!
 const names=lineupNames(roster)
 const name=(id:string)=>names.get(id)??'Off roster'
 let courts=structuredClone(initial),selected='',discard=false
 const previous:MatchLineupCourt[][]=[]
 let stats:ReturnType<typeof seasonStats>|undefined,failed=false,partial=false
 const assigned=()=>courts.flatMap(c=>c.players).filter(Boolean)
 const choices=new Map(roster.map(p=>[p.id,p.choice]))
 const state=(id:string)=>choices.has(id)?choices.get(id)??'waiting':'removed'
 function chip(id:string,slot='',label=''){
  const status=state(id),reply=status==='waiting'?'Awaiting':status==='removed'?'Off roster':teamReplyLabels[status]
  const drop=slot?'data-slot="'+slot+'"':''
  if(!id)return `<button type="button" class="lb-chip" ${drop} aria-label="${label}, open spot">+ Open</button>`
  const blocked=status==='out'||status==='removed'
  return `<button type="button" class="lb-chip" ${drop} data-person="${html(id)}" data-state="${status}"
   aria-pressed="${selected===id}" aria-label="${html([label,name(id),reply].filter(Boolean).join(', '))}" ${!slot&&blocked?'disabled':''}>
   <span class="lb-grip" aria-hidden="true">${html(Array.from(name(id).trim())[0]?.toUpperCase()??'•')}</span><span>${html(name(id))}<small>${reply}</small></span></button>`
 }
 function recommendations(){
  if(!board.isConnected)return
  body.querySelectorAll<HTMLElement>('[data-pair]').forEach(box=>{
   const i=Number(box.dataset.pair),ids=courts[i].players
   if(!stats){
    box.innerHTML=failed?'<button type="button" data-retry>Retry partnership history</button>':'Checking partnerships…'
    return
   }
   const together=stats.pairs.find(p=>p.ids.every(id=>ids.includes(id)))
   const record=(p:{wins:number;played:number})=>p.wins+'W · '+(p.played-p.wins)+'L together'+(partial?' (loaded results)':'')
   const suggestion=partnerOptions(courts,i,roster,stats.pairs)[0]
   box.innerHTML=suggestion?`<button type="button" data-suggest="${i}"><small>Suggested pair · both In</small>${suggestion.ids.map(id=>html(name(id))).join(' &amp; ')}<span>${record(suggestion)}</span><b>Use pair</b></button>`:
    together?record(together):ids.every(Boolean)?'No shared results recorded.':'No available pair with a recorded win.'
  })
 }
 async function check(){
  failed=false;recommendations()
  try{
   const results=await load()
   if(!board.isConnected)return
   stats=seasonStats(results);partial=results.more
  }catch{failed=true}
  recommendations()
 }
 function render(message='Drag an initial or tap a player, then a spot.'){
  discard=false
  const labels=courtLabels(courts)
  const used=new Set(assigned())
  const available=roster.filter(p=>!used.has(p.id))
  const order={in:0,maybe:1,waiting:2,out:3}
  available.sort((a,b)=>order[a.choice??'waiting']-order[b.choice??'waiting']||a.name.localeCompare(b.name))
  const slots=courts.flatMap(c=>c.players)
  const issues=slots.filter(id=>id&&(choices.get(id)!=='in'||slots.indexOf(id)!==slots.lastIndexOf(id))).length
  body.innerHTML=`<div class="lb-count"><span><b>${used.size}</b> assigned</span><span><b>${slots.filter(id=>!id).length}</b> open</span><span ${issues?'class="lb-warn"':''}><b>${issues}</b> to review</span><button type="button" data-find-bench>Bench ↓</button></div>
   ${courts.map((c,i)=>`<section aria-label="${labels[i]}"><div class="lb-title"><h3><svg width="40" height="26" viewBox="0 0 86 46" aria-hidden="true"><rect x="4" y="5" width="78" height="36" fill="#125bb3" stroke="#aedfff" stroke-width="2"/><path d="M4 9.5H82M4 36.5H82M22 9.5V36.5M64 9.5V36.5M22 23H64M43 3V43" stroke-width="1.8" stroke="#bce5ff"/>${c.format==='doubles'?'<circle cx="11" cy="29" r="5" fill="#c0f756"/><circle cx="34" cy="16" r="5" fill="#c0f756"/>':'<circle cx="11" cy="23" r="5" fill="#c0f756"/>'}</svg>${labels[i]}</h3><button type="button" data-remove="${i}" aria-label="Remove ${labels[i]}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg></button></div>
   <div class="lb-slots">${c.players.map((id,j)=>chip(id,i+':'+j,labels[i]+' spot '+(j+1))).join('')}</div>
   ${c.format==='doubles'?`<div data-pair="${i}"></div>`:''}</section>`).join('')}
   ${courts.length<maxTeamLineupCourts?'<div class="lb-add"><button type="button" data-add="singles">+ Singles</button><button type="button" data-add="doubles">+ Doubles</button></div>':''}
   <h3 tabindex="-1" data-bench-heading>Bench · ${available.filter(p=>p.choice==='in').length} in</h3>
   <div class="lb-slots">${available.map(p=>chip(p.id)).join('')||'No unassigned players.'}</div>
   <p>Suggestions use wins from posted doubles results. Defaults don’t count.</p>`
  recommendations()
  undo.disabled=!previous.length
  feedback.textContent=message
 }
 function update(next:MatchLineupCourt[],message:string){
  previous.push(courts)
  if(previous.length>40)previous.shift()
  courts=next;selected=''
  render(message)
 }
 function place(id:string,dest:string){
  const next=movePlayer(courts,roster,id,dest)
  if(!next){
   feedback.textContent='Check availability and duplicate assignments before moving.'
   selected=''
   body.querySelectorAll('[aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'))
   return
  }
  const [i,j]=dest.split(':').map(Number)
  const other=courts[i]?.players[j]
  const labels=courtLabels(next)
  const movedTo=other?next.findIndex(c=>c.players.includes(other)):-1
  const msg=dest==='bench'?name(id)+' returned to the bench.':
   name(id)+' → '+labels[i]+(other?' · '+name(other)+' → '+(labels[movedTo]??'bench'):'')
  update(next,msg)
  body.querySelector<HTMLElement>('[data-slot="'+dest+'"]')?.focus({preventScroll:true})
 }
 function select(id:string){
  selected=selected===id?'':id
  body.querySelectorAll<HTMLElement>('[data-person]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.person===selected)))
  if(!selected){feedback.textContent='Select a player to move.';return}
  feedback.textContent=name(id)+' · Choose a spot.'
  if(assigned().includes(id))feedback.innerHTML=`<button type="button" data-bench>Bench ${html(name(id))}</button>${['out','removed'].includes(state(id))?' · Unavailable':' or choose a spot to swap.'}`
  else if(!courts.length)feedback.textContent='Add a court first.'
  else {
   const spot=body.querySelector<HTMLElement>('[data-slot]:not([data-person])')??body.querySelector<HTMLElement>('[data-slot][data-state=out],[data-slot][data-state=removed]')??body.querySelector<HTMLElement>('[data-slot]')
   spot?.scrollIntoView({block:'nearest'})
  }
 }
 function back(){
  if(!previous.length||discard){board.close();board.remove();return}
  discard=true
  feedback.innerHTML='<button type="button" data-discard>Discard board edits</button> <button type="button" data-stay>Keep editing</button>'
 }
 board.oncancel=e=>{e.preventDefault();back()}
 board.onclick=e=>{
  const b=(e.target as HTMLElement).closest('button')
  if(!b||b.disabled||!board.isConnected)return
  const d=b.dataset
  if('exit'in d||'discard'in d){back();return}
  discard=false
  if('stay'in d){selected='';render();return}
  if('apply'in d){board.close();board.remove();if(previous.length)apply(courts);return}
  if('undo'in d&&previous.length){courts=previous.pop()!;selected='';render('Last edit undone.');return}
  if('findBench'in d){
   const heading=body.querySelector<HTMLElement>('[data-bench-heading]')!
   heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'})
   return
  }
  if('retry'in d){void check();return}
  if('bench'in d){place(selected,'bench');return}
  if(d.add&&courts.length<maxTeamLineupCourts){
   const format=d.add==='singles'?'singles':'doubles'
   update([...courts,{format,players:format==='singles'?['']:['','']}],'Court added. Choose a player.')
   body.querySelectorAll('section')[courts.length-1]?.scrollIntoView({block:'nearest'})
   return
  }
  if(d.remove!==undefined){update(courts.filter((_,i)=>i!==Number(d.remove)),'Court removed.');return}
  if(d.suggest&&stats){
   const i=Number(d.suggest),pair=partnerOptions(courts,i,roster,stats.pairs)[0]
   if(pair)update(courts.map((c,k)=>i===k?{...c,players:[...pair.ids]}:c),'Pair added to '+courtLabels(courts)[i]+'.')
   return
  }
  if(selected&&d.slot&&selected!==d.person){place(selected,d.slot);return}
  if(d.person)select(d.person)
  else if(d.slot)feedback.textContent='Choose a player from the bench first.'
 }

 let drag:{id:string;pointer:number;x:number;y:number;ghost?:HTMLElement;target?:HTMLElement;frame?:number}|undefined
 function stop(){
  if(drag?.frame)cancelAnimationFrame(drag.frame)
  drag?.ghost?.remove()
  drag?.target?.removeAttribute('data-over')
  drag=undefined
 }
 function track(){
  if(!drag?.ghost)return
  if(!board.isConnected){stop();return}
  const {x,y,ghost}=drag
  const rect=body.getBoundingClientRect()
  const dy=y<rect.top+40?-7:y>rect.bottom-40?7:0
  if(dy)body.scrollTop+=dy
  ghost.style.left=Math.max(8,Math.min(innerWidth-ghost.offsetWidth-8,x-40))+'px'
  ghost.style.top=Math.max(0,y-54)+'px'
  const target=document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-slot]')
  drag.target?.removeAttribute('data-over')
  drag.target=target&&body.contains(target)?target:undefined
  drag.target?.setAttribute('data-over','')
  drag.frame=requestAnimationFrame(track)
 }
 body.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||drag)return
  const el=e.target as HTMLElement,chip=el.closest<HTMLButtonElement>('[data-person]')
  if(!chip?.dataset.person||chip.disabled||e.pointerType!=='mouse'&&!el.closest('.lb-grip'))return
  drag={id:chip.dataset.person,pointer:e.pointerId,x:e.clientX,y:e.clientY}
  chip.setPointerCapture(e.pointerId)
 }
 body.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.pointer)return
  if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return
  drag.x=e.clientX;drag.y=e.clientY
  if(!drag.ghost){
   drag.ghost=document.createElement('span')
   drag.ghost.className='lb-ghost'
   drag.ghost.textContent=name(drag.id)
   board.append(drag.ghost);track()
  }
 }
 body.onpointerup=e=>{
  if(!drag||e.pointerId!==drag.pointer)return
  const {id,ghost}=drag
  stop()
  if(!ghost)return
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-slot]')
  if(target?.dataset.slot&&body.contains(target))place(id,target.dataset.slot)
  else feedback.textContent='Drop on a court spot to move.'
  // Ignore the synthetic click from releasing a drag, including a cancelled drop.
  const suppress=(event:MouseEvent)=>{if(event.detail>0)event.stopImmediatePropagation()}
  board.addEventListener('click',suppress,{capture:true,once:true})
  setTimeout(()=>board.removeEventListener('click',suppress,true),0)
 }
 body.onpointercancel=stop
 body.addEventListener('lostpointercapture',stop)
 render();board.showModal()
 void check()
 return back
}
