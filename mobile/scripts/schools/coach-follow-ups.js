import {esc} from './ui.js'
import {coachOnly,panel,squadLabels,squadsFor} from './program-shell.js'
import {openDevelopment} from './player-development.js'
import {playerSessions} from './courtside.js'
import {checkOff,filterFollowUps,followUps,reasons,reminderFor,scheduleReminder} from './coach-follow-ups.mjs'

const labels={all:'All follow-ups',due:'Due now',upcoming:'Upcoming',support:'Support'}
const date=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const read=(d,jv)=>followUps(d,squadsFor(d,jv),id=>playerSessions(d,id))
const option=(v,title)=>'<option value="'+esc(v)+'">'+esc(title)+'</option>'
const action=(key,title)=>'<button type="button" data-follow="'+key+'">'+title+'</button>'
const overdue=n=>n+(n===1?' day overdue':' days overdue')

export function refreshFollowUps(d,jv,button){
 if(!coachOnly(d)||!button)return
 const rows=read(d,jv)
 const {counts}=filterFollowUps(rows,'all','all')
 const late=rows.filter(r=>r.items.some(i=>i.late)).length
 const detail=late?late+' overdue · '+counts.upcoming+' upcoming':counts.due+' due now · '+counts.support+' for support'
 button.innerHTML='<b>Player follow-ups</b><span>'+detail+'</span>'
}

