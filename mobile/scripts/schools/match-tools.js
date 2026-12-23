import {banner,esc,schoolTime,locationLabel,signPaper} from './ui.js'
import {action,coachOnly,numbers,panel,select,squadLabels} from './program-shell.js'
import {playingTime,replacements} from './match-operations.mjs'
import {opportunities} from './court-time.mjs'
import {travelRoster,lineupTravel} from './team-travel.mjs'
import {tripPages} from './trip-sheet.js'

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
 const stats=opportunities(rows)
 const labels=rows.some(p=>p.side===3)?[...squadLabels,'Practice only']:squadLabels
 const minutes=stats.reduce((total,p)=>total+p.minutes,0)
 host.innerHTML='<div class="campHero"><small>Playing time · Season</small><h2>'+stats.filter(p=>p.minutes>0).length+' of '+stats.length+' with court time</h2><p>'+Math.round(minutes)+' player-minutes · '+stats.reduce((n,p)=>n+p.played,0)+' match appearances</p></div>'+
  '<p>Practice time uses finished timers and court assignments in this demo. Warm-ups and off-court stations are excluded.</p>'+
  '<div class="campGrid">'+select('squad','Current roster',['All squads',...labels],0)+select('sortTime','Fewest first',{matches:'Matches',minutes:'Court minutes'},'matches')+'</div>'+
  '<input type="search" placeholder="Find a player" aria-label="Find playing time"><div class="appearanceList"></div>'+
  (openLineup?action('lineup','Plan next lineup'):'')
 function draw(){
  const side=+host.querySelector('select').value
  const term=host.querySelector('input').value.trim().toLowerCase()
  const visible=stats.filter(p=>(!side||p.side===side-1)&&p.display.toLowerCase().includes(term))
  if(host.querySelector('[name=sortTime]').value==='minutes')visible.sort((a,b)=>a.minutes-b.minutes)
  const due=visible.filter(p=>p.side!==3&&!p.played&&!p.scheduled)
  host.querySelector('.appearanceList').innerHTML=!visible.length?'<p>No players match.</p>':'<div class="subImpact"><small>Next opportunities</small><h3>'+due.length+' without a match</h3><p>Each completed singles or doubles line counts once.</p></div>'+
   visible.map(p=>'<div class="repRow"><div><b>'+esc(p.display)+'</b><span>'+labels[p.side]+' · '+p.singles+' singles · '+p.doubles+' doubles</span><span>Varsity '+p.varsity+' · JV '+p.jv+(p.scheduled?' · '+p.scheduled+' pending':'')+'</span><span class="courtMins">'+p.minutes+' min on court · '+p.count+(p.count===1?' practice':' practices')+'</span></div><strong>'+p.played+'</strong></div>').join('')
 }
 host.onchange=draw
 host.oninput=draw
 if(openLineup)host.querySelector('button').onclick=()=>{host.closest('dialog').close();openLineup()}
 draw()
}

