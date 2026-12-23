import {esc,schoolTime} from './ui.js'
import {panel} from './program-shell.js'
import {travelClock} from './personal-week.mjs'
import {markPickupSeen,travelRoster,removeAddedTraveler,tripLineupReview} from './team-travel.mjs'
import {rollLabels} from './travel-roll.mjs'
import {openRoll,travelTabs} from './travel-roll.js'
import {openTripSheet,sheetButton} from './trip-sheet.js'

export function returnOptions(plan){
 if(!plan)return ''
 const button=(value,text)=>'<button type="button" data-return-choice="'+value+'" aria-pressed="'+(plan.choice===value)+'">'+text+'</button>'
 const status=plan.choice==='bus'?'Team bus selected.':plan.choice==='pickup'?
  (plan.seen?'Coach saw your request. School approval is still required.':'Pickup requested. Awaiting coach review.'):'No preference selected.'
 return '<div class="returnOptions" data-plan-version="'+esc(plan.version)+'"><b>After the match</b>'+
  '<p>Choose the team bus or request pickup at the venue. Follow the school’s sign-out process.</p>'+
  '<div>'+button('bus','Team bus')+button('pickup','Request pickup')+'</div>'+
  '<p class="returnStatus" role="status">'+status+'</p>'+
  (plan.choice?'<button type="button" data-return-choice="">Clear preference</button>':'')+'</div>'
}

const clock=value=>value?esc(travelClock(value)):'Pending'
function travelReminder(review){
 if(!review)return ''
 const missing=review.changes.some(c=>c.canAdd)
 return '<section class="tripChanges" aria-label="Travel changes"><small>Lineup changed</small><h2>Review travel plans</h2>'+
  review.changes.map((c,i)=>{
   const label=c.mark?(c.returned?'Return · ':'Departure · ')+rollLabels[c.mark]:
    c.onRoster?(c.joined?'On travel roster':'Still on travel roster'):'Off travel roster'
   return '<div class="tripChange"><strong class="'+(c.joined?'':'isOut')+'">'+(c.joined?'In':'Out')+'</strong><div><b>'+esc(c.name)+'</b><span>'+esc(label)+'</span></div>'+
    (c.canAdd?'<button type="button" data-trip-join="'+i+'" aria-label="Add '+esc(c.name)+' to travel roster">Add</button>':'')+'</div>'
  }).join('')+
  '<p>Confirm both trips. Current riders and check-ins stay on the roster.</p>'+
  '<button type="button" data-trip-reviewed="'+(missing?'keep':'finish')+'">'+(missing?'Keep roster as is':'Finish travel review')+'</button></section>'
}
function row(r,index){
 if(r.added)return '<div class="travelMember addedTraveler"><div><b>'+esc(r.name)+'</b><span>Coach added · '+(r.follow?'Departure check due':'Departure checked')+'</span></div>'+
  (r.removable?'<button type="button" data-trip-remove="'+index+'" aria-label="Remove '+esc(r.name)+' from travel roster">Remove</button>':'')+'</div>'
 const out=r.reply==='Unavailable'
 const status=out?'Unavailable':!r.reply?'Awaiting RSVP':'Going'
 const plan=r.choice==='bus'?'Team bus':r.choice==='pickup'?(r.request?'Pickup requested':'Pickup request seen'):''
 const review=r.confirmed+'/'+r.total+' reviewed'
 return '<div class="travelMember'+(r.request?' pickupDue':'')+'"><div><b>'+esc(r.name)+'</b><span>'+status+' · '+review+'</span></div>'+
  (plan?'<strong>'+plan+'</strong>':'')+
  (r.request?'<button type="button" data-pickup-seen="'+index+'" aria-label="Mark pickup request seen for '+esc(r.name)+'">Mark seen</button>':'')+'</div>'
}

