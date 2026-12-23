import {drillGuide,esc,locationLabel,schoolTime,snapshotBody} from './ui.js'
import {panel} from './program-shell.js'
import {returnOptions} from './team-travel.js'
import {assignments,hasTravel,response,snapshotPreview,travelLabel,weekEvents} from './personal-week.mjs'

const button=(attr,label)=>'<button type="button" '+attr+'>'+esc(label)+'</button>'
const dateLabel=value=>new Date(value.slice(0,10)+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})
const findEvent=(d,id)=>d.events.find(e=>e.id===id&&!e.closed&&!e.cancelled&&!e.pastDay&&!e.started)
export function replyLabel(d,event){
 const status=response(d,event)
 if(d.me.role==='guardian')return status?'Reviewed':hasTravel(event)?'Review travel':'Review event'
 return status==='Going'?'Going':status==='Unavailable'?'Can’t go':'Reply needed'
}
export function drillAction(r){
 return button('data-task="'+esc(r.id)+'"',r.completed!=null?'Undo completion':'Mark drill complete')
}
export function assignmentCard(d,r){
 const drill=d.drills.find(x=>x.id===r.drill)
 if(!drill)return ''
 return '<div class="myDrill"><small>'+(r.completed!=null?'✓ Completed':'Assigned drill')+' · '+drill.minutes+' min</small>'+
  drillGuide(drill)+'<p>'+esc(r.body)+'</p>'+drillAction(r)+'</div>'
}
function eventRow(d,event,actions){
 const status=response(d,event),family=d.me.role==='guardian'
 const athlete=family?event.answers.find(r=>r.actor===d.me.child&&r.role==='athlete')?.answer:null
 const travel=hasTravel(event)
 const text=family?esc(d.child)+' · '+(athlete||'No RSVP yet'):(event.kind==='Dual'?'Match':'Practice')+(status?'':' · Reply needed')
 return '<section class="weekFixture" data-fixture="'+esc(event.id)+'"><div class="fixtureInfo">'+
  '<div class="fixtureDate" aria-hidden="true">'+dateLabel(event.starts)+'<b>'+Number(event.starts.slice(8,10))+'</b></div>'+
  '<div><small>'+text+'</small><h3>'+esc(event.title)+'</h3><p>'+esc(schoolTime(event.starts))+'</p><p>'+esc(locationLabel(event))+'</p></div></div>'+
  (travel?'<p class="fixtureTravel">'+esc(travelLabel(event))+(family?' · Review only. This does not authorize a ride.':'')+'</p>':'')+
  (family?(status?'<strong>✓ '+(travel?'Travel reviewed':'Event reviewed')+'</strong>':button('data-response="Acknowledged"',travel?'Confirm travel review':'Mark reviewed')):
   '<div class="fixtureAnswers">'+['Going','Unavailable'].map(v=>button('data-response="'+v+'" aria-pressed="'+(status===v)+'"',(status===v?'✓ ':'')+(v==='Going'?'Going':'Can’t go'))).join('')+'</div>')+
  (family&&travel&&status&&event.returnAt?(athlete==='Going'?returnOptions(actions.returnPlan(event.id)):
   '<p class="personalHint">Return options are available when your athlete is going.</p>'):'')+
  '<output role="status"></output></section>'
}