export function lineupSheets(d,event,lines,state,{preview,side,saved=false}){
 if(!coachOnly(d)||!lines.length||event.cancelled)return
 const host=panel('Lineup sheets')
 const standalone=window.parent===window
 const squads=Object.fromEntries(squadLabels.slice(0,2).map((s,i)=>[i,s]).filter(([i])=>lines.some(l=>l.side===i)))
 const sides=Object.keys(squads).map(Number)
 const choices=sides.length>1?{...squads,both:'Varsity + JV'}:squads
 const venue=state.venue??event.venue
 const hasTrip=venue===event.venue&&travelRoster(d,event).length>0
 const label=saved?'Saved draft':preview?'Rehearsal':'Demo'
 const note=saved&&!state.spots.size?'Court numbers pending. Confirm courts in Match prep.':''
 host.innerHTML='<div class="packetTools">'+
  select('sheetSide','Lineups',choices,saved&&sides.length===2?'both':side??sides[0])+
  (hasTrip?'<label class="packetChoice"><input type="checkbox" data-include-trip><span>Include trip sheet<small></small></span></label>':'')+
  '<output class="packetSummary" aria-live="polite"></output>'+
  '<div class="packetGap" hidden></div>'+
  (standalone?action('print','Print / Save PDF'):'<p>Preview only. Print or save from the standalone demo.</p>')+'</div><div class="sheetStack"></div>'
 const stack=host.querySelector('.sheetStack')
 const selector=host.querySelector('select')
 const checkbox=host.querySelector('[data-include-trip]')
 const print=host.querySelector('[data-program=print]')
 function courtSheets(squad){
  const list=lines.filter(l=>l.side===squad)
  const perPage=6
  const pages=Math.ceil(list.length/perPage)
  return Array.from({length:pages},(_,page)=>'<section class="lineSheet" data-sheet-squad="'+squad+'"><div></div><h3>'+esc(event.title)+'</h3><p>'+esc(schoolTime(event.starts))+' · '+esc(locationLabel({...event,venue}))+'</p>'+
   '<table><thead><tr><th>Line / Court</th><th>Player / Opponent</th><th>Score</th></tr></thead><tbody>'+
   list.slice(perPage*page,perPage*(page+1)).map(l=>{
    const spot=state.spots.get(l.key)
    const court=spot?.court??state.locks.get(l.key)
    return '<tr><th>'+l.format[0]+l.number+'<br>'+(court?'Ct '+court:'—')+(spot?.wave?' · W'+(spot.wave+1):'')+'</th><td>'+l.names+'<div></div></td><td>'+(l.history.length||l.result!=='Pending'?esc(l.games):'')+(l.result==='Pending'?'':' '+l.result)+'</td></tr>'
   }).join('')+'</tbody></table><p class="sheetKey">S · Singles &nbsp; D · Doubles &nbsp; W · Wave</p>'+
   '<footer>Coach _______________ &nbsp; Final ___ – ___<br>'+label+' · '+(page+1)+' / '+pages+'</footer></section>').join('')
 }
 function draw(receipt=''){
  const selected=selector.value==='both'?sides:[+selector.value]
  const list=lines.filter(l=>selected.includes(l.side))
  const travel=hasTrip?travelRoster(d,event):[]
  if(checkbox)host.querySelector('.packetChoice small').textContent='Coach only · '+travel.length+' on roster'
  const invited=new Set(travel.map(r=>r.child))
  const missing=new Map()
  if(checkbox?.checked)for(const line of list)line.players.forEach((id,i)=>{
   if(!invited.has(id))missing.set(id,line.labels[i])
  })
  const outside=missing.size
  const coverage=outside?outside+(outside===1?' player is':' players are')+' outside the travel roster. Confirm their plans.':''
  const trip=checkbox?.checked?tripPages(d,event,coverage):''
  if(checkbox?.checked&&!trip){host.closest('dialog').close();return false}
  stack.innerHTML=selected.map(courtSheets).join('')+trip
  for(const page of stack.querySelectorAll('.lineSheet')){
   signPaper(page)
   banner(page.firstChild,d,d.profile)
   page.querySelector('small').textContent=squads[page.dataset.sheetSquad]+' · Lineup'
   page.querySelector('.school p').textContent=[d.profile.mascot,d.season].filter(Boolean).join(' · ')
  }
  stack.querySelectorAll('.tripPaper').forEach(signPaper)
  const count=stack.childElementCount
  const hints=[receipt,note]
  if(saved&&sides.length===1)hints.push(squadLabels[1-sides[0]]+' has open spots. Only complete lineups are shown.')
  if(trip)hints.push('Keep the trip sheet with staff.')
  const gap=host.querySelector('.packetGap')
  gap.hidden=!trip||!outside
  gap.replaceChildren()
  if(!gap.hidden){
   const add=saved&&lineupTravel(d,event,list)
   const options=[...missing].sort((a,b)=>a[1].localeCompare(b[1]))
   gap.innerHTML='<details class="packetReview"><summary>'+outside+(outside===1?' player is':' players are')+' outside the travel roster</summary>'+
    (add?'<p>Add players to both headcounts. Confirm plans through school channels. No invitations or approvals are sent.</p>'+
     '<button type="button" data-trip-all>Select all</button>':'<p>Open Match prep → Match Day sheets to update the roster.</p>')+
    '<ul>'+options.map(([,name],i)=>'<li>'+(add?'<label><input type="checkbox" data-trip-pick="'+i+'">'+name+'</label>':name)+'</li>').join('')+
    '</ul>'+(add?'<button type="button" data-trip-add disabled>Add to roster</button>':'')+'</details>'
   if(add){
    const boxes=[...gap.querySelectorAll('[data-trip-pick]')]
    const all=gap.querySelector('[data-trip-all]'),save=gap.querySelector('[data-trip-add]')
    const selection=()=>boxes.filter(b=>b.checked).map(b=>options[+b.dataset.tripPick][0])
    function update(){
     const count=selection().length
     all.textContent=count===boxes.length?'Clear selection':'Select all'
     save.disabled=!count
     save.textContent=count?'Add '+count+' to roster':'Add to roster'
    }
    all.onclick=()=>{
     const value=selection().length!==boxes.length
     for(const b of boxes)b.checked=value
     update()
    }
    for(const box of boxes)box.onchange=update
    save.onclick=()=>{
     const ids=selection()
     draw(add(ids)?ids.length+' added. Check departure in Travel roster.':'Trip changed. Review the roster again.')
     checkbox.focus()
    }
   }
  }
  host.querySelector('.packetSummary').innerHTML='<b>'+(trip?'Coach packet':'Lineups only')+' · '+count+(count===1?' page':' pages')+'</b>'+
   hints.filter(Boolean).map(h=>'<span>'+esc(h)+'</span>').join('')
  if(print)print.textContent=trip?'Print coach packet':'Print / Save PDF'
  return true
 }
 host.onchange=e=>{
  if(e.target!==selector&&e.target!==checkbox)return
  if(e.target===selector&&checkbox)checkbox.checked=false
  draw()
 }
 if(print)print.onclick=()=>{
  if(!draw())return
  host.closest('dialog').classList.add('printSheets')
  window.print()
 }
 draw()
}
