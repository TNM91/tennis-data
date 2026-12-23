import {esc,schoolTime} from './ui.js'
import {assignments} from './personal-week.mjs'
import {assignmentCard} from './personal-actions.js'
import {playerMedals,playerSessions} from './courtside.js'
import {playerInsights} from './player-insights.mjs'
import {openDevelopment} from './player-development.js'
import {conferenceState} from './player-conference.mjs'
import {ownCourts} from './dual-day.js'
import {passport} from './player-passport.js'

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
 const assigned=assignments(d)
 const done=assigned.filter(a=>a.completed!=null).length
 const unread=d.notices.filter(n=>n.kind==='announce'&&n.ack==null)
 const stages={assigned:'Assigned',practiced:'Ready for review',reviewed:'Reviewed by coach'}
 function draw(){
  const {current,drill,cue,progress,trends}=playerInsights(d,id,sessions)
  const conference=conferenceState(d,id)
  const prompt={proposed:'Review your proposed goal',requested:'Change requested',agreed:'View your agreed goal',reschedule:'Check-in changed'}[conference]
  const gain=trends.find(t=>t.direction==='Improved')
  const same=assigned.some(a=>a.drill===drill?.id&&a.completed==null)
  const milestone=gain?gain.title+' · '+gain.levels[gain.now]:drill?.title
  const detail=progress?progress.label+' · '+progress.summary:current?cue:gain?
   'Up from '+gain.levels[gain.prev].toLowerCase():!same?cue:''
  home.innerHTML=(courts.length?'<p class="courtRibbon">'+esc(courts.join(' · '))+'</p>':'')+
   '<button type="button" class="passportLaunch" data-player-home="passport"><small>'+esc(d.season)+'</small><b>My development passport ›</b><span>Goals, drills & honors</span></button>'+
   (prompt?'<button type="button" data-player-home="conference"><small>Midseason conference</small><b>'+prompt+'</b></button>':'')+
   '<button type="button" data-player-home="Calendar"><small>Next match</small><b>'+esc(next?.title??'Open calendar')+'</b>'+
   (next?'<span>'+esc(schoolTime(next.starts)+' · '+next.venue)+'</span>':'')+'</button>'+
   '<button type="button" data-player-home="goal"><small>'+(current?'My goal · '+stages[current.stage]:gain?'Skill milestone':'My practice focus')+'</small><b>'+esc(current?.skill??milestone??'My progress')+'</b>'+
   (current?.match?'<span>What worked · '+esc(current.match.strength)+'</span>':'')+
   (detail?'<span class="homeMeasure">'+esc(detail)+'</span>':'')+'</button>'+
   assigned.map(r=>assignmentCard(d,r)).join('')+
   (d.familyLinks.length?'<button type="button" data-share-preview><small>Family progress</small><b>Preview what I share</b><span>'+done+' of '+assigned.length+' assigned drills complete</span></button>':'')+
   (unread.length?'<button type="button" data-player-home="Updates"><small>Team updates · '+unread.length+' unread</small><b>'+esc(unread[0].preview?.title||unread[0].body)+'</b></button>':'')+
   (medals.length?'<button type="button" data-player-home="Awards"><small>My trophy case</small><b>'+esc(medals[0].honor)+'</b><span>'+medals.length+(medals.length===1?' practice medal':' practice medals')+'</span></button>':
    award?'<button type="button" data-player-home="Awards"><small>Latest honor</small><b>'+esc(award)+'</b></button>':'')
 }
 home.onclick=e=>{
  const key=e.target.closest('[data-player-home]')?.dataset.playerHome
  if(!key)return
  if(key==='passport')return passport(d,d.me,()=>openDevelopment(d,id,[d.me],draw))
  if(key==='goal')return openDevelopment(d,id,[d.me],draw)
  if(key==='conference')return openDevelopment(d,id,[d.me],draw,null,'conference')
  tab(key)
  if(key==='Updates'){
   const first=document.querySelector('.schoolPage [data-confirm]')
   first?.focus({preventScroll:true})
   first?.closest('article').scrollIntoView({block:'center'})
  }
  if(key==='Calendar'&&next){
   const action=document.querySelector('.schoolPage [data-event-link="'+next.id+'"]')
   action?.focus({preventScroll:true})
   action?.closest('article').scrollIntoView({block:'center'})
  }
 }
 draw()
}
