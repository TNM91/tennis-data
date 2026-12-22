import {esc,drillGuide} from './ui.js'

// This fictional practice is scoped to the open demo. No student input or network writes.
const entries=new Map()
const past=[]
export function beginNextPractice(seen){
 past.push([...entries.values()].filter(r=>seen.has(r.player.id)))
 entries.clear()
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
export function playerButton(player,drill){
 const done=entries.has(key(player.id,drill.id))
 return '<button type="button" class="courtPlayer" data-player="'+esc(player.id)+'" data-station="'+esc(drill.id)+'" aria-label="'+(done?'Edit feedback for ':'Evaluate ')+esc(player.display)+'"><b>'+esc(player.display)+'</b><span aria-hidden="true">'+(done?'✓':'+')+'</span></button>'
}
export function evaluatePlayer(d,player,station,onSave){
 if(!d.supervised||d.me.role!=='coach'||!player||!station)return
 const id=key(player.id,station.id),old=entries.get(id)
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard courtReview'
 dialog.setAttribute('aria-labelledby','evaluationTitle')
 const options=(items,value)=>items.map(([v,title])=>'<option value="'+esc(v)+'" '+(value===v?'selected':'')+'>'+esc(title)+'</option>').join('')
 const cue=cues[station.id]||station.focus
 const otherAward=[...entries.values()].find(r=>r.player.id===player.id&&r.station!==station.id&&r.honor)
 dialog.innerHTML='<header><small>Courtside · Demo</small><button type="button" data-cancel>Cancel</button></header>'+
  '<h2 id="evaluationTitle">'+esc(player.display)+'</h2><p>'+esc(station.title)+'</p>'+
  '<fieldset><legend>How did it go?</legend>'+ratings.map((name,i)=>'<label><input type="radio" name="rating" value="'+i+'" '+(old?.rating===i?'checked':'')+'>'+name+'</label>').join('')+'</fieldset>'+
  '<label>Coaching cue<select name="cue">'+options([[cue,'Station technique'],['Recover to ready position after every rep.','Recovery'],['Call the target before you start.','Target selection'],['Keep the same tempo under pressure.','Tempo under pressure']],old?.cue)+'</select></label>'+
  '<p class="cueText"></p>'+
  '<label>Follow-up drill<select name="follow">'+options([['','No assignment'],...d.drills.map(r=>[r.id,r.title])],old?.follow??station.id)+'</select></label>'+
  (otherAward?'<p>Already recognized · '+esc(otherAward.honor)+'</p>':'<label>Practice award<select name="honor">'+options([['','No award'],...['Practice standout','Sportsmanship','Court leader'].map(v=>[v,v])],old?.honor)+'</select></label>')+
  '<p class="reviewHelp">Find feedback in Drills and recognition in Awards. A running clock stays on.</p>'+
  '<button type="button" data-save-feedback disabled>'+ (old?'Update feedback':'Save feedback')+'</button>'
 const save=dialog.querySelector('[data-save-feedback]')
 const value=name=>dialog.querySelector('[name='+name+']')?.value||''
 const rating=()=>dialog.querySelector('[name=rating]:checked')
 function update(){
  save.disabled=!rating()
  dialog.querySelector('.cueText').textContent=value('cue')
 }
 dialog.onchange=update
 update()
 dialog.querySelector('[data-cancel]').onclick=()=>dialog.close()
 save.onclick=()=>{
  if(!rating())return
  entries.set(id,{player,station:station.id,rating:Number(rating().value),cue:value('cue'),follow:value('follow'),honor:value('honor')})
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
