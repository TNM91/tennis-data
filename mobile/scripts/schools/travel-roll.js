import {esc} from './ui.js'
import {travelClock} from './personal-week.mjs'
import {recordTravelCheck,rollLabels,returnSummary,departureSummary} from './travel-roll.mjs'
import {openTripSheet,sheetButton} from './trip-sheet.js'

const title=phase=>phase==='departure'?'Departure':'Return'
const time=entry=>new Date(entry.at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago'})+' CT'
const button=(key,text,extra='')=>'<button type="button" data-roll-action="'+key+'" '+extra+'>'+esc(text)+'</button>'
const toPhase=(phase,label,name)=>'<button type="button" data-trip-panel="'+phase+'"'+
 (name?' aria-label="'+esc(label+' · '+name)+'"':'')+'>'+esc(label)+'</button>'
export function travelTabs(active){
 return '<div class="rollTabs" role="group" aria-label="Trip view">'+['roster','departure','return'].map(key=>
  '<button type="button" data-trip-panel="'+key+'" aria-pressed="'+(key===active)+'">'+(key==='roster'?'Roster':title(key))+'</button>').join('')+'</div>'
}
function receipt(entry){
 const text=entry.status==='undo'?'Cleared · '+rollLabels[entry.previous]:rollLabels[entry.status]
 return '<li><b>'+esc(entry.name)+' · '+title(entry.phase)+'</b><span>'+esc(text)+
  (entry.guardian?' · '+esc(entry.guardian)+'<br>School approval, identity and handoff checked':'')+
  '</span><small>'+esc(entry.coach)+' · '+time(entry)+'</small></li>'
}
function player(r,i,returning){
 const action=(key,label)=>button(key,label,'aria-label="'+esc(label+' · '+r.name)+'"')
 const tag=r.recheck?'RSVP changed · Check again':returning?
  r.needsDeparture?'Check departure first':r.request?'Pickup request · Review in roster':r.choice==='pickup'?
   r.guardian?'Pickup request seen':'Check guardian link':r.choice==='bus'?'Team bus requested':'Return check due':
  r.added?'Coach added · Verify travel':r.reply==='Going'?'Going':r.reply==='Unavailable'?'RSVP · Unavailable':'No RSVP yet'
 const route=returning&&!r.needsDeparture?(r.outbound==='bus'?'Rode out':'Venue')+' · ':''
 const status=route+(r.checked?rollLabels[r.mark.status]+(r.mark.guardian?' · '+r.mark.guardian:''):tag)
 const side=r.checked?r.locked?'<span class="rollLocked">Return logged</span>':action('undo','Correct'):
  r.needsDeparture?toPhase('departure','Departure',r.name):action('bus','On bus')
 const other=r.checked||r.needsDeparture?'':!returning?
  action('other','Other'):r.guardian?action('pickup','Record handoff'):r.request?toPhase('roster','Review request',r.name):''
 return '<div class="rollRow" tabindex="-1" data-traveler="'+i+'"><div><b>'+esc(r.name)+'</b><span>'+esc(status)+'</span></div>'+
  '<div class="rollActions">'+side+other+'</div></div>'
}

const routeLabels={bus:'Rode from school',meet:'Meeting at venue',unknown:'Verify departure'}
function returnItems(view,filter,event){
 const groups=view.groups.map(g=>{
  const label=routeLabels[g.key]
  const detail=g.key==='unknown'?g.due+' to check':g.due?g.due+' of '+g.total+' due':g.total+' checked'
  const text='<strong>'+label+'</strong><span>'+detail+'</span>'
  return g.due?'<button type="button" data-return-group="'+g.key+'" aria-pressed="'+(filter===g.key)+'">'+text+'</button>':
   '<p>'+text+'</p>'
 }).join('')
 const review=!view.reviewNeeded?'':event.started||event.dual?.final?
  '<p class="offRoster">Check with staff. Outside the roster · '+esc(view.outside.join(' · '))+'</p>':
  '<button type="button" data-return-gaps>Review departure changes ›</button>'
 return '<aside class="returnRoutes" aria-label="Return checks by departure">'+groups+review+'</aside>'
}

function departureItems(view){
 const {families,replies,manual,changes,pickups,timesMissing,outside}=view
 const section=(key,label,status,body)=>'<details data-before-trip="'+key+'"><summary>'+label+'<span>'+status+'</span></summary>'+body+'</details>'
 const familyList=families.length?'<ul>'+families.map(f=>'<li>'+esc(f.name)+'<span>'+f.due+' due</span></li>').join('')+'</ul>':''
 const offline=manual.length?'<p><strong>No linked reply · '+manual.length+'</strong><br>'+esc(manual.join(' · '))+
  '</p><p>Verify travel through the school.</p>':''
 const guardians=familyList||offline?section('families','Guardian replies',replies?replies+' due':'Check offline',familyList+offline):''
 const actions=[]
 if(changes.length)actions.push('<button type="button" data-trip-panel="roster">Review lineup changes · '+changes.length+' ›</button>')
 if(pickups)actions.push('<button type="button" data-before-action="pickups">Review pickup requests · '+pickups+' ›</button>')
 if(timesMissing)actions.push('<button type="button" data-before-action="times">Set trip times ›</button>')
 if(outside.length)actions.push('<p><strong>Outside the roster · '+outside.length+'</strong><br>Add only players traveling with the team.</p><ul>'+
  outside.map((p,i)=>'<li>'+esc(p.name)+'<button type="button" data-before-add="'+i+'" aria-label="Add '+esc(p.name)+' to travel roster">Add</button></li>').join('')+'</ul>')
 const updates=actions.length?section('updates','Travel updates',actions.length+' open',actions.join('')):''
 return guardians||updates?'<aside class="beforeTrip" aria-label="Before departure">'+guardians+updates+'</aside>':''
}

export function openRoll(host,d,event,phase,guardianFor,showRoster,editTimes){
 const dialog=host.closest('dialog')
 let view,editing,filter,verify
 const focus=selector=>host.querySelector(selector)?.focus({preventScroll:true})
 function draw(message=''){
  editing=null
  const returning=phase==='return'
  view=returning?returnSummary(d,event,guardianFor):departureSummary(d,event)
  if(!view)return dialog.close()
  const {rows,done,total,remaining,bus,meet,absent,pickup,history}=view
  const stamp=returning?event.returnAt:event.departure
  const label=returning?'Leaving the venue':'Leaving school'
  const figures=bus+' on bus · '+(returning?pickup+' picked up':meet+' meeting there · '+absent+' out')
  const active=returning&&view.groups.find(g=>g.key===filter&&g.due)
  if(!active)filter=null
  // Preserve the index in the full roll even when one route is selected.
  const entries=rows.map((r,i)=>player(r,i,returning))
  const pending=entries.slice(0,remaining).filter((_,i)=>!filter||rows[i].outbound===filter)
  const concerns=returning?returnItems(view,filter,event):departureItems(view)
  const reviewNeeded=returning?view.reviewNeeded:!!concerns
  const complete=reviewNeeded?'Roster checked':total?'Everyone accounted for':'No return riders'
  const finished=active?routeLabels[filter]+' · '+active.due:remaining?'Still to check · '+remaining:complete
  const jump=remaining?'<button type="button" data-before-action="checks">'+(filter?'Show all · '+remaining:remaining+' to check ↓')+'</button>':''
  host.innerHTML=travelTabs(phase)+
   '<section class="rollHero"><small>'+label+'</small><h2>'+esc(event.title)+'</h2>'+
    '<p>'+(stamp?(returning?'Est. school return · ':'Depart · ')+travelClock(stamp)+' CT':'Trip time pending')+'</p>'+
   '<div><b>'+done+' / '+total+'</b><span>accounted for</span>'+jump+'</div>'+
   '<progress aria-label="Players accounted for" max="'+(total||1)+'" value="'+done+'"></progress><p>'+figures+'</p>'+concerns+'</section>'+
   '<p class="tripHint">Coach only · Check each player in person. Follow school travel rules. Demo resets on reload.</p>'+
   '<output role="status">'+esc(message)+'</output>'+
   '<div class="tripTools"><h3 class="rollTitle" tabindex="-1">'+finished+'</h3>'+sheetButton+'</div>'+
   (remaining?'<div class="rollList">'+pending.join('')+'</div>':returning?'':toPhase('return','Open return checklist ›'))+
   (done?'<details class="rollDone"><summary>Checked · '+done+'</summary><div class="rollList">'+entries.slice(remaining).join('')+'</div></details>':'')+
   (history.length?'<details class="rollHistory"><summary>Trip log · '+history.length+'</summary><p>Times show when each demo check was recorded.</p><ol>'+history.map(receipt).join('')+'</ol></details>':'')
 }
 function form(key,row){
  editing={key,row,top:dialog.scrollTop}
  const pickup=key==='pickup',undo=key==='undo'
  const check=(name,text)=>'<label class="check"><input type="checkbox" name="'+name+'">'+esc(text)+'</label>'
  const body=pickup?'<p>Request from '+esc(row.guardian.name)+' · Linked guardian</p><p>Record only after school sign-out is complete. This demo cannot approve a pickup.</p>'+
   check('school','I verified school approval for this pickup.')+
   check('identity','I matched the adult to '+row.guardian.name+' on the approved list.')+
   check('handoff','I witnessed sign-out and the in-person handoff.'):
   undo?'<p>Clear “'+esc(rollLabels[row.mark.status])+'” and return this player to the checklist? The original entry stays in the trip log.</p>':
   '<p>Confirm this player’s arrangement before removing them from the bus count.</p>'+
   '<label>Travel plan<select name="arrangement"><option value="">Choose a plan</option><option value="meet">Meeting at the venue</option><option value="absent">Not traveling</option></select></label>'+
   check('confirmed','I verified this arrangement with school staff.')
  host.innerHTML='<div class="rollConfirm"><small>'+title(phase)+' · '+(pickup?'Pickup handoff':undo?'Correction':'Other arrangements')+'</small>'+
   '<h2 tabindex="-1">'+esc(row.name)+'</h2>'+body+
   button('save',pickup?'Record handoff':undo?'Clear check':'Record arrangement',undo?'':'disabled')+button('cancel','Back to checklist')+'</div>'
  dialog.scrollTop=0
  focus('h2')
 }
 host.onchange=()=>{
  if(!editing)return
  const select=host.querySelector('select')
  host.querySelector('[data-roll-action=save]').disabled=!!host.querySelector('input:not(:checked)')||!!select&&!select.value
 }
 function start(){
  draw()
  dialog.scrollTop=0
  focus('[aria-pressed=true]')
 }
 function showPending(){
  focus('.rollTitle')
  if(filter){
   // Preserve the selected group and trip tabs when the first player already fits.
   dialog.scrollTop=0
   host.querySelector('.rollList .rollRow')?.scrollIntoView({block:'nearest'})
  }else host.querySelector('.rollTitle').scrollIntoView({block:'start'})
 }
 host.onclick=ev=>{
  const b=ev.target.closest('button')
  if(!b)return
  if(b.hasAttribute('data-trip-sheet'))return openTripSheet(d,event)
  if(b.dataset.returnGroup||b.dataset.beforeAction==='checks'){
   const group=b.dataset.returnGroup
   filter=group&&group!==filter?group:null
   draw()
   return showPending()
  }
  if(b.hasAttribute('data-return-gaps')){
   phase='departure'
   start()
   const updates=host.querySelector('[data-before-trip=updates]')
   if(updates){
    updates.open=true
    updates.querySelector('summary').focus()
    updates.scrollIntoView({block:'center'})
   }
   return
  }
  if(b.dataset.beforeAction==='times')return editTimes()
  if(b.dataset.beforeAction==='pickups'){
   host.onchange=null
   return showRoster('pickups')
  }
  if(b.hasAttribute('data-before-add')){
   const rider=view.outside[+b.dataset.beforeAdd]
   draw(rider?.add()?rider.name+' added. Verify travel and check in separately.':'Trip changed. Review the list again.')
   const updates=host.querySelector('[data-before-trip=updates]')
   if(updates&&view.outside.length){
    updates.open=true
    const next=updates.querySelector('[data-before-add]')
    next.focus()
   }else focus('.rollTitle')
   return
  }
  if(b.dataset.tripPanel){
   const member=b.closest('[data-traveler]')
   verify=null
   if(b.dataset.tripPanel==='roster'){
    host.onchange=null
    return showRoster(member?'pickups':undefined)
   }
   if(member&&b.dataset.tripPanel==='departure')verify=view.rows[+member.dataset.traveler].child
   phase=b.dataset.tripPanel
   start()
   if(verify){
    const index=view.rows.findIndex(r=>r.child===verify)
    const target=host.querySelector('[data-traveler="'+index+'"]')
    target?.focus({preventScroll:true})
    target?.scrollIntoView({block:'center'})
   }
   return
  }
  const key=b.dataset.rollAction
  if(key==='cancel'){
   const {top}=editing
   draw()
   dialog.scrollTop=top
   return focus('.rollTitle')
  }
  const row=editing?.row??view.rows[Number(b.closest('[data-traveler]')?.dataset.traveler)]
  if(!row)return
  if(['pickup','other','undo'].includes(key))return form(key,row)
  const status=key==='bus'?'bus':editing?.key==='other'?host.querySelector('select').value:editing?.key
  const flags=Object.fromEntries([...host.querySelectorAll('input[type=checkbox]')].map(c=>[c.name,c.checked]))
  const ok=recordTravelCheck(d,event,phase,guardianFor,{child:row.child,version:row.version,status,...flags})
  const back=ok&&verify===row.child
  if(back){phase='return';verify=null}
  draw(ok?row.name+' · '+(back?'Departure · ':'')+(status==='undo'?'Check cleared':rollLabels[status]):'The trip changed. Check the latest details.')
  dialog.scrollTop=0
  focus('.rollTitle')
 }
 start()
}
