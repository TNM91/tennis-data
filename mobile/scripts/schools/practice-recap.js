import {esc,drillGuide} from './ui.js'
import {practiceSummary,practiceTrends} from './practice-summary.mjs'
import {coachNotes,coachHistory,ratingName} from './courtside.js'

export function practiceRecap(d,people,session,selected,readonly=false){
 if(d.me.role!=='coach'||!d.supervised)return ''
 const s=practiceSummary(people,session.seen,selected,coachNotes(d))
 const drill=id=>d.drills.find(x=>x.id===id)
 const names=rows=>esc(rows.map(m=>m.display).join(', '))
 const {reviewed,pending}=practiceTrends(coachHistory(d),s.notes)
 const trends=reviewed.length||pending.length?'<details class="playerTrends"><summary>Player progress · '+reviewed.length+' reviewed</summary>'+
  (reviewed.length?'<p>Latest ratings for the same drill, oldest first.</p>':'')+
  reviewed.map(r=>'<article><small>'+r.trend+(r.followUp?' · Follow-up':'')+'</small><h4>'+esc(r.player.display)+'</h4>'+
   '<b>'+esc(drill(r.station).title)+'</b><p>'+r.ratings.map(ratingName).join(' → ')+'</p>'+
   (r.rating<2?'<p>'+esc(r.cue)+'</p>':'')+'</article>').join('')+
  (pending.length?'<h4>Still to review · '+pending.length+'</h4><p>Rate these drills next time the players attend.</p>'+
   pending.map(r=>'<p><b>'+esc(r.player.display)+'</b> · '+esc(drill(r.follow).title)+'</p>').join(''):'')+'</details>':
  (s.notes.length?'<p>Rate the same drill at another practice to see player progress.</p>':'')
 const metric=(n,label)=>'<div><strong>'+n+'</strong>'+label+'</div>'
 const list=(title,rows,format)=>rows.length?'<details><summary>'+title+' · '+rows.length+'</summary>'+rows.map(format).join('')+'</details>':''
 const priority=s.priorities.length?s.priorities.slice(0,3).map((item,i)=>
  '<section class="practiceFocus"><small>Priority '+(i+1)+' · '+[item.needsReps?'Needs reps ('+item.needsReps+')':'',item.players.length>item.needsReps?'Building ('+(item.players.length-item.needsReps)+')':''].filter(Boolean).join(' · ')+'</small>'+
  drillGuide(drill(item.station))+'<p>'+names(item.players)+'</p></section>').join(''):
  '<p>'+(s.notes.length?'All recorded ratings were match ready. Try a pressure round next time.':'Rate a player during practice to get a drill recommendation.')+'</p>'
 const seconds=Math.floor(session.elapsed/1000)
 return '<section class="practiceRecap"><small>Practice complete</small><h2>Practice recap</h2>'+
  '<p>'+[seconds>=60?Math.floor(seconds/60)+' min':'',seconds%60||seconds===0?seconds%60+' sec':''].filter(Boolean).join(' ')+' · Coach only</p>'+
  '<div class="practiceNumbers">'+metric(s.attended.length+'/'+people.length,'Checked in')+metric(s.attended.length-s.unreviewed.length,'Evaluated')+metric(s.assignments.length,s.assignments.length===1?'Drill assigned':'Drills assigned')+metric(s.honors.length,s.honors.length===1?'Award':'Awards')+'</div>'+
  (readonly?'':'<button type="button" data-board="profiles">Player development</button>')+
  trends+'<h3>Next practice</h3>'+priority+
  (readonly?'':'<button type="button" data-board="nextPlan">Build next practice</button>')+
  list('Still to evaluate',s.unreviewed,m=>'<p>'+esc(m.display)+'</p>')+
  list('Assigned drills',s.assignments,r=>'<p><b>'+esc(r.player.display)+'</b></p>'+drillGuide(drill(r.follow)))+
  list('Recognition',s.honors,r=>'<p><b>'+esc(r.player.display)+'</b> · '+esc(r.honor)+'</p>')+
  list('Courtside feedback',s.notes,r=>'<div class="recapNote"><b>'+esc(r.player.display)+'</b><p>'+esc(drill(r.station).title)+' · '+esc(r.label)+'</p><p>'+esc(r.cue)+'</p>'+(readonly?'':'<button type="button" class="courtPlayer" data-player="'+esc(r.player.id)+'" data-station="'+esc(r.station)+'">Edit feedback</button>')+'</div>')+
  '<details><summary>Attendance · '+s.attended.length+' checked in</summary><p>Selected during practice · '+names(s.attended)+'</p>'+
  (s.left.length?'<p>Off court at finish · '+names(s.left)+'</p>':'')+
  (s.missing.length?'<p>No check-in · '+names(s.missing)+'</p>':'')+'</details>'+
  '<p>Demo only. Closing this workspace clears the recap.</p></section>'
}
