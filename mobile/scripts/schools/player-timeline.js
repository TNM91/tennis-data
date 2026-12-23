import {drillGuide,esc} from './ui.js'
import {meter,playerSessions,ratingName} from './courtside.js'
import {honors} from './celebration.js'
import {squadsFor,squadLabels} from './program-shell.js'
import {combinedRoster} from './school-roster.mjs'
import {playerTimeline} from './player-timeline.mjs'
import {conferenceFor,conferenceState} from './player-conference.mjs'
import {conferenceLabels} from './player-conference.js'

const labels={Goals:'Goal',Feedback:'Coach feedback',Matches:'Match',Attendance:'Attendance',Drills:'Drill',Awards:'Award',Tryouts:'Placement'}
function entry(d,row){
 const status=row.status??ratingName(row.rating)
 const title=row.kind==='Tryouts'?squadLabels[row.side]:row.title
 const drill=row.station&&d.drills.find(item=>item.id===row.station)
 const label=row.kind==='Feedback'&&drill?'Follow-up drill':''
 return '<li data-activity="'+row.kind+'"><div class="historyLabel"><small>'+labels[row.kind]+'</small>'+
  (status?'<span>'+esc(status)+'</span>':'')+'</div><b>'+esc(title)+'</b>'+
  (row.detail?'<p>'+esc(row.detail)+'</p>':'')+(row.context?'<p class="historyContext">'+esc(row.context)+'</p>':'')+
  (row.measure?meter(row.measure.hits,row.measure.total,row.measure.needed):'')+
  (drill?(label?'<small>'+label+'</small>':'')+drillGuide(drill):'')+
  (row.active?'<button type="button" data-view-goal>View goal ›</button>':'')+'</li>'
}

export function showTimeline(host,d,id,initialFilter=''){
 const coach=d.me.role==='coach'&&d.supervised
 const squads=coach?squadsFor(d,combinedRoster(d).slice(d.roster.length)):[]
 const groups=playerTimeline(d,id,{sessions:playerSessions(d,id),awards:honors(d,id),squads})
 const plan=conferenceFor(d,id)
 const state=conferenceState(d,id)
 const status=!coach&&state==='proposed'?'Review goal':conferenceLabels[state]
 const shortcut=plan?'<button type="button" data-view-conference>Midseason · '+esc(status)+' ›</button>':''
 if(!groups.length){
  host.innerHTML=shortcut+'<p class="historyEmpty">No season activity yet. Results, practice feedback and awards will appear here.</p>'
  return
 }
 const filters=['Matches','Feedback','Drills','Attendance','Awards','Tryouts']
 const matches=(row,key)=>!key||row.kind===key||key==='Drills'&&!!row.station
 const rows=groups.flatMap(group=>group.rows)
 const options=filters.map(key=>{
  const n=rows.filter(r=>matches(r,key)).length
  return n?'<option value="'+key+'">'+(key==='Drills'?'Goals &amp; drills':key)+' · '+n+'</option>':''
 })
 host.innerHTML=shortcut+'<label class="historyFilter">Show<select aria-label="Filter season timeline"><option value="">All activity · '+rows.length+
  '</option>'+options.join('')+'</select></label><div class="historyGroups" aria-live="polite"></div>'
 const list=host.querySelector('.historyGroups')
 function draw(key){
  list.innerHTML=groups.map(g=>{
   const items=g.rows.filter(r=>matches(r,key))
   return items.length?'<section><h3>'+esc(g.label)+'</h3><ul>'+items.map(r=>entry(d,r)).join('')+'</ul></section>':''
  }).join('')
 }
 const select=host.querySelector('select')
 select.onchange=e=>draw(e.target.value)
 if([...select.options].some(o=>o.value===initialFilter))select.value=initialFilter
 draw(select.value)
}
