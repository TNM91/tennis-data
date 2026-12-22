import {esc} from './ui.js'
import {courtScore,dualTotal,scoring,tiebreakAt} from './dual-score.mjs'
import {syncFinal,seasonView,practicePick} from './match-season.mjs'

// Demo-only state shared across role switches. Check-ins do not change official attendance.
const days=new Map()
function day(event){
 const key=event.id+':'+event.rev
 if(!days.has(key))days.set(key,{arrived:new Set(),games:new Map()})
 return days.get(key)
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

export function mountMatchDay(d,event,jv,launch,refresh,blocked,preview=null){
 if(!d.supervised||d.me.role!=='coach'||(!preview&&!event.dual)||event.dual?.final||event.cancelled)return
 const {arrived,games}=day(preview?{...event,id:JSON.stringify([event.id,preview.boards,preview.rules])}:event)
 const mode=side=>preview?.rules[side].scoring??'best'
 const name=id=>esc([...d.roster,...jv].find(m=>m.id===id)?.display??'Player')
 const squads=['Varsity','JV']
 // The fictional Lakewood fixture has no JV courts in the season data.
 const boards=preview?.boards??[event.dual.lines,[
  {format:'Singles',number:1,players:[jv[0].id],result:'Pending'},
  {format:'Singles',number:2,players:[jv[1].id],result:'Pending'},
  {format:'Doubles',number:1,players:[jv[2].id,jv[3].id],result:'Pending'}
 ]]
 const cards=side=>boards[side].map((line,i)=>{
  const key=side+'-'+i
  const history=games.get(key)??[]
  const editable=line.result==='Pending'
  const score=editable?courtScore(history,mode(side)):null
  return {key,history,editable,players:line.players,number:line.number,format:line.format,title:line.format+' '+line.number,
   names:line.players.map(name).join(' / '),result:score?.result??line.result,
   games:score?.sets.map(set=>set.join('–')).join('  ')??'',tiebreak:score?.sets.at(-1).every(n=>n===tiebreakAt(mode(side)))}
 })
 const command=document.querySelector('.command')
 function update(){
  if(preview)return
  const totals=boards.map((_,i)=>dualTotal(cards(i)))
  launch.textContent='Match Day · Varsity '+totals[0].score+' · JV '+totals[1].score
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
  const button=(action,label,extra='')=>'<button type="button" data-dual="'+action+'" '+extra+'>'+label+'</button>'
  function draw(){
   const courts=cards(side)
   const roster=[...new Set(courts.flatMap(c=>c.players))]
   const totals=boards.map((_,i)=>dualTotal(cards(i)))
   const total=totals[side]
   const pick=practicePick(courts,preview?[...d.roster,...jv]:side?jv:d.roster)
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
    (preview?'':blocked()?'<p>'+esc(blocked())+'</p>':button('practice','Review practice plan'))+'</section>':''
   dialog.innerHTML='<header><small>Match Day · Demo</small>'+button('close','Close')+'</header><h2>'+esc(event.title)+'</h2>'+
    '<div class="dualTotals">'+totals.map((t,i)=>button('side'+i,'<small>'+squads[i]+'</small><strong>'+t.score+'</strong>'+(boards[i].length?t.label:'Draft incomplete'),'aria-pressed="'+(i===side)+'" '+(boards[i].length?'':'disabled'))).join('')+'</div>'+
    (preview?'<p>Lineup rehearsal · '+scoring[mode(side)]+'<br>Season records stay unchanged.</p>':side?'<p>Sample JV lineup · No results are published.</p>':'')+
    '<details class="dualArrivals" '+(checkOpen?'open':'')+'><summary>Player check-in · '+here+'/'+roster.length+'</summary>'+
    roster.map(id=>button('here'+id,name(id)+' · '+(arrived.has(id)?'Here ✓':'Check in'),'aria-pressed="'+arrived.has(id)+'"')).join('')+
    '<p>Match check-ins only. Official attendance stays separate.</p></details>'+recap+
    courts.sort((a,b)=>Number(b.result==='Pending')-Number(a.result==='Pending')).map(c=>{
     const live=c.result==='Pending'
     return '<section class="dualCourt"><small>'+c.title+' · '+(live?(c.history.length?'In play':'Ready'):c.result)+'</small><h3>'+c.names+'</h3>'+
      (c.editable?'<strong aria-live="polite">'+c.games+'</strong>':'')+
      (live?'<p>'+(c.tiebreak?c.games.split('  ').at(-1)+' · Record the tiebreak winner':scoring[mode(side)]+' · Add a game')+'</p><div class="planSettings">'+
       button('us'+c.key,c.tiebreak?'We won':'Us +1')+button('them'+c.key,c.tiebreak?'They won':'Them +1')+'</div>':'')+
      (c.history.length?button('undo'+c.key,'Undo last game'):'')+'</section>'
    }).join('')+'<p>Scores stay in this demo until you reload.</p>'
   dialog.scrollTop=scroll
   if(focus)Array.from(dialog.querySelectorAll('button')).find(b=>b.dataset.dual===focus)?.focus({preventScroll:true})
   update()
  }
  dialog.onclick=e=>{
   const action=e.target.closest('button')?.dataset.dual
   if(!action)return
   if(action==='close')return dialog.close()
   if(action==='practice'&&!preview&&!blocked()){
    plan=practicePick(cards(side),side?jv:d.roster)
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
    if(action.startsWith('undo'))court.history.pop()
    else if(court.result==='Pending')court.history.push(action.startsWith('us')?0:1)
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
