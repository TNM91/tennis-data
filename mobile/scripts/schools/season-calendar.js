import {esc} from './ui.js'
import {calendarDrafts} from './week-planner.js'
import {calendarRows,calendarWindow,shiftDay,weekStart,needsReview} from './season-calendar.mjs'
import {practiceWindow,seasonDates} from './season-plans.mjs'
import {travelLabel} from './personal-week.mjs'
import {prepCount} from './match-prep.js'

const pretty=(day,options)=>new Date(day+'T12:00Z').toLocaleDateString('en-US',{...options,timeZone:'UTC'})
const dayLabel=day=>pretty(day,{weekday:'short',month:'short',day:'numeric'})
const hour=value=>new Date(value+'Z').toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'})
const option=(key,text,extra='')=>'<button type="button" data-cal="'+key+'" '+extra+'>'+text+'</button>'
function slot(row,index){
 const {event:e,day,staff,courts,open,travel,past,active,draft,conflicts,issues}=row
 const type=draft?'Private draft':e.cancelled?'Cancelled':e.kind==='Dual'?'Match':'Practice'
 const action=(key,label,attr='')=>option(key,label,'data-row="'+index+'" '+attr)
 const eventLink='<button type="button" data-event-link="'+esc(e.id)+'">Open '+(e.kind==='Dual'?'match':'practice')+' ›</button>'
 const note=(text,cls='')=>'<p class="'+cls+'">'+esc(text)+'</p>'
 const where=draft?e.players+' players · '+e.courts+' courts':e.venue
 const flags=conflicts.map(c=>note(c,'calConflict')).join('')+issues.map(i=>note(i,'calIssue')).join('')
 let info='',actions=''
 if(draft){
  actions=action('draft','Review draft','data-week-plan="'+day+'"')
 }else if(!e.cancelled){
  actions=eventLink
  if(row.returnTrip)actions+=action('travel','Travel roster ›')
 }
 if(active){
  if(courts){
   if(staff){
    info+=note(staff.open.length+' of '+courts.length+' courts open')+
     staff.staff.map(s=>note(s.squad+' · '+s.name+' · Court'+(s.courts.length===1?' ':'s ')+s.courts.join(', '),'calStaff')).join('')
    actions+=action('duties',staff.help?'Review cover':'Practice duties')
   }else info+=note(courts.length+' courts available')
   actions+=action('coverage',staff?'Staff & courts':'Plan coverage')
  }
  if(open){
   if(row.prep)actions=action('prep','Match prep · '+prepCount(row.prep))+actions
   actions+=action('lineup',open.some(Boolean)?'Build lineup':'View lineup')
  }
  if(travel){
   info+='<div class="calTrip"><b>'+esc(travelLabel(e))+'</b>'+
    (travel.total?note(travel.reviewed+' of '+travel.total+' guardians reviewed'):'')+
    (travel.total&&e.travel==='School bus'?action('travel','Travel roster ›'):'')+'</div>'
   if(e.travel==='School bus')actions+=action('bus',e.departure?'Edit trip times':'Set trip times')
  }
  actions+=action('reschedule','Reschedule')
 }
 const label=!past&&e.started&&!e.cancelled?'In progress · '+type:type
 return '<article class="calSlot" data-kind="'+e.kind+'"><div class="calWhen"><small>'+label+'</small><b>'+hour(e.starts)+'</b></div>'+
  '<h3>'+esc(e.title)+'</h3>'+note(where+' · '+e.minutes+' min')+info+
  (flags?'<div class="calFlags">'+flags+'</div>':'')+
  (actions?'<div class="calActions">'+actions+'</div>':'')+'</article>'
}

