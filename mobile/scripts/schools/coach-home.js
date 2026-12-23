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
 const icons={
  auto:'M4 5h16v15H4zM8 5v15m8-15v15M3 12h18M8 8h8M8 16h8M12 8v8',
  roll:'M3 6l2 2 3-4M3 13l2 2 3-4M3 20l2 2 3-4M12 6h9M12 13h9M12 20h9',
  simulate:'M8 3h8v6H8zM3 15h6v6H3zm12 0h6v6h-6zM12 9v3H6v3m6-3h6v3',
  announce:'M3 9h6l11-5v15L9 14H3zM9 9v5M5 14l2 6h3l-2-6'
 }
 const quick=document.createElement('div')
 quick.className='coachQuick'
 quick.setAttribute('role','group')
 quick.setAttribute('aria-label','Coach quick actions')
 const options=[['auto','Practice'],...(live?[['roll','Attendance']]:[]),...(away?[['simulate','Lineups']]:[]),['announce','Update']]
 quick.innerHTML=options.map(([key,label])=>'<button type="button" data-fast="'+key+'"><svg aria-hidden="true" viewBox="0 0 24 25"><path d="'+icons[key]+'"/></svg>'+label+'</button>').join('')
 quick.onclick=e=>{
  const key=e.target.closest('button')?.dataset.fast
  if(key==='roll')section.querySelector('[data-board=roll]').click()
 }
 for(const b of quick.children)if(b.dataset.fast!=='roll')b.dataset.board=b.dataset.fast
 section.querySelector('.coachDate').after(quick)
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
 const bulk=document.createElement('button')
 bulk.type='button'
 bulk.className='groupCheckIn'
 const selects=()=>[...details.querySelectorAll('select')]
 let batch=[]
 function rollLabel(){
  const remaining=selects().filter(s=>!s.value).length
  bulk.disabled=!batch.length&&!remaining
  bulk.textContent=batch.length?'Undo group check-in':remaining?'Mark remaining present · '+remaining:'Roll complete'
 }
 bulk.onclick=()=>{
  const undo=batch.length>0
  const changed=undo?batch:selects().filter(s=>!s.value)
  for(const s of changed){
   s.value=undo?'':'Present'
   s.dispatchEvent(new Event('change'))
  }
  batch=undo?[]:changed
  rollLabel()
 }
 tip.after(bulk)
 for(const form of details.querySelectorAll('form[data-action=attendance]')){
  const select=form.querySelector('select')
  const id=form.dataset.student
  const label=select.closest('label')
  form.replaceWith(label)
  select.onchange=()=>{
   batch=batch.filter(s=>s!==select)
   rollLabel()
   const index=live.attendance.findIndex(a=>a.student===id)
   if(index>=0)live.attendance.splice(index,1)
   if(d.attendanceOptions.includes(select.value))live.attendance.push({event:live.id,student:id,status:select.value,version:1})
   update()
  }
 }
 const back=document.createElement('button')
 rollLabel()
 back.type='button'
 back.textContent='Back to today'
 back.onclick=()=>{details.open=false;roll.focus({preventScroll:true});section.scrollIntoView({block:'start'})}
 details.append(back)
}
