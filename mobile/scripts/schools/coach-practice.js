import {practiceRecap} from './practice-recap.js'
import {coachingReport} from './coaching-report.js'
import {mountMatchDay,currentLines} from './dual-day.js'
import {playingPanel,seasonRows} from './match-tools.js'
import {openDevelopment} from './player-development.js'
import {goalFor} from './player-insights.mjs'
import {openTeamDevelopment} from './team-development.js'
import {evaluatePlayer,playerButton,coachNotes,coachHistory,beginNextPractice} from './courtside.js'
import {practiceSummary,practiceTrends} from './practice-summary.mjs'
import {lineupPreview,vacancies,teamRecap,lineupCount,releasePicks} from './squad-board.js'
import {rosterManager,squadsFor,squadLabels} from './program-shell.js'
import {identity,familyPreview} from './school-spirit.js'
import {planWeek,weekCount} from './week-planner.js'
import {seasonSetup} from './season-setup.js'
import {coachHome} from './coach-home.js'
import {celebrate} from './celebration.js'
import {coachWeek} from './coaching-week.js'
import {esc,drillGuide} from './ui.js'
import {makeRotation,practicePhase,applyPracticeFocus} from './rotation-plan.mjs'
const jv=['Ada Bell','Lily Ross','Tess Stone','Ella Hill','Ana Shah','Jo Park','Jane Wu','Ruby Gray','June Moss','Eve Cole','Leah Hunt','Zoe Ford','Ali King','Lucy Lin','Eva James','Maya Diaz']
const btn=(id,label)=>'<button type="button" data-board="'+id+'">'+esc(label)+'</button>'
const toolIcons={
 celebrate:'M7 3h10v7a5 5 0 0 1-10 0zM7 5H3q0 6 5 6m9-6h4q0 6-5 6M12 15v5M7 21h10',
 reps:'M3 20h18M6 16v-5m6 5V4m6 12V8',
 roster:'M2 20v-2a6 6 0 0 1 12 0v2M8 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6M16 4a3 3 0 0 1 0 6m1 2a6 6 0 0 1 5 6v2',
 lineup:'M3 4h18v16H3zM6 4v16M18 4v16M2 12h20M6 8h12M6 16h12M12 8v8',
 week:'M3 5h18v16H3ZM3 10h18M7 3v4m10-4v4M8 15l3 3 5-5',
 news:'M3 5h18v13H9l-6 4ZM7 9h10m-10 5h6',
 identity:'M12 2l9 4v5q0 7-9 11-9-4-9-11V6ZM8 11l3 3 5-6',
 teamDevelopment:'M3 4v16h18M7 15l5-6 3 3 6-7m-5 0h5v5'
}
const teamTool=(id,title)=>'<button type="button" data-board="'+id+'"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+toolIcons[id]+'"/></svg><span>'+esc(title)+'</span></button>'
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
  const open=group.courts?[1,2,3,4,5,6].slice(0,group.courts):(saved?.open??[1,2,3,4,5,6]).slice(0,courts)
  saved={ids,open,courts:open.length,minutes:group.minutes??saved?.minutes??60,target:group}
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
   squadsFor(d,people.slice(d.roster.length)).map((group,i)=>!group.length?'':'<details><summary>'+squadLabels[i]+' check-in</summary>'+group.map(m=>
   '<label class="check"><input type="checkbox" value="'+esc(m.id)+'" '+((saved?saved.ids.includes(m.id):i<2)?'checked':'')+'>'+esc(m.display)+'</label>').join('')+'</details>').join('')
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
export function coachPriorities(d,original,refreshResults,plan,program){
 if(!d.supervised||d.me.role!=='coach')return
 const events=d.events.filter(e=>!e.cancelled&&!e.closed)
 const live=events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay)
 const pending=events.find(e=>!e.started&&d.roster.some(m=>!e.answers.some(a=>a.actor===m.id)))
 const section=document.createElement('section')
 const away=events.find(e=>e.kind==='Dual'&&!e.started)
 const reserves=combinedRoster(d).slice(d.roster.length)
 const blocked=()=>draft?'Review or discard the current draft before planning another group.':session&&!session.finished?'Finish the current practice before planning a group.':saved&&!session?'Complete the current rotation plan before starting a group.':''
 coachHome(d,section,live,pending,away)
 coachWeek(d,section)
 const inbox=section.querySelector('.goalInbox')
 function reviewQueue(){
  const ready=combinedRoster(d).filter(m=>goalFor(d,m.id)?.stage==='practiced')
  inbox.hidden=!ready.length
  inbox.innerHTML=ready.map(m=>'<button type="button" data-review-goal="'+esc(m.id)+'"><small>Ready for review</small><b>'+esc(m.display)+' · '+esc(goalFor(d,m.id).skill)+'</b></button>').join('')
 }
 section.addEventListener('goalchange',reviewQueue)
 reviewQueue()
  const refresh=()=>{
   const groups=squadsFor(d,reserves)
   const active=groups[0].length+groups[1].length
   section.querySelector('[data-board=builder]').textContent=draft?'Review next practice':session?.finished?'View practice recap':saved?'Resume practice · '+saved.ids.length+' players':'Plan combined practice · '+active+' players'
   section.querySelector('[data-board=week] span').textContent=weekCount()?'Practice week · '+weekCount():'Practice week'
   if(away)section.querySelector('[data-board=lineup] span').textContent=vacancies(away)?'Lineup · '+vacancies(away)+' open':'Lineup · '+lineupCount(away)+'/'+lineupCount(away)
   if(away)section.querySelector('.homeAway strong').textContent=vacancies(away)?vacancies(away)+' varsity open':'Varsity filled'
   section.querySelector('.programCounts').textContent=groups.map((group,i)=>group.length+' '+squadLabels[i]).join(' · ')
  }
 section.insertAdjacentHTML('beforeend','<div class="programTools"><small>Team planning</small><p class="programCounts"></p><div class="planSettings">'+
  (away?teamTool('lineup','Lineup'):'')+teamTool('roster','Manage roster')+teamTool('week','Practice week')+teamTool('news','Family updates')+
  teamTool('teamDevelopment','Team development')+teamTool('identity','Team identity')+teamTool('reps','Playing time')+teamTool('celebrate','Season celebration')+'</div></div>'+
  '<div class="planSettings reports">'+btn('weekly','Weekly coaching report')+btn('recap','Season recap')+'</div>')
 refresh()
 section.onclick=e=>{
  const goal=e.target.closest('[data-review-goal]')?.dataset.reviewGoal
  if(goal)return openDevelopment(d,goal,combinedRoster(d))
  const key=e.target.closest('button')?.dataset.board
  if(key==='roster')rosterManager(d,reserves,releasePicks,refresh)
  if(key==='reps')playingPanel(d,seasonRows(d,squadsFor(d,reserves),currentLines(live)),away?()=>lineupPreview(d,away,refresh,reserves):null)
  if(key==='season')seasonSetup(d,reserves,away,program.identity)
  if(key==='week')planWeek(d,reserves,blocked,group=>practiceBuilder(d,refresh,group),e.target.closest('button').dataset.date,refresh)
  if(key==='news')familyPreview(d,program.share)
  if(key==='identity')identity(d,program.identity)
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
  if((key==='lineup'||key==='reviewLineup')&&away)lineupPreview(d,away,refresh,reserves)
  if(key==='recap')teamRecap(d,combinedRoster(d).slice(d.roster.length))
  if(key==='celebrate')celebrate(d,reserves)
  if(key==='family')document.querySelector('.schoolDock [value=Updates]').click()
  if(key==='match'&&!live.dual)document.querySelector('.command')?.scrollIntoView({block:'start'})
  if(key==='roll'||key==='rsvps'){
   const event=document.getElementById('event-'+(key==='roll'?live:pending).id)
   const target=event.querySelector(key==='roll'?'.attendance':'.eventComms')||event
   if(target.tagName==='DETAILS')target.open=true
   target.scrollIntoView({block:'start'})
  }
 }
 if(live)mountMatchDay(original,original.events.find(e=>e.id===live.id),reserves,section.querySelector('[data-board=match]'),refreshResults,blocked,null,program.weather)
 if(plan&&!blocked())practiceBuilder(d,refresh,plan)
}
