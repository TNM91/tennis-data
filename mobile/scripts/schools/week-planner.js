import {esc,schoolTime} from './ui.js'
import {panel,coachOnly,action,select,numbers,squadsFor,squadLabels} from './program-shell.js'
import {makeRotation,applyPracticeFocus} from './rotation-plan.mjs'
import {practiceWindow,seasonDates,practiceDrafts} from './season-plans.mjs'
import {calendarRows} from './season-calendar.mjs'
import {endsAt} from './schedule-change.mjs'
import {maxCourts} from './school-roster.mjs'
import {waveList,enableWaveSearch} from './practice-auto.js'

const plans=new Map()
let savedSchedule
export function practiceDefaults(d){
 return savedSchedule??{days:d.events.filter(e=>e.kind==='Practice'&&!e.cancelled&&!e.started&&seasonDates(d.schoolDay).includes(e.starts.slice(0,10))).map(e=>e.starts.slice(0,10)),time:'15:30',courts:3,minutes:90}
}
export function seasonPractice(d,groups,week,apply=false){
 const result=practiceDrafts(d,groups,week,plans)
 if(apply){
  savedSchedule=week
  plans.clear()
  for(const [key,value] of result.drafts)plans.set(key,value)
 }
 return result
}
export function weekCount(){return plans.size}
export function calendarDrafts(d){
 if(!coachOnly(d))return []
 return [...plans].map(([date,p])=>({kind:'Draft',starts:date+'T'+p.time,title:p.skill,minutes:p.minutes,courts:p.courts,players:p.ids.length}))
}
export function planWeek(d,jv,blocked,run,date=d.schoolDay,refresh,calendarTools){
 if(!coachOnly(d))return
 const month=practiceWindow(d)
 if(!month.includes(date))return
 const host=panel('Practice week')
 const find=q=>host.querySelector(q)
 const groups=squadsFor(d,jv)
 const people=[...d.roster,...jv]
 let days
 const eventFor=day=>d.events.find(e=>e.starts.startsWith(day)&&!e.cancelled&&!e.started&&e.kind==='Practice')
 const drills=Object.fromEntries(d.drills.map(x=>[x.id,x.title]))
 let round=0,proposal,dirty=false
 function strip(){
  find('.weekStrip').innerHTML=days.map(day=>{
   const label=new Date(day+'T00:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})
   const status=plans.has(day)?'Draft':eventFor(day)?'Practice':'Open'
   return '<button type="button" data-day="'+day+'" aria-label="'+label+' '+day.slice(-2)+' · '+status+'" aria-pressed="'+(day===date)+'"><small>'+label+'</small>'+day.slice(-2)+'<i class="'+status+'"></i></button>'
  }).join('')
 }
 function draw(){
  dirty=false
  round=0
  const event=eventFor(date)
  const dual=d.events.find(e=>e.starts.startsWith(date)&&e.kind==='Dual'&&!e.cancelled)
  const saved=plans.get(date)
  const attending=new Set(saved?.ids??groups[0].map(p=>p.id))
  const out=person=>event?.answers.some(a=>a.actor===person.id&&a.answer==='Unavailable')
  const focus=saved?.station??event?.plan?.blocks.find(b=>b.drill!=='split-step-rhythm'&&drills[b.drill])?.drill??'return-depth-lane'
  const index=Math.floor(month.indexOf(date)/7)
  days=month.slice(index*7,(index+1)*7)
  const weekNav=(n,label)=>'<button type="button" '+(month[n]?'data-day="'+month[n]+'"':'disabled')+'>'+label+'</button>'
  host.innerHTML='<div class="weekNav">'+weekNav(index*7-7,'Earlier')+'<h2>Week '+(index+1)+'</h2>'+weekNav(index*7+7,'Later')+'</div><div class="weekStrip"></div><p class="weekKey">Blue · Practice &nbsp; Lime · Saved draft</p>'+
   '<section class="weekCard"><small>'+esc(new Date(date+'T00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'}))+'</small><h3>'+esc(event?.title??'Extra practice')+'</h3>'+
   (dual?'<p>Match day · '+esc(dual.title)+' · '+esc(dual.starts.slice(11))+'</p>':'')+
   (event&&saved&&saved.time!==event.starts.slice(11,16)?'<p>Team calendar · '+esc(schoolTime(event.starts))+'</p>':'')+
   '<p>Private plan. Team events and RSVPs stay unchanged.</p></section>'+
   '<label>Practice starts · Central<input type="time" name="time" required value="'+(saved?.time??event?.starts.slice(11,16)??'15:30')+'"></label>'+
   '<div class="planSettings">'+select('minutes','Minutes',{60:60,75:75,90:90,120:120},saved?.minutes??90)+select('courts','Courts available',numbers(maxCourts,1),saved?.courts??d.profile.practiceCourts??3)+'</div>'+
   '<div class="calFlags draftWarnings" role="status"></div>'+
   select('station','Focus drill',drills,focus)+
   '<details class="weekPlayers"><summary></summary><div class="planSettings">'+['Varsity','JV','All '+people.length,'Clear'].map((label,i)=>action('group',label,'data-group="'+i+'"')).join('')+'</div>'+
   groups.map((g,i)=>g.length?'<small>'+squadLabels[i]+'</small>'+g.map(p=>'<label class="check"><input type="checkbox" value="'+esc(p.id)+'" data-squad="'+i+'" '+(out(p)?'disabled':attending.has(p.id)?'checked':'')+'>'+esc(p.display)+(out(p)?' · Out':'')+'</label>').join(''):'').join('')+'</details>'+
   '<div class="weekRotation"></div><output aria-live="polite"></output>'+
   action('save','Save day')+action('run','Save & open rotations',blocked()?'disabled':'')+
   (blocked()?'<p>'+esc(blocked())+'</p>':'')+
   (saved?action('reset','Remove private draft'):'')
  strip()
  preview()
  host.closest('dialog').scrollTop=0
 }
 function preview(){
  const ids=[...host.querySelectorAll('.weekPlayers input:checked')].map(x=>x.value)
  const players=people.filter(m=>ids.includes(m.id))
  const value=name=>find('[name='+name+']').value
  const minutes=+value('minutes'),courts=+value('courts'),station=value('station'),time=value('time')
  const drill=d.drills.find(x=>x.id===station)
  const rounds=ids.length>=2?makeRotation(players,courts,minutes):[]
  const picks=rounds.length&&applyPracticeFocus(rounds,{target:true,priorities:[{station,players}],assignments:[]},d.drills)
  const candidate={starts:date+'T'+time,minutes,courts}
  const outside=!!time&&endsAt(candidate)>d.expires
  const warnings=outside?['Choose an earlier time so practice ends within the season.']:
   time?calendarRows(d,[candidate],calendarTools).find(r=>r.draft).conflicts:[]
  find('.draftWarnings').innerHTML=warnings.map(text=>'<p class="calConflict">'+esc(text)+'</p>').join('')
  const valid=!!picks.length&&!!time&&!outside
  find('.weekPlayers summary').textContent=ids.length+' players · Adjust attendance'
  find('output').textContent=!time?'Choose a start time.':outside?warnings[0]:!valid?'Plan at least '+Math.max(2,drill.players)+' per group. Adjust the roster, courts or drill.':dirty?'Save changes before switching days.':plans.has(date)?'Saved for this demo':''
  find('[data-program=save]').disabled=!valid
  find('[data-program=run]').disabled=!valid||!!blocked()
  proposal=valid?{time,minutes,courts,ids,station,skill:drill.title}:null
  const current=rounds[round]
  find('.weekRotation').innerHTML=!valid?'':'<div class="row"><small>Round '+(round+1)+' of '+rounds.length+'</small>'+action('next','Next round')+'</div>'+
   waveList(rounds,current)+current.stations.filter(g=>!current.wave||g.court).map(g=>'<div class="rotationRow"><b>'+(g.court?'Court '+g.court:'Footwork')+'</b><div>'+esc(drills[g.drill])+'<p>'+esc(g.players.map(m=>m.display).join(' · '))+'</p></div></div>').join('')+
   '<p>10 min warm-up · '+rounds.length+' rounds · 5 min cool-down</p>'
  enableWaveSearch(host)
 }
 host.onchange=()=>{dirty=true;round=0;preview()}
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.day){
   if(dirty){
    find('output').textContent='Save this day or discard your edits first.'
    find('output').insertAdjacentHTML('beforeend',action('discard','Discard edits'))
    find('output').scrollIntoView({block:'center'})
    return
   }
   date=b.dataset.day
   return draw()
  }
  const key=b.dataset.program
  if(key==='discard')return draw()
  if(key==='reset'){plans.delete(date);refresh();return draw()}
  if(key==='group'){
   for(const box of host.querySelectorAll('.weekPlayers input:enabled'))box.checked=b.dataset.group==='2'||box.dataset.squad===b.dataset.group
   host.onchange()
  }
  if(key==='next'){
   round=(round+1)%makeRotation(people.filter(p=>proposal.ids.includes(p.id)),proposal.courts,proposal.minutes).length
   preview()
  }
  if((key==='save'||key==='run')&&proposal){
   plans.set(date,proposal)
   refresh()
   dirty=false
   if(key==='run'&&!blocked()){
    host.closest('dialog').close()
    return run({...proposal,players:people.filter(p=>proposal.ids.includes(p.id))})
   }
   draw()
   find('output').textContent='Day saved · Pick another date to keep planning.'
  }
 }
 draw()
}
