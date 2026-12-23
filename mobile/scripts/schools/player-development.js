import {esc,drillGuide} from './ui.js'
import {playerSessions,ratingName,goalReadout} from './courtside.js'
import {passport} from './player-passport.js'
import {practiceTrends} from './practice-summary.mjs'
import {changeGoal,targets,playerInsights,goalFor} from './player-insights.mjs'
import {formStrip,honors} from './celebration.js'
import {seasonStats,recordLabel} from './season-stats.mjs'
import {seasonView} from './match-season.mjs'
import {showTimeline} from './player-timeline.js'
import {showConference} from './player-conference.js'
import {growthReport} from './growth-report.js'

function dashboard(d,id,sessions){
 const {trends,current,drill,cue,feedback,progress}=playerInsights(d,id,sessions)
 const coach=d.me.role==='coach'&&d.supervised
 const stage={assigned:'Coach goal',practiced:'Practiced · Ready for review',reviewed:'Reviewed by coach'}
 const btn=(key,title)=>'<button type="button" data-goal="'+key+'">'+esc(title)+'</button>'
 const options=targets.filter(([,station])=>d.drills.some(r=>r.id===station)).map(([skill,station,goal])=>
  '<label class="check"><input type="radio" value="'+station+'" name="goal"><span><b>'+esc(skill)+'</b>'+esc(goal)+'</span></label>').join('')
 const action=coach&&!(current?.match&&current.stage==='practiced')?'<details class="goalChoices"><summary>'+(current?'Change goal':'Set player goal')+'</summary>'+options+
  (current?.match?'<label class="check"><input type="checkbox" name="replaceMatchGoal"><span>Clear the match follow-up when I replace or remove this goal</span></label>':'')+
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
  (current?.match?'<div class="matchPraise"><small>'+esc(current.match.title+' · '+current.match.line)+'</small><b>What worked · '+esc(current.match.strength)+'</b></div>':'')+
  '<h3>'+esc(cue||'Set a baseline at the next practice.')+'</h3>'+goalReadout(progress)+
  (drill?'<small>'+(current?'Goal drill':'Recommended drill')+' · '+drill.minutes+' min</small>'+drillGuide(drill):'')+
  status+action+'</section>'+
  (feedback?'<section class="coachCue"><small>'+(current?.match?'Practice feedback':'Latest coach feedback')+'</small><p>'+esc(feedback)+'</p></section>':'')+
  '<section class="growthPanel"><h3>Skill trends</h3>'+(markers||'<p>No ratings yet. Rate a drill in practice to start tracking it.</p>')+'</section>'
}

function profile(d,player,view){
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
 const awards=honors(d,player.id)
 const pending=practiceTrends(sessions,[]).pending
 const assigned=records.filter(r=>r.kind==='Assignment'&&r.drill&&!r.completed)
 const drills=new Set([...pending.map(r=>r.follow),...assigned.map(r=>r.drill)])
 const assessment=skills.map(r=>'<article><small>'+esc(r.skill)+'</small><b>'+esc(r.level)+'</b><p>'+esc(r.body)+'</p></article>')
 const history=notes.map(r=>'<article><small>Practice '+r.practice+' · '+ratingName(r.rating)+'</small><b>'+title(r.station)+'</b><p>'+esc(r.cue)+'</p></article>')
 const practices=sessions.filter(s=>s.length).length
 const total=notes.length+skills.length
 const stats=seasonStats(view,player.id)
 return '<section class="developmentHero '+esc(d.profile.palette)+'"><small>'+esc(d.season)+' · Development</small><h2>'+esc(player.display)+'</h2>'+
  '<div class="recordStats"><span>Singles<b>'+recordLabel(stats.singles)+'</b></span><span>Doubles<b>'+recordLabel(stats.doubles)+'</b></span><span>Honors<b>'+awards.length+'</b></span></div>'+
  formStrip(stats)+
  '<p>'+(practices?practices+(practices===1?' practice':' practices')+' rated · ':'')+total+(total===1?' evaluation':' evaluations')+'</p>'+
  (awards.length?'<div class="awardRibbon">'+esc(awards[0].honor)+'</div>':'')+
  (strengths.length?'<small>Match ready</small><p>'+strengths.join(' · ')+'</p>':'')+'</section>'+
  dashboard(d,player.id,sessions)+
  '<details open><summary>'+(goalFor(d,player.id)?.match?'Other assignments':'Assigned drills')+' · '+drills.size+'</summary>'+
  ([...drills].map(id=>'<article>'+(drill(id)?drillGuide(drill(id)):'<b>Ask your coach for the drill details.</b>')+
   (pending.some(r=>r.follow===id)?'<p>Ready for a coach check-in</p>':'')+
   assigned.filter(r=>r.drill===id).map(r=>'<p>'+esc(r.body)+'</p>').join('')+'</article>').join('')||'<p>No drills due.</p>')+'</details>'+
  '<details><summary>Evaluation history · '+(notes.length+skills.length)+'</summary>'+
  (history.length?'<h3>Practice ratings</h3>'+history.join(''):'')+
  (assessment.length?'<h3>Season assessments</h3>'+assessment.join(''):'')+
  (!notes.length&&!skills.length?'<p>No evaluations yet.</p>':'')+'</details>'+
  '<details><summary>Awards · '+awards.length+'</summary>'+
  (awards.map(a=>'<article'+(a.practice&&a.key?' data-earned="'+esc(a.key)+'" tabindex="-1"':'')+'><b>'+esc(a.honor)+'</b><p>'+esc(a.body||'Season honor')+'</p></article>').join('')||'<p>No awards yet.</p>')+'</details>'
}

