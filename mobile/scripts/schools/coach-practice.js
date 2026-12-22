import {lineupPreview,vacancies,teamRecap} from './squad-board.js'
import {esc,drillGuide} from './ui.js'
import {makeRotation} from './rotation-plan.mjs'
const jv=['Ada Bell','Lily Ross','Tess Stone','Ella Hill','Ana Shah','Jo Park','Jane Wu','Ruby Gray','June Moss','Eve Cole','Leah Hunt','Zoe Ford','Ali King','Lucy Lin','Eva James','Maya Diaz']
const btn=(id,label)=>'<button type="button" data-board="'+id+'">'+esc(label)+'</button>'
const pick=(name,label,options,current)=>'<label>'+label+'<select name="'+name+'">'+options.map(v=>'<option '+(current===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
let saved
function practiceBuilder(d,refresh){
 const people=[...d.roster,...jv.map((display,i)=>({display,id:'jv'+i}))]
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard'
 dialog.setAttribute('aria-label','Practice builder')
 document.body.append(dialog)
 const header='<header><small>Varsity + JV · Practice</small>'+btn('close','Close')+'</header>'
 let round=0
 function edit(){
  dialog.innerHTML=header+'<h2>Who’s here?</h2><p>Plan a combined practice. Changes stay in this demo and leave RSVPs alone.</p>'+
   '<div class="planSettings">'+pick('courts','Courts',[1,2,3,4,5,6],saved?.courts??6)+pick('minutes','Minutes',[60,75,90,120],saved?.minutes??90)+'</div>'+
   '<div class="planSettings">'+btn('all','All 24')+btn('short','19 arrived')+'</div>'+
   '<output aria-live="polite"></output>'+btn('build',saved?'Rebalance courts':'Build rotations')+
   ['Varsity','JV'].map((label,i)=>'<details><summary>'+label+' check-in</summary>'+people.slice(i?d.roster.length:0,i?undefined:d.roster.length).map(m=>
   '<label class="check"><input type="checkbox" value="'+esc(m.id)+'" '+(!saved||saved.ids.includes(m.id)?'checked':'')+'>'+esc(m.display)+'</label>').join('')+'</details>').join('')
  dialog.onchange=preview
  preview()
  dialog.scrollTop=0
 }
 const checked=()=>[...dialog.querySelectorAll('input:checked')].map(el=>el.value)
 function settings(){return {ids:checked(),courts:+dialog.querySelector('[name=courts]').value,minutes:+dialog.querySelector('[name=minutes]').value}}
 const plan=s=>makeRotation(people.filter(m=>s.ids.includes(m.id)),s.courts,s.minutes)
 function preview(){
  const s=settings(),n=s.ids.length
  const stations=n>=2?plan(s)[0].stations:[]
  const active=stations.filter(g=>g.court).length
  dialog.querySelector('output').textContent=n<2?'Choose at least two players.':n+' players · '+active+' courts'+(stations.length>active?' · '+(stations.length-active)+' footwork stations':'')
  dialog.querySelector('[data-board=build]').disabled=n<2
 }
 function show(){
  dialog.onchange=null
  const rounds=plan(saved),current=rounds[round]
  const clock=minute=>Math.floor(minute/60)+':'+String(minute%60).padStart(2,'0')
  dialog.innerHTML=header+'<h2>'+saved.ids.length+' players · '+saved.minutes+' min</h2>'+
   '<p>10 min warm-up · Rotate on the whistle · 5 min cool-down</p>'+
   '<div class="roundStrip">'+btn('prev','‹')+'<div aria-live="polite"><small>Round '+(round+1)+' of '+rounds.length+'</small><b>'+clock(current.start)+' – '+clock(current.start+current.minutes)+'</b></div>'+btn('next','›')+'</div>'+
   btn('edit','Adjust attendance or courts')+
   current.stations.map((g,i)=>{
    const drill=d.drills.find(x=>x.id===g.drill)
    return '<section class="courtStation"><small>'+(g.court?'Court '+g.court:'Off court · Zone '+(i-saved.courts+1))+' · '+current.minutes+' min</small>'+
     drillGuide(drill)+'<div>'+g.players.map(m=>'<b>'+esc(m.display)+'</b>').join('')+'</div></section>'
   }).join('')
  for(const [name,disabled,label] of [['prev',round===0,'Previous round'],['next',round===rounds.length-1,'Next round']]){
   const b=dialog.querySelector('[data-board='+name+']')
   b.disabled=disabled
   b.setAttribute('aria-label',label)
  }
  dialog.scrollTop=0
 }
 dialog.onclick=e=>{
  const action=e.target.closest('button')?.dataset.board
  if(action==='close')dialog.close()
  if(action==='edit')edit()
  if(action==='all'||action==='short'){
   dialog.querySelectorAll('input').forEach((el,i)=>{el.checked=action==='all'||![1,6,10,14,20].includes(i)})
   preview()
  }
  if(action==='build'){saved=settings();round=0;refresh();show()}
  if(action==='prev'||action==='next'){round+=action==='prev'?-1:1;show()}
 }
 dialog.onclose=()=>dialog.remove()
 if(saved)show()
 else edit()
 dialog.showModal()
}
export function coachPriorities(d){
 if(!d.supervised||d.me.role!=='coach')return
 const events=d.events.filter(e=>!e.cancelled&&!e.closed)
 const live=events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay)
 const pending=events.find(e=>!e.started&&d.roster.some(m=>!e.answers.some(a=>a.actor===m.id)))
 const replies=pending?d.roster.filter(m=>!pending.answers.some(a=>a.actor===m.id)).length:0
 const roll=live?d.roster.filter(m=>!live.attendance.some(a=>a.student===m.id)).length:0
 const family=d.notices.flatMap(n=>n.tracking??[]).filter(g=>g.role==='guardian').reduce((n,g)=>n+g.waiting.length,0)
 const section=document.createElement('section')
 const away=events.find(e=>e.kind==='Dual'&&!e.started)
 section.className='coachPriorities'
 section.innerHTML='<small>Varsity · Today</small><h2>'+esc(live?.title??'Team check-in')+'</h2>'+
  '<div class="quickCounts">'+(live?btn('roll',roll+' to mark'):'')+(pending?btn('rsvps',new Date(pending.starts+'Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})+' · '+replies+' RSVPs due'):'')+btn('family',family+' family replies due')+'</div>'+
  (live?btn('match','Match Day · '+(live.dual?live.dual.won+'–'+live.dual.lost:'Build lineup')):'')+btn('builder','')
  const refresh=()=>{
   section.querySelector('[data-board=builder]').textContent=saved?'Resume practice · '+saved.ids.length+' players':'Plan combined practice · 24 players'
   if(away)section.querySelector('[data-board=lineup]').textContent=vacancies(away)?'Lineup · '+vacancies(away)+' open':'Lineup · 6/6'
  }
 section.insertAdjacentHTML('beforeend','<div class="planSettings">'+(away?btn('lineup','Lineup'):'')+btn('recap','Season recap')+'</div>')
 refresh()
 section.onclick=e=>{
  const key=e.target.closest('button')?.dataset.board
  if(key==='builder')practiceBuilder(d,refresh)
  if(key==='lineup'&&away)lineupPreview(d,away,refresh)
  if(key==='recap')teamRecap(d)
  if(key==='family')document.querySelector('.schoolDock [value=Updates]').click()
  if(key==='match')document.querySelector('.command')?.scrollIntoView({block:'start'})
  if(key==='roll'||key==='rsvps'){
   const event=document.getElementById('event-'+(key==='roll'?live:pending).id)
   const target=event.querySelector(key==='roll'?'.attendance':'.eventComms')||event
   if(target.tagName==='DETAILS')target.open=true
   target.scrollIntoView({block:'start'})
  }
 }
 document.querySelector('.schoolToday').before(section)
}
