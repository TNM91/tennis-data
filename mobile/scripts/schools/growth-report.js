import {esc,drillGuide} from './ui.js'
import {playerSessions} from './courtside.js'
import {playerInsights,targets} from './player-insights.mjs'
import {seasonStats,recordLabel} from './season-stats.mjs'
import {honors} from './celebration.js'

export function growthReport(view,player){
 const id=player.id
 const data=playerInsights(view,id,playerSessions(view,id))
 if(!data)return ''
 const {trends,current}=data
 const stats=seasonStats(view,id)
 const awards=honors(view,id)
 const best=trends.filter(t=>t.now>=t.levels.indexOf('Match ready'))
 const work=trends.filter(t=>!best.includes(t)).sort((a,b)=>a.now-b.now)
 const target=targets.find(([title])=>title===work[0]?.title)
 const assigned=view.records.find(r=>r.student===id&&r.kind==='Assignment'&&r.drill&&!r.completed)
 const drill=!current&&!assigned&&target?view.drills.find(x=>x.id===target[1]):data.drill
 const cue=target&&drill?.id===target[1]&&!current&&!assigned?target[2]:data.cue
 const label=record=>record.played?recordLabel(record):'—'
 const marks=stats.attendance
 const summary=list=>esc(list.slice(0,3).map(t=>t.title).join(' · '))
 return '<section class="reportFace"><small>'+esc(view.season)+' · Player report</small><h2>'+esc(player.display)+'</h2>'+
  '<div class="autoMetrics"><span><b>'+label(stats.singles)+'</b>Singles</span><span><b>'+label(stats.doubles)+'</b>Doubles</span><span><b>'+(marks.total?marks.present+'/'+marks.total:'—')+'</b>Practices</span></div></section>'+
  '<div class="reportTakeaways"><div><small>Strengths</small><b>'+(summary(best)||'No match-ready ratings yet')+'</b></div>'+
  '<div><small>Work on next</small><b>'+esc(current?.skill||drill?.title||work[0]?.title||'Set a skill baseline')+'</b></div></div>'+
  '<section class="reportTrends"><h3>Skill progression</h3>'+
  (trends.map(t=>'<div><b>'+esc(t.title)+'</b><span>'+esc(t.direction)+'</span><p>'+
   (t.prev!=null?esc(t.levels[t.prev])+' → ':'')+esc(t.levels[t.now])+'</p></div>').join('')||'<p>Rate a drill to start tracking improvement.</p>')+'</section>'+
  '<section class="reportDrill"><small>'+(current?'Coach goal':assigned?'Assigned drill':'Recommended drill')+'</small>'+
  (drill?'<p>'+esc(cue||drill.focus)+'</p>'+drillGuide(drill):'<p>Choose a goal at the next practice.</p>')+
  '<button type="button" data-report-goal>'+(view.me.role==='coach'?'Review goal & drill':'View my goal')+' ›</button></section>'+
  (awards.length?'<div class="awardRibbon">'+esc(awards[0].honor)+' · '+awards.length+' earned</div>':'')
}
