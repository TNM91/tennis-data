import {esc,drillGuide} from './ui.js'
import {matchCheck,matchProgress} from './player-insights.mjs'
import {practiceAchievements} from './practice-achievements.mjs'

// This fictional practice is scoped to the open demo. No student input or network writes.
const entries=new Map()
const past=[]
let finished=null
export function finishPractice(seen){
 finished=seen?new Set(seen):null
}
export function beginNextPractice(seen){
 past.push([...entries.values()].filter(r=>seen.has(r.player.id)))
 entries.clear()
 finished=null
}
function completed(){
 return finished?[...past,[...entries.values()].filter(r=>finished.has(r.player.id))]:past
}
export function playerMedals(d,id){
 return practiceAchievements(d,id,completed())
}
export function squadMedals(d){
 if(!d.supervised||d.me.role!=='coach')return []
 const sessions=completed()
 const players=new Map(sessions.flat().map(r=>[r.player.id,r.player]))
 return [...players.values()].flatMap(player=>practiceAchievements(d,player.id,sessions)
  .filter(m=>m.practice).map(m=>({...m,player}))).sort((a,b)=>b.practice-a.practice)
}
export function coachHistory(d){
 return d.me.role==='coach'&&d.supervised?past:[]
}
export const ratingName=n=>ratings[n]
export function playerSessions(d,id){
 if(!(d.me.role==='coach'&&d.supervised||d.me.role==='athlete'&&d.me.id===id))return []
 return [...past,[...entries.values()]].map(session=>session.filter(r=>r.player.id===id))
}
const key=(player,station)=>JSON.stringify([player,station])
const cues={
 'return-depth-lane':'Split as the server makes contact and aim deep through the middle.',
 'serve-1-partner':'Recover after the serve and hit the next ball to a big target.',
 'crosscourt-consistency':'Aim three feet inside the sideline and recover between shots.',
 'volley-ready-split':'Split before contact and keep the racquet in front.',
 'approach-volley-close':'Move through the approach and split before the passing shot.',
 '30-30-pressure-game':'Choose a target before the point and commit to the first shot.',
 'split-step-rhythm':'Land softly on the split and take one balanced recovery step.'
}
const ratings=['Needs reps','Building','Match ready']
export const meter=(n,total,needed)=>'<div class="repMeter" aria-hidden="true">'+Array.from({length:total},(_,i)=>
 '<i class="'+(i<n?'hit ':'')+(i+1===needed?'threshold':'')+'"></i>').join('')+'</div>'
