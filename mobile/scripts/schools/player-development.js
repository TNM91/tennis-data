import {esc,drillGuide} from './ui.js'
import {playerSessions,ratingName} from './courtside.js'
import {practiceTrends} from './practice-summary.mjs'
import {changeGoal,targets,playerInsights} from './player-insights.mjs'
import {formStrip,honors} from './celebration.js'
import {seasonStats,recordLabel} from './season-stats.mjs'
import {seasonView} from './match-season.mjs'

function dashboard(d,id,sessions){
 const {trends,current,drill,cue,feedback}=playerInsights(d,id,sessions)
 const coach=d.me.role==='coach'&&d.supervised
 const stage={assigned:'Coach goal',practiced:'Practiced · Ready for review',reviewed:'Reviewed by coach'}
 const btn=(key,title)=>'<button type="button" data-goal="'+key+'">'+esc(title)+'</button>'
 const options=targets.filter(([,station])=>d.drills.some(r=>r.id===station)).map(([skill,station,goal])=>
  '<label class="check"><input type="radio" value="'+station+'" name="goal"><span><b>'+esc(skill)+'</b>'+esc(goal)+'</span></label>').join('')
 const action=coach?'<details class="goalChoices"><summary>'+(current?'Change goal':'Set player goal')+'</summary>'+options+
  btn('assign','Assign goal & drill')+(current?btn('remove','Remove current goal'):'')+'</details>':''
 const status=current?.stage==='assigned'&&!coach?btn('practice','Mark practiced'):current?.stage==='practiced'&&coach?btn('review','Mark reviewed'):''
 const markers=trends.map(t=>{
  const levels=t.levels
  const ratings=t.values.map(v=>levels[v]).join(' → ')
  return '<div class="trendRow"><div><b>'+esc(t.title)+'</b><small>'+esc(t.direction)+'</small></div>'+
   '<div class="levelTicks" aria-hidden="true">'+levels.map((_,n)=>'<i class="'+(n<=t.now?'filled':'')+'"></i>').join('')+'</div>'+
   '<p>'+esc(ratings)+'</p></div>'
 }).join('')
 return '<section class="goalPanel"><small>'+(current?stage[current.stage]:'Next focus')+'</small>'+
  '<h3>'+esc(cue||'Set a baseline at the next practice.')+'</h3>'+
  (drill?'<small>'+(current?'Goal drill':'Recommended drill')+' · '+drill.minutes+' min</small>'+drillGuide(drill):'')+
  status+action+'</section>'+
  (feedback?'<section class="coachCue"><small>Latest coach feedback</small><p>'+esc(feedback)+'</p></section>':'')+
  '<section class="growthPanel"><h3>Skill trends</h3>'+(markers||'<p>No ratings yet. Rate a drill in practice to start tracking it.</p>')+'</section>'
}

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
 const awards=honors(d,player.id).map(r=>[r.honor,r.body])
 const pending=practiceTrends(sessions,[]).pending
 const assigned=records.filter(r=>r.kind==='Assignment'&&r.drill&&!r.completed)
 const drills=new Set([...pending.map(r=>r.follow),...assigned.map(r=>r.drill)])
 const assessment=skills.map(r=>'<article><small>'+esc(r.skill)+'</small><b>'+esc(r.level)+'</b><p>'+esc(r.body)+'</p></article>')
 const history=notes.map(r=>'<article><small>Practice '+r.practice+' · '+ratingName(r.rating)+'</small><b>'+title(r.station)+'</b><p>'+esc(r.cue)+'</p></article>')
 const practices=sessions.filter(s=>s.length).length
 const total=notes.length+skills.length
 const junior=d.me.role==='coach'&&!d.roster.some(m=>m.id===player.id)
 const stats=seasonStats(junior?seasonView(d,1):d,player.id)
 return '<section class="developmentHero '+esc(d.profile.palette)+'"><small>'+esc(d.season)+' · Development</small><h2>'+esc(player.display)+'</h2>'+
  '<div class="recordStats"><span>Singles<b>'+recordLabel(stats.singles)+'</b></span><span>Doubles<b>'+recordLabel(stats.doubles)+'</b></span><span>Honors<b>'+awards.length+'</b></span></div>'+
  formStrip(stats)+
  '<p>'+(practices?practices+(practices===1?' practice':' practices')+' rated · ':'')+total+(total===1?' evaluation':' evaluations')+'</p>'+
  (awards.length?'<div class="awardRibbon">'+esc(awards[0][0])+'</div>':'')+
  (strengths.length?'<small>Match ready</small><p>'+strengths.join(' · ')+'</p>':'')+'</section>'+
  dashboard(d,player.id,sessions)+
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

export function openDevelopment(d,id,people=d.roster,onClose){
 const coach=d.me.role==='coach'&&d.supervised
 const roster=coach?people:d.me.role==='athlete'?[d.me]:[]
 if(!roster.some(m=>m.id===id))return
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard playerDevelopment'
 dialog.setAttribute('aria-label','Player development')
 dialog.innerHTML='<header><small>Player profile</small><button type="button">Close</button></header>'+
  (coach?'<select aria-label="View player">'+roster.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.display)+'</option>').join('')+'</select>':'')+
  '<div class="developmentBody"></div>'
 let active=id
 const body=dialog.querySelector('.developmentBody')
 const show=value=>{
  const player=roster.find(m=>m.id===value)
  if(!player)return
  active=value
  body.innerHTML=profile(d,player)
  const assign=body.querySelector('[data-goal=assign]')
  if(assign)assign.disabled=true
  dialog.scrollTop=0
 }
 body.onchange=e=>{
  if(coach&&e.target.name==='goal')body.querySelector('[data-goal=assign]').disabled=false
 }
 body.onclick=e=>{
  const command=e.target.closest('[data-goal]')?.dataset.goal
  if(!command)return
  const value=command==='assign'?body.querySelector('[name=goal]:checked')?.value:command
  if(!changeGoal(d,active,value))return
  document.querySelector('.coachPriorities')?.dispatchEvent(new Event('goalchange'))
  show(active)
  const feedback=body.querySelector('.goalPanel')
  feedback.tabIndex=-1
  feedback.focus({preventScroll:true})
 }
 if(coach){
  const picker=dialog.querySelector('select')
  picker.value=id
  picker.onchange=()=>show(picker.value)
 }
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.onclose=()=>{dialog.remove();onClose?.()}
 document.body.append(dialog)
 show(id)
 dialog.showModal()
}
