import {esc} from './ui.js'
import {squadLabels} from './program-shell.js'
import {staffView,changeDuty} from './practice-duties.mjs'

const status={pending:'Awaiting reply',accepted:'Accepted',done:'Done',help:'Needs cover'}
export function dutySummary(view){
 if(!view)return ''
 if(view.help)return view.help===1?'Cover needed':view.help+' need cover'
 if(view.done===view.tasks.length)return 'All done'
 if(view.pending)return view.pending+' awaiting reply'
 return view.done+' of '+view.tasks.length+' done'
}
const action=(key,title)=>'<button type="button" data-duty-action="'+key+'">'+esc(title)+'</button>'
function row(task,d,actor){
 const own=task.owner===actor,lead=actor===d.me.id,done=task.status==='done'
 const picker=lead&&!done?'<label><span>Assigned to</span><select aria-label="Assign '+esc(task.title)+'" data-duty-owner>'+
  d.coaches.map(c=>'<option value="'+esc(c.id)+'"'+(task.owner===c.id?' selected':'')+'>'+esc(c.display)+'</option>').join('')+'</select></label>':''
 const progress=done?action('reopen','Undo completion'):task.status==='accepted'?action('finish','Mark done'):action('accept','Accept')
 const handoff=!lead&&['pending','accepted'].includes(task.status)?action('help','Need cover'):''
 const completedBy=lead&&done?'<p>Completed by '+esc(d.coaches.find(c=>c.id===task.owner)?.display??'staff')+'</p>':''
 return '<section class="dutyRow" data-duty="'+task.id+'" data-state="'+task.status+'">'+
  '<div><small>'+esc(task.phase)+'</small><strong>'+status[task.status]+'</strong></div>'+
  '<h3>'+esc(task.title)+'</h3><p>'+esc(task.detail)+'</p>'+picker+completedBy+
  (own?'<div class="dutyActions">'+progress+handoff+'</div>':'')+'</section>'
}

// A coach can preview a fictional assistant's checklist. No account or role changes.
export function practiceDuties(host,d,e,plan,when,back,refresh,fromOverview){
 const dialog=host.closest('dialog')
 let actor=d.me.id
 function draw(message='',focus='',top=0){
  const view=staffView(d,e,plan,actor)
  if(!view)return back()
  const people=d.coaches
  const names=people.map(c=>'<button type="button" data-duty-as="'+esc(c.id)+'" aria-pressed="'+(c.id===actor)+'">'+
   esc(c.display)+'<span>'+(c.id===d.me.id?'Lead coach':'Assistant')+'</span></button>').join('')
  const courts=view.courts.map(c=>'<span>'+squadLabels[c.side]+' · Court'+(c.numbers.length===1?' ':'s ')+c.numbers.join(', ')+'</span>').join('')
  const requests=view.lead?view.tasks.filter(t=>t.status==='help'):[]
  const cover=requests.map(t=>'<div class="coverRequest" data-duty="'+t.id+'"><span><small>Cover needed</small><b>'+esc(t.title)+'</b></span>'+action('take','I’ll cover')+'</div>').join('')
  const list=view.tasks.map(t=>row(t,d,actor)).join('')
  const note=view.lead?'Assign duties below. Change squad coaches in the practice plan.':'Assistant preview · Replies stay in this demo.'
  host.innerHTML='<div class="dutyNav">'+action('back',fromOverview?'‹ All practices':'‹ Practice plan')+'<small>Demo only</small></div>'+
   '<div class="dutyHero"><small>'+esc(when)+' CT</small><h2>Practice duties</h2><p>'+esc(e.title)+' · '+esc(e.venue)+'</p>'+
   '<div>'+courts+'</div></div><div class="programSwitch dutyViews" role="group" aria-label="Preview staff checklist">'+names+'</div>'+
   '<p class="dutyHint">'+note+'</p>'+
   '<div class="dutyProgress"><progress value="'+view.done+'" max="'+(view.tasks.length||1)+'" aria-label="Completed duties"></progress>'+
   '<b>'+view.done+' of '+view.tasks.length+' done</b></div>'+
   '<output role="status">'+esc(message)+'</output>'+cover+'<div class="dutyList">'+(list||'<p>No duties assigned for this practice.</p>')+'</div>'
  dialog.scrollTop=top
  const control=host.querySelector(focus||'[data-duty-action=back]')
  control?.focus({preventScroll:true})
 }
 function update(el,action,owner){
  const id=el.closest('[data-duty]').dataset.duty
  if(!changeDuty(d,e,plan,actor,id,action,owner))return
  const task=staffView(d,e,plan,actor).tasks.find(t=>t.id===id)
  const name=d.coaches.find(c=>c.id===owner)?.display
  const receipt=task.title+' · '+(name?'Assigned to '+name:status[task.status])
  refresh()
  draw(receipt,'.dutyRow[data-duty="'+id+'"] '+(owner?'select':'button'),dialog.scrollTop)
 }
 host.onchange=ev=>{
  if(ev.target.hasAttribute('data-duty-owner'))update(ev.target,'assign',ev.target.value)
 }
 host.onclick=ev=>{
  const button=ev.target.closest('button')
  if(!button)return
  if(button.dataset.dutyAction==='back')return back()
  if(button.dataset.dutyAction==='take')return update(button,'assign',d.me.id)
  if(button.dataset.dutyAs){
   actor=button.dataset.dutyAs
   return draw('','[data-duty-as][aria-pressed=true]')
  }
  if(button.dataset.dutyAction)update(button,button.dataset.dutyAction)
 }
 draw()
}
