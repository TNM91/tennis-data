import {esc,drillGuide} from './ui.js'
import {playerSessions,ratingName} from './courtside.js'
import {practiceTrends} from './practice-summary.mjs'

function profile(d,player){
 const sessions=playerSessions(d,player.id)
 const notes=sessions.flatMap((rows,i)=>rows.map(r=>({...r,practice:i+1}))).reverse()
 const records=d.records.filter(r=>r.student===player.id)
 const skills=records.filter(r=>r.skill)
 const latest=(rows,key)=>rows.filter((r,i)=>rows.findIndex(x=>x[key]===r[key])===i)
 const current=latest(notes,'station')
 const drill=id=>d.drills.find(x=>x.id===id)
 const title=id=>esc(drill(id)?.title??'Practice drill')
 const strengths=[...latest(skills,'skill').filter(r=>d.development.levels.indexOf(r.level)>=2).map(r=>esc(r.skill)),
  ...current.filter(r=>r.rating===2).map(r=>title(r.station))]
 const focus=current.find(r=>r.rating<2)
 const goal=focus?focus.cue:skills[0]?.body
 const awards=[...notes.filter(r=>r.honor).map(r=>[r.honor,'Practice '+r.practice]),
  ...records.filter(r=>r.kind==='Award').concat(d.championships.filter(r=>r.student===player.id)).map(r=>[r.honor,r.body])]
 const pending=practiceTrends(sessions,[]).pending
 const assigned=records.filter(r=>r.kind==='Assignment'&&r.drill&&!r.completed)
 const drills=new Set([...pending.map(r=>r.follow),...assigned.map(r=>r.drill)])
 const assessment=skills.map(r=>'<article><small>'+esc(r.skill)+'</small><b>'+esc(r.level)+'</b><p>'+esc(r.body)+'</p></article>')
 const history=notes.map(r=>'<article><small>Practice '+r.practice+' · '+ratingName(r.rating)+'</small><b>'+title(r.station)+'</b><p>'+esc(r.cue)+'</p></article>')
 const practices=sessions.filter(s=>s.length).length
 const total=notes.length+skills.length
 const result=d.matchDay.personal[player.id]
 return '<section class="developmentHero"><small>'+esc(d.season)+' · Development</small><h2>'+esc(player.display)+'</h2>'+
  '<p>'+practices+(practices===1?' practice':' practices')+' rated · '+total+(total===1?' evaluation':' evaluations')+'</p>'+
  (result?'<p class="playerRecord">Singles '+result.Singles.Won+'–'+result.Singles.Lost+' · Doubles '+result.Doubles.Won+'–'+result.Doubles.Lost+'</p>':'')+
  (strengths.length?'<small>Match ready</small><p>'+strengths.join(' · ')+'</p>':'')+'</section>'+
  '<section class="developmentGoal"><small>Next goal'+(focus?' · '+title(focus.station):skills.length?' · '+esc(skills[0].skill):'')+'</small>'+
  '<p>'+esc(goal||'A coach can set a focus at the next evaluation.')+'</p></section>'+
  '<details open><summary>Assigned drills · '+drills.size+'</summary>'+
  ([...drills].map(id=>'<article>'+(drill(id)?drillGuide(drill(id)):'<b>Ask your coach for the drill details.</b>')+
   (pending.some(r=>r.follow===id)?'<p>Ready for a coach check-in</p>':'')+
   assigned.filter(r=>r.drill===id).map(r=>'<p>'+esc(r.body)+'</p>').join('')+'</article>').join('')||'<p>No drills due.</p>')+'</details>'+
  '<details><summary>Evaluation history · '+(notes.length+skills.length)+'</summary>'+
  (history.length?'<h3>Practice ratings</h3>'+history.join(''):'')+
  (assessment.length?'<h3>Season assessments</h3>'+assessment.join(''):'')+
  (!notes.length&&!skills.length?'<p>No evaluations yet.</p>':'')+'</details>'+
  '<details><summary>Awards · '+awards.length+'</summary>'+
  (awards.map(([honor,body])=>'<article><b>'+esc(honor)+'</b><p>'+esc(body||'Season honor')+'</p></article>').join('')||'<p>No awards yet.</p>')+'</details>'
}

export function openDevelopment(d,id,people=d.roster){
 const coach=d.me.role==='coach'&&d.supervised
 const roster=coach?people:d.me.role==='athlete'?[d.me]:[]
 if(!roster.some(m=>m.id===id))return
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard playerDevelopment'
 dialog.setAttribute('aria-label','Player development')
 dialog.innerHTML='<header><small>Player profile</small><button type="button">Close</button></header>'+
  (coach?'<select aria-label="View player">'+roster.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.display)+'</option>').join('')+'</select>':'')+
  '<div class="developmentBody"></div>'
 const show=value=>{
  const player=roster.find(m=>m.id===value)
  if(!player)return
  dialog.querySelector('.developmentBody').innerHTML=profile(d,player)
  dialog.scrollTop=0
 }
 if(coach){
  const picker=dialog.querySelector('select')
  picker.value=id
  picker.onchange=()=>show(picker.value)
 }
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog)
 show(id)
 dialog.showModal()
}