function openWeek(d,events,actions,launch,after,single){
 const family=d.me.role==='guardian'
 const host=panel(single?'Event details':family?'Family week':'My week'),dialog=host.closest('dialog')
 host.classList.add('personalWeek')
 if(family)host.classList.add('familyWeek')
 let changed=false
 const due=()=>events.filter(e=>!response(d,e)).length
 const draw=()=>{
  const n=due()
  host.innerHTML='<section class="weekHeader"><small>'+(single?'Schedule':'Next 7 days')+' · '+esc(d.me.squad)+'</small><h2>'+esc(family?d.child:d.me.display)+'</h2>'+
   '<p>'+(!events.length?'No upcoming events':!n?'All caught up':family?n+' to review':n+(n===1?' reply needed':' replies needed'))+'</p></section>'+
   events.map(e=>eventRow(d,e,actions)).join('')+
   '<p class="personalHint">Demo only · Nothing is sent. Times are Central.</p>'
 }
 draw()
 dialog.addEventListener('close',()=>{if(changed)after(launch)})
 host.onclick=e=>{
  const choice=e.target.closest('[data-return-choice]')
  if(family&&choice){
   const row=choice.closest('[data-fixture]'),id=row.dataset.fixture
   const options=choice.closest('.returnOptions'),value=choice.dataset.returnChoice
   if(choice.getAttribute('aria-pressed')==='true')return
   if(!actions.chooseReturn(id,options.dataset.planVersion,value)){
    row.querySelector('output').textContent='Reopen the latest trip to review your options.'
    return
   }
   options.outerHTML=returnOptions(actions.returnPlan(id))
   row.querySelector('[data-return-choice="'+(value||'bus')+'"]').focus({preventScroll:true})
   return
  }
  const b=e.target.closest('[data-response]')
  if(!b)return
  const {fixture:id}=b.closest('[data-fixture]').dataset
  const event=events.find(x=>x.id===id)
  const answer=b.dataset.response
  if(!event)return
  const output=b.closest('[data-fixture]').querySelector('output')
  if(response(d,event)===answer){output.replaceChildren();return}
  if(answer==='Unavailable'&&event.kind==='Dual'&&!b.dataset.confirm){
   output.innerHTML='This will reopen any spots you hold in the draft lineup. '+button('data-response="Unavailable" data-confirm="true"','Confirm I can’t go')
   output.querySelector('button').focus()
   return
  }
  if(!actions.reply(id,event.rev,answer)){
   output.textContent='This schedule has changed. Reopen the event to review it.'
   return
  }
  changed=true
  const scroll=dialog.scrollTop
  draw()
  dialog.scrollTop=scroll
  const row=host.querySelector('[data-fixture="'+id+'"]')
  const target=row.querySelector('[data-response="'+answer+'"]')??row.querySelector('strong')
  if(family)target.tabIndex=-1
  target.focus({preventScroll:true})
  if(!family)row.querySelector('output').textContent='RSVP updated · '+replyLabel(d,event)
 }
}
function sharing(d,actions,after){
 const preview=snapshotPreview(d)
 const link=d.familyLinks[0]
 if(!preview||!link)return
 const host=panel('Family progress')
 host.classList.add('sharePreview')
 host.innerHTML='<small>Preview for '+esc(link.display)+'</small><h2>My season snapshot</h2>'+snapshotBody(preview)+
  '<p>These totals and skill names stay as shown until you share again. Ratings, goals and coach notes stay private.</p>'+
  '<label class="check"><input type="checkbox" name="includeResults" '+(link.shared&&link.shareResults?'checked':'')+'>Also show my live scores and match results on Family home</label>'+
  button('data-share="yes"',link.shared?'Update snapshot':'Share snapshot')+
  (link.shared?button('data-share="no"','Remove snapshot'):'')+'<output role="status"></output>'
 host.onclick=e=>{
  const b=e.target.closest('[data-share]')
  if(!b)return
  const share=b.dataset.share==='yes'
  if(!actions.share(link.id,share,host.querySelector('[name=includeResults]').checked)){
   host.querySelector('output').textContent='Check your family link before sharing.'
   return
  }
  host.closest('dialog').close()
  after(share?'Snapshot updated':'Snapshot removed')
 }
}

// Reuse one RSVP flow from Home, Calendar and the detailed event cards.
export function personalActions(d,day,actions,refresh){
 if(!['athlete','guardian'].includes(d.me.role))return
 const family=d.me.role==='guardian'
 const week=weekEvents(d,day)
 const n=week.filter(e=>!response(d,e)).length
 const signed=document.querySelector('#intro .signed')
 const title=family?'Family week':'My week'
 signed.insertAdjacentHTML('beforeend',button('data-agenda="" aria-haspopup="dialog"',title+(n?' · '+n+(family?' to review':' due'):'')+' ›'))
 const content=document.querySelector('#content')
 for(const form of content.querySelectorAll('form[data-action=reply]')){
  const event=findEvent(d,form.dataset.id)
  if(!event){form.remove();continue}
  form.outerHTML=button('data-agenda="'+esc(event.id)+'"',replyLabel(d,event)+' ›')
 }
 if(!family){
  const share=content.querySelector('#shareProgress')
  if(share)share.innerHTML=button('data-share-preview','Preview family progress')
  for(const b of content.querySelectorAll('[data-act=completeDrill],[data-act=reopenDrill]')){
   b.dataset.task=b.dataset.id
   delete b.dataset.act
  }
 }
 function click(e){
  const b=e.target.closest('button')
  if(!b)return
  const tab=document.querySelector('.schoolDock [aria-current=page]').value
  if(b.hasAttribute('data-agenda')){
   const id=b.dataset.agenda
   const events=id?[findEvent(d,id)].filter(Boolean):week
   const selector=(b.closest('.schoolPage')?'.schoolPage ':b.closest('#content')?'#content ':'#intro ')+'[data-agenda="'+id+'"]'
   return openWeek(d,events,actions,selector,s=>refresh(tab,s),!!id)
  }
  if(family)return
  if(b.hasAttribute('data-share-preview'))return sharing(d,actions,message=>refresh('Home',(b.closest('#content')?'#content ':'#intro ')+'[data-share-preview]',message))
  const item=assignments(d).find(r=>r.id===b.dataset.task)
  if(!item)return
  const done=item.completed==null
  const scope=b.closest('.schoolPage')?'.schoolPage':b.closest('#content')?'#content':'#intro'
  if(actions.complete(item.id,done))refresh(tab,scope+' [data-task="'+item.id+'"]',done?'Drill completed':'Drill reopened')
 }
 for(const root of [document.getElementById('intro'),content,document.querySelector('.schoolPage')]){
  root.addEventListener('click',click,{signal:actions.signal})
 }
}
