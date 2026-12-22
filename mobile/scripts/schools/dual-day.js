import {esc} from './ui.js'
import {courtScore,dualTotal,scoring,tiebreakAt} from './dual-score.mjs'
import {syncFinal,seasonView,practicePick} from './match-season.mjs'
import {courtPlan,canReopen} from './match-operations.mjs'
import {squadsFor} from './program-shell.js'
import {scoreboard,weatherPanel} from './scoreboard.js'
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
export function ownCourts(d){
 if(d.me.role!=='athlete')return []
 const event=d.events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay&&!e.closed&&!e.cancelled)
 if(!event)return []
 const state=day(event)
 return state.lines?.filter(l=>l.players.includes(d.me.id)).map(l=>l.title+' · '+(l.result==='Pending'?state.paused?'Paused':courtStatus(state.spots.get(l.key)):l.result))??[]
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

export function mountMatchDay(d,event,jv,launch,refresh,blocked,preview=null,weather=null){
 if(!d.supervised||d.me.role!=='coach'||(!preview&&!event.dual)||event.dual?.final||event.cancelled)return
 const state=day(preview?{...event,id:JSON.stringify([event.id,preview.boards,preview.rules,[...preview.available],[...preview.out]])}:event)
 if(preview)for(const id of preview.out)state.out.add(id)
 const {arrived,games,locks}=state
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
  const score=editable?courtScore(history,mode(side)):null
  return {key,side,index:i,history,editable,players:line.players,number:line.number,format:line.format,title:line.format+' '+line.number,
   names:line.players.map(name).join(' / '),result:score?.result??line.result,
   games:score?.sets.map(set=>set.join('–')).join('  ')??'',tiebreak:score?.sets.at(-1).every(n=>n===tiebreakAt(mode(side)))}
 })
 const command=document.querySelector('.command')
 function update(){
  state.lines=boards.flatMap((_,i)=>cards(i))
  state.spots=courtPlan(state.lines,state.count,locks,state.first,state.spots,state.waiting)
  resumeWaiting(state)
  if(preview)return
  const totals=boards.map((_,i)=>dualTotal(cards(i)))
  launch.textContent=(state.paused?'Rain delay':'Match Day')+' · Varsity '+totals[0].score+' · JV '+totals[1].score
  if(command){
   command.innerHTML='<small>Match Day · Demo</small><h2>'+esc(event.title)+'</h2>'+
    totals.map((t,i)=>'<p>'+squads[i]+' · '+t.score+' · '+t.label+'</p>').join('')+
    '<button type="button">Open Match Day</button>'
   command.querySelector('button').onclick=open
  }
 }
 function open(){
  const dialog=document.createElement('dialog')
  dialog.className='practiceBoard dualDay'
  dialog.setAttribute('aria-label','Match Day')
  let side=preview?.side??0,changed=false,plan=null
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
  const undoable=()=>!state.paused&&state.undo&&state.undo.affected.every(l=>!locked(l))
  function jump(key){
   side=state.lines.find(l=>l.key===key).side
   draw()
   const el=dialog.querySelector('[data-line-key="'+key+'"]')
   el.focus({preventScroll:true})
   el.scrollIntoView({block:'center'})
  }
  function draw(){
   update()
   const courts=cards(side)
   const open=state.lines.filter(c=>c.result==='Pending')
   const ready=open.filter(l=>!state.spots.get(l.key).wave)
   const {undo}=state
   const roster=[...new Set(courts.flatMap(c=>c.players))]
   const totals=boards.map((_,i)=>dualTotal(cards(i)))
   const total=totals[side]
   const pick=practicePick(courts,[...d.roster,...jv])
   const {stats}=seasonView(d,side).matchDay
   const here=roster.filter(id=>arrived.has(id)).length
   const checkOpen=dialog.querySelector('.dualArrivals')?.open
   const scroll=dialog.scrollTop
   const focus=document.activeElement?.dataset.dual
   const recap=total.final?'<section class="dualRecap" role="status"><small>'+squads[side]+' · Final</small><h3>'+total.label+' · '+total.score+'</h3>'+
    '<p>'+['Singles','Doubles'].map(format=>{
     const lines=courts.filter(c=>c.title.startsWith(format))
     return lines.length?format+' '+dualTotal(lines).score:''
    }).filter(Boolean).join(' · ')+'</p><p>'+here+' of '+roster.length+' checked in</p>'+
    (total.won?'<p>Winning courts · '+courts.filter(c=>c.result==='Won').map(c=>c.names).join(', ')+'</p>':'')+
    (preview?'':'<p class="seasonResult">Season · '+stats.won+'W · '+stats.lost+'L · '+stats.tied+'T</p>')+'</section>'+
    '<section class="practiceFocus"><small>Suggested practice</small><h3>'+esc(d.drills.find(x=>x.id===pick.station).title)+'</h3>'+
    '<p>'+esc(pick.players.map(m=>m.display).join(' · '))+'</p><p>'+esc(pick.reason)+'</p>'+
    (preview||state.paused?'':blocked()?'<p>'+esc(blocked())+'</p>':button('practice','Review practice plan'))+'</section>':''
   dialog.innerHTML='<header><small>Match Day · Demo</small>'+button('close','Close')+'</header><h2>'+esc(event.title)+'</h2>'+
    '<div class="dualTotals">'+totals.map((t,i)=>button('side'+i,'<small>'+squads[i]+'</small><strong>'+t.score+'</strong>'+(boards[i].length?t.label.replace(' in play',' remaining'):'Draft incomplete'),'aria-pressed="'+(i===side)+'" '+(boards[i].length?'':'disabled'))).join('')+'</div>'+
    '<div class="scoreTools">'+button('scores','All court scores')+(open.length?button('weather',state.paused?'Resume play':'Rain delay'):'')+'</div>'+
    (state.paused?'<p role="status" class="rainBreak">Rain delay · All courts paused</p>':state.venue?'<p class="rainBreak">Resumed · '+esc(state.venue)+'</p>':'')+
    '<div class="matchBar">'+(open.length&&!state.paused?button('schedule','<b>Court schedule</b><span>'+ready.length+' / '+state.count+' courts · '+(open.length-ready.length)+' waiting</span>'):'')+
    (!state.paused&&courts.some(l=>l.result==='Pending'&&!locked(l))?button('sub','Substitute'):'')+button('sheets','Lineup sheets')+button('reps','Playing time')+'</div>'+
    (undo?'<div class="swapReceipt" role="status">'+name(undo.id)+' in for '+name(undo.out)+(undoable()?button('restore','Undo'):'')+'</div>':'')+
    (preview?'<p>Rehearsal · '+scoring[mode(side)]+'<br>Changes stay out of saved drafts and season records.</p>':side?'<p>Sample JV lineup · No results are published.</p>':'')+
    '<details class="dualArrivals" '+(checkOpen?'open':'')+'><summary>Player check-in · '+here+'/'+roster.length+'</summary>'+
    roster.map(id=>button('here'+id,name(id)+' · '+(arrived.has(id)?'Here ✓':'Check in'),'aria-pressed="'+arrived.has(id)+'"')).join('')+
    '<p>Match check-ins only. Official attendance stays separate.</p></details>'+recap+
    courts.sort((a,b)=>Number(b.result==='Pending')-Number(a.result==='Pending')).map(c=>{
     const live=c.result==='Pending'
     const spot=state.spots.get(c.key)
     const playable=!state.paused&&spot?.wave===0
     const reopen=live||canReopen(c,state.lines,locks,state.count)
     return '<section class="dualCourt" tabindex="-1" data-line-key="'+c.key+'"><small>'+c.title+' · '+(live?state.paused?'Paused':state.waiting?.has(c.key)?'Awaiting restart':courtStatus(spot):c.result)+'</small><h3>'+c.names+'</h3>'+
      (c.editable?'<strong aria-live="polite">'+c.games+'</strong>':'')+
      (playable?'<p>'+(c.tiebreak?c.games.split('  ').at(-1)+' · Record the tiebreak winner':scoring[mode(side)]+' · Add a game')+'</p><div class="planSettings">'+
       button('us'+c.key,c.tiebreak?'We won':'Us +1')+button('them'+c.key,c.tiebreak?'They won':'Them +1')+'</div>':'')+
      (playable&&!spot.active?button('start'+c.key,'Start on court '+spot.court):'')+
      (playable&&spot.active&&!c.history.length?button('release'+c.key,'Return to ready'):'')+
      (c.history.length&&!state.paused&&!state.waiting?.has(c.key)?reopen?button('undo'+c.key,'Undo last game'):'<p>Court or player unavailable to reopen.</p>':'')+'</section>'
    }).join('')+'<p>Scores stay in this demo until you reload.</p>'
   dialog.scrollTop=scroll
   if(focus)Array.from(dialog.querySelectorAll('button')).find(b=>b.dataset.dual===focus)?.focus({preventScroll:true})
  }
  dialog.onclick=e=>{
   const action=e.target.closest('button')?.dataset.dual
   if(!action)return
   if(action==='close')return dialog.close()
   if(action==='scores')return scoreboard(d,event,state,jump)
   if(action==='weather')return weatherPanel(event,state,preview,()=>{
    if(!preview){weather(event,state.paused,state.venue??event.venue);changed=true}
    draw()
    dialog.scrollTop=0
   })
   if(action==='sheets')return lineupSheets(d,{...event,venue:state.venue??event.venue},state.lines,state,preview,side)
   if(action==='reps')return playingPanel(d,rows())
   if(state.paused&&!action.startsWith('side')&&!action.startsWith('here'))return
   if(action==='schedule')return schedulePanel(state,state.lines,draw,jump)
   if(action==='sub')return substitutionPanel({side,state,lines:state.lines,groups,event,rows:rows(),pairs:seasonView(d,side).matchDay.pairs,available:preview?.available,apply:swap})
   if(action==='restore'&&undoable())return swap(state.undo.id,state.undo.out,state.undo.affected)
   if(action==='practice'&&!preview&&!blocked()){
    plan=practicePick(cards(side),[...d.roster,...jv])
    return dialog.close()
   }
   if(action.startsWith('side')){
    side=Number(action.slice(-1))
    dialog.scrollTop=0
    dialog.querySelector('.dualArrivals').open=false
   }else if(action.startsWith('here')){
    const id=action.slice(4)
    if(arrived.has(id))arrived.delete(id)
    else arrived.add(id)
   }else{
    const court=cards(side).find(c=>c.editable&&action.endsWith(c.key))
    if(!court)return
    const spot=state.spots.get(court.key)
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
    if(!preview&&syncFinal(event,side,cards(side)))changed=true
    if(courtScore(court.history,mode(side)).result!=='Pending')dialog.scrollTop=0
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
 }
 if(preview)return open()
 launch.onclick=open
 update()
}
