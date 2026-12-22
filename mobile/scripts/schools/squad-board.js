import {esc,schoolTime} from './ui.js'
import {suggestLines} from './lineup.mjs'
import {seasonPulse} from './season-dashboard.mjs'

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
export function lineupPreview(d,event,refresh){
 const host=panel('Lineup draft')
 const key=event.id+':'+event.rev
 const confirmed=d.roster.filter(m=>event.answers.some(a=>a.actor===m.id&&a.answer==='Going'))
 const others=d.roster.filter(m=>!confirmed.includes(m))
 const slots=drafts.get(key)?.slice()||Array(6).fill('')
 const name=id=>confirmed.find(m=>m.id===id)?.display||'Open'
 let selected=null
 const rows=()=>[slots.slice(0,1),slots.slice(1,2),slots.slice(2,4),slots.slice(4,6)].map(players=>({format:players.length===1?'Singles':'Doubles',players,result:'Pending'}))
 const move=(id,i)=>{
  if(!confirmed.some(m=>m.id===id)||!Number.isInteger(i)||i<0||i>=slots.length)return
  const old=slots.indexOf(id)
  if(old>=0)slots[old]=slots[i]
  slots[i]=id
  selected=null
  draw()
 }
 const player=(id,i)=>'<button type="button" draggable="'+!!id+'" data-member="'+esc(id)+'" data-slot="'+i+'" aria-pressed="'+!!(id&&selected===id)+'">'+esc(name(id))+'</button>'
 function draw(){
  const bench=confirmed.filter(m=>!slots.includes(m.id))
  host.innerHTML='<h2>'+esc(event.title)+'</h2><p>'+esc(schoolTime(event.starts))+' · '+confirmed.length+' available</p>'+
   '<p>'+others.map(m=>esc(m.display)+' · '+(event.answers.some(a=>a.actor===m.id)?'Out':'Awaiting RSVP')).join('<br>')+'</p>'+
   '<div class="planSettings"><button type="button" data-fill>Suggest lineup</button><button type="button" data-clear>Clear draft</button></div>'+
   '<p role="status">'+(selected?esc(name(selected))+' selected. Tap a position to move or swap.':'Tap a player, then a position. Drag to move on desktop.')+'</p>'+
   (bench.length?'<div class="planSettings">'+bench.map(m=>player(m.id,-1)).join('')+'</div>':'')+
   rows().map((r,i)=>{
    const past=d.events.filter(e=>e.dual?.final&&!e.cancelled&&e.starts<event.starts).flatMap(e=>e.dual.lines).filter(l=>l.format===r.format&&r.players.every(id=>l.players.includes(id)))
    const record=past.length?' · '+past.filter(l=>l.result==='Won').length+'–'+past.filter(l=>l.result==='Lost').length+(i>=2?' together':''):''
    return '<section class="courtStation"><small>'+r.format+' '+(i%2+1)+record+'</small><div>'+r.players.map((id,j)=>player(id,[0,1,2,4][i]+j)).join('')+'</div></section>'
   }).join('')+'<button type="button" data-save>Save demo draft · '+slots.filter(Boolean).length+'/6</button><p>Private to this demo. Nothing is published.</p>'
 }
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.hasAttribute('data-save')){
   drafts.set(key,slots.slice())
   refresh()
   host.closest('dialog').close()
   return
  }
  if(b.hasAttribute('data-clear')){slots.fill('');selected=null}
  if(b.hasAttribute('data-fill')){
   // Reserve doubles partners before choosing singles. No athlete plays twice in this format.
   for(const i of [2,3,0,1]){
    const row=rows()[i]
    if(row.players.every(Boolean))continue
    const available=confirmed.filter(m=>!slots.includes(m.id)||row.players.includes(m.id))
    const pick=suggestLines({...d,roster:available},event,[row])[0]
    if(pick)slots.splice([0,1,2,4][i],row.players.length,...pick.players)
   }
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
 return 6-(drafts.get(e.id+':'+e.rev)||[]).filter(Boolean).length
}
export function teamRecap(d){
 const host=panel('Season recap')
 const {stats}=d.matchDay,pulse=seasonPulse(d)
 host.innerHTML='<h2>'+esc(d.school)+'</h2><div class="seasonScore"><small>Final duals</small><b>'+stats.won+'W · '+stats.lost+'L · '+stats.tied+'T</b></div>'+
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
  const b=e.target.closest('[data-card]')
  if(!b)return
  host.closest('dialog').close()
  const picker=document.querySelector('[name=profilePlayer]')
  picker.value=b.dataset.card
  picker.dispatchEvent(new Event('change',{bubbles:true}))
  document.querySelector('.playerBadge').scrollIntoView({block:'start'})
 }
}
