import {banner,esc,schoolTime,locationLabel} from './ui.js'
import {action,coachOnly,numbers,panel,select,squadLabels} from './program-shell.js'
import {playingTime,replacements} from './match-operations.mjs'

export function courtStatus(spot){
 if(!spot)return 'Final'
 return 'Court '+spot.court+' · '+(spot.active?'Playing':spot.wave===0?'Ready':spot.after?.length?'After Ct '+spot.after.join(' & '):spot.wave===1?'Warm up':'Wave '+(spot.wave+1))
}
const lineLabel=l=>squadLabels[l.side]+' · '+l.format+' '+l.number
export function schedulePanel(state,lines,redraw,jump){
 const host=panel('Court schedule')
 const open=lines.filter(l=>l.result==='Pending')
 const min=Math.max(1,...open.map(l=>state.locks.get(l.key)??0))
 function draw(){
  const list=open.map(line=>({...line,...state.spots.get(line.key)})).sort((a,b)=>a.wave-b.wave||a.court-b.court)
  const wave=n=>list.filter(l=>l.wave===n)
  const first=wave(0)
  const free=state.count-first.length
  host.innerHTML='<h2>Court schedule</h2><div class="planSettings">'+select('courts','Courts',numbers(12,min),state.count)+
   select('priority','Play first',{Singles:'Singles',Doubles:'Doubles'},state.first)+'</div>'+
   '<p role="status">'+first.filter(l=>l.active).length+' playing · '+first.filter(l=>!l.active).length+' ready · '+wave(1).filter(l=>!l.after.length).length+' warming up'+(free?' · '+free+' free':'')+(min>1?'<br>Playing courts stay locked.':'')+'</p>'+
   [...new Set(list.map(l=>l.wave))].map(n=>'<section class="courtWave"><small>'+(n===0?'On court & ready':n===1?'Up next':'Wave '+(n+1))+'</small>'+
   wave(n).map(l=>'<button type="button" data-jump="'+l.key+'"><strong>'+l.court+'</strong><span>'+lineLabel(l)+'<b>'+l.names+'</b>'+(l.after?.length?'After court '+l.after.join(' & '):'')+'</span><em>'+(l.active?l.games||'Playing':n===0?'Ready':n===1&&!l.after.length?'Warm up':'Waiting')+'</em></button>').join('')+'</section>').join('')+
   '<p>Tap a line for scoring. Later courts adjust as players finish. Each player can play one court at a time.</p>'
 }
 host.onchange=e=>{
  state.count=+host.querySelector('[name=courts]').value
  state.first=host.querySelector('[name=priority]').value
  state.spots.clear()
  redraw()
  draw()
  host.querySelector('[name='+e.target.name+']').focus({preventScroll:true})
 }
 host.onclick=e=>{
  const key=e.target.closest('[data-jump]')?.dataset.jump
  if(key){host.closest('dialog').close();jump(key)}
 }
 draw()
}

export function substitutionPanel({side,state,lines,groups,event,rows,pairs,available,apply,initial,manual}){
 const host=panel('Substitutions')
 const players=new Map(rows.map(p=>[p.id,p.display]))
 const locked=new Map(state.locks)
 for(const key of state.waiting??[])locked.set(key,null)
 const ids=new Set(lines.filter(l=>l.side===side&&l.result==='Pending'&&!locked.has(l.key)).flatMap(l=>l.players))
 const reply=id=>event.answers.find(a=>a.actor===id)?.answer
 const pool=[...groups[side],...groups[2]].filter(p=>!lines.some(l=>l.players.includes(p.id))&&!state.out.has(p.id))
 const check=pool.filter(p=>!reply(p.id)&&!available?.has(p.id)&&(!manual||manual.includes(p)))
 const attendance=manual?[]:pool.filter(p=>reply(p.id)==='Going'||available?.has(p.id))
 const find=q=>host.querySelector(q)
 host.innerHTML='<h2>Cover a lineup spot</h2>'+select('out','Player out',Object.fromEntries([...ids].map(id=>[id,players.get(id)])),initial??[...ids][0])+
  '<div class="subImpact"></div>'+(check.length?'<details class="subBench"><summary>Confirm bench availability</summary>'+
   check.map(p=>'<label class="check"><input type="checkbox" value="'+esc(p.id)+'" '+(state.bench.has(p.id)?'checked':'')+'>'+esc(p.display)+'</label>').join('')+'</details>':'')+
  (attendance.length?'<details><summary>Check in a reserve</summary>'+attendance.map(p=>'<label class="check"><input type="checkbox" data-present value="'+esc(p.id)+'" '+(state.arrived.has(p.id)?'checked':'')+'>'+esc(p.display)+'</label>').join('')+'</details>':'')+
  '<div class="subChoices"></div>'+action('apply','Confirm substitution')+'<div class="subConflicts"></div>'
 function review(){
  const out=find('select').value
  const going=new Set(pool.filter(p=>reply(p.id)==='Going'||!reply(p.id)&&(available?.has(p.id)||state.bench.has(p.id))).map(p=>p.id))
  const result=replacements({lines,out,side,locks:locked,rows,going,arrived:state.arrived,scratched:state.out,pairs})
  const {affected,choices,conflicts}=result
  find('.subImpact').innerHTML='<small>'+affected.length+' affected · '+squadLabels[side]+'</small>'+
   affected.map(l=>'<p>'+l.format+' '+l.number+(l.players.length>1?' with '+esc(players.get(l.players.find(id=>id!==out))):'')+'</p>').join('')+
   '<p>Started and finished lines stay as played.</p>'
  find('.subChoices').innerHTML=(choices.length?choices.map((p,i)=>'<label class="subPick"><input type="radio" name="replacement" value="'+esc(p.id)+'" '+(i?'':'checked')+'><span>'+
   (!i?'<small>Recommended</small>':'')+'<b>'+esc(p.display)+'</b>'+(p.here?'Checked in':'Available')+' · '+p.played+' played'+(p.wins?' · '+p.wins+' wins with partner':'')+'</span></label>').join(''):
   '<p role="status">No confirmed replacement. Check bench availability or review the roster.</p>')
  find('.subConflicts').innerHTML=conflicts.length?'<details><summary>Excluded · '+conflicts.length+'</summary>'+conflicts.map(p=>'<p>'+esc(p.display)+' · '+p.reason+'</p>').join('')+'</details>':''
  find('[data-program=apply]').disabled=!choices.length
  find('[data-program=apply]').onclick=()=>{
   const id=find('[name=replacement]:checked')?.value
   if(!choices.some(p=>p.id===id))return
   host.closest('dialog').close()
   apply(out,id,affected)
  }
 }
 host.onchange=e=>{
  if(e.target.type==='radio')return
  if(e.target.type==='checkbox'){
   const set=e.target.hasAttribute('data-present')?state.arrived:state.bench
   if(e.target.checked)set.add(e.target.value)
   else set.delete(e.target.value)
  }
  review()
 }
 review()
}