export function openDevelopment(d,id,people=d.roster,onClose,medal,initial='overview',initialFilter=''){
 const coach=d.me.role==='coach'&&d.supervised
 const roster=coach?people:d.me.role==='athlete'?[d.me]:[]
 if(!roster.some(m=>m.id===id))return
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard playerDevelopment'
 dialog.setAttribute('aria-label','Player development')
 dialog.innerHTML='<header><small>Player profile</small><button type="button">Close</button></header>'+
  (coach?'<select aria-label="View player">'+roster.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.display)+'</option>').join('')+'</select>':'')+
  '<div class="profileSwitch" role="group" aria-label="Player view"><button type="button" data-profile-view="overview" aria-pressed="true">Overview</button>'+
  '<button type="button" data-profile-view="timeline" aria-pressed="false">Timeline</button>'+
  (d.supervised?'<button type="button" data-profile-view="report" aria-pressed="false">Report</button><button type="button" data-profile-view="conference" aria-pressed="false">Conference</button>':'')+'</div>'+
  '<div class="developmentBody"></div><div class="playerHistory" hidden></div><div class="playerConference" hidden></div><div class="growthReport" hidden></div>'
 let active=id,view=d,mode=d.supervised?initial:'overview'
 const body=dialog.querySelector('.developmentBody')
 const history=dialog.querySelector('.playerHistory')
 const conference=dialog.querySelector('.playerConference')
 const report=dialog.querySelector('.growthReport')
 report.onclick=e=>{if(e.target.closest('[data-report-goal]'))viewGoal()}
 const tabs=dialog.querySelector('.profileSwitch')
 if(coach){
  const launch=document.createElement('button')
  launch.className='passportLink'
  launch.type='button'
  launch.textContent='Player passport ›'
  launch.onclick=()=>passport(view,roster.find(m=>m.id===active),()=>viewGoal())
  tabs.before(launch)
 }
 const changeView=next=>{
  mode=next
  dialog.classList.toggle('historyOpen',mode!=='overview')
  history.hidden=mode!=='timeline'
  report.hidden=mode!=='report'
  report.innerHTML=report.hidden?'':growthReport(view,roster.find(m=>m.id===active))
  conference.hidden=mode!=='conference'
  for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.profileView===mode))
  if(!history.hidden){
   showTimeline(history,view,active,initialFilter)
   initialFilter=''
  }
  else history.replaceChildren()
  if(!conference.hidden)showConference(conference,view,active,action=>{
   if(action==='overview')return viewGoal()
   if(action==='assign'){
    body.innerHTML=profile(d,roster.find(m=>m.id===active),view)
    updateChoices()
   }
   if(coach)document.querySelector('.coachPriorities')?.dispatchEvent(new Event('goalchange'))
   changeView('conference')
   const heading=conference.querySelector('h3')
   heading.focus({preventScroll:true})
   heading.scrollIntoView({block:'nearest'})
  })
  else conference.replaceChildren()
  dialog.scrollTop=0
 }
 tabs.onclick=e=>{
  const tab=e.target.closest('button')
  if(tab&&tab.getAttribute('aria-pressed')!=='true')changeView(tab.dataset.profileView)
 }
 function viewGoal(){
  changeView('overview')
  const goal=body.querySelector('.goalPanel')
  goal.tabIndex=-1
  goal.focus({preventScroll:true})
  goal.scrollIntoView({block:'start'})
 }
 history.onclick=e=>{
  if(e.target.closest('[data-view-goal]'))viewGoal()
  if(e.target.closest('[data-view-conference]')){
   changeView('conference')
   conference.querySelector('h3').focus({preventScroll:true})
  }
 }
 const updateChoices=()=>{
  const assign=body.querySelector('[data-goal=assign]')
  if(!assign)return
  const allowed=body.querySelector('[name=replaceMatchGoal]')?.checked??true
  assign.disabled=!allowed||!body.querySelector('[name=goal]:checked')
  const remove=body.querySelector('[data-goal=remove]')
  if(remove)remove.disabled=!allowed
 }
 const show=value=>{
  const player=roster.find(m=>m.id===value)
  if(!player)return
  active=value
  const junior=coach&&!d.roster.some(m=>m.id===active)
  view=junior?seasonView(d,1):d
  body.innerHTML=profile(d,player,view)
  changeView(mode)
  updateChoices()
  dialog.scrollTop=0
 }
 body.onchange=updateChoices
 body.onclick=e=>{
  const command=e.target.closest('[data-goal]')?.dataset.goal
  if(!command)return
  const value=command==='assign'?body.querySelector('[name=goal]:checked')?.value:command
  if(!changeGoal(d,active,value,body.querySelector('[name=replaceMatchGoal]')?.checked))return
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
 if(medal){
  const earned=[...body.querySelectorAll('[data-earned]')].find(row=>row.dataset.earned===medal)
  if(earned){
   earned.closest('details').open=true
   earned.focus({preventScroll:true})
   earned.scrollIntoView({block:'center'})
  }
 }
}
