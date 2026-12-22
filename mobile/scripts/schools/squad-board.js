import {esc,schoolTime} from './ui.js'
import {buildLineup,lineReason,lines,offsets} from './smart-lineup.mjs'
import {seasonPulse} from './season-dashboard.mjs'
import {seasonView} from './match-season.mjs'
import {openDevelopment} from './player-development.js'

const drafts=new Map()
function panel(title){
 const el=document.createElement('dialog')
 el.className='practiceBoard squadBoard'
 el.setAttribute('aria-label',title)
 el.innerHTML='<header><small>Varsity · '+esc(title)+'</small><button type="button">Close</button></header><div class="squadBody"></div>'
 el.querySelector('button').onclick=()=>el.close()
 el.onclose=()=>el.remove()
 document.body.append(el)
 el.showModal()
 return el.querySelector('.squadBody')
}
export function lineupPreview(d,event,refresh,jv=[]){
 if(!d.supervised||d.me.role!=='coach'||event.cancelled||event.dual?.final)return
 const host=panel('Lineup draft')
 host.previousElementSibling.querySelector('small').textContent='Match Day · Lineup'
 host.classList.add('smartLineup')
 const key=event.id+':'+event.rev
 const saved=drafts.get(key)
 const plans=[saved?.varsity.slice()??Array(6).fill(''),saved?.jv.slice()??Array(6).fill('')]
 const available=new Set(saved?.available??[])
 const jvView=seasonView({...d,roster:jv},1)
 let squad=0,confirmed,slots,match,view,undo
 function update(){
  view=squad?jvView:d
  match=squad?{...event,answers:[...available].map(actor=>({actor,answer:'Going'}))}:event
  confirmed=view.roster.filter(m=>match.answers.some(a=>a.actor===m.id&&a.answer==='Going'))
  slots=plans[squad]
  slots.forEach((id,i)=>{if(!confirmed.some(m=>m.id===id))slots[i]=''})
 }
 const name=id=>confirmed.find(m=>m.id===id)?.display||'Open'
 let selected=null
 const move=(id,i)=>{
  if(!confirmed.some(m=>m.id===id)||!Number.isInteger(i)||i<0||i>=slots.length)return
  undo=slots.slice()
  const old=slots.indexOf(id)
  if(old>=0)slots[old]=slots[i]
  slots[i]=id
  selected=null
  draw()
 }
 const player=(id,i)=>'<button type="button" draggable="'+!!id+'" data-member="'+esc(id)+'" data-slot="'+i+'" aria-pressed="'+!!(id&&selected===id)+'">'+esc(name(id))+'</button>'
 function draw(){
  update()
  const bench=confirmed.filter(m=>!slots.includes(m.id))
  const others=d.roster.filter(m=>!confirmed.includes(m))
  const count=slots.filter(Boolean).length
  host.innerHTML='<h2>'+esc(event.title)+'</h2><p>'+esc(schoolTime(event.starts))+'</p>'+
   '<div class="planSettings">'+['Varsity','JV'].map((label,i)=>'<button type="button" data-side="'+i+'" aria-pressed="'+(i===squad)+'">'+label+' · '+plans[i].filter(Boolean).length+'/6</button>').join('')+'</div>'+
   (squad?'<details class="jvCheck" '+(!available.size?'open':'')+'><summary>JV availability · '+available.size+' selected</summary><p>Mark players available for this draft only. No JV replies or ladder on file.</p>'+
    jv.map(m=>'<label class="check"><input type="checkbox" value="'+esc(m.id)+'" '+(available.has(m.id)?'checked':'')+'>'+esc(m.display)+'</label>').join('')+'</details>':
    '<details><summary>'+confirmed.length+' going · '+others.length+' unconfirmed or out</summary>'+
    others.map(m=>'<p>'+esc(m.display)+' · '+(event.answers.some(a=>a.actor===m.id&&a.answer==="Unavailable")?'Out':'Awaiting RSVP')+'</p>').join('')+'</details>')+
   (confirmed.length<6?'<p class="shortage">'+(6-confirmed.length)+' more needed for all four courts</p>':'')+
   (count<6?'<div class="planSettings"><button type="button" data-fill '+(!bench.length?'disabled':'')+'>Singles first</button><button type="button" data-pairs '+(!bench.length?'disabled':'')+'>Doubles first</button></div>':'')+
   '<p role="status">'+(selected?esc(name(selected))+' selected. Tap a position to move or swap.':count===6?'Tap two players to swap positions.':squad?'Unranked players with no results fill in roster order.':'Fill open spots by ladder rank or prioritize doubles pairings.')+'</p>'+
   '<div class="lineTools"><button type="button" data-clear '+(!count?'disabled':'')+'>Clear</button><button type="button" data-undo '+(!undo?'disabled':'')+'>Undo</button>'+
   (selected&&slots.includes(selected)?'<button type="button" data-bench>Move to bench</button>':'')+'</div>'+
   (bench.length?'<div class="planSettings">'+bench.map(m=>player(m.id,-1)).join('')+'</div>':'')+
   lines(slots).map((r,i)=>{
    const reason=lineReason(view,match,r)
    return '<section class="courtStation"><small>'+r.format+' '+(i%2+1)+'</small><div>'+r.players.map((id,j)=>player(id,offsets[i]+j)).join('')+'</div>'+(reason?'<p>'+esc(reason)+'</p>':'')+'</section>'
   }).join('')+'<button type="button" data-save>Save both drafts</button><p>Private to this demo. Nothing is published.</p>'
 }
 host.onchange=e=>{
  const box=e.target
  const list=box.closest('.jvCheck')
  if(!list)return
  const top=list.scrollTop
  if(box.checked)available.add(box.value)
  else available.delete(box.value)
  selected=undo=null
  draw()
  host.querySelector('.jvCheck').open=true
  host.querySelector('.jvCheck').scrollTop=top
  host.querySelector('.jvCheck input[value="'+box.value+'"]').focus({preventScroll:true})
 }
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.hasAttribute('data-save')){
   drafts.set(key,{varsity:plans[0].slice(),jv:plans[1].slice(),available:[...available]})
   refresh()
   host.closest('dialog').close()
   return
  }
  if(b.hasAttribute('data-side')){squad=+b.dataset.side;selected=undo=null}
  if(b.hasAttribute('data-clear')){undo=slots.slice();slots.fill('');selected=null}
  if(b.hasAttribute('data-undo')&&undo){plans[squad]=undo;undo=selected=null}
  if(b.hasAttribute('data-bench')){undo=slots.slice();slots[slots.indexOf(selected)]='';selected=null}
  if(b.hasAttribute('data-fill')||b.hasAttribute('data-pairs')){
   undo=slots.slice()
   plans[squad]=buildLineup(view,match,slots,b.hasAttribute('data-pairs'))
   selected=null
  }
  if(b.hasAttribute('data-slot')){
   if(selected&&+b.dataset.slot>=0)return move(selected,+b.dataset.slot)
   selected=selected===b.dataset.member?null:b.dataset.member||null
  }
  draw()
 }
 host.ondragstart=e=>{if(e.target.dataset.member)e.dataTransfer.setData('text/plain',e.target.dataset.member)}
 host.ondragover=e=>{if(e.target.closest('[data-slot]'))e.preventDefault()}
 host.ondrop=e=>{
  e.preventDefault()
  move(e.dataTransfer.getData('text/plain'),Number(e.target.closest('[data-slot]')?.dataset.slot))
 }
 draw()
}
export function vacancies(e){
 return 6-(drafts.get(e.id+':'+e.rev)?.varsity||[]).filter(Boolean).length
}
function standings(view,label){
 const {stats,pairs,personal}=view.matchDay
 const name=id=>esc(view.roster.find(m=>m.id===id)?.display??'Former player')
 const format=r=>r.Won+'–'+r.Lost
 const players=view.roster.filter(m=>personal[m.id])
 const duals=view.events.filter(e=>e.dual?.final&&!e.cancelled).sort((a,b)=>b.starts.localeCompare(a.starts))
 return '<section class="dualStandings"><small>'+label+' · Final duals</small><h3>'+stats.won+'W · '+stats.lost+'L · '+stats.tied+'T</h3>'+
  (duals.length?'<p>'+stats.for+' of '+(stats.for+stats.against)+' courts won</p>'+
   '<details><summary>Match results · '+duals.length+'</summary>'+duals.map(e=>'<p>'+esc(e.title)+' · '+e.dual.won+'–'+e.dual.lost+'</p>').join('')+'</details>'+
   '<details><summary>Player records · '+players.length+'</summary>'+players.map(m=>'<button type="button" data-record="'+esc(m.id)+'">'+name(m.id)+'<span>Singles '+format(personal[m.id].Singles)+' · Doubles '+format(personal[m.id].Doubles)+'</span></button>').join('')+'</details>'+
   (pairs.length?'<details><summary>Doubles chemistry · '+pairs.length+'</summary>'+pairs.map(r=>'<p>'+r.ids.map(name).join(' + ')+'<br><b>'+format(r)+' together</b></p>').join('')+'</details>':''):
   '<p>No completed duals yet.</p>')+'</section>'
}
export function teamRecap(d,jv){
 const host=panel('Season recap')
 host.previousElementSibling.querySelector('small').textContent='Varsity + JV · Season recap'
 const pulse=seasonPulse(d),junior=seasonView({...d,roster:jv},1)
 host.innerHTML='<h2>'+esc(d.school)+'</h2>'+standings(d,'Varsity')+standings(junior,'JV')+'<h3>Varsity development</h3>'+
  '<p>'+pulse.gains.length+' improved · '+d.letters.rows.filter(r=>r.at).length+' varsity letters · '+d.trophies.length+' team awards</p>'+
  '<p>Open a player to see assessments, feedback and assigned drills.</p>'+
  d.roster.map(m=>{
   const marks=d.events.filter(e=>!e.cancelled&&e.kind==='Practice').flatMap(e=>e.attendance).filter(a=>a.student===m.id)
   const progress=d.records.filter(r=>r.student===m.id&&r.kind==='Assessment')
   const skill=progress[0]?.skill
   const history=progress.filter(r=>r.skill===skill).reverse()
   return '<button type="button" class="recapPlayer" data-card="'+esc(m.id)+'"><b>'+esc(m.display)+' ›</b><span>'+marks.filter(a=>['Present','Late'].includes(a.status)).length+'/'+marks.length+' practices attended</span>'+
    (history.length?'<span>'+esc(skill)+' · '+esc(history.map(r=>r.level).join(' → '))+'</span><progress max="'+d.development.levels.length+'" value="'+(d.development.levels.indexOf(progress[0].level)+1)+'" aria-label="Latest skill level"></progress>':'')+'</button>'
  }).join('')
 host.onclick=e=>{
  const id=e.target.closest('[data-record]')?.dataset.record
  if(id)return openDevelopment(jv.some(m=>m.id===id)?junior:d,id)
  const b=e.target.closest('[data-card]')
  if(!b)return
  host.closest('dialog').close()
  const picker=document.querySelector('[name=profilePlayer]')
  picker.value=b.dataset.card
  picker.dispatchEvent(new Event('change',{bubbles:true}))
  document.querySelector('.playerBadge').scrollIntoView({block:'start'})
 }
}
