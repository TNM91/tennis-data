import {coachPriorities} from './coach-practice.js'
import {athleteArrival} from './dual-day.js'
import {playerHome} from './athlete-home.js'
import {familyHome} from './family-home.js'
import {seasonView} from './match-season.mjs'
import {reviseSchedule} from './schedule-change.mjs'
import {resetAvailability,releaseUnavailable} from './squad-board.js'
import {personalActions} from './personal-actions.js'
import {familyPlan,chooseReturn,pickupGuardian} from './team-travel.mjs'
import {completeAssignment,replyToEvent,updateSnapshot} from './personal-week.mjs'
import {openDevelopment} from './player-development.js'
import {setupTour} from './setup-tour.js'
import {schoolTabs} from './school-tabs.js'
import {decorateAwards,teamIdentity} from './school-spirit.js'
import {render} from './ui.js'
import views from './varsity-demo.json'
import {seedCoachCalendar} from './coach-follow-ups.mjs'
// Fictional planning examples for the coach walkthrough only.
const demoPlayer=name=>views.coach.roster.find(p=>p.display===name)?.id
seedCoachCalendar(views.coach,[
 [demoPlayer('Avery Fox'),'2027-04-14','Practice check-in'],
 [demoPlayer('Grace Chen'),'2027-04-15','Midseason conference'],
 [demoPlayer('Mia Reed'),'2027-04-17','Midseason conference'],
 ['jv4','2027-04-19','Midseason conference']
])
// Combined practices can use any drill, beyond the four seeded in the athlete's plan.
views.athlete.drills=views.coach.drills
// The fictional family starts with a shared snapshot and results, as in the original demo.
for(const link of views.athlete.familyLinks)link.shareResults=!!link.shared
const roles=document.getElementById('roles')
if(window.parent!==window||location.hash==='#workspace'){
 document.body.classList.add('embeddedSchool')
 const mast=document.querySelector('.schoolMast')
 // The meeting guide supplies its own masthead above its embedded demo.
 if(location.href==='about:srcdoc')mast.hidden=true
 else mast.querySelector('a').replaceWith(Object.assign(document.createElement('small'),{textContent:'Schools'}))
}
function workspaceHome(role){
 const d=views[role]
 const practice=d.events.find(e=>!e.started&&!e.cancelled&&e.kind==='Practice')
 const family=role==='guardian',coach=role==='coach'
 const home=document.createElement('section')
 home.className='schoolToday'
 const label=document.createElement('small'),title=document.createElement('h2'),when=document.createElement('p')
 label.textContent=coach&&practice?'Practice · '+practice.answers.filter(a=>a.answer==='Going').length+' going':family?d.child+' · Next practice':coach?'Practice':practice?.starts.startsWith(views.coach.schoolDay)?'Today · Practice':'My next practice'
 title.textContent=practice?.title??'No upcoming practice'
 when.textContent=practice?new Date(practice.starts+'Z').toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'})+' CT · '+practice.venue:'Check team updates for schedule changes.'
 const open=document.createElement('button'),more=document.createElement('button')
 open.type=more.type='button'
 open.textContent=!practice?'Updates':coach?'Run practice':family?'Practice details':'My practice'
 more.textContent=coach?'Season stats':family?'Shared progress':'My player card'
 function jump(el){
  if(!el)return
  for(let parent=el.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true
  el.tabIndex=-1
  el.focus({preventScroll:true})
  el.scrollIntoView({block:'start'})
 }
 open.onclick=()=>{
  if(!practice)return document.querySelector('.schoolDock [value=Updates]').click()
  const event=document.getElementById('event-'+practice.id)
  const live=coach&&event?.querySelector('[data-act=openLive]')
  if(live)live.click()
  else jump(event)
 }
 more.onclick=()=>{
  if(coach)document.querySelector('[data-act=goPulse]').click()
  else jump(document.querySelector(family?'#familyProgress':'.playerBadge'))
 }
 home.append(label,title,when,open,more)
 document.querySelector('#intro').append(home)
}
function postNotice(title,body,event=null,revision=null,busUpdate=false){
 const at=Math.max(...views.coach.notices.map(n=>n.at),Date.parse(views.coach.schoolDay+'T15:00Z'))+60000
 const notice={id:'demo-'+at,kind:'announce',author:views.coach.me.display,at,body:'Demo · '+title+' · '+body,event,revision,busUpdate,ack:null,preview:{title,body}}
 const tracking=['athlete','guardian'].map(role=>({role,total:1,recipient:views[role].me.display,waiting:[views[role].me.display]}))
 views.coach.notices.unshift({...notice,tracking})
 views.athlete.notices.unshift({...notice})
 views.guardian.notices.unshift({...notice})
}
function matchWeather(event,paused,venue){
 if(!views.coach.supervised||event.cancelled||!event.started||event.pastDay)return
 for(const view of Object.values(views)){
  const live=view.events.find(e=>e.id===event.id)
  if(!live)continue
  live.venue=venue
  live.rainDelay=paused
  view.notices=view.notices.filter(n=>n.event!==live.id||!n.revision)
 }
 postNotice((paused?'Rain delay':'Play resumed')+' · '+event.title,
  paused?'All courts paused at '+venue+'. Wait for the next team update.':'Play has resumed at '+venue+'. Check in with your coach.',event.id,event.rev)
}
let actions
function openRole(role,plan=null){
 actions?.abort()
 actions=new AbortController()
 const current=seasonView(views[role])
 function reply(id,revision,answer){
  if(!replyToEvent(views,role,id,revision,answer))return false
  if(answer==='Unavailable')releaseUnavailable(id,revision,current.me.id)
  return true
 }
 function refresh(tab,selector,message){
  openRole(role)
  if(tab!=='Home')document.querySelector('.schoolDock [value="'+tab+'"]').click()
  const target=document.querySelector(selector)
  if(!target)return
  for(let p=target.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'center'})
  if(message){
   const note=document.createElement('output')
   note.setAttribute('role','status')
   note.className='personalReceipt'
   note.textContent=message+' · Demo only'
   target.after(note)
  }
 }
 document.querySelector('.schoolDock')?.remove()
 document.getElementById('content').onclick=e=>{
  const button=e.target.closest('[data-development]')
  if(button)openDevelopment(current,button.dataset.development)
 }
 document.querySelector('.schoolPage')?.remove()
 document.body.classList.remove('schoolPageOpen')
 render(current)
 teamIdentity(current)
 decorateAwards(current,document.getElementById('content'))
 document.querySelector('#intro nav')?.remove()
 document.querySelector('#reporting')?.remove()
 workspaceHome(role)
 athleteArrival(views[role])
 playerHome(current)
 let calendar
 if(role==='guardian')familyHome(current,seasonView(views.athlete),views.coach.schoolDay)
 if(role==='coach'){
  setupTour(views.coach,views.athlete,views.guardian)
  calendar=coachPriorities(current,views.coach,group=>openRole('coach',group),plan,{
   athleteId:views.athlete.me.id,
   pickupGuardian:(event,child)=>pickupGuardian(views,role,event,child),
   weather:matchWeather,
   identity(profile){
    for(const view of Object.values(views))view.profile={...profile}
    for(const e of views.coach.events)if(e.kind==='Practice'&&!e.started&&profile.practiceCourts)e.schoolCourts=profile.practiceCourts
    openRole('coach')
   },
   share(title,body,change){
    if(change){
     if(!reviseSchedule(views,change))return
     if(!change.departure)resetAvailability(change)
    }
    postNotice(title,body,change?.id,change?change.rev+(change.departure?0:1):null,!!change?.departure)
    openRole('coach')
    document.querySelector('.schoolDock [value=Updates]').click()
   }
  })
  const menu=document.createElement('div')
  menu.className='tourMenu'
  const launch={
   'Attendance':()=>{
    const prior=views.coach.events.filter(e=>e.kind==='Practice'&&e.started&&!e.cancelled).at(-1)
    const roll=document.getElementById('event-'+prior.id).querySelector('.attendance')
    const panel=roll.closest('details')
    if(panel)panel.open=true
    roll.scrollIntoView({block:'start'})
   },
   'Challenge ladder':()=>document.querySelector('[data-act=goLadder]').click(),
   'Doubles picks':()=>{
    const f=[...document.querySelectorAll('form[data-action=dual]')].find(el=>el.querySelector('[data-line=Doubles]'))
    f.closest('details').open=true
    if(!f.querySelector('[data-format=Doubles]'))f.querySelector('[data-line=Doubles]').click()
    f.querySelector('.suggestions').scrollIntoView({block:'center'})
   },
   'Match Day':()=>document.querySelector('[data-board=match]')?.click(),
   'Player card':()=>{
    const picker=document.querySelector('[name=profilePlayer]')
    picker.value=views.athlete.me.id
    picker.dispatchEvent(new Event('change',{bubbles:true}))
    document.querySelector('.playerBadge').scrollIntoView({block:'start'})
   },
   'Awards night':()=>document.querySelector('[data-act=goAwards]').click()
  }
  for(const [title,open] of Object.entries(launch)){
   const b=document.createElement('button')
   b.textContent=title
   b.onclick=open
   menu.append(b)
  }
  document.querySelector('#intro').append(menu)
 }
 // The single fictional athlete and guardian share the same child in this demo.
 schoolTabs(current,id=>{
  if(role==='coach')return
  const d=views[role]
  const note=d.notices.find(n=>n.id===id&&n.kind==='announce')
  const group=views.coach.notices.find(n=>n.id===id)?.tracking.find(g=>g.role===role)
  if(!note||note.ack!=null||!group)return
  const index=group.waiting.indexOf(note.preview?d.me.display:d.child||d.me.display)
  if(index<0)return
  group.waiting.splice(index,1)
  note.ack=note.at+60000
  openRole(role)
  const updates=document.querySelector('.schoolDock [value=Updates]')
  updates.click()
  const receipt=[...document.querySelectorAll('.schoolPage .noticeReceipt')].find(el=>el.dataset.receipt===id)
  receipt.tabIndex=-1
  receipt.focus()
 },id=>{
  if(role!=='guardian')return
  const event=current.events.find(e=>e.id===id)
  if(event&&reply(id,event.rev,'Acknowledged'))refresh('Updates','[data-reviewed="'+id+'"]')
 },calendar)
 personalActions(current,views.coach.schoolDay,{
  signal:actions.signal,reply,
  returnPlan:id=>familyPlan(views,role,id),
  chooseReturn:(id,version,choice)=>chooseReturn(views,role,id,version,choice),
  complete:(id,done)=>role==='athlete'&&completeAssignment(views,id,done),
  share:(id,share,results)=>role==='athlete'&&updateSnapshot(views,id,share,results)
 },refresh)
 for(const b of roles.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.value===role))
 lockInputs()
 document.getElementById('status').textContent=''
 window.scrollTo(0,0)
}
function lockInputs(){
 for(const b of document.querySelectorAll('button[type=submit]:enabled')){
  b.disabled=true
  b.textContent+=' · Demo only'
 }
 for(const el of document.querySelectorAll('textarea,input[type=text],input[type=file]'))el.disabled=true
}
new MutationObserver(lockInputs).observe(document.getElementById('content'),{childList:true,subtree:true})
roles.addEventListener('click',e=>{if(e.target.matches('button'))openRole(e.target.value)})
document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation()},true)
openRole('coach')
