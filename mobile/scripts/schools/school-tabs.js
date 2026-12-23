import {practiceFeedback,practiceHonors,squadMedals} from './courtside.js'
import {trophyCase} from './celebration.js'
import {seasonCalendar} from './season-calendar.js'
import {travelLabel} from './personal-week.mjs'
import {staffTrip} from './team-travel.mjs'
import {goalFor} from './player-insights.mjs'
import {openDevelopment} from './player-development.js'
import {weekReturn} from './coaching-week.js'
import {esc,schoolTime,locationLabel,drillGuide,snapshotBody} from './ui.js'
import {drillAction,replyLabel} from './personal-actions.js'

const icons={
 Home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
 Calendar:'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
 Updates:'M4 4h16v13H9l-5 4ZM8 9h8m-8 4h5',
 Drills:'M5 20 10 4h4l5 16M3 20h18M8 11h8m-9 5h10',
 Awards:'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v6m-5 0h10',
 Progress:'M3 3v18h18M7 16l5-6 3 3 6-8'
}
function row(label,title,detail,action=''){
 return '<article><small>'+esc(label)+'</small><h3>'+esc(title)+'</h3><p>'+esc(detail)+'</p>'+action+'</article>'
}
function schedule(d){
 const events=d.events.filter(e=>!e.cancelled).sort((a,b)=>a.starts.localeCompare(b.starts))
 const item=e=>row(e.kind+' · '+schoolTime(e.starts),e.title,locationLabel(e)+(e.departure?' · '+travelLabel(e):''),
  '<button type="button" data-event-link="'+esc(e.id)+'">Open '+(e.kind==='Dual'?'match':'practice')+' →</button>'+
  (!e.started&&!e.closed&&!e.pastDay&&d.me.role!=='coach'?'<button type="button" data-agenda="'+esc(e.id)+'">'+esc(replyLabel(d,e))+' ›</button>':''))
 const current=events.filter(e=>!e.pastDay&&!e.closed),past=events.filter(e=>e.pastDay||e.closed)
 return d.events.filter(e=>e.cancelled&&e.rescheduled).map(e=>row('Cancelled · Weather',e.title,schoolTime(e.starts)+' · '+e.venue)).join('')+
  (current.map(item).join('')||'<p>No upcoming events.</p>')+
  (past.length?'<details><summary>Earlier events · '+past.length+'</summary>'+past.reverse().map(item).join('')+'</details>':'')
}
function updates(d){
 const travel=d.events.filter(e=>staffTrip(d,e)||(!e.started&&!e.cancelled&&e.travel&&e.travel!=='No group travel')).map(e=>{
  const reviewed=e.travelReplies?.reduce((sum,r)=>sum+r.confirmed,0)
  const total=e.travelReplies?.reduce((sum,r)=>sum+r.total,0)
  const action=d.me.role==='coach'?'<b>'+reviewed+' of '+total+' guardians reviewed</b>':
   d.me.role==='guardian'?(e.answers.some(a=>a.actor===d.me.id&&a.answer==='Acknowledged')?'<strong tabindex="-1" data-reviewed="'+esc(e.id)+'">Travel reviewed · Demo only</strong>':'<button type="button" data-bus="'+esc(e.id)+'">Confirm travel details</button>'):''
  const extra=e.travel!=='School bus'?'':d.me.role==='coach'&&total?'<button type="button" data-travel-roster="'+esc(e.id)+'">Travel roster ›</button>':
   d.me.role==='guardian'&&e.returnAt&&e.answers.some(a=>a.actor===d.me.id&&a.answer==='Acknowledged')?'<button type="button" data-agenda="'+esc(e.id)+'">Return plans ›</button>':''
  return row(travelLabel(e),e.title,schoolTime(e.starts)+' · '+locationLabel(e),action+extra)
 }).join('')
 return '<p>Team announcements reach both coaches, athletes and guardians. No private messages.</p>'+
  travel+
  d.notices.map(n=>{
   const event=d.events.find(e=>e.id===n.event)
   const tracking=n.tracking?.map(g=>'<span>'+esc(g.role==='guardian'?'Guardians':'Athletes')+' · '+(g.total-g.waiting.length)+' of '+g.total+' confirmed</span>').join('')||''
   const confirm=d.me.role==='coach'||n.kind!=='announce'?'':n.ack!=null?'<strong class="noticeReceipt" data-receipt="'+esc(n.id)+'">Confirmed · Demo only</strong>':'<button type="button" data-confirm="'+esc(n.id)+'">Confirm I’ve read this</button>'
   const people=n.preview&&d.me.role==='coach'?n.tracking.map(g=>'<p class="readBy">'+esc(g.role==='guardian'?'Guardian':'Athlete')+' · '+esc(g.waiting[0]??g.recipient)+' · '+(g.waiting.length?'Waiting':'Confirmed')+'</p>').join(''):''
   return row('Coach '+n.author,n.preview?.title||event?.title||'Varsity announcement',n.preview?.body||n.body,tracking+people+confirm+
    (event&&!event.cancelled?'<button type="button" data-event-link="'+esc(event.id)+'">View event</button>':''))
  }).join('')
}
function drills(d){
 const work=d.records.filter(r=>r.kind==='Assignment'&&r.drill&&(d.me.role==='coach'||r.student===d.me.id))
 const practice=d.events.find(e=>e.plan&&!e.cancelled&&!e.started)
 const guide=id=>drillGuide(d.drills.find(x=>x.id===id))
 return work.map(r=>row(r.completed!=null?'Completed':'Assigned drill',d.roster?.find(m=>m.id===r.student)?.display||r.practice,r.body,guide(r.drill)+(d.me.role==='athlete'?drillAction(r):''))).join('')+
  (practice?row('Next practice',practice.title,schoolTime(practice.starts),practice.plan.blocks.map(b=>guide(b.drill)).join('')):'')
}
export function schoolTabs(d,confirmNotice,confirmTravel,calendar){
 const family=d.me.role==='guardian'
 const tabs=['Home','Calendar','Updates',...(family?['Progress']:['Drills','Awards'])]
 const dock=document.createElement('nav'),page=document.createElement('section')
 dock.className='schoolDock'
 dock.setAttribute('aria-label','School workspace')
 page.className='schoolPage'
 page.hidden=true
 document.querySelector('main').append(page,dock)
 function select(name){
  const home=name==='Home'
  document.body.classList.toggle('schoolPageOpen',!home)
  page.hidden=home
  for(const b of dock.children)b.setAttribute('aria-current',b.value===name?'page':'false')
  page.replaceChildren()
  if(!home){
  page.innerHTML='<small>'+esc(d.school)+' · '+(d.me.role==='coach'&&['Awards','Drills'].includes(name)?'Varsity + JV':'Varsity')+'</small><h2>'+name+'</h2>'
  if(name==='Drills'){
   const goal=goalFor(d,d.me.id)
   if(d.me.role==='athlete'&&goal)page.innerHTML+=row('My goal · '+goal.stage,goal.skill,goal.cue,'<button type="button" data-goal-view>Open goal &amp; drill</button>')
   page.innerHTML+=practiceFeedback(d)
  }
   if(name==='Calendar'&&calendar){
    seasonCalendar(page,d,calendar)
   }else if(name==='Awards'){
    const goal=goalFor(d,d.me.id)
    page.innerHTML+=trophyCase(d)+(d.me.role==='athlete'&&goal?.match?
     '<button type="button" data-award-goal>View my '+esc(goal.skill.toLowerCase())+' goal ›</button>':'')+practiceHonors(d)
    const certificates=document.querySelectorAll('#content .awardsNight .certificate')
    for(const cert of certificates){
     const copy=cert.cloneNode(true)
     if(cert.querySelector('canvas'))copy.querySelector('canvas').getContext('2d').drawImage(cert.querySelector('canvas'),0,0)
     copy.querySelector('[data-print]')?.remove()
     page.append(copy)
    }
    if(!page.querySelector('.certificate'))page.append('Your season awards will appear here.')
   }else if(name==='Progress'){
    page.innerHTML+=d.snapshot?'<article class="sharedSeason"><small>Shared by '+esc(d.child)+'</small><h3>Season milestones</h3>'+snapshotBody(d.snapshot)+'<p>This snapshot changes when your athlete shares it again.</p></article>':'No progress shared yet.'
   }else page.innerHTML+=({Calendar:schedule,Updates:updates,Drills:drills})[name](d)
   weekReturn(page,name)
  }
  window.scrollTo(0,0)
 }
 for(const name of tabs){
  const b=document.createElement('button')
  b.type='button'
  b.value=name
  b.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[name]+'"/></svg>'+name
  b.onclick=()=>select(name)
  dock.append(b)
 }
 page.onclick=e=>{
  if(d.me.role==='athlete'&&e.target.closest('[data-award-goal]'))return openDevelopment(d,d.me.id,[d.me],()=>select('Awards'))
  const award=e.target.closest('[data-medalist]')?.dataset
  if(award){
   const player=squadMedals(d).find(m=>m.player.id===award.medalist)?.player
   if(player)openDevelopment(d,player.id,[player],null,award.medal)
   return
  }
  if(d.me.role==='athlete'&&e.target.closest('[data-goal-view]'))return openDevelopment(d,d.me.id,[d.me],()=>select('Drills'))
  const bus=e.target.closest('[data-bus]')
  if(bus&&family){confirmTravel(bus.dataset.bus);return}
  const roster=e.target.closest('[data-travel-roster]')
  if(roster&&calendar){
   const trip=d.events.find(event=>event.id===roster.dataset.travelRoster)
   if(trip)calendar.travel(trip)
   return
  }
  const confirm=e.target.closest('[data-confirm]')
  if(confirm){
   confirmNotice(confirm.dataset.confirm)
   return
  }
  const link=e.target.closest('[data-event-link]')
  if(!link)return
  const target=document.getElementById('event-'+link.dataset.eventLink)
  if(!target)return
  select('Home')
  for(let el=target.parentElement;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
 }
 select('Home')
}