export function openFollowUps(d,jv,onChange){
 if(!coachOnly(d))return
 const host=panel('Coach only'),dialog=host.closest('dialog')
 host.classList.add('followBoard')
 const find=s=>host.querySelector(s)
 const roster=squadsFor(d,jv).flat().sort((a,b)=>a.display.localeCompare(b.display))
 let side='all',bucket='all',visible=[],undo=null
 function editor(id,restore){
  const form=panel('Coach reminder'),sheet=form.closest('dialog')
  form.classList.add('followEditor')
  form.innerHTML='<h2>Plan a check-in</h2><label>Player<select name="athlete">'+roster.map(p=>option(p.id,p.display)).join('')+'</select></label>'+
   '<label>Focus<select name="reason">'+reasons.map(title=>option(title,title)).join('')+'</select></label>'+
   '<label>School date<input type="date" name="day" min="'+esc(d.schoolDay)+'" required></label>'+
   '<p class="reminderHint"></p><button type="button" data-save-reminder></button>'+
   '<p>Private to you in this demo. No invitations or calendar events are sent.</p><output role="status"></output>'
  const who=form.querySelector('[name=athlete]'),reason=form.querySelector('[name=reason]'),day=form.querySelector('[name=day]')
  const save=form.querySelector('[data-save-reminder]'),message=form.querySelector('output')
  let previous
  function load(){
   previous=reminderFor(d,who.value)
   reason.value=previous?.reason??(id?'Practice check-in':reasons[0])
   day.value=previous&&previous.date>d.schoolDay?previous.date:d.schoolDay
   form.querySelector('.reminderHint').textContent=previous?'Updates the reminder for '+date(previous.date)+'.':''
   save.textContent=previous?'Update check-in':'Save check-in'
   message.textContent=''
  }
  who.value=id||roster.find(p=>side==='all'||squadsFor(d,jv)[Number(side)].some(m=>m.id===p.id))?.id||roster[0].id
  who.onchange=load
  load()
  save.onclick=()=>{
   if(!day.checkValidity()){message.textContent='Choose '+date(d.schoolDay)+' or a later date.';day.focus();return}
   if(!scheduleReminder(d,who.value,previous,day.value,reason.value)){
    message.textContent='This reminder changed. Reopen it to check the date.'
    return
   }
   sheet.close()
   undo=null
   const next=day.value===d.schoolDay?'due':'upcoming'
   if(bucket!=='all'&&bucket!==next)bucket=next
   if(side!=='all'&&!squadsFor(d,jv)[Number(side)].some(p=>p.id===who.value))side='all'
   draw(who.selectedOptions[0].textContent+' · '+date(day.value))
   onChange()
   focusPlayer(who.value)
  }
  sheet.addEventListener('close',()=>{if(!find('.followReceipt')&&restore?.isConnected)restore.focus({preventScroll:true})},{once:true})
 }
 function focusPlayer(id){
  const index=visible.findIndex(row=>row.player.id===id)
  const target=find('[data-follow-row="'+index+'"] .followLink')??find('[data-follow="plan"]')
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'nearest'})
 }
 function rowMarkup({player,items,side},index){
  const personal=reminderFor(d,player.id)
  const lines=items.map((item,i)=>{
   const time=item.date?(item.date===d.schoolDay?'Today':date(item.date))+(item.late?' · '+overdue(item.late):''):
    item.bucket==='support'?'Check progress':'Coach action'
   return '<div class="followLine"><button type="button" class="followLink" data-open="'+i+'">'+
    '<span'+(item.late?' class="isLate"':'')+'>'+esc(time)+'</span><b>'+esc(item.title)+'</b></button>'+
    (item.source?'<button type="button" class="followDone" data-done="'+i+'" aria-label="Mark '+esc(player.display+' · '+item.title)+' done">Done</button>':'')+'</div>'
  }).join('')
  return '<section class="followPlayer" data-follow-row="'+index+'"><div class="followName"><div><small>'+squadLabels[side]+'</small><h3>'+esc(player.display)+'</h3></div>'+
   action('edit',personal?'Move date':'+ Check-in')+'</div>'+lines+'</section>'
 }
 function draw(message=''){
  const result=filterFollowUps(read(d,jv),side,bucket)
  visible=result.visible
  const metric=key=>'<button type="button" data-filter="'+key+'" aria-pressed="'+(key===bucket)+'"><b>'+result.counts[key]+'</b>'+labels[key]+'</button>'
  host.innerHTML='<section class="followHero"><small>'+date(d.schoolDay)+'</small><h2>Player follow-ups</h2>'+
   '<div class="followMetrics">'+metric('due')+metric('upcoming')+metric('support')+'</div></section>'+
   '<div class="followTools"><select aria-label="Filter squad">'+option('all','All squads')+squadLabels.map((label,i)=>option(i,label)).join('')+'</select>'+action('plan','+ Check-in')+'</div>'+
   '<div class="followTitle"><h3>'+labels[bucket]+' · '+visible.length+'</h3>'+(bucket!=='all'?action('all','Show all'):'')+'</div>'+
   (message?'<div role="status" tabindex="-1" class="followReceipt"><span>'+esc(message)+'</span>'+(undo?action('undo','Undo'):'')+'</div>':'')+
   (visible.map(rowMarkup).join('')||'<p class="followBlank">'+({all:'No follow-ups for this squad.',due:'No check-ins or actions due.',upcoming:'No upcoming check-ins.',support:'No current attendance or skill concerns.'})[bucket]+'</p>')+
   '<p class="followNote">Done clears a reminder. Review drills in the player’s profile. Reloading resets this demo.</p>'
  const picker=find('select')
  picker.value=side
  picker.onchange=()=>{side=picker.value;undo=null;draw();find('select').focus({preventScroll:true})}
 }
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const {filter,follow,open,done}=b.dataset
  if(filter||follow==='all'){
   bucket=filter&&filter!==bucket?filter:'all'
   undo=null
   draw()
   find(filter?'[data-filter="'+filter+'"]':'select').focus({preventScroll:true})
   return
  }
  if(follow==='plan')return editor(null,b)
  if(follow==='undo'&&undo){
   const {id,source}=undo
   undo=null
   const ok=checkOff(d,id,source,true)
   draw(ok?'Check-in restored.':'This reminder has changed.')
   onChange()
   focusPlayer(id)
   return
  }
  const card=b.closest('[data-follow-row]')
  if(!card)return
  const {player,items}=visible[+card.dataset.followRow]
  if(follow==='edit')return editor(player.id,b)
  const item=items[Number(open??done)]
  if(!item)return
  if(done!==undefined){
   const ok=checkOff(d,player.id,item.source)
   undo=ok?{id:player.id,source:item.source}:null
   draw(ok?player.display+' · Check-in done':'This reminder has changed.')
   onChange()
   const receipt=find('.followReceipt')
   receipt.focus({preventScroll:true})
   receipt.scrollIntoView({block:'nearest'})
   return
  }
  const top=dialog.scrollTop
  openDevelopment(d,player.id,[player],()=>{
   if(!dialog.open)return
   undo=null
   draw()
   onChange()
   dialog.scrollTop=top
   focusPlayer(player.id)
  },null,item.view,item.filter)
 }
 draw()
}