export function seasonCalendar(page,d,tools){
 if(!d.supervised||d.me.role!=='coach'||!tools)return
 const root=document.createElement('div')
 root.className='seasonCalendar'
 page.replaceChildren(root)
 let mode='upcoming',day=d.schoolDay,rows,range
 const dates=practiceWindow(d)
 const daysFor=()=>seasonDates(weekStart(day))
 const isSelected=r=>mode==='day'?r.day===day:mode==='review'?needsReview(r):!r.past||r.returnTrip
 function render(){
  rows=calendarRows(d,calendarDrafts(d),tools)
  range=calendarWindow(d,rows)
  const due=rows.filter(needsReview)
  const conflictDays=new Set(due.filter(r=>r.conflicts.length).map(r=>r.day))
  if(mode==='review')day=conflictDays.values().next().value??due[0]?.day??d.schoolDay
  const days=daysFor()
  const year=pretty(day,{year:'numeric'})
  const span=pretty(days[0],{month:'short',day:'numeric'})+' – '+pretty(days[6],days[0].slice(5,7)===days[6].slice(5,7)?{day:'numeric'}:{month:'short',day:'numeric'})+', '+year
  const week=days.map(date=>{
   const entries=rows.filter(r=>r.day===date)
   const tone=entries.some(needsReview)?'review':entries.some(r=>r.event.kind==='Dual')?'match':entries.length?'practice':'empty'
   const attrs='data-date="'+date+'" aria-label="'+dayLabel(date)+' · '+entries.length+(entries.length===1?' event':' events')+(tone==='review'?' · Needs attention':'')+'" aria-pressed="'+(mode==='day'&&date===day)+'"'+
    (date===d.schoolDay?' aria-current="date"':'')+(date<range.first||date>range.last?' disabled':'')
   return option('day','<span>'+pretty(date,{weekday:'narrow'})+'</span><b>'+Number(date.slice(-2))+'</b><i class="'+tone+'"></i>',attrs)
  }).join('')
  const shown=rows.filter(isSelected)
  if(mode==='review')shown.sort((a,b)=>Number(conflictDays.has(b.day))-Number(conflictDays.has(a.day))||
   a.day.localeCompare(b.day)||Number(!!b.conflicts.length)-Number(!!a.conflicts.length))
  let prior=''
  const agenda=shown.map(r=>{
   const title=prior===r.day?'':'<h3 class="calDay">'+(r.day===d.schoolDay?'Today · ':'')+dayLabel(r.day)+'</h3>'
   prior=r.day
   return title+slot(r,rows.indexOf(r))
  }).join('')
  const plan=mode==='day'&&dates.includes(day)&&!shown.some(r=>r.draft)?option('draft','Plan practice · '+dayLabel(day),'data-plan="'+day+'"'):''
  const empty=mode==='review'?'No conflicts or pending actions.':mode==='day'?'Nothing scheduled for '+dayLabel(day)+'.':'No upcoming events.'
  root.innerHTML='<div class="calCover"><small>'+esc(d.school)+' · Varsity + JV</small><h2>Season calendar</h2>'+
   '<p>Central time · Coach view</p></div>'+
   '<div class="calWeek">'+option('prev','‹','aria-label="Previous week"'+(days[0]<=range.first?' disabled':''))+
    option('today',span+(days.includes(d.schoolDay)?'':'<small>Back to today</small>'),'aria-label="Today · '+dayLabel(d.schoolDay)+'"')+option('next','›','aria-label="Next week"'+(days[6]>=range.last?' disabled':''))+'</div>'+
   '<div class="calDates">'+week+'</div>'+
   '<div class="calViews">'+option('upcoming','Upcoming','aria-pressed="'+(mode==='upcoming')+'"')+option('review','Needs attention · '+due.length,'aria-pressed="'+(mode==='review')+'"')+'</div>'+
   '<div class="calAgenda">'+(agenda||'<p role="status">'+empty+'</p>')+plan+'</div>'
 }
 function show(key){
  const trigger=root.querySelector(key)
  if(trigger)trigger.focus({preventScroll:true})
 }
 root.onclick=ev=>{
  const button=ev.target.closest('button[data-cal]')
  if(!button)return
  ev.stopPropagation()
  const {cal:key,row,date,plan}=button.dataset
  if(['day','today','prev','next','upcoming','review'].includes(key)){
   if(key==='prev'||key==='next'){
    const week=shiftDay(weekStart(day),key==='prev'?-7:7)
    const days=seasonDates(week).filter(x=>x>=range.first&&x<=range.last)
    day=days.find(x=>rows.some(r=>r.day===x&&!r.event.cancelled))??days[0]
   }else day=date??d.schoolDay
   mode=['upcoming','review'].includes(key)?key:'day'
   render()
   show(key==='prev'||key==='next'||date?'[data-date="'+day+'"]':'[data-cal="'+key+'"]')
   return
  }
  const event=rows[+row]?.event
  const before=window.scrollY
  if(key==='draft')tools.draft(plan??rows[+row].day)
  if(key==='coverage'||key==='duties')tools.coverage(event,key==='duties')
  if(key==='lineup')tools.lineup(event)
  if(key==='prep')tools.prep(event)
  if(key==='travel')tools.travel(event)
  if(key==='bus'||key==='reschedule')tools.update(event,key)
  const panel=document.querySelector('dialog[open]')
  panel?.addEventListener('close',()=>{
   if(!root.isConnected)return
   render()
   if(document.querySelector('dialog[open]'))return
   const current=rows.findIndex(r=>r.event.id===event?.id&&r.day===(plan??event?.starts.slice(0,10))&&!!r.draft===(key==='draft'))
   show('[data-cal="'+key+'"][data-row="'+current+'"]')
   window.scrollTo(0,before)
  },{once:true})
 }
 render()
}