export function openTravel(d,event,edit,onChange,guardianFor,initialTab){
 if(!travelRoster(d,event).length)return
 const host=panel('Travel roster'),dialog=host.closest('dialog')
 host.classList.add('travelHub')
 let mode='all',shown,review
 function draw(message='',atTop=false){
  const roster=travelRoster(d,event)
  review=tripLineupReview(d,event)
  const added=roster.filter(r=>r.added).length
  const due=roster.filter(r=>r.follow),requests=roster.filter(r=>r.request)
  const confirmed=roster.reduce((n,r)=>n+r.confirmed,0),total=roster.reduce((n,r)=>n+r.total,0)
  const tab=(value,label)=>'<button type="button" data-trip-filter="'+value+'" aria-pressed="'+(mode===value)+'">'+label+'</button>'
  shown=mode==='all'?roster:mode==='pickups'?requests:due
  const stop=(label,value)=>'<div><span>'+label+'</span><b>'+clock(value)+'</b></div>'
  const status='<output role="status" tabindex="-1">'+esc(message)+'</output>'
  host.innerHTML=travelTabs('roster')+(atTop?status:'')+travelReminder(review)+
   '<section class="tripHero"><small>Team bus · Coach only</small><h2>'+esc(event.title)+'</h2><p>'+esc(schoolTime(event.starts))+' · '+esc(event.venue)+'</p>'+
   '<div class="tripRoute">'+stop('Leave school',event.departure)+stop('Est. return',event.returnAt)+'</div>'+
   (event.started?'':'<button type="button" data-trip-edit>'+(event.returnAt?'Edit trip times':'Set trip times')+'</button>')+'</section>'+
   '<div class="tripTools"><div class="tripSummary"><b>'+roster.filter(r=>r.reply==='Going').length+' going</b><span>'+confirmed+'/'+total+' guardian reviews</span>'+
   (added?'<span>+ '+added+' coach added · No RSVP</span>':'')+'</div>'+sheetButton+'</div>'+
   '<div class="tripFilters">'+tab('all','All · '+roster.length)+tab('due','Follow up · '+due.length)+tab('pickups','Pickup · '+requests.length)+'</div>'+
   '<p class="tripHint">Marking a request seen lets the guardian know you read it. Pickup still requires school approval.</p>'+
   (atTop?'':status)+'<div class="travelMembers">'+
   (shown.map(row).join('')||'<p>'+(mode==='pickups'?'No new pickup requests.':'No outstanding replies or pickup requests.')+'</p>')+'</div>'
 }
 const editTimes=()=>edit(()=>dialog.close())
 function checklist(phase){
  openRoll(host,d,event,phase,guardianFor,filter=>{
   host.onclick=rosterClick
   mode=filter??'all'
   draw()
   dialog.scrollTop=0
   const target=filter?host.querySelector('[data-trip-filter="pickups"]'):host.querySelector('[data-trip-panel=roster]')
   target.focus({preventScroll:true})
   if(filter)target.scrollIntoView({block:'center'})
  },editTimes)
 }
 function rosterClick(ev){
  const b=ev.target.closest('button')
  if(!b)return
  if(b.hasAttribute('data-trip-join')||b.hasAttribute('data-trip-reviewed')){
   const joining=b.hasAttribute('data-trip-join')
   const player=review?.changes[+b.dataset.tripJoin]
   const ok=joining?player&&review.add(player.id):review?.finish()
   if(ok)onChange()
   draw(!ok?'Trip changed. Review the roster again.':joining?
    player.name+' added. Check departure in person.':'Travel review complete. Check-ins unchanged.',true)
   dialog.scrollTop=0
   host.querySelector('output').focus({preventScroll:true})
   return
  }
  if(b.hasAttribute('data-trip-remove')){
   const r=shown[+b.dataset.tripRemove]
   if(!r?.removable)return
   const member=b.closest('.travelMember')
   member.innerHTML='<div><b>Remove '+esc(r.name)+'?</b><span>They’ll leave both checklists. The lineup stays the same.</span></div>'+
    '<button type="button" data-trip-filter="'+mode+'">Keep</button><button type="button" data-trip-confirm="'+b.dataset.tripRemove+'">Remove</button>'
   member.querySelector('button').focus()
   return
  }
  if(b.hasAttribute('data-trip-sheet'))return openTripSheet(d,event)
  if(b.dataset.tripPanel&&b.dataset.tripPanel!=='roster')return checklist(b.dataset.tripPanel)
  if(b.hasAttribute('data-trip-edit'))return editTimes()
  if(b.dataset.tripFilter){
   mode=b.dataset.tripFilter
   draw()
  }else if(b.hasAttribute('data-trip-confirm')){
   const r=shown[+b.dataset.tripConfirm]
   draw(r&&removeAddedTraveler(d,event,r.child,r.version)?r.name+' removed from travel only.':'Trip changed. Check the roster again.')
  }else if(b.hasAttribute('data-pickup-seen')){
   const r=shown[+b.dataset.pickupSeen]
   if(!r||!markPickupSeen(d,event,r.child,r.version))return draw('Recheck the current request.')
   onChange()
   draw('Request seen · '+r.name)
  }else return
  host.querySelector('[data-trip-filter="'+mode+'"]').focus({preventScroll:true})
 }
 if(initialTab==='departure'||initialTab==='return')checklist(initialTab)
 else{
  host.onclick=rosterClick
  draw()
 }
 return dialog
}
