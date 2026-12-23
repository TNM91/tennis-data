import {esc} from './ui.js'
import {action,coachOnly,panel,select,squadLabels} from './program-shell.js'
import {assignCourtGoal,fromCourt,goalFor,strengths,targets} from './player-insights.mjs'
import {openDevelopment} from './player-development.js'
import {seasonView} from './match-season.mjs'

const stages={assigned:'Drill assigned',practiced:'Ready for review',reviewed:'Reviewed'}
export function followUpLabel(d,event,line){
 const goals=line.players.map(id=>goalFor(d,id)).filter(g=>fromCourt(g,event,line))
 if(!goals.length)return 'Player follow-up'
 if(goals.some(g=>g.stage==='practiced'))return 'Review player progress'
 if(goals.length===1&&line.players.length===1)return stages[goals[0].stage]+' · View goal'
 return 'Player follow-up · '+goals.length+' of '+line.players.length
}
export function followUpPanel(d,event,line,jv,refresh,selectedId){
 if(!coachOnly(d)||!event.started||event.cancelled||!['Won','Lost'].includes(line.result))return
 const people=line.players.map(id=>[...d.roster,...jv].find(m=>m.id===id)).filter(Boolean)
 if(!people.length)return
 const host=panel('Player follow-up')
 host.classList.add('matchFollow')
 const find=s=>host.querySelector(s)
 const drills=targets.filter(([,key])=>d.drills.some(drill=>drill.id===key))
 const skills=Object.fromEntries(drills.map(([skill,key])=>[key,skill]))
 const goal=p=>goalFor(d,p.id)
 const priority=p=>goal(p)?.stage==='practiced'?0:fromCourt(goal(p),event,line)?2:1
 let player=people.find(p=>p.id===selectedId)??[...people].sort((a,b)=>priority(a)-priority(b))[0]
 const drafts=new Map()
 function plan(station){
  const drill=d.drills.find(r=>r.id===station)
  if(!drill)return ''
  return '<div class="followDrill"><small>Next drill · '+drill.minutes+' min</small><b>'+esc(drill.title)+'</b><p>'+esc(drills.find(([,key])=>key===station)[2])+'</p></div>'
 }
 function render(edit=false){
  const current=goal(player)
  const same=fromCourt(current,event,line)
  const draft=drafts.get(player.id)??{}
  const tabs=people.length>1?'<div class="followPlayers" role="group" aria-label="Choose a player">'+people.map((p,i)=>
   '<button type="button" data-player="'+i+'" aria-pressed="'+(p===player)+'">'+esc(p.display)+'<span>'+
    (fromCourt(goal(p),event,line)?stages[goal(p).stage]:'Set goal')+'</span></button>').join('')+'</div>':''
  const profile=action('profile',current?.stage==='practiced'?'Review practice':'Open player progress')
  const hero='<div class="followIntro"><small>'+squadLabels[line.side]+' · '+esc(line.title)+'</small><h2>'+esc(player.display)+'</h2><p>'+esc(event.title)+'</p></div>'
  const existing=current?'<div class="followCurrent"><small>'+(same?'':esc(current.skill)+' · ')+stages[current.stage]+'</small>'+
   (current.match?'<b>What worked · '+esc(current.match.strength)+'</b>':'')+plan(current.station)+'</div>':''
  host.innerHTML=tabs+hero+(
   current?.stage==='practiced'?existing+'<p>Review this drill before setting a new goal.</p>'+profile:
   same&&!edit?existing+profile+action('change','Change follow-up'):
   select('strength','What went well',{'':'Choose a strength',...strengths},draft.strength)+
   select('station','Next focus',{'':'Choose a skill',...skills},draft.station)+
   '<output aria-live="polite">'+plan(draft.station)+'</output>'+
   (current?'<label class="check"><input type="checkbox" name="replace"><span>Replace '+esc(player.display)+'’s '+esc(current.skill)+' goal'+(current.stage==='reviewed'?' (reviewed)':'')+'</span></label>':'')+
   action('giveDrill',current?'Replace goal & drill':'Assign drill','disabled')+
   (current?(same?action('cancel','Keep current goal'):profile):''))
  host.closest('dialog').scrollTop=0
 }
 host.onchange=()=>{
  const strength=find('[name=strength]').value,station=find('[name=station]').value
  drafts.set(player.id,{strength,station})
  const current=goal(player)
  const unchanged=fromCourt(current,event,line)&&current.station===station&&current.match.strength===strengths[strength]
  find('output').innerHTML=plan(station)+(unchanged?'<p>This goal is already assigned.</p>':'')
  find('[data-program=giveDrill]').disabled=!station||!strength||unchanged||!!current&&!find('[name=replace]').checked
 }
 host.onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  const key=button.dataset.program
  if(button.dataset.player!=null){
   player=people[Number(button.dataset.player)]
   render()
   find('[aria-pressed=true]').focus({preventScroll:true})
  }else if(key==='change'){
   const current=goal(player)
   drafts.set(player.id,{station:current.station,strength:Object.keys(strengths).find(k=>strengths[k]===current.match.strength)})
   render(true)
  }else if(key==='cancel')render()
  else if(key==='profile')openDevelopment(seasonView(d),player.id,[player],()=>{refresh();render()})
  else if(key==='giveDrill'){
   const {station,strength}=drafts.get(player.id)
   if(!assignCourtGoal(d,event,line,player.id,station,strength,find('[name=replace]')?.checked))return
   drafts.delete(player.id)
   document.querySelector('.coachPriorities')?.dispatchEvent(new Event('goalchange'))
   refresh()
   render()
   const receipt=find('.followCurrent')
   receipt.tabIndex=-1
   receipt.focus({preventScroll:true})
  }
 }
 render()
}
