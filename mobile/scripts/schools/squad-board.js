import {esc,schoolTime} from './ui.js'
import {buildLineup,lineReason,lines,standard,minimumPlayers,capacity,resize,place} from './smart-lineup.mjs'
import {scoring} from './dual-score.mjs'
import {mountMatchDay,currentLines} from './dual-day.js'
import {seasonRows,substitutionPanel,lineupSheets} from './match-tools.js'
import {courtPlan} from './match-operations.mjs'
import {seasonLineup} from './season-plans.mjs'
import {numbers,select,squadsFor} from './program-shell.js'
import {seasonPulse} from './season-dashboard.mjs'
import {seasonView} from './match-season.mjs'
import {openDevelopment} from './player-development.js'
import {lineupContext} from './season-stats.mjs'
import {matchPrep} from './match-prep.mjs'
import {trackTripLineup} from './team-travel.mjs'
import {squadCheck} from './season-readiness.mjs'
import {lineupLab} from './lineup-lab.js'

const drafts=new Map()
export function releaseUnavailable(id,revision,player){
 const draft=drafts.get(id+':'+revision)
 if(!draft)return
 draft.available?.delete(player)
 for(const slots of draft.plans)slots.forEach((member,i)=>{if(member===player)slots[i]=''})
}
export function resetAvailability(change){
 const key=change.id+':'+change.rev
 const old=drafts.get(key)
 if(!old)return
 drafts.delete(key)
 if(!change.cancelled)drafts.set(change.id+':'+(change.rev+1),{rules:old.rules,plans:old.plans.map(p=>p.map(()=>'')),available:new Set()})
}
export function lineupSettings(e){
 return drafts.get(e.id+':'+e.rev)?.rules??[standard,standard]
}
function lineupAvailability(event,jv,groups,available,out){
 const reply=m=>event.answers.find(a=>a.actor===m.id&&a.role==='athlete')?.answer
 const manual=groups.map(group=>group.filter(m=>!reply(m)&&(event.rescheduled||jv.includes(m))))
 const confirmed=side=>groups[side].filter(m=>!out.has(m.id)&&(reply(m)==='Going'||manual[side].includes(m)&&available.has(m.id)))
 return {reply,manual,confirmed}
}
export function lineupReadiness(event,jv,groups){
 const draft=drafts.get(event.id+':'+event.rev)
 const {confirmed}=lineupAvailability(event,jv,groups,draft?.available??new Set(),draft?.out??new Set())
 return lineupSettings(event).map((rule,i)=>squadCheck(groups[i],confirmed(i),rule,draft?.plans[i]))
}
// Use the saved draft without starting a rehearsal or borrowing its scores.
export function savedSheets(d,event,jv){
 if(!d.supervised||d.me.role!=='coach'||!d.events.includes(event)||event.cancelled||event.closed||event.started||event.pastDay||event.dual?.final)return
 const draft=drafts.get(event.id+':'+event.rev)
 if(!draft)return
 const {confirmed}=lineupAvailability(event,jv,squadsFor(d,jv),draft.available??new Set(),draft.out??new Set())
 const list=draft.plans.flatMap((plan,side)=>{
  const names=new Map(confirmed(side).map(m=>[m.id,esc(m.display)]))
  if(!plan.length||!plan.every(id=>names.has(id)))return []
  return lines(plan,draft.rules[side]).map((l,i)=>{
   const labels=l.players.map(id=>names.get(id))
   return {...l,key:side+'-'+i,side,history:[],labels,names:labels.join(' / ')}
  })
 })
 if(!list.length)return
 const locks=new Map(),count=matchPrep.courts(d,event)
 const spots=count?courtPlan(list,count,locks):new Map()
 return ()=>lineupSheets(d,event,list,{spots,locks},{saved:true})
}
export function planSeasonMatch(e,groups,rules,coach){
 const key=e.id+':'+e.rev
 const {draft,changes}=seasonLineup(drafts.get(key),groups,rules)
 if(coach){
  drafts.set(key,{...draft,out:new Set(drafts.get(key)?.out)})
  trackTripLineup(coach,e,draft.plans)
 }
 return changes
}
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
export function lineupPreview(d,event,refresh,jv=[],initialSide=0,simulate=false){
 if(!d.supervised||d.me.role!=='coach'||event.cancelled||event.dual?.final)return
 const host=panel('Lineup draft')
 host.previousElementSibling.querySelector('small').textContent='Match Day · Lineup'
 host.classList.add('smartLineup')
 const key=event.id+':'+event.rev
 const saved=drafts.get(key)
 const rules=saved?.rules.slice()??[standard,standard]
 const plans=saved?.plans.map(p=>p.slice())??rules.map(r=>Array(capacity(r)).fill(''))
 const beforeCover=[]
 const available=new Set(saved?.available??[])
 const out=new Set(saved?.out??[])
 const groups=squadsFor(d,jv)
 const {manual,reply,confirmed:players}=lineupAvailability(event,jv,groups,available,out)
 const views=[{...d,roster:groups[0]},seasonView({...d,roster:groups[1]},1)]
 let squad=initialSide,confirmed,slots,match,view,undo,r,selected=null,origin=-1,drag
 const opportunity=[false,false]
 function update(){
  r=rules[squad]
  view=views[squad]
  confirmed=players(squad)
  match={...event,answers:confirmed.map(m=>({actor:m.id,answer:'Going'}))}
  slots=plans[squad]
  slots.forEach((id,i)=>{if(!confirmed.some(m=>m.id===id))slots[i]=''})
 }
 const name=id=>confirmed.find(m=>m.id===id)?.display||'Open'
 const move=(id,i,from)=>{
  if(!confirmed.some(m=>m.id===id))return
  const next=place(slots,r,id,from,i)
  if(next!==slots){undo=slots.slice();plans[squad]=next}
  selected=null
  draw()
 }
 const player=(id,i)=>'<button type="button" draggable="'+!!id+'" data-member="'+esc(id)+'" data-slot="'+i+'" aria-pressed="'+!!(id&&selected===id&&origin===i)+'">'+esc(name(id))+'</button>'
 const format=()=>'<details class="matchFormat"><summary><b>Match format</b><span>'+r.singles+' singles · '+r.doubles+' doubles · '+scoring[r.scoring]+'</span></summary>'+
  '<button type="button" data-nine>6 singles + 3 doubles</button>'+
  '<div class="planSettings">'+select('singles','Singles',numbers(8),r.singles)+select('doubles','Doubles',numbers(8),r.doubles)+'</div>'+
  select('scoring','Scoring',scoring,r.scoring)+
  '<label class="check"><input type="checkbox" name="both" '+(r.both?'checked':'')+'>Allow singles and doubles for the same player</label>'+
  '<p role="status">'+minimumPlayers(r)+' players minimum · One point per court. Matching picks carry over.</p>'+
  '<button type="button" data-format-apply>Apply format</button></details>'
 function draw(){
  update()
  const bench=confirmed.filter(m=>!slots.includes(m.id))
  const others=view.roster.filter(m=>!confirmed.includes(m)&&!manual[squad].includes(m))
  const count=slots.filter(Boolean).length
  const short=minimumPlayers(r)-confirmed.length
  const options=manual[squad]
  const checked=options.filter(m=>available.has(m.id)).length
  const canFill=count<slots.length&&buildLineup(view,match,slots,false,r).filter(Boolean).length>count
  host.innerHTML='<h2>'+esc(event.title)+'</h2><p>'+esc(schoolTime(event.starts))+'</p>'+
   '<button type="button" class="compareLaunch" data-compare>Compare lineups ›</button>'+
   '<div class="planSettings">'+['Varsity','JV'].map((label,i)=>'<button type="button" data-side="'+i+'" aria-pressed="'+(i===squad)+'">'+label+' · '+plans[i].filter(Boolean).length+'/'+plans[i].length+'</button>').join('')+'</div>'+format()+
   (options.length?'<details class="jvCheck" '+(!checked?'open':'')+'><summary>'+(squad?'JV':'Varsity')+' availability · '+checked+' selected</summary><p>Set availability for this draft only. Recorded replies stay in effect.</p>'+
    options.map(m=>'<label class="check"><input type="checkbox" value="'+esc(m.id)+'" '+(available.has(m.id)?'checked':'')+'>'+esc(m.display)+'</label>').join('')+'</details>':'')+
   (others.length?'<details><summary>'+confirmed.length+' going · '+others.length+' unconfirmed or out</summary>'+
    others.map(m=>'<p>'+esc(m.display)+' · '+(reply(m)==="Unavailable"?'Out':'Awaiting RSVP')+'</p>').join('')+'</details>':'')+
   (short>0?'<p class="shortage">'+short+' more needed to fill this lineup</p>':'')+
   view.roster.filter(m=>out.has(m.id)).map(m=>'<button type="button" data-return="'+esc(m.id)+'">'+esc(m.display)+' out · Restore availability</button>').join('')+
   (count===slots.length?'<button type="button" data-cover>Find a substitute</button>':'')+
   (count<slots.length?'<label class="check repsOption"><input type="checkbox" data-opportunity '+(opportunity[squad]?'checked':'')+'>Prioritize fewer appearances</label>'+
   '<div class="planSettings"><button type="button" data-fill '+(!canFill?'disabled':'')+'>Singles first</button><button type="button" data-pairs '+(!canFill?'disabled':'')+'>Doubles first</button></div>'+
   '<details class="pickEvidence"><summary>How picks work</summary><p>Only confirmed players can fill open spots. Singles follow the ladder when available. Other picks weigh season results, recent form and practice attendance. Doubles also factor in partner records and complementary skills.</p><p>Choose fewer appearances to give playing time priority over rank and results.</p></details>':'')+
   '<p role="status">'+(selected?esc(name(selected))+' selected. Tap a position.':r.both?'Tap a player, then a spot in the other format to play both.':count===slots.length?'Tap two players to swap positions.':squad?'Unranked players with no results fill in roster order.':'Fill open spots by ladder rank or prioritize doubles pairings.')+'</p>'+
   '<div class="lineTools"><button type="button" data-clear '+(!count?'disabled':'')+'>Clear</button><button type="button" data-undo '+(!undo?'disabled':'')+'>Undo</button>'+
   (selected&&origin>=0?'<button type="button" data-bench>Move to bench</button>':'')+'</div>'+
   (bench.length?'<div class="planSettings">'+bench.map(m=>player(m.id,-1)).join('')+'</div>':'')+
   lines(slots,r).map(row=>{
    const reason=lineReason(view,match,row)
    const detail=lineupContext(view,match,row.players)
    return '<section class="courtStation"><small>'+row.format+' '+row.number+'</small><div>'+row.players.map((id,j)=>player(id,row.offset+j)).join('')+'</div>'+(reason?'<p>'+esc(reason)+'</p>':'')+
     (detail.length?'<details class="pickEvidence"><summary>Compare form &amp; attendance</summary>'+
      detail.map(m=>'<p><b>'+esc(name(m.id))+'</b><br>'+esc(m.detail)+'</p>').join('')+'</details>':'')+'</section>'
   }).join('')+'<div class="draftActions"><button type="button" data-save>Save both drafts</button>'+
   (plans.some(p=>p.every(Boolean))?'<button type="button" data-rehearse>Save &amp; open Match Day</button>':'')+'</div><p>Complete a squad to rehearse its match. Nothing is published.</p>'
 }
 function compare(){
  const resume=()=>{draw();host.closest('dialog').scrollTop=0;host.querySelector('[data-compare]').focus({preventScroll:true})}
  lineupLab(host,view,match,r,slots,next=>{
   undo=slots.slice()
   plans[squad]=next
   selected=null
   resume()
  },resume)
 }
 function formatChoice(){
  const value=field=>host.querySelector('[name='+field+']').value
  return {singles:+value('singles'),doubles:+value('doubles'),scoring:value('scoring'),both:host.querySelector('[name=both]').checked}
 }
 host.onchange=e=>{
  const box=e.target
  if(box.hasAttribute('data-opportunity')){
   opportunity[squad]=box.checked
   host.querySelector('[role=status]:not(.matchFormat [role=status])').textContent=box.checked?'Fill open spots with the fewest appearances first. Keep all current picks.':'Use ladder order for singles and partnership results for doubles.'
   return
  }
  if(box.closest('.matchFormat')){
   const next=formatChoice()
   host.querySelector('.matchFormat span').textContent=next.singles+' singles · '+next.doubles+' doubles · '+scoring[next.scoring]
   host.querySelector('.matchFormat p').textContent=capacity(next)?minimumPlayers(next)+' players minimum · One point per court. Matching picks carry over.':'Choose at least one singles or doubles court.'
   host.querySelector('[data-format-apply]').disabled=!capacity(next)
   return
  }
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
  if(b.hasAttribute('data-compare'))return compare()
  if(b.hasAttribute('data-nine')){
   for(const [name,value] of [['singles','6'],['doubles','3']])host.querySelector('[name='+name+']').value=value
   const both=host.querySelector('[name=both]')
   both.checked=true
   both.dispatchEvent(new Event('change',{bubbles:true}))
   return
  }
  if(b.dataset.return)out.delete(b.dataset.return)
  if(b.hasAttribute('data-cover')){
   const live=d.events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay&&!e.cancelled)
   const state={locks:new Map(),arrived:new Set(),out,bench:new Set()}
   const board=lines(slots,r).map((l,i)=>({...l,key:squad+'-'+i,side:squad}))
   // Alternates must move onto this squad to take a saved draft spot.
   const pool=[groups[0],groups[1],[]]
   return substitutionPanel({side:squad,state,lines:board,groups:pool,event,rows:seasonRows(d,pool,currentLines(live)),pairs:view.matchDay.pairs,
    available,manual:manual[squad],initial:selected&&slots.includes(selected)?selected:null,apply:(absent,id)=>{
     beforeCover[squad]??=slots.slice()
     if(!reply({id}))available.add(id)
     out.add(absent)
     plans[squad]=slots.map(old=>old===absent?id:old)
     selected=undo=null
     draw()
    }})
  }
  if(b.hasAttribute('data-format-apply')){
   const next=formatChoice()
   if(!capacity(next))return
   plans[squad]=resize(slots,r,next)
   rules[squad]=next
   selected=undo=null
  }
  if(b.hasAttribute('data-save')||b.hasAttribute('data-rehearse')){
   drafts.set(key,{plans,rules,available,out})
   trackTripLineup(d,event,plans,beforeCover)
   refresh()
   host.closest('dialog').close()
   if(b.hasAttribute('data-rehearse')){
    const boards=plans.map((p,i)=>p.every(Boolean)?lines(p,rules[i]):[])
    mountMatchDay(d,event,jv,null,null,null,{boards,rules,available,out,courts:matchPrep.courts(d,event),side:boards[squad].length?squad:1-squad})
   }
   return
  }
  if(b.hasAttribute('data-side')){squad=+b.dataset.side;selected=undo=null}
  if(b.hasAttribute('data-clear')){undo=slots.slice();slots.fill('');selected=null}
  if(b.hasAttribute('data-undo')&&undo){plans[squad]=undo;undo=selected=null}
  if(b.hasAttribute('data-bench')){undo=slots.slice();slots[origin]='';selected=null}
  if(b.hasAttribute('data-fill')||b.hasAttribute('data-pairs')){
   undo=slots.slice()
   plans[squad]=buildLineup(view,match,slots,b.hasAttribute('data-pairs'),r,opportunity[squad])
   selected=null
  }
  if(b.hasAttribute('data-slot')){
   if(selected&&+b.dataset.slot>=0)return move(selected,+b.dataset.slot,origin)
   origin=+b.dataset.slot
   selected=selected===b.dataset.member?null:b.dataset.member||null
  }
  draw()
 }
 host.ondragstart=e=>{
  drag=e.target.dataset
  if(drag.member)e.dataTransfer.setData('text/plain',drag.member)
 }
 host.ondragend=()=>{drag=null}
 host.ondragover=e=>{if(e.target.closest('[data-slot]'))e.preventDefault()}
 host.ondrop=e=>{
  e.preventDefault()
  if(drag)move(drag.member,Number(e.target.closest('[data-slot]')?.dataset.slot),+drag.slot)
 }
 draw()
 if(simulate)compare()
}
export function lineupCount(e,side=0){
 const plan=drafts.get(e.id+':'+e.rev)?.plans[side]
 return plan?.length??capacity(standard)
}
export function vacancies(e,side=0){
 return lineupCount(e,side)-(drafts.get(e.id+':'+e.rev)?.plans[side].filter(Boolean).length??0)
}
export function releasePicks(people,apply){
 const ids=new Set(people.map(m=>m.id))
 let count=0
 for(const draft of drafts.values()){
  for(const slots of draft.plans)slots.forEach((id,i)=>{
   if(!ids.has(id))return
   count++
   if(apply)slots[i]=''
  })
 }
 return count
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
  if(id)return openDevelopment(d,id,jv.some(m=>m.id===id)?jv:d.roster)
  const b=e.target.closest('[data-card]')
  if(!b)return
  host.closest('dialog').close()
  const picker=document.querySelector('[name=profilePlayer]')
  picker.value=b.dataset.card
  picker.dispatchEvent(new Event('change',{bubbles:true}))
  document.querySelector('.playerBadge').scrollIntoView({block:'start'})
 }
}