export function goalReadout(progress){
 if(!progress)return ''
 const {label,latest,prior,needed,total,met,score}=progress
 const change=latest-prior
 return '<div class="goalReadout"><small>'+esc(label)+' · Target '+needed+'/'+total+'</small>'+
  '<div class="repScore"><strong>'+score+'</strong><b>'+(met?'Target met':(needed-latest)+' short')+'</b></div>'+
  meter(latest,total,needed)+'<p>'+(prior===undefined?'First recorded attempt':
   'Last time '+prior+'/'+total+' · '+(change===0?'Same result':Math.abs(change)+(change>0?' more':' fewer')))+'</p></div>'
}
function countPicker(goal,prior,old){
 const {total,needed,label}=goal.match
 return '<section class="repPicker"><small>Match goal · '+needed+'/'+total+'</small><p>'+esc(goal.cue)+'</p>'+
  '<label>'+esc(label)+'<select name="hits"><option value="">Not counted</option>'+
  Array.from({length:total+1},(_,i)=>'<option value="'+i+'" '+(old?.hits===i?'selected':'')+'>'+i+' of '+total+'</option>').join('')+
  '</select></label><div aria-live="polite" class="repPreview"></div>'+
  (prior?'<p>Last time · '+prior.score+'</p>':'')+'</section>'
}
export function playerButton(d,player,drill){
 const note=entries.get(key(player.id,drill.id))
 const goal=matchCheck(d,player.id,drill.id,note)
 const detail=goal?(Number.isInteger(note?.hits)?note.hits+'/'+goal.match.total:'Match goal'):''
 return '<button type="button" class="courtPlayer" data-player="'+esc(player.id)+'" data-station="'+esc(drill.id)+'" aria-label="'+(note?'Edit feedback for ':'Evaluate ')+esc(player.display)+(detail?' · '+detail:'')+'"><b>'+esc(player.display)+
  (detail?'<small>'+detail+'</small>':'')+'</b><span aria-hidden="true">'+(note?'✓':'+')+'</span></button>'
}
export function evaluatePlayer(d,player,station,onSave){
 if(!d.supervised||d.me.role!=='coach'||!player||!station)return
 const id=key(player.id,station.id),old=entries.get(id)
 const goal=matchCheck(d,player.id,station.id,old)
 const prior=goal&&matchProgress(d,player.id,past)
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard courtReview'
 dialog.setAttribute('aria-labelledby','evaluationTitle')
 const options=(items,value)=>items.map(([v,title])=>'<option value="'+esc(v)+'" '+(value===v?'selected':'')+'>'+esc(title)+'</option>').join('')
 const cue=cues[station.id]||station.focus
 const otherAward=[...entries.values()].find(r=>r.player.id===player.id&&r.station!==station.id&&r.honor)
 dialog.innerHTML='<header><small>Courtside · Demo</small><button type="button" data-cancel>Cancel</button></header>'+
  '<div class="reviewBody"><h2 id="evaluationTitle">'+esc(player.display)+'</h2><p>'+esc(station.title)+'</p>'+
  (goal?countPicker(goal,prior,old):'')+
  '<fieldset><legend>How did it go?</legend>'+ratings.map((name,i)=>'<label><input type="radio" name="rating" value="'+i+'" '+(old?.rating===i?'checked':'')+'>'+name+'</label>').join('')+'</fieldset>'+
  '<label>Coaching cue<select name="cue">'+options([[cue,'Station technique'],['Recover to ready position after every rep.','Recovery'],['Call the target before you start.','Target selection'],['Keep the same tempo under pressure.','Tempo under pressure']],old?.cue)+'</select></label>'+
  '<p class="cueText"></p>'+
  (goal?'<details class="reviewExtras"'+(old?.follow||old?.honor?' open':'')+'><summary>Extra drill &amp; award</summary>':'')+
  '<label>Follow-up drill<select name="follow">'+options([['',goal?'No extra drill':'No assignment'],...d.drills.map(r=>[r.id,r.title])],old?.follow??(goal?'':station.id))+'</select></label>'+
  (otherAward?'<p>Already recognized · '+esc(otherAward.honor)+'</p>':'<label>Practice award<select name="honor">'+options([['','No award'],...['Practice standout','Sportsmanship','Court leader'].map(v=>[v,v])],old?.honor)+'</select></label>')+
  '<p class="reviewHelp">Find feedback in Drills and recognition in Awards. A running clock stays on.</p>'+(goal?'</details>':'')+'</div>'+
  '<button type="button" data-save-feedback disabled>'+ (old?'Update feedback':'Save feedback')+'</button>'
 const save=dialog.querySelector('[data-save-feedback]')
 const value=name=>dialog.querySelector('[name='+name+']')?.value||''
 const rating=()=>dialog.querySelector('[name=rating]:checked')
 const hits=()=>value('hits')===''?null:Number(value('hits'))
 function update(){
  save.disabled=!rating()
  dialog.querySelector('.cueText').textContent=value('cue')
  if(goal){
   const {total,needed}=goal.match,n=hits()
   dialog.querySelector('.repPreview').innerHTML=n===null?'':meter(n,total,needed)+
    '<b>'+(n>=needed?'Target met':(needed-n)+' short of target')+'</b>'
  }
 }
 dialog.onchange=update
 update()
 dialog.querySelector('[data-cancel]').onclick=()=>dialog.close()
 save.onclick=()=>{
  if(!rating())return
  const count=goal?{goalId:goal.match.assignment,hits:hits()}:old?.goalId?{goalId:old.goalId,hits:old.hits}:{}
  entries.set(id,{player,station:station.id,rating:Number(rating().value),cue:value('cue'),follow:value('follow'),honor:value('honor'),...count})
  dialog.close()
  onSave()
 }
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog)
 dialog.showModal()
}
function visible(d,currentOnly=false){
 return [...(currentOnly?[]:past.flat()),...entries.values()].reverse().filter(r=>d.me.role==='coach'?d.supervised:d.me.role==='athlete'&&d.me.id===r.player.id)
}
export function coachNotes(d){
 return d.me.role==='coach'&&d.supervised?visible(d,true).map(r=>({...r,label:ratings[r.rating]})):[]
}
export function practiceFeedback(d){
 return visible(d).map(r=>{
  const drill=d.drills.find(x=>x.id===r.follow)
  return '<article class="practiceFeedback"><small>'+esc(d.me.role==='coach'?r.player.display:'Coach feedback')+' · '+ratings[r.rating]+'</small><h3>'+esc(d.drills.find(x=>x.id===r.station)?.title)+'</h3><p>'+esc(r.cue)+'</p>'+
   (drill?'<strong>Next drill</strong>'+drillGuide(drill):'')+'</article>'
 }).join('')
}
export function practiceHonors(d){
 return visible(d).filter(r=>r.honor).map(r=>'<details class="certificate practiceHonor"><summary>'+esc(r.player.display)+' · '+esc(r.honor)+'</summary><div class="diploma"><small>'+esc(d.school)+'</small><h2>'+esc(r.honor)+'</h2><p>Presented to</p><h3>'+esc(r.player.display)+'</h3><b>Combined practice</b></div></details>').join('')
}
