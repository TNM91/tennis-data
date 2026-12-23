import {select,numbers} from './program-shell.js'
import {esc} from './ui.js'
import {playerSessions} from './courtside.js'
import {themes,rotationNeeds,autoRounds} from './practice-auto.mjs'
import {maxPlayers,maxCourts} from './school-roster.mjs'

export function autoControls(max,minutes,theme='auto'){
 return '<div class="autoIntro"><small>Practice auto-builder</small><h2>Plan the session</h2><p>Varsity + JV</p></div>'+
 '<div class="autoInputs">'+select('headcount','Players',numbers(maxPlayers,2),max)+
 select('courtCount','Courts',numbers(maxCourts,1),6)+
 select('minutes','Minutes',{60:60,75:75,90:90,120:120},minutes)+'</div>'+
 select('practiceTheme','Build around',themes,theme)+'<div class="autoReadout" aria-live="polite"></div>'+
 '<button type="button" class="largePractice">Try 125 players on 10 courts ›</button>'
}
export function autoSettings(d,dialog,s,players){
 const theme=dialog.querySelector('[name=practiceTheme]').value
 const needs=rotationNeeds(d,players,p=>playerSessions(d,p.id),theme)
 return {...s,theme,needs}
}
export function previewAuto(dialog,d,s,players){
 const count=dialog.querySelector('[name=headcount]')
 const courts=dialog.querySelector('[name=courtCount]')
 for(const el of [count,courts])el.querySelector('option[data-invalid]')?.remove()
 if(players.length<2||!s.courts){
  for(const [el,n] of [[count,players.length],[courts,s.courts]])if(n<(el===count?2:1)){
   const option=new Option(String(n),String(n))
   option.disabled=true
   option.dataset.invalid=''
   el.add(option)
  }
 }
 count.value=String(players.length)
 courts.value=String(s.courts)
 const host=dialog.querySelector('.autoReadout')
 if(!s.courts||players.length<2){host.replaceChildren();return}
 const settings=autoSettings(d,dialog,s,players)
 const {rounds,focus}=autoRounds(d,players,s.courts,s.minutes,settings.needs)
 const stations=rounds[0].stations
 const active=stations.filter(g=>g.court).length
 const waves=rounds[0].waves
 const blocks=waves||rounds.length
 const minutes=Math.floor((s.minutes-15)/blocks)
 const suffix=(s.minutes-15)%blocks?'–'+(minutes+1):''
 const drill=d.drills.find(r=>r.id===stations[0].drill)
 host.innerHTML='<div class="autoMetrics"><span><b>'+blocks+'</b>'+(waves?'Waves':'Rounds')+'</span><span><b>'+minutes+suffix+'</b>'+(waves?'Min on court':'Min / round')+'</span><span><b>'+active+'</b>Courts in use</span></div>'+
 '<p><b>First up · '+esc(drill.title)+'</b><br>'+esc(focus.length?settings.theme==='auto'?'Based on assignments and skill needs.':'Selected for '+themes[settings.theme].toLowerCase()+'.':'Balanced tennis fundamentals.')+'</p>'+
 (waves?'<p>'+rounds[0].turns+' round'+(rounds[0].turns===1?'':'s')+' per wave. Plan supervised stations or stagger arrivals between waves.</p>'+
  (minutes<10?'<p class="splitTip">Less than 10 minutes on court each. Split this group into separate practices.</p>':''):
  stations.length>active?'<p>Groups rotate through footwork off court for equal turns.</p>':'')+
 '<small>10 min warm-up · 5 min cool-down</small>'
}
export function waveList(rounds,current){
 if(!current?.wave)return ''
 const minute=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
 return '<details class="waveList"><summary>Wave '+current.wave+' of '+current.waves+' · Find players</summary>'+
  '<p>Times from the start of practice. Each wave cycles through its courts.</p>'+
  '<input type="search" placeholder="Find a player’s wave" aria-label="Find a player’s wave">'+
  rounds.filter((_,i)=>i%current.turns===0).map((r,i)=>{
   const end=rounds[(i+1)*r.turns-1]
   const players=r.stations.filter(g=>g.court).flatMap(g=>g.players)
   return '<details><summary>'+minute(r.start)+' – '+minute(end.start+end.minutes)+' · Wave '+r.wave+' · '+players.length+'</summary><div>'+
    players.map(m=>'<span>'+esc(m.display)+'</span>').join('')+'</div></details>'
  }).join('')+'<p hidden>No players found in this practice.</p></details>'
}
export function enableWaveSearch(host){
 const box=host.querySelector('.waveList')
 if(!box)return
 const input=box.querySelector('input')
 input.onchange=e=>e.stopPropagation()
 input.oninput=()=>{
  const term=input.value.toLowerCase().trim()
  let found=false
  for(const group of box.querySelectorAll('details')){
   for(const player of group.querySelectorAll('span'))player.hidden=!player.textContent.toLowerCase().includes(term)
   group.hidden=!group.querySelector('span:not([hidden])')
   group.open=!group.hidden&&!!term
   if(!group.hidden)found=true
  }
  box.lastElementChild.hidden=found
 }
}
export function setAutoCount(dialog,el){
 if(el.name==='headcount'||el.name==='courtCount'){
  const selector=el.name==='headcount'?'.check input':'[name=openCourt]'
  dialog.querySelectorAll(selector).forEach((box,i)=>{box.checked=i<Number(el.value)})
 }
}
