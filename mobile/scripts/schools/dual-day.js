import {esc} from './ui.js'
import {courtScore,dualTotal,scoring,tiebreakAt} from './dual-score.mjs'
import {syncFinal,seasonView} from './match-season.mjs'
import {coachRecap} from './match-recap.mjs'
import {recapMarkup} from './match-recap.js'
import {openTripSheet} from './trip-sheet.js'
import {courtPlan,canReopen,matchShortcut} from './match-operations.mjs'
import {applyPrepCourts} from './match-prep.mjs'
import {squadsFor} from './program-shell.js'
import {scoreboard,weatherPanel} from './scoreboard.js'
import {finalScorePanel} from './final-score.js'
import {followUpLabel,followUpPanel} from './match-follow-up.js'
import {resumeWaiting} from './match-weather.mjs'
import {courtStatus,schedulePanel,seasonRows,substitutionPanel,lineupSheets,playingPanel} from './match-tools.js'

// Demo-only state shared across role switches. Check-ins do not change official attendance.
const days=new Map()
function day(event){
 const key=event.id+':'+event.rev
 if(!days.has(key))days.set(key,{arrived:new Set(),games:new Map(),locks:new Map(),spots:new Map(),bench:new Set(),out:new Set(),count:6,first:'Singles'})
 return days.get(key)
}
export function currentLines(event){
 return event?day(event).lines??[]:[]
}
export function currentMatchShortcut(event){
 const lines=currentLines(event)
 if(!lines.length)return null
 return matchShortcut(day(event),[0,1].map(side=>dualTotal(lines.filter(l=>l.side===side))))
}
export function ownCourts(d){
 if(d.me.role!=='athlete')return []
 const event=d.events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay&&!e.closed&&!e.cancelled)
 if(!event)return []
 const state=day(event)
 return state.lines?.filter(l=>l.players.includes(d.me.id)).map(l=>l.title+' · '+(l.result==='Pending'?state.paused?'Paused':courtStatus(state.spots.get(l.key)):l.result+(l.games?' · '+l.games:'')))??[]
}
export function athleteArrival(d){
 if(d.me.role!=='athlete')return
 // The athlete projection contains only the signed-in player's lines, without roster IDs.
 const event=d.events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay&&!e.closed&&!e.cancelled&&e.dual?.lines?.length)
 if(!event)return
 const {arrived}=day(event)
 const btn=document.createElement('button')
 btn.className='myArrival'
 function draw(){
  const here=arrived.has(d.me.id)
  btn.setAttribute('aria-pressed',String(here))
  btn.textContent=event.title+' · '+(here?'Checked in ✓':'I’m here')
 }
 btn.onclick=()=>{if(arrived.has(d.me.id))arrived.delete(d.me.id);else arrived.add(d.me.id);draw()}
 draw()
 document.querySelector('.schoolToday')?.before(btn)
}

