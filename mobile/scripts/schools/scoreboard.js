import {esc,banner} from './ui.js'
import {panel,select,action,numbers,squadLabels} from './program-shell.js'
import {dualTotal} from './dual-score.mjs'
import {courtStatus} from './match-tools.js'
import {venues} from './schedule-change.mjs'
import {resumePlan,setWeather} from './match-weather.mjs'

export function scoreboard(d,event,state,jump){
 const host=panel('Live scores')
 const {lines,spots,paused}=state
 const active=lines.some(l=>l.result==='Pending')
 host.classList.add('scoreboard')
 const badge=paused?'Rain delay':active?'Match Day':'Final'
 const score=side=>{
  const rows=lines.filter(l=>l.side===side)
  if(!rows.length)return ''
  const total=dualTotal(rows)
  const ranked=line=>line.result!=='Pending'?3:spots.get(line.key).active?0:spots.get(line.key).wave?2:1
  const deciding=total.remaining===1&&total.won===total.lost
  return '<section class="scoreGroup"><div><h3>'+squadLabels[side]+'</h3><strong>'+total.score+'</strong></div>'+
   '<p>'+esc(total.label.replace(' in play',' remaining'))+'</p>'+
   rows.sort((a,b)=>ranked(a)-ranked(b)).map(l=>{
    const spot=spots.get(l.key)
    const label=spot?paused?'Paused':state.waiting?.has(l.key)?'Awaiting restart':courtStatus(spot):l.games?l.result:'Final'
    return '<button type="button" data-score-line="'+l.key+'" class="'+(spot&&deciding?'decider':l.result==='Lost'?'lostLine':'')+'">'+
     '<span><small>'+l.title+' · '+esc(label)+'</small><b>'+l.names+'</b></span><strong>'+esc(l.games||l.result)+'</strong></button>'
   }).join('')+'</section>'
 }
 host.innerHTML='<div></div><div class="scoreMeta"><small>'+badge+'</small>'+esc(state.venue??event.venue)+'</div>'+
  '<h2>'+esc(event.title)+'</h2>'+score(0)+score(1)+'<p>Tap a line to see the court and enter games.</p>'
 banner(host.firstChild,d,d.profile)
 host.querySelector('.school small').textContent='Team tennis'
 if(lines.some(l=>l.side===1))host.querySelector('.school p').textContent=d.season+' · Varsity + JV'
 host.onclick=e=>{
  const key=e.target.closest('[data-score-line]')?.dataset.scoreLine
  if(key){host.closest('dialog').close();jump(key)}
 }
}

export function weatherPanel(event,state,preview,done){
 const host=panel('Match conditions')
 const {paused}=state
 const current=state.venue??event.venue
 host.innerHTML='<h2>'+(paused?'Resume play':'Pause for rain')+'</h2><p>'+esc(event.title)+' · '+esc(current)+'</p>'+
  (paused?select('rainVenue','Resume at',venues,Math.max(0,venues.indexOf(current)))+select('rainCount','Available courts',numbers(12,1),state.count):'')+
  '<section class="subImpact" role="status"></section><p>'+(preview?'Rehearsal only. No team updates.':'The sample athlete and guardian will see an update to confirm. No messages leave the demo.')+'</p>'+
  action('weather',paused?'Resume match':'Pause all courts')
 const next=()=>resumePlan(state,venues[+host.querySelector('[name=rainVenue]').value],+host.querySelector('[name=rainCount]').value)
 function draw(){
  const rows=state.lines.filter(l=>l.result==='Pending'&&(state.locks.has(l.key)||state.waiting?.has(l.key)))
  const area=host.querySelector('.subImpact')
  const plan=paused?next():null
  area.innerHTML='<small>'+(paused?'Restart plan':'Scores stay in place')+'</small>'+
   (rows.length?rows.map(l=>'<p>'+squadLabels[l.side]+' · '+l.title+' · '+esc(l.games)+(plan?' → '+(plan.waiting.has(l.key)?'Next free court':'Court '+plan.locks.get(l.key)):'')+'</p>').join(''):'<p>No games in progress.</p>')+
   '<p>'+(paused?'Unstarted lines follow the court queue.':'Scoring and lineup edits will pause for both squads.')+'</p>'
 }
 host.onchange=draw
 host.querySelector('button').onclick=()=>{
  const plan=paused?next():null
  if(!setWeather(state,plan?.venue,plan?.count))return
  host.closest('dialog').close()
  done()
 }
 draw()
}