export function seasonRows(d,groups,today=[]){
 const past=d.events.filter(e=>!e.cancelled&&e.dual?.final&&e.pastDay).flatMap(e=>e.dual.lines.map(l=>({...l,side:0})))
 return playingTime(groups,past,today)
}
export function playingPanel(d,rows,openLineup){
 if(!coachOnly(d))return
 const host=panel('Playing time')
 host.innerHTML='<h2>Playing time</h2>'+select('squad','Current roster',['All squads',...squadLabels],0)+'<div class="appearanceList"></div>'+
  (openLineup?action('lineup','Plan next lineup'):'')
 function draw(){
  const side=+host.querySelector('select').value
  const visible=rows.filter(p=>!side||p.side===side-1)
  const due=visible.filter(p=>!p.played&&!p.scheduled)
  host.querySelector('.appearanceList').innerHTML='<div class="subImpact"><small>Next opportunities</small><h3>'+due.length+' without a match</h3><p>Fewest appearances first. Each completed singles or doubles line counts once.</p></div>'+
   visible.map(p=>'<div class="repRow"><div><b>'+esc(p.display)+'</b><span>'+squadLabels[p.side]+' · '+p.singles+' singles · '+p.doubles+' doubles</span><span>Varsity '+p.varsity+' · JV '+p.jv+(p.scheduled?' · '+p.scheduled+' pending':'')+'</span></div><strong>'+p.played+'</strong></div>').join('')
 }
 host.onchange=draw
 if(openLineup)host.querySelector('button').onclick=()=>{host.closest('dialog').close();openLineup()}
 draw()
}

export function lineupSheets(d,event,lines,state,preview,side){
 if(!coachOnly(d))return
 const host=panel('Lineup sheets')
 const standalone=window.parent===window
 const squads=Object.fromEntries(squadLabels.slice(0,2).map((s,i)=>[i,s]).filter(([i])=>lines.some(l=>l.side===i)))
 host.innerHTML=select('sheetSide','Lineup',squads,side)+'<div class="sheetStack"></div>'+
  (standalone?action('print','Print / Save PDF'):'<p>Capture a page with a screenshot. Print or save a PDF in the standalone demo.</p>')
 function draw(){
  const squad=+host.querySelector('select').value
  const list=lines.filter(l=>l.side===squad)
  const perPage=6
  const pages=Math.ceil(list.length/perPage)
  host.querySelector('.sheetStack').innerHTML=Array.from({length:pages},(_,page)=>'<section class="lineSheet"><div></div><h3>'+esc(event.title)+'</h3><p>'+esc(schoolTime(event.starts))+' · '+esc(locationLabel(event))+'</p>'+
   '<table><thead><tr><th>Line / Court</th><th>Player / Opponent</th><th>Score</th></tr></thead><tbody>'+
   list.slice(perPage*page,perPage*(page+1)).map(l=>{
    const spot=state.spots.get(l.key)
    const court=spot?.court??state.locks.get(l.key)
    return '<tr><th>'+l.format[0]+l.number+'<br>'+(court?'Ct '+court:'—')+(spot?.wave?' · W'+(spot.wave+1):'')+'</th><td>'+l.names+'<div></div></td><td>'+(l.history.length||l.result!=='Pending'?esc(l.games):'')+(l.result==='Pending'?'':' '+l.result)+'</td></tr>'
   }).join('')+'</tbody></table><p class="sheetKey">S · Singles &nbsp; D · Doubles &nbsp; W · Wave</p>'+
   '<footer>Coach _______________ &nbsp; Final ___ – ___<br>'+(preview?'Rehearsal':'Demo')+' · '+(page+1)+' / '+pages+'</footer></section>').join('')
  for(const page of host.querySelectorAll('.lineSheet')){
   banner(page.firstChild,d,d.profile)
   page.querySelector('small').textContent=squads[squad]+' · Lineup'
   page.querySelector('.school p').textContent=[d.profile.mascot,d.season].filter(Boolean).join(' · ')
  }
 }
 host.onchange=draw
 if(standalone)host.querySelector('button').onclick=()=>{
  host.closest('dialog').classList.add('printSheets')
  window.print()
 }
 draw()
}
