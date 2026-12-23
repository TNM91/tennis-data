import {esc,schoolTime} from './ui.js'
import {ownCourts} from './dual-day.js'
import {travelLabel} from './personal-week.mjs'
import {familyDigest} from './family-digest.js'

// Only summarize results shared with this linked guardian. Never render the coach roster.
export function familyHome(d,athlete,day){
 if(d.me.role!=='guardian'||athlete.me.role!=='athlete'||d.me.child!==athlete.me.id)return
 const linked=d.permission?.granted&&athlete.familyLinks.find(g=>g.id===d.me.id&&g.shared)
 if(day)familyDigest(d,day,linked)
 const upcoming=d.events.filter(e=>!e.cancelled&&!e.started&&!e.closed)
 const next=upcoming.find(e=>e.kind==='Dual')
 const bus=upcoming.find(e=>e.travel&&e.travel!=='No group travel')
 const read=bus?.answers.some(a=>a.actor===d.me.id&&a.answer==='Acknowledged')
 const pending=d.notices.filter(n=>n.kind==='announce'&&n.ack==null)
 const live=d.events.find(e=>e.started&&!e.pastDay&&!e.cancelled&&e.kind==='Dual')
 const scores=linked?.shareResults?ownCourts(athlete):[]
 const finals=linked?.shareResults?athlete.events.filter(e=>!e.cancelled&&e.dual?.final&&e.dual.lines.length).reverse():[]
 const section=document.createElement('section')
 const card=(key,label,title,note)=>'<button type="button" data-family="'+key+'"><small>'+esc(label)+'</small><b>'+esc(title)+'</b><span>'+esc(note)+'</span></button>'
 section.className='familyHub'
 section.innerHTML='<small>Family · '+esc(d.child)+'</small>'+
  (live&&(scores.length||live.rainDelay)?'<div class="familyLive"><small>'+(live.rainDelay?'Rain delay':'Match Day')+' · '+esc(live.venue)+'</small><h3>'+esc(live.title)+'</h3><p>'+esc(scores.join(' · '))+'</p></div>':'')+
  (next?card('match','Next match',next.title,schoolTime(next.starts)+' · '+next.venue):'')+
  (bus?card('travel','Transportation',bus.title,(read?'Travel reviewed · ':'Review travel · ')+travelLabel(bus)):'')+
  card('updates','Announcements',pending.length?pending.length+' to review':'Caught up',pending[0]?.preview?.title||pending[0]?.body||'Team updates')+
  (linked&&d.snapshot?card('progress','Shared progress',d.snapshot.skills.join(' · ')||'Season snapshot',
    d.snapshot.drills+(d.snapshot.drills===1?' drill':' drills')+' completed · '+d.snapshot.awards+(d.snapshot.awards===1?' award':' awards')):'')+
  (finals.length?'<details><summary>Recent results · '+finals.length+'</summary>'+finals.map(e=>'<p><b>'+esc(e.title)+'</b><br>'+esc(e.dual.lines.map(l=>l.format+' '+l.number+' · '+l.result+(l.games?' · '+l.games:'')).join(' / '))+'</p>').join('')+'</details>':'')
 section.onclick=e=>{
  const key=e.target.closest('[data-family]')?.dataset.family
  if(!key)return
  if(key==='progress')return document.querySelector('.schoolDock [value=Progress]').click()
  document.querySelector('.schoolDock [value='+(key==='match'?'Calendar':'Updates')+']').click()
  const target=key==='match'?'[data-event-link="'+next.id+'"]':key==='travel'?'[data-bus="'+bus.id+'"],[data-reviewed="'+bus.id+'"]':'[data-confirm]'
  const link=document.querySelector('.schoolPage '+target)
  link?.focus({preventScroll:true})
  link?.closest('article').scrollIntoView({block:'center'})
 }
 document.querySelector('.schoolToday').after(section)
}