export function mountMatchDay(d,event,jv,launch,refresh,blocked,preview=null,weather=null,onFinalChange=null,openReturn=null){
 if(!d.supervised||d.me.role!=='coach'||(!preview&&!event.dual)||event.dual?.final||event.cancelled)return
 const state=day(preview?{...event,id:JSON.stringify([event.id,preview.boards,preview.rules,[...preview.available],[...preview.out]])}:event)
 if(preview)applyPrepCourts(state,preview.courts)
 if(preview)for(const id of preview.out)state.out.add(id)
 const {arrived,games,locks}=state
 const results=state.results??=new Map()
 const mode=side=>preview?.rules[side].scoring??'best'
 const name=id=>esc([...d.roster,...jv].find(m=>m.id===id)?.display??'Player')
 const squads=['Varsity','JV']
 // The fictional Lakewood fixture has no JV courts in the season data.
 const boards=state.boards??=structuredClone(preview?.boards??[event.dual.lines,[
  {format:'Singles',number:1,players:[jv[0].id],result:'Pending'},
  {format:'Singles',number:2,players:[jv[1].id],result:'Pending'},
  {format:'Doubles',number:1,players:[jv[2].id,jv[3].id],result:'Pending'}
 ]])
 const cards=side=>boards[side].map((line,i)=>{
  const key=side+'-'+i
  const history=games.get(key)??[]
  const editable=line.result==='Pending'
  const original=editable?courtScore(history,mode(side)):null
  const score=results.get(key)?.score??original
  const labels=line.players.map(name)
  return {key,side,index:i,history,editable,score,original,players:line.players,number:line.number,format:line.format,title:line.format+' '+line.number,
   labels,names:labels.join(' / '),result:score?.result??line.result,
   games:score?.sets.map(set=>set.join('–')).join('  ')??'',tiebreak:score?.sets.at(-1).every(n=>n===tiebreakAt(mode(side)))}
 })
 const command=document.querySelector('.command')
 const home=launch?.closest('.matchPulse')
 function drawHome(totals){
  if(!home){
   launch.textContent=(state.paused?'Rain delay':'Match Day')+' · Varsity '+totals[0].score+' · JV '+totals[1].score
   return
  }
  const next=matchShortcut(state,totals)
  launch.setAttribute('aria-label','Match Day · '+event.title+' · Varsity '+totals[0].score+' · JV '+totals[1].score)
  home.dataset.state=next.action
  for(const [i,t] of totals.entries()){
   const card=home.querySelector('[data-match-side="'+i+'"]')
   const status=t.final?'Final · '+t.label:state.paused?'Paused':t.label.replace(' in play',' remaining')
   card.innerHTML='<span>'+squads[i]+'</span><strong>'+t.score+'</strong><span>'+status+'</span>'
   card.onclick=()=>open(i)
  }
  const shortcut=home.querySelector('[data-match-next]')
  const {line,spot}=next
  const title=line?(next.deciding?'Deciding court':spot.active?'In play':'Ready')+' · Court '+spot.court:
   next.action==='weather'?'Rain delay':next.action==='recap'?'Both squads final':'Match Day'
  const text=line?squads[line.side]+' · '+line.title+' · '+line.names:
   next.action==='weather'?'Review restart options':next.action==='recap'?'View match recap':'All court scores'
  shortcut.innerHTML='<span><small>'+title+'</small><b>'+text+'</b></span>'+(line&&spot.active?'<strong>'+esc(line.games)+'</strong>':'')
  shortcut.onclick=()=>open(line?.side??0,next)
 }
 function update(readyKey){
  state.lines=boards.flatMap((_,i)=>cards(i))
  state.spots=courtPlan(state.lines,state.count,locks,state.first,state.spots,state.waiting)
  // Reserve its original court for this scheduling pass, then return it to Ready.
  if(readyKey&&state.spots.has(readyKey)){
   locks.delete(readyKey)
   state.spots.get(readyKey).active=false
  }
  resumeWaiting(state)
  if(preview)return
  const totals=boards.map((_,i)=>dualTotal(cards(i)))
  drawHome(totals)
  if(command){
   command.innerHTML='<small>Match Day · Demo</small><h2>'+esc(event.title)+'</h2>'+
    totals.map((t,i)=>'<p>'+squads[i]+' · '+t.score+' · '+t.label+'</p>').join('')+
    '<button type="button">Open Match Day</button>'
   command.querySelector('button').onclick=()=>open()
  }
 }
 function open(initialSide=0,shortcut=null){
  const dialog=document.createElement('dialog')
  dialog.className='practiceBoard dualDay'
  dialog.setAttribute('aria-label','Match Day')
  let side=preview?.side??initialSide,changed=false,plan=null
  let report,selected,priority
  const groups=squadsFor(d,jv)
  const button=(action,label,extra='')=>'<button type="button" data-dual="'+action+'" '+extra+'>'+label+'</button>'
  const rows=()=>seasonRows(d,groups,preview?currentLines(d.events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay)):state.lines)
  function swap(out,id,affected){
   for(const line of affected){
    const entry=boards[line.side][line.index]
    entry.players=entry.players.map(p=>p===out?id:p)
   }
   if(state.out.has(id)){
    state.out.delete(id)
    state.undo=null
   }else{
    state.out.add(out)
    state.undo={out,id,affected}
   }
   changed=!preview
   draw()
   dialog.scrollTop=0
  }
  const locked=l=>locks.has(l.key)||state.waiting?.has(l.key)
  function updateResult(court,readyKey){
   priority=null
   const changedFinal=!preview&&syncFinal(event,side,cards(side))
   if(changedFinal)changed=true
   draw(readyKey)
   if(changedFinal)onFinalChange?.()
   if(state.lines.find(l=>l.key===court.key).result!=='Pending')dialog.scrollTop=0
  }
  function enterFinal(court,spot){
   const saved=results.get(court.key)
   const original=court.original?.result??boards[side][court.index].result
   const live=court.result==='Pending'
   if(live&&(spot?.wave!==0||state.waiting?.has(court.key)))return
   const reopen=()=>original!=='Pending'||canReopen(court,state.lines,locks,state.count)
   const previous=court.original?.sets.map(s=>s.join('–')).join('  ')??original
   const restore=saved&&reopen()?(original==='Pending'?'Return to play at ':'Restore the earlier result · ')+previous:''
   finalScorePanel(court,mode(side),restore,score=>{
    if(!dialog.open||state.paused||court.side!==side)return
    if(score){
     results.set(court.key,{score,wasLocked:saved?.wasLocked??locks.has(court.key)})
     if(live)locks.set(court.key,spot.court)
    }else{
     if(!saved||!reopen())return
     results.delete(court.key)
    }
    updateResult(court,!score&&!saved.wasLocked&&original==='Pending'?court.key:null)
    const revised=state.lines.find(l=>l.key===court.key)
    const target=dialog.querySelector('.dualRecap')??dialog.querySelector('[data-line-key="'+revised.key+'"]')
    target.tabIndex=-1
    target.focus({preventScroll:true})
    target.scrollIntoView({block:target.matches('.dualRecap')?'start':'center'})
   })
  }
  const undoable=()=>!state.paused&&state.undo&&state.undo.affected.every(l=>!locked(l))
  function jump(key){
   side=state.lines.find(l=>l.key===key).side
   draw()
   const el=dialog.querySelector('[data-line-key="'+key+'"]')
   el.focus({preventScroll:true})
   el.scrollIntoView({block:'center'})
  }
  function draw(readyKey){
   update(readyKey)
   const courts=cards(side)
   const open=state.lines.filter(c=>c.result==='Pending')
   const ready=open.filter(l=>!state.spots.get(l.key).wave)
   const {undo}=state
   const roster=[...new Set(courts.flatMap(c=>c.players))]
   const totals=boards.map((_,i)=>dualTotal(cards(i)))
   const total=totals[side]
   const expanded=report?.side===side?[...dialog.querySelectorAll('.recapPerson')].map(row=>row.open):[]
   report=total.final?coachRecap(d,event,side,state.lines,jv,arrived,!!preview):null
   selected=report?.priorities.find(option=>option.pick.station===priority)??report?.priorities[0]
   const here=roster.filter(id=>arrived.has(id)).length
   const checkOpen=dialog.querySelector('.dualArrivals')?.open
   const scroll=dialog.scrollTop
   const focus=document.activeElement?.dataset.dual
   const recap=report?recapMarkup(d,event,report,selected,preview?'':state.paused?'Resume play to plan practice.':blocked()):''
   dialog.innerHTML='<header><small>Match Day · Demo</small>'+button('close','Close')+'</header><h2>'+esc(event.title)+'</h2>'+
    '<div class="dualTotals">'+totals.map((t,i)=>button('side'+i,'<small>'+squads[i]+'</small><strong>'+t.score+'</strong>'+(boards[i].length?t.label.replace(' in play',' remaining'):'Draft incomplete'),'aria-pressed="'+(i===side)+'" '+(boards[i].length?'':'disabled'))).join('')+'</div>'+
    recap+'<div class="scoreTools">'+button('scores','All court scores')+(open.length?button('weather',state.paused?'Resume play':'Rain delay'):'')+'</div>'+
    (state.paused?'<p role="status" class="rainBreak">Rain delay · All courts paused</p>':state.venue?'<p class="rainBreak">Resumed · '+esc(state.venue)+'</p>':'')+
    '<div class="matchBar">'+(open.length&&!state.paused?button('schedule','<b>Court schedule</b><span>'+ready.length+' / '+state.count+' courts · '+(open.length-ready.length)+' waiting</span>'):'')+
    (!state.paused&&courts.some(l=>l.result==='Pending'&&!locked(l))?button('sub','Substitute'):'')+button('sheets','Lineup sheets')+button('reps','Playing time')+'</div>'+
    (undo?'<div class="swapReceipt" role="status">'+name(undo.id)+' in for '+name(undo.out)+(undoable()?button('restore','Undo'):'')+'</div>':'')+
    (preview?'<p>Rehearsal · '+scoring[mode(side)]+'<br>Changes stay out of saved drafts and season records.</p>':side?'<p>Sample JV lineup · No results are published.</p>':'')+
    '<details class="dualArrivals" '+(checkOpen?'open':'')+'><summary>Player check-in · '+here+'/'+roster.length+'</summary>'+
    roster.map(id=>button('here'+id,name(id)+' · '+(arrived.has(id)?'Here ✓':'Check in'),'aria-pressed="'+arrived.has(id)+'"')).join('')+
    '<p>Match check-ins only. Official attendance stays separate.</p></details>'+
    courts.sort((a,b)=>Number(b.result==='Pending')-Number(a.result==='Pending')).map(c=>{
     const live=c.result==='Pending'
     const spot=state.spots.get(c.key)
     const playable=!state.paused&&spot?.wave===0
     const reopen=live||canReopen(c,state.lines,locks,state.count)
     return '<section class="dualCourt" tabindex="-1" data-line-key="'+c.key+'"><small>'+c.title+' · '+(live?state.paused?'Paused':state.waiting?.has(c.key)?'Awaiting restart':courtStatus(spot):c.result)+'</small><h3>'+c.names+'</h3>'+
      (c.games?'<strong aria-live="polite">'+c.games+'</strong>':'')+
      (playable?'<p>'+(c.tiebreak?c.games.split('  ').at(-1)+' · Record the tiebreak winner':scoring[mode(side)]+' · Add a game')+'</p><div class="planSettings">'+
       button('us'+c.key,c.tiebreak?'We won':'Us +1')+button('them'+c.key,c.tiebreak?'They won':'Them +1')+'</div>':'')+
      (playable&&!spot.active?button('start'+c.key,'Start on court '+spot.court):'')+
      (playable&&spot.active&&!c.history.length?button('release'+c.key,'Return to ready'):'')+
      (!state.paused&&(!live||playable)?button('final'+c.key,live?'Enter final score':c.games?'Review final score':'Add set scores'):'')+
      (!live&&!preview?button('follow'+c.key,followUpLabel(d,event,c)):'')+
      (c.history.length&&!results.has(c.key)&&!state.paused&&!state.waiting?.has(c.key)?reopen?button('undo'+c.key,'Undo last game'):'<p>Court or player unavailable to reopen.</p>':'')+
      (results.has(c.key)&&c.original?.result==='Pending'&&!reopen&&!state.paused?'<p>Scores can be corrected. The court or a player is unavailable to reopen play.</p>':'')+'</section>'
    }).join('')+'<p>Scores stay in this demo until you reload.</p>'
   if(expanded.length)dialog.querySelectorAll('.recapPerson').forEach((row,i)=>{row.open=expanded[i]})
   dialog.scrollTop=scroll
   if(focus)Array.from(dialog.querySelectorAll('button')).find(b=>b.dataset.dual===focus)?.focus({preventScroll:true})
  }
  dialog.onclick=e=>{
   const target=e.target.closest('button')
   const action=target?.dataset.dual
   if(!action)return
   if(action==='close')return dialog.close()
   if(action==='scores')return scoreboard(d,event,state,jump)
   if(action==='trip'&&report?.trip){
    if(preview)return openTripSheet(d,event)
    openReturn?.()?.addEventListener('close',()=>{if(dialog.open)draw()},{once:true})
    return
   }
   if(action==='priority'&&report){
    priority=report.priorities[+target.dataset.index]?.pick.station
    draw()
    dialog.querySelector('[data-dual=priority][aria-pressed=true]')?.focus({preventScroll:true})
    return
   }
   if(action.startsWith('follow')||action==='player'){
    const person=action==='player'?report?.players[+target.dataset.person]:null
    const line=person?person.lines[+target.dataset.result]?.line:state.lines.find(l=>l.side===side&&'follow'+l.key===action)
    if(!preview&&line)followUpPanel(d,event,line,jv,()=>draw(),person?.id)
    return
   }
   if(action==='weather')return weatherPanel(event,state,preview,()=>{
    if(!preview){weather(event,state.paused,state.venue??event.venue);changed=true}
    draw()
    dialog.scrollTop=0
   })
   if(action==='sheets')return lineupSheets(d,event,state.lines,state,{preview,side})
   if(action==='reps')return playingPanel(d,rows())
   if(state.paused&&!action.startsWith('side')&&!action.startsWith('here'))return
   if(action==='schedule')return schedulePanel(state,state.lines,draw,jump)
   if(action==='sub')return substitutionPanel({side,state,lines:state.lines,groups,event,rows:rows(),pairs:seasonView(d,side).matchDay.pairs,available:preview?.available,apply:swap})
   if(action==='restore'&&undoable())return swap(state.undo.id,state.undo.out,state.undo.affected)
   if(action==='practice'&&selected&&!preview&&!blocked()){
    plan=selected.pick
    return dialog.close()
   }
   if(action.startsWith('side')){
    priority=null
    side=Number(action.slice(-1))
    dialog.scrollTop=0
    dialog.querySelector('.dualArrivals').open=false
   }else if(action.startsWith('here')){
    const id=action.slice(4)
    if(arrived.has(id))arrived.delete(id)
    else arrived.add(id)
   }else{
    const court=cards(side).find(c=>action.endsWith(c.key))
    if(!court)return
    const spot=state.spots.get(court.key)
    if(action==='final'+court.key)return enterFinal(court,spot)
    if(!court.editable||results.has(court.key))return
    if(action.startsWith('undo')){
     if(!court.history.length||(!spot&&!canReopen(court,state.lines,locks,state.count)))return
     court.history.pop()
     if(!court.history.length)locks.delete(court.key)
    }else if(spot?.wave===0){
     if(action.startsWith('release')&&!court.history.length)locks.delete(court.key)
     else{
      locks.set(court.key,spot.court)
      if(!action.startsWith('start'))court.history.push(action.startsWith('us')?0:1)
     }
    }else return
    games.set(court.key,court.history)
    updateResult(court)
    return
   }
   draw()
  }
  dialog.onclose=()=>{
   dialog.remove()
   if(changed||plan)refresh(plan)
  }
  document.body.append(dialog)
  draw()
  dialog.showModal()
  if(shortcut?.action==='court')jump(shortcut.line.key)
  if(shortcut?.action==='weather'||shortcut?.action==='scores')dialog.querySelector('[data-dual="'+shortcut.action+'"]').click()
  if(shortcut?.action==='recap'){
   const recap=dialog.querySelector('.dualRecap')
   recap.tabIndex=-1
   recap.focus({preventScroll:true})
   recap.scrollIntoView({block:'start'})
  }
 }
 if(preview)return open()
 launch.onclick=()=>open()
 update()
}
