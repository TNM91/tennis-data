import {esc,schoolTime} from './ui.js'
import {weekEvents,hasTravel,travelLabel,response} from './personal-week.mjs'
import {panel} from './program-shell.js'

// The digest consumes only guardian events and a permitted snapshot.
export function familyDigest(d,day,shared){
 if(!d.permission?.granted||d.me.role!=='guardian'||!d.me.child)return
 const events=weekEvents(d,day)
 const open=events.filter(e=>hasTravel(e)&&response(d,e)!=='Acknowledged')
 const notices=d.notices.filter(n=>n.kind==='announce'&&n.ack==null)
 const launch=document.createElement('button')
 launch.type='button'
 launch.className='familyDigest'
 launch.innerHTML='<span><small>Family week · Next 7 days</small><b>'+esc(d.child)+'’s schedule</b>'+
  '<span>'+events.length+' upcoming · '+(open.length+notices.length?open.length+notices.length+' to review':'Caught up')+'</span></span><strong>›</strong>'
 document.querySelector('.schoolToday').before(launch)
 launch.onclick=()=>{
  const host=panel('Family week')
  const action=(key,text)=>'<button type="button" data-digest="'+key+'">'+esc(text)+' ›</button>'
  const snap=shared&&d.snapshot
  host.innerHTML='<div class="labHeading"><small>Next 7 days</small><h2>'+esc(d.child)+'</h2><p>'+events.length+' event'+(events.length===1?'':'s')+' · '+(open.length===1?'1 travel reply due':open.length+' travel replies due')+'</p></div>'+
   (notices.length?action('updates','Review team updates · '+notices.length):'')+
   (events.map((e,i)=>'<div class="digestDate"><small>'+esc(schoolTime(e.starts))+'</small><h3>'+esc(e.title)+'</h3><p>'+esc(e.venue)+'</p>'+
    (hasTravel(e)?'<p>'+esc(travelLabel(e))+'</p>'+action('trip-'+i,open.includes(e)?'Review travel':'Travel reviewed'):action('date-'+i,'View on calendar'))+'</div>').join('')||'<p>No upcoming events this week.</p>')+
   (snap?'<div class="digestDate"><small>Shared progress · Season</small><h3>'+snap.awards+' award'+(snap.awards===1?'':'s')+' · '+snap.drills+' drill'+(snap.drills===1?'':'s')+'</h3>'+
    '<p>'+esc(snap.skills.join(' · '))+'</p>'+action('progress','View shared progress')+'</div>':'')
  host.onclick=e=>{
   const key=e.target.closest('[data-digest]')?.dataset.digest
   if(!key)return
   const item=events[Number(key.split('-')[1])]
   const date=key.startsWith('date-')
   host.closest('dialog').close()
   document.querySelector('.schoolDock [value='+(date?'Calendar':key==='progress'?'Progress':'Updates')+']').click()
   if(!item)return
   const link=[...document.querySelectorAll('.schoolPage [data-bus],.schoolPage [data-reviewed],.schoolPage [data-event-link]')].find(el=>
    (date?el.dataset.eventLink:el.dataset.bus||el.dataset.reviewed)===item.id)
   link?.focus({preventScroll:true})
   link?.scrollIntoView({block:'center'})
  }
 }
}
