import {esc,schoolTime} from './ui.js'
import {seasonView,practicePick} from './match-season.mjs'
import {coachingWeek} from './coaching-week.mjs'
import {ratingName} from './courtside.js'
import {openDevelopment} from './player-development.js'

const date=value=>new Date(value+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'})
const action=(key,label,detail='')=>'<button type="button" data-week="'+esc(key)+'"><b>'+esc(label)+'</b>'+(detail?'<span>'+esc(detail)+'</span>':'')+'</button>'
export function coachingReport(d,jv,sessions,options){
 if(!d.supervised||d.me.role!=='coach')return
 const junior=seasonView({...d,roster:jv},1)
 const {start,today,end,teams,gains,attendance:a,upcoming}=coachingWeek(d,junior,sessions)
 const labels=['Varsity','JV']
 const plans=teams.map((team,i)=>team.duals.length?practicePick(team.duals[0].dual.lines,i?jv:d.roster):null)
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard weeklyReport'
 dialog.setAttribute('aria-label','Weekly coaching report')
 const marked=a.present+a.absent
 const changes=gains.map(({player,changes})=>action('player-'+player.id,player.display,changes.map(c=>
  c.skill+' · '+(c.ratings?c.ratings.map(ratingName).join(' → '):c.from+' → '+c.to)).join(' • '))).join('')
 const flags=a.concerns.map(({player,absent,late})=>action('player-'+player.id,player.display,
  [absent?absent+' missed':'',late?late+' late':''].filter(Boolean).join(' · '))).join('')
 dialog.innerHTML='<header><small>Coach only · '+esc(d.season)+'</small>'+action('close','Close')+'</header>'+
  '<h2>Weekly report</h2><p>'+date(start)+' – '+date(today)+' · Last 7 days</p>'+
  '<section class="weekScore"><small>Team performance · Final duals</small>'+
  teams.map((t,i)=>'<div><b>'+labels[i]+'</b><strong>'+(t.duals.length?t.won+'W · '+t.lost+'L · '+t.tied+'T':'No finals')+'</strong>'+
   (t.duals.length?'<span>'+t.for+' of '+(t.for+t.against)+' courts won</span>':'')+'</div>').join('')+
  action('recap','Season recap')+'</section>'+
  '<div class="weekShortcuts">'+action('attendance','Attendance',a.concerns.length?a.concerns.length+' to check on':'Review marks')+
  action('priorities','Week ahead',upcoming.length?upcoming.length+(upcoming.length===1?' event':' events'):'Practice ideas')+'</div>'+
  '<section class="weekGroup"><h3>Player improvements · '+gains.length+'</h3>'+
  (changes||'<p>No gains recorded yet. Rate the same skill again to compare.</p>')+'</section>'+
  '<section class="weekGroup" data-jump="attendance" tabindex="-1"><h3>Varsity attendance</h3><p>'+(marked?a.present+' of '+marked+' attended · '+Math.round(100*a.present/marked)+'%':'No attendance recorded')+
  ' · '+a.count+(a.count===1?' practice':' practices')+'</p>'+
  (a.excused||a.missing?'<p>Excluded · '+a.excused+' excused, '+a.missing+' unmarked</p>':'')+
  '<small>Follow up · 1+ absence or 2+ late arrivals</small>'+(flags||'<p>No recorded attendance concerns.</p>')+'</section>'+
  '<section class="weekGroup" data-jump="priorities" tabindex="-1"><small>Through '+date(end)+'</small><h3>Coming up</h3>'+
  (upcoming.map(({event,waiting},i)=>action('event-'+i,event.title,schoolTime(event.starts)+' · '+(waiting?waiting+' awaiting RSVP':'All replied'))+
   (event.id===options.away?.id?action('lineup','Review lineup',options.open?options.open+' varsity spots open':'Varsity lineup filled'):'')).join('')||'<p>No upcoming events scheduled.</p>')+
  '</section><section class="weekGroup"><h3>Practice priorities</h3>'+
  plans.map((plan,i)=>plan?'<p>'+labels[i]+' · '+esc(plan.reason)+'</p>'+action(options.blocked?'builder':'practice-'+i,d.drills.find(x=>x.id===plan.station).title,options.blocked?'Review current practice':plan.players.map(m=>m.display).join(' · ')):'').join('')+
  (options.blocked&&plans.some(Boolean)?'<p>'+esc(options.blocked)+'</p>':'')+
  (plans.some(Boolean)?'':'<p>Check the latest ratings to group players by skill.</p>')+
  action('teamDevelopment','Review training groups')+'</section>'
 dialog.onclick=e=>{
  const key=e.target.closest('[data-week]')?.dataset.week
  if(!key)return
  if(key==='attendance'||key==='priorities'){
   const target=dialog.querySelector('[data-jump="'+key+'"]')
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'start'})
   return
  }
  if(key.startsWith('player-')){
   const id=key.slice(7)
   return openDevelopment(jv.some(m=>m.id===id)?junior:d,id)
  }
  dialog.close()
  if(key==='close')return
  if(key.startsWith('practice-'))return options.practice(plans[Number(key.slice(9))])
  if(key.startsWith('event-')){
   const {event,waiting}=upcoming[Number(key.slice(6))]
   const card=document.getElementById('event-'+event.id)
   const target=(waiting&&card?.querySelector('.eventComms'))||card
   if(!target)return
   for(let parent=target;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true
   target.tabIndex=-1
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'start'})
   return
  }
  options.navigate(key)
 }
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog)
 dialog.showModal()
}
