import {esc,schoolTime} from './ui.js'
import {seasonView,practicePick} from './match-season.mjs'
import {coachingWeek} from './coaching-week.mjs'
import {ratingName} from './courtside.js'
import {openDevelopment} from './player-development.js'
import {goalFor,matchPracticeGroups,matchProgress} from './player-insights.mjs'
import {squadsFor,squadLabels} from './program-shell.js'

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
  '<section class="weekGroup matchAssignments" hidden></section>'+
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
 const assignments=dialog.querySelector('.matchAssignments')
 let groups=[]
 function refreshGoals(){
  const priority={practiced:0,assigned:1,reviewed:2}
  const labels={practiced:'Ready for review',assigned:'Assigned',reviewed:'Reviewed'}
  const items=[...d.roster,...jv].map(player=>({player,goal:goalFor(d,player.id)}))
   .filter(({goal})=>goal?.match&&goal.match.day>=start&&goal.match.day<=today)
   .sort((a,b)=>priority[a.goal.stage]-priority[b.goal.stage])
  groups=matchPracticeGroups(d,squadsFor(d,jv),start,today)
  const practice=options.blocked?action('builder','Open current practice',options.blocked):groups.map((g,i)=>
   action('drill-'+i,(g.missing?'Choose partners':'Plan practice')+' · '+g.drill.title,
    squadLabels[g.side]+' · '+g.focus.map(p=>p.display).join(', '))).join('')
  assignments.hidden=!items.length
  assignments.innerHTML=items.length?'<h3>Match follow-ups · '+items.length+'</h3>'+items.map(({player,goal})=>{
   const progress=matchProgress(d,player.id,sessions)
   return action('follow-'+player.id,player.display,goal.skill+' · '+labels[goal.stage]+(progress?' · '+progress.summary:''))
  }).join('')+
   (groups.length?'<div class="matchPlans"><small>Practice from match goals</small>'+practice+'</div>':''):''
 }
 refreshGoals()
 dialog.onclick=e=>{
  const key=e.target.closest('[data-week]')?.dataset.week
  if(!key)return
  if(key==='attendance'||key==='priorities'){
   const target=dialog.querySelector('[data-jump="'+key+'"]')
   target.focus({preventScroll:true})
   target.scrollIntoView({block:'start'})
   return
  }
  if(key.startsWith('player-')||key.startsWith('follow-')){
   const id=key.slice(7)
   const view=jv.some(m=>m.id===id)?junior:d
   return openDevelopment(view,id,view.roster,refreshGoals)
  }
  if(key.startsWith('drill-')){
   const group=groups[Number(key.slice(6))]
   if(!group||options.blocked)return
   dialog.close()
   return options.practice(group)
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
