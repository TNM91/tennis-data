import {practiceRecap} from './practice-recap.js'
import {coachingReport} from './coaching-report.js'
import {mountMatchDay} from './dual-day.js'
import {openDevelopment} from './player-development.js'
import {openTeamDevelopment} from './team-development.js'
import {evaluatePlayer,playerButton,coachNotes,coachHistory,beginNextPractice} from './courtside.js'
import {practiceSummary,practiceTrends} from './practice-summary.mjs'
import {lineupPreview,vacancies,teamRecap} from './squad-board.js'
import {esc,drillGuide} from './ui.js'
import {makeRotation,practicePhase,applyPracticeFocus} from './rotation-plan.mjs'
const jv=['Ada Bell','Lily Ross','Tess Stone','Ella Hill','Ana Shah','Jo Park','Jane Wu','Ruby Gray','June Moss','Eve Cole','Leah Hunt','Zoe Ford','Ali King','Lucy Lin','Eva James','Maya Diaz']
const btn=(id,label)=>'<button type="button" data-board="'+id+'">'+esc(label)+'</button>'
const pick=(name,label,options,current)=>'<label>'+label+'<select name="'+name+'">'+options.map(v=>'<option '+(current===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
let saved,session,previous,draft
const combinedRoster=d=>[...d.roster,...jv.map((display,i)=>({display,id:'jv'+i}))]
function practiceBuilder(d,refresh,group){
 const people=combinedRoster(d)
 if(group){
  draft={session,saved,previous}
  previous=session?{notes:[],pending:[],html:'<details class="previousRecap"><summary>Previous practice recap</summary>'+practiceRecap(d,people,session,saved.ids,true)+'</details>'}:null
  const ids=group.players.map(p=>p.id)
  const courts=Math.ceil(ids.length/4)
  const open=(saved?.open??[1,2,3,4,5,6]).slice(0,courts)
  saved={ids,open,courts:open.length,minutes:saved?.minutes??60,target:group}
  session=null
  refresh()
 }
 const required=()=>Math.max(2,d.drills.find(x=>x.id===saved?.target?.station)?.players??2)
 const incomplete=()=>saved?.target&&Math.floor(saved.ids.length/Math.ceil(saved.ids.length/4))<required()
 const dialog=document.createElement('dialog')
 dialog.className='practiceBoard'
 dialog.setAttribute('aria-label','Practice builder')
 document.body.append(dialog)
 const header='<header><small>Varsity + JV · Practice</small>'+btn('close','Close')+'</header>'
 let round=0,timer
 const elapsed=()=>session.elapsed+(session.start===null?0:Math.max(0,Date.now()-session.start))
 function pause(){
  if(session){session.elapsed=elapsed();session.start=null}
  clearInterval(timer)
 }
 function edit(){
  pause()
  dialog.innerHTML=header+'<h2>Who’s here?</h2>'+(saved?.target?'<p>'+esc(saved.target.skill)+' · '+esc(saved.target.players.map(m=>m.display).join(', '))+'</p>':'<p>Plan a combined practice. Changes stay in this demo and leave RSVPs alone.</p>')+
   (session?'<p>Timer paused. Rebalancing keeps elapsed time and recalculates the current rotation.</p>':pick('minutes','Minutes',[60,75,90,120],saved?.minutes??90))+
   '<fieldset class="openCourts"><legend>Open courts</legend>'+[1,2,3,4,5,6].map(n=>'<label><input name="openCourt" type="checkbox" value="'+n+'" '+(!saved||saved.open.includes(n)?'checked':'')+'>'+n+'</label>').join('')+'</fieldset>'+
   '<div class="planSettings">'+btn('all','All 24')+btn('short','19 arrived')+'</div>'+
   '<output aria-live="polite"></output>'+btn('build',saved?'Rebalance courts':'Build rotations')+(incomplete()?btn('discard','Discard draft'):saved?btn('back','Discard changes'):'')+
   ['Varsity','JV'].map((label,i)=>'<details><summary>'+label+' check-in</summary>'+people.slice(i?d.roster.length:0,i?undefined:d.roster.length).map(m=>
   '<label class="check"><input type="checkbox" value="'+esc(m.id)+'" '+(!saved||saved.ids.includes(m.id)?'checked':'')+'>'+esc(m.display)+'</label>').join('')+'</details>').join('')
  dialog.onchange=preview
  preview()
  dialog.scrollTop=0
 }
 const checked=selector=>[...dialog.querySelectorAll(selector+':checked')].map(el=>el.value)
 function settings(){
  const open=checked('[name=openCourt]').map(Number)
  return {ids:checked('.check input'),open,courts:open.length,minutes:session?saved.minutes:+dialog.querySelector('[name=minutes]').value}
 }
 const plan=s=>makeRotation(people.filter(m=>s.ids.includes(m.id)),s.courts,s.minutes)
 function preview(){
  const s=settings(),n=s.ids.length
  const stations=n>=2&&s.courts?plan(s)[0].stations:[]
  const active=stations.filter(g=>g.court).length
  dialog.querySelector('output').textContent=!s.courts?'Select an open court.':n<2?'Choose at least two players.':n+' players · '+active+' courts'+(stations.length>active?' · '+(stations.length-active)+' footwork stations':'')
  const short=stations.some(g=>g.players.length<required())
  if(short||s.courts&&n<required())dialog.querySelector('output').textContent='Choose at least '+required()+' players per group. Add players or reduce courts.'
  dialog.querySelector('[data-board=build]').disabled=!stations.length||short
 }
 function finish(){
  pause()
  session.elapsed=Math.min(session.elapsed,saved.minutes*60000)
  session.finished=true
  dialog.innerHTML=header+practiceRecap(d,people,session,saved.ids)+(previous?.html??'')+
   '<details><summary>Session options</summary><p>Restart with this roster, courts and feedback.</p>'+btn('reset','Reset timer')+'</details>'
  dialog.scrollTop=0
  refresh()
 }
 function show(){
  dialog.onchange=null
  clearInterval(timer)
  const rounds=plan(saved),phase=session&&practicePhase(rounds,elapsed())
  if(session?.finished||(phase&&!phase.left))return finish()
  const summary=saved.target?{target:true,priorities:[{station:saved.target.station,players:people.filter(p=>saved.ids.includes(p.id))}],assignments:[]}:previous&&practiceSummary(people,new Set(saved.ids),saved.ids,previous.notes)
  if(summary&&!saved.target)summary.assignments.push(...previous.pending.filter(r=>saved.ids.includes(r.player.id)))
  const picks=summary?applyPracticeFocus(rounds,summary,d.drills):[]
  const intro=draft?'<section class="practiceFocus"><small>Next practice · Draft</small>'+
   (picks.length?picks.map(({drill,reason,names})=>'<p><b>'+esc(drill.title)+'</b><br>'+reason+' · '+esc([...names.values()].join(', '))+'</p>').join(''):
    '<p>Balanced rotations. No follow-up drills fit the current groups.</p>')+
   '<p>Check attendance and courts before starting.</p></section>'+btn('edit','Adjust attendance or courts'):''
  const current=phase?(phase.index===null?null:rounds[phase.index]):rounds[round]
  const running=session?.start!=null
  const controls=phase?'<section class="courtTimer"><small role="status">'+phase.name+(phase.left&&!running?' · Paused':'')+'</small><time role="timer"></time>'+
   btn('toggle',running?'Pause':'Resume')+'</section>'+
   (phase.name==='Warm-up'?'<p>Warm up together. First rotation below.</p>':phase.name==='Cool-down'?'<p>Bring the team together for recovery and a recap.</p>':''):
   btn('start','Start practice · 10 min warm-up')
  const clock=minute=>Math.floor(minute/60)+':'+String(minute%60).padStart(2,'0')
  dialog.innerHTML=header+'<h2>'+saved.ids.length+' players · '+saved.minutes+' min</h2>'+
   intro+controls+(draft?btn('discard',draft.session?'Return to recap & discard draft':'Discard draft'):'')+(phase?'':'<p>Preview rotations · Ends with a 5 min cool-down</p>'+
   '<div class="roundStrip">'+btn('prev','‹')+'<div aria-live="polite"><small>Round '+(round+1)+' of '+rounds.length+'</small><b>'+clock(current.start)+' – '+clock(current.start+current.minutes)+'</b></div>'+btn('next','›')+'</div>')+
   (draft?'':btn('edit','Adjust attendance or courts'))+(phase&&!running?btn('finish','Finish & view recap'):'')+
   (current&&!draft?'<p class="evaluationHint" role="status">Tap a player for feedback, a drill or an award.</p>':'')+
   (current?.stations??[]).map((g,i)=>{
    const drill=d.drills.find(x=>x.id===g.drill)
    return '<section class="courtStation"><small>'+(g.court?'Court '+saved.open[g.court-1]:'Off court · Zone '+(i-saved.courts+1))+' · '+current.minutes+' min</small>'+
     drillGuide(drill)+'<div>'+g.players.map(m=>draft?'<b>'+esc(m.display)+'</b>':playerButton(m,drill)).join('')+'</div></section>'
   }).join('')+(previous?.html??'')+(phase?'<details><summary>Session options</summary><p>Closing the board pauses the clock. Resetting keeps your roster and courts.</p>'+btn('reset','Reset timer')+'</details>':'')
  if(phase){
   const tick=()=>{
    const now=practicePhase(rounds,elapsed())
    if(now.name!==phase.name)return show()
    const seconds=Math.ceil(now.left/1000)
    const text=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    const time=dialog.querySelector('time')
    if(time.textContent!==text)time.textContent=text
   }
   if(running)timer=setInterval(tick,300)
   tick()
  }else for(const [name,disabled,label] of [['prev',round===0,'Previous round'],['next',round===rounds.length-1,'Next round']]){
   const b=dialog.querySelector('[data-board='+name+']')
   b.disabled=disabled
   b.setAttribute('aria-label',label)
  }
  dialog.scrollTop=0
 }
 dialog.onclick=e=>{
  const selected=e.target.closest('.courtPlayer')
  if(selected){
   const player=people.find(m=>m.id===selected.dataset.player)
   const drill=d.drills.find(x=>x.id===selected.dataset.station)
   evaluatePlayer(d,player,drill,()=>{
    if(session?.finished){
     finish()
     const notes=dialog.querySelector('.recapNote')?.closest('details')
     if(notes){notes.open=true;notes.scrollIntoView({block:'start'})}
     return
    }
    if(selected.isConnected)selected.outerHTML=playerButton(player,drill)
    const hint=dialog.querySelector('.evaluationHint')
    if(hint)hint.textContent='Saved for '+player.display+' · '+drill.title
    const focus=[...dialog.querySelectorAll('.courtPlayer')].find(b=>b.dataset.player===player.id)
    focus?.focus({preventScroll:true})
   })
   return
  }
  const action=e.target.closest('button')?.dataset.board
  if(action==='close'){pause();dialog.close();return}
  if(action==='profiles'){
   const attending=people.filter(m=>session.seen.has(m.id))
   const first=coachNotes(d).find(r=>session.seen.has(r.player.id))?.player??attending[0]
   openDevelopment(d,first.id,attending)
   return
  }
  if(action==='edit')edit()
  if(action==='back')show()
  if(action==='nextPlan'){
   draft={session,saved,previous}
   const notes=coachNotes(d).filter(r=>session.seen.has(r.player.id))
   previous={
    notes,pending:practiceTrends(coachHistory(d),notes).pending,
    html:'<details class="previousRecap"><summary>Previous practice recap</summary>'+practiceRecap(d,people,session,saved.ids,true)+'</details>'
   }
   saved={...saved,target:null,ids:[...session.seen]}
   session=null
   round=0
   refresh()
   show()
  }
  if(action==='discard'){
   ;({session,saved,previous}=draft)
   draft=null
   if(session)finish()
   else{refresh();dialog.close()}
  }
  if(action==='start'){
   if(draft){if(draft.session)beginNextPractice(draft.session.seen);draft=null}
   session={elapsed:0,start:Date.now(),seen:new Set(saved.ids)}
   refresh()
   show()
  }
  if(action==='finish'){finish();return}
  if(action==='toggle'){
   if(session.start==null)session.start=Date.now()
   else pause()
   show()
  }
  if(action==='reset'){pause();session=null;round=0;refresh();show()}
  if(action==='all'||action==='short'){
   dialog.querySelectorAll('.check input').forEach((el,i)=>{el.checked=action==='all'||![1,6,10,14,20].includes(i)})
   preview()
  }
  if(action==='build'){
   saved={...settings(),target:saved?.target}
   if(session)for(const id of saved.ids)session.seen.add(id)
   round=0
   refresh()
   show()
  }
  if(action==='prev'||action==='next'){round+=action==='prev'?-1:1;show()}
 }
 dialog.oncancel=pause
 dialog.onclose=()=>{clearInterval(timer);dialog.remove()}
 if(saved&&!incomplete())show()
 else edit()
 dialog.showModal()
}
export function coachPriorities(d,original,refreshResults,plan){
 if(!d.supervised||d.me.role!=='coach')return
 const events=d.events.filter(e=>!e.cancelled&&!e.closed)
 const live=events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay)
 const pending=events.find(e=>!e.started&&d.roster.some(m=>!e.answers.some(a=>a.actor===m.id)))
 const replies=pending?d.roster.filter(m=>!pending.answers.some(a=>a.actor===m.id)).length:0
 const roll=live?d.roster.filter(m=>!live.attendance.some(a=>a.student===m.id)).length:0
 const family=d.notices.flatMap(n=>n.tracking??[]).filter(g=>g.role==='guardian').reduce((n,g)=>n+g.waiting.length,0)
 const section=document.createElement('section')
 const away=events.find(e=>e.kind==='Dual'&&!e.started)
 const blocked=()=>draft?'Review or discard the current draft before planning another group.':session&&!session.finished?'Finish the current practice before planning a group.':saved&&!session?'Complete the current rotation plan before starting a group.':''
 section.className='coachPriorities'
 section.innerHTML='<small>Varsity · Today</small><h2>'+esc(live?.title??'Team check-in')+'</h2>'+
  '<div class="quickCounts">'+(live?btn('roll',roll+' to mark'):'')+(pending?btn('rsvps',new Date(pending.starts+'Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})+' · '+replies+' RSVPs due'):'')+btn('family',family+' family replies due')+'</div>'+
  (live?btn('match','Match Day · '+(live.dual?live.dual.won+'–'+live.dual.lost:'Build lineup')):'')+btn('builder','')+btn('teamDevelopment','Team development')
  const refresh=()=>{
   section.querySelector('[data-board=builder]').textContent=draft?'Review next practice':session?.finished?'View practice recap':saved?'Resume practice · '+saved.ids.length+' players':'Plan combined practice · 24 players'
   if(away)section.querySelector('[data-board=lineup]').textContent=vacancies(away)?'Lineup · '+vacancies(away)+' open':'Lineup · 6/6'
  }
 section.insertAdjacentHTML('beforeend','<div class="planSettings">'+(away?btn('lineup','Lineup'):'')+btn('recap','Season recap')+'</div>'+btn('weekly','Weekly coaching report'))
 refresh()
 section.onclick=e=>{
  const key=e.target.closest('button')?.dataset.board
  if(key==='weekly'){
   const sessions=coachHistory(d).slice()
   const finished=draft?.session??session
   if(finished?.finished)sessions.push(coachNotes(d).filter(r=>finished.seen.has(r.player.id)))
   coachingReport(d,combinedRoster(d).slice(d.roster.length),sessions,{
    away,open:away?vacancies(away):0,blocked:blocked(),
    practice:group=>practiceBuilder(d,refresh,group),
    navigate:id=>section.querySelector('[data-board="'+id+'"]')?.click()
   })
  }
  if(key==='builder')practiceBuilder(d,refresh)
  if(key==='teamDevelopment'){
   openTeamDevelopment(d,combinedRoster(d),blocked(),group=>practiceBuilder(d,refresh,group))
  }
  if(key==='lineup'&&away)lineupPreview(d,away,refresh,combinedRoster(d).slice(d.roster.length))
  if(key==='recap')teamRecap(d,combinedRoster(d).slice(d.roster.length))
  if(key==='family')document.querySelector('.schoolDock [value=Updates]').click()
  if(key==='match'&&!live.dual)document.querySelector('.command')?.scrollIntoView({block:'start'})
  if(key==='roll'||key==='rsvps'){
   const event=document.getElementById('event-'+(key==='roll'?live:pending).id)
   const target=event.querySelector(key==='roll'?'.attendance':'.eventComms')||event
   if(target.tagName==='DETAILS')target.open=true
   target.scrollIntoView({block:'start'})
  }
 }
 document.querySelector('.schoolToday').before(section)
 if(live)mountMatchDay(original,original.events.find(e=>e.id===live.id),combinedRoster(d).slice(d.roster.length),section.querySelector('[data-board=match]'),refreshResults,blocked)
 if(plan&&!blocked())practiceBuilder(d,refresh,plan)
}
