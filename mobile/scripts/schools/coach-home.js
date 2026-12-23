import {esc} from './ui.js'
import {coachOnly} from './program-shell.js'

const time=value=>new Date(value+'Z').toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'})
const date=(value,weekday='short')=>new Date(value.slice(0,10)+'T12:00Z').toLocaleDateString('en-US',{weekday,month:'short',day:'numeric',timeZone:'UTC'})
const outstanding=(notice,role)=>notice.tracking?.filter(t=>!role||t.role===role).reduce((sum,t)=>sum+t.waiting.length,0)??0

export function coachHome(d,section,live,pending,away){
 if(!coachOnly(d))return
 const practice=document.querySelector('.schoolToday')
 const replies=pending?d.roster.filter(m=>!pending.answers.some(a=>a.actor===m.id)).length:0
 const family=d.notices.reduce((n,item)=>n+outstanding(item,'guardian'),0)
 const urgent=d.notices.find(n=>n.preview&&outstanding(n))
 const metric=(key,n,label)=>'<button type="button" data-board="'+key+'"><strong>'+n+'</strong><span>'+label+'</span></button>'
 section.className='coachPriorities'
 section.innerHTML='<div class="coachDate"><div><small>Coach · Today</small><h2>'+date(d.schoolDay,'long')+'</h2></div><button type="button" data-board="center" aria-haspopup="dialog">Season center</button></div>'+
  (urgent?'<button class="coachUrgent" type="button" data-board="urgent"><small>Awaiting confirmation · '+outstanding(urgent)+'</small><b>'+esc(urgent.preview.title)+'</b></button>':'')+
  (live?'<div class="homeMatch"><small>'+time(live.starts)+' · '+esc(live.venue)+'</small><h3>'+esc(live.title)+'</h3><button type="button" data-board="match">Build lineup</button></div>':'')+
  '<div class="quickCounts">'+(live?metric('roll',0,'Attendance'):'')+
  (pending?metric('rsvps',replies,'RSVPs due'):'')+metric('family',family,'Family replies due')+'</div>'+
  '<div class="goalInbox" hidden></div>'+
  '<button type="button" data-board="followUps" aria-haspopup="dialog"></button>'+
  (away?'<div class="nextDual"><button class="homeAway" type="button" data-board="reviewLineup"><span><small>Next dual · '+date(away.starts)+'</small><b>'+esc(away.title)+'</b></span><strong></strong></button>'+
   '<button type="button" data-board="prep" aria-haspopup="dialog"><b>Match prep</b><span></span></button>'+
   '<button type="button" data-board="tripReview" aria-haspopup="dialog" hidden><span>Lineup changed</span><b>Review travel ›</b></button></div>':'')+
  '<button type="button" data-board="builder"></button>'
 if(pending)section.querySelector('[data-board=rsvps]').setAttribute('aria-label',replies+' replies due for '+pending.title+' on '+date(pending.starts))
 if(urgent)section.querySelector('[data-board=urgent]').onclick=()=>{
  document.querySelector('.schoolDock [value=Updates]').click()
  const card=[...document.querySelectorAll('.schoolPage article')].find(el=>el.querySelector('h3')?.textContent===urgent.preview.title)
  if(card){card.tabIndex=-1;card.focus({preventScroll:true});card.scrollIntoView({block:'center'})}
 }
 practice.before(section)
 section.querySelector('.quickCounts').after(practice)
 if(!live)return
 if(live.dual&&!live.dual.final){
  const card=section.querySelector('.homeMatch')
  card.classList.add('matchPulse')
  card.innerHTML='<button type="button" data-board="match"><small>'+time(live.starts)+' · '+esc(live.venue)+'</small><b>'+esc(live.title)+'</b></button>'+
   '<div class="homeSquadScores"><button type="button" data-match-side="0"></button><button type="button" data-match-side="1"></button></div>'+
   '<button type="button" data-match-next></button>'
 }
 const roll=section.querySelector('[data-board=roll]')
 const details=document.getElementById('event-'+live.id)?.querySelector('.attendance')
 const update=()=>{
  const count=d.roster.filter(player=>live.attendance.some(a=>a.student===player.id)).length
  roll.querySelector('strong').textContent=count+'/'+d.roster.length
  roll.querySelector('span').textContent=count===d.roster.length?'Roll complete':'Attendance'
  if(details)details.querySelector('summary').textContent='Attendance · '+count+'/'+d.roster.length
 }
 update()
 if(!details)return
 const tip=details.querySelector('p')
 tip.textContent='Choose a status to mark attendance for this demo. Match check-ins stay separate.'
 for(const form of details.querySelectorAll('form[data-action=attendance]')){
  const select=form.querySelector('select')
  const id=form.dataset.student
  const label=select.closest('label')
  form.replaceWith(label)
  select.onchange=()=>{
   const index=live.attendance.findIndex(a=>a.student===id)
   if(index>=0)live.attendance.splice(index,1)
   if(d.attendanceOptions.includes(select.value))live.attendance.push({event:live.id,student:id,status:select.value,version:1})
   update()
  }
 }
 const back=document.createElement('button')
 back.type='button'
 back.textContent='Back to today'
 back.onclick=()=>{details.open=false;roll.focus({preventScroll:true});section.scrollIntoView({block:'start'})}
 details.append(back)
}
