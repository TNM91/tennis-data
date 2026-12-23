import {esc,schoolTime,drillGuide} from './ui.js'
import {playerMedals,playerSessions} from './courtside.js'
import {playerInsights} from './player-insights.mjs'
import {openDevelopment} from './player-development.js'
import {ownCourts} from './dual-day.js'

export function playerHome(d){
 if(!['athlete','guardian'].includes(d.me.role))return
 const practice=document.querySelector('.schoolToday')
 const tab=name=>document.querySelector('.schoolDock [value='+name+']').click()
 const notice=d.notices.find(n=>n.revision&&n.ack==null)
 if(notice){
  const alert=document.createElement('button')
  alert.className='coachUrgent changeAlert'
  alert.innerHTML='<small>Team update · Review</small><b>'+esc(notice.preview.title)+' →</b>'
  alert.onclick=()=>{
   tab('Updates')
   const button=document.querySelector('[data-confirm="'+notice.id+'"]')
   button?.focus({preventScroll:true})
   button?.closest('article').scrollIntoView({block:'center'})
  }
  practice.before(alert)
 }
 if(d.me.role!=='athlete')return
 const home=document.createElement('div')
 home.className='athleteHome'
 practice.after(home)
 const id=d.me.id
 const next=d.events.find(e=>!e.closed&&!e.cancelled&&!e.started&&e.kind==='Dual')
 const courts=ownCourts(d)
 const sessions=playerSessions(d,id)
 const medals=playerMedals(d,id).filter(m=>m.practice).sort((a,b)=>b.practice-a.practice)
 const award=sessions.flat().reverse().find(r=>r.honor)?.honor??
  [...d.trophies,...d.records.filter(r=>r.student===id&&r.kind==='Award')].sort((a,b)=>b.at-a.at)[0]?.honor
 const assigned=d.records.filter(r=>r.student===id&&r.kind==='Assignment'&&r.drill&&!r.completed)
 const stages={assigned:'Assigned',practiced:'Ready for review',reviewed:'Reviewed by coach'}
 function draw(){
  const {current,drill,cue,progress}=playerInsights(d,id,sessions)
  const focus=assigned.some(a=>a.drill===drill?.id)?'My next target':drill?.title
  home.innerHTML=(courts.length?'<p class="courtRibbon">'+esc(courts.join(' · '))+'</p>':'')+
   '<button type="button" data-player-home="Calendar"><small>Next match</small><b>'+esc(next?.title??'Open calendar')+'</b>'+
   (next?'<span>'+esc(schoolTime(next.starts)+' · '+next.venue)+'</span>':'')+'</button>'+
   '<button type="button" data-player-home="goal"><small>'+(current?'My goal · '+stages[current.stage]:'My practice focus')+'</small><b>'+esc(current?.skill??focus??'My progress')+'</b>'+
   (current?.match?'<span>What worked · '+esc(current.match.strength)+'</span>':'')+
   (progress?'<span class="homeMeasure">'+esc(progress.label+' · '+progress.summary)+'</span>':cue?'<span>'+esc(cue)+'</span>':'')+'</button>'+
   assigned.map(a=>d.drills.find(r=>r.id===a.drill)).filter(Boolean).map(drill=>'<div class="myDrill"><small>Assigned drill</small>'+drillGuide(drill)+'</div>').join('')+
   (medals.length?'<button type="button" data-player-home="Awards"><small>My trophy case</small><b>'+esc(medals[0].honor)+'</b><span>'+medals.length+(medals.length===1?' practice medal':' practice medals')+'</span></button>':
    award?'<button type="button" data-player-home="Awards"><small>Latest honor</small><b>'+esc(award)+'</b></button>':'')
 }
 home.onclick=e=>{
  const key=e.target.closest('[data-player-home]')?.dataset.playerHome
  if(!key)return
  if(key==='goal')return openDevelopment(d,id,[d.me],draw)
  tab(key)
  if(key==='Calendar'&&next){
   const action=document.querySelector('.schoolPage [data-event-link="'+next.id+'"]')
   action?.focus({preventScroll:true})
   action?.closest('article').scrollIntoView({block:'center'})
  }
 }
 draw()
}
