import {esc,drillGuide,banner} from './ui.js'
import {panel,coachOnly} from './program-shell.js'
import {honors} from './celebration.js'
import {playerSessions} from './courtside.js'
import {playerInsights} from './player-insights.mjs'
import {seasonStats} from './season-stats.mjs'
import {practiceMinutes} from './court-time.mjs'
import {showPhoto} from './school-photo.js'

export function passport(d,player,goal){
 const id=player.id
 if(!coachOnly(d)&&!(d.me.role==='athlete'&&id===d.me.id))return
 const info=playerInsights(d,id,playerSessions(d,id))
 if(!info)return
 const {current,trends,drill,feedback}=info
 const drills=d.records.filter(r=>r.student===id&&r.kind==='Assignment'&&r.drill)
 const matches=seasonStats(d,id)
 const medals=honors(d,id)
 const played=practiceMinutes(id)
 const host=panel('Player passport')
 host.classList.add('academy','passport')
 host.innerHTML='<div class="passportTeam"></div>'+
  '<div class="campHero"><small>'+esc(d.season)+' · Development passport</small><h2>'+esc(player.display)+'</h2>'+
  '<div class="autoMetrics"><span><b>'+played.minutes+'</b>Practice min</span><span><b>'+(matches.singles.played+matches.doubles.played)+'</b>Matches</span><span><b>'+medals.length+'</b>Honors</span></div></div>'+
  '<section class="blockCard"><small>'+(current?'Season goal':'Next focus')+'</small><h3>'+esc(current?.skill??drill?.title??'Choose a goal with your coach')+'</h3>'+
   (info.progress?'<p>'+esc(info.progress.summary)+'</p>':'')+
   (feedback?'<b>Coach feedback</b><p>'+esc(feedback)+'</p>':'')+
   (drill?drillGuide(drill):'')+
   '<button type="button" class="campGo">'+(coachOnly(d)?'Review goal & assign':'View my goal')+' ›</button></section>'+
  '<section class="blockCard"><small>Progress by skill</small>'+
   (trends.map(t=>'<div class="passportTrend"><b>'+esc(t.title)+'</b><span>'+esc(t.direction)+'</span><div>'+t.values.map(v=>esc(t.levels[v])).join(' → ')+'</div></div>').join('')||'<p>Coach evaluations will appear here.</p>')+'</section>'+
  '<section class="blockCard"><small>Assigned drills · '+drills.filter(a=>a.completed).length+' of '+drills.length+' complete</small>'+
   (drills.map(a=>'<p>'+esc(d.drills.find(x=>x.id===a.drill)?.title??'Practice drill')+' · '+(a.completed?'Done':'To do')+'</p>').join('')||'<p>No assignments yet.</p>')+'</section>'+
  '<section class="blockCard passportHonors"><small>Season honors</small>'+
  (medals.map(m=>'<b>'+esc(m.honor)+'</b>').join('')||'<p>Earned awards will appear here.</p>')+'</section>'
 banner(host.firstElementChild,d,d.profile)
 showPhoto(host.firstElementChild,d.profile)
 host.querySelector('.campGo').onclick=()=>{host.closest('dialog').close();goal()}
}
