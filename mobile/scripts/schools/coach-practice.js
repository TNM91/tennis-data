import {practiceRecap} from './practice-recap.js'
import {comparePlans,blockLabel} from './practice-schedule.js'
import {accountForPlay} from './practice-schedule.mjs'
import {recordPractice,removePractice,practiceParticipants} from './court-time.mjs'
import {stationView} from './staff-courts.js'
import {tryoutRoom} from './tryout-room.js'
import {rotationNeeds} from './practice-auto.mjs'
import {coachingReport} from './coaching-report.js'
import {mountMatchDay,currentLines} from './dual-day.js'
import {playingPanel,seasonRows} from './match-tools.js'
import {openDevelopment} from './player-development.js'
import {goalFor} from './player-insights.mjs'
import {openTeamDevelopment} from './team-development.js'
import {evaluatePlayer,playerButton,playerSessions,coachNotes,coachHistory,beginNextPractice,finishPractice} from './courtside.js'
import {practiceSummary,practiceTrends} from './practice-summary.mjs'
import {lineupPreview,vacancies,teamRecap,lineupCount,releasePicks,lineupSettings,savedSheets,lineupReadiness} from './squad-board.js'
import {rosterManager,squadsFor,squadLabels} from './program-shell.js'
import {identity,familyPreview} from './school-spirit.js'
import {planWeek,weekCount} from './week-planner.js'
import {seasonSetup} from './season-setup.js'
import {seasonCenter} from './season-center.js'
import {nextDual,seasonReadiness} from './season-readiness.mjs'
import {coachHome} from './coach-home.js'
import {openFollowUps,refreshFollowUps} from './coach-follow-ups.js'
import {matchPrep} from './match-prep.mjs'
import {openMatchPrep,prepCount} from './match-prep.js'
import {openTravel} from './team-travel.js'
import {calendarCoverage,coverageLabel,programOverview,rotationCurrent} from './program-overview.js'
import {celebrate} from './celebration.js'
import {coachWeek} from './coaching-week.js'
import {coachWalkthrough} from './coach-walkthrough.js'
import {esc,drillGuide,schoolTime} from './ui.js'
import {makeRotation,practicePhase,applyPracticeFocus} from './rotation-plan.mjs'
import {combinedRoster,maxPlayers,courtNumbers} from './school-roster.mjs'
import {autoControls,autoSettings,previewAuto,setAutoCount,waveList,enableWaveSearch} from './practice-auto.js'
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
function matchDraft(target,attending){
 const isFocus=p=>target.focus.some(m=>m.id===p.id)
 const focus=attending.filter(isFocus)
 const partners=attending.filter(p=>!isFocus(p))
 const suggested=partners.filter(p=>target.players.some(m=>m.id===p.id))
 const names=players=>esc(players.map(p=>p.display).join(', '))
 const unconfirmed=focus.filter(p=>target.unconfirmed.some(m=>m.id===p.id))
 return '<section class="matchDraft"><div><small>'+squadLabels[target.side]+' · Practice draft</small><h3>'+esc(target.drill.title)+'</h3></div>'+
  '<p>'+esc(target.cue)+'</p><dl><dt>Match goal</dt><dd>'+names(focus)+'</dd>'+
  (partners.length?'<dt>Hitting '+(partners.length===1?'partner':'partners')+'</dt><dd>'+names(partners)+'</dd>':'')+'</dl>'+
  (suggested.length?'<p>RSVPs · '+esc(schoolTime(target.practice))+'</p>':'')+
  (unconfirmed.length?'<p>Check attendance · '+names(unconfirmed)+'</p>':'')+'</section>'
}
function practiceBuilder(d,refresh,group,autoMode=false){
 const team=combinedRoster(d)
 const people=autoMode||saved?.theme||draft?.saved?.theme?combinedRoster(d,maxPlayers):team
 if(group){
  draft={session,saved,previous}
  previous=session?{notes:[],pending:[],html:'<details class="previousRecap"><summary>Previous practice recap</summary>'+practiceRecap(d,people,session,saved.ids,true)+'</details>'}:null
  const ids=group.players.map(p=>p.id)
  const courts=Math.ceil(ids.length/4)
  const all=courtNumbers
  const open=group.coveragePlan?group.open.slice():(group.courts?all.slice(0,group.courts):(saved?.open??all).slice(0,courts))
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
 const header='<header><small>'+(saved?.target?.coveragePlan?squadLabels[saved.target.side]+' · Practice':saved?.target?.focus?'Match follow-up':'Varsity + JV · Practice')+'</small>'+btn('close','Close')+'</header>'
 let round=0,timer,displayRounds
 const elapsed=()=>session.elapsed+(session.start===null?0:Math.max(0,Date.now()-session.start))
 function pause(){
  if(session){session.elapsed=elapsed();session.start=null}
  clearInterval(timer)
 }
 function edit(){
  pause()
  const target=saved?.target
  const sc=saved?.schedule
  const block=sc?.blocks[sc.index]
  const checkInGroups=squadsFor(d,team.slice(d.roster.length)).map((roster,i)=>{
   if(!target?.coveragePlan)return roster
   return i===target.side?roster.filter(m=>target.players.some(p=>p.id===m.id)):[]
  })
  const auto=(autoMode||saved?.theme)&&!session&&!draft&&!target&&!sc
  if((auto||saved?.theme)&&!target)checkInGroups.push(people.slice(team.length))
  if(block)checkInGroups.splice(0,checkInGroups.length,people.filter(p=>block.ids.includes(p.id)))
  dialog.innerHTML=header+(auto?autoControls(checkInGroups[0].length+checkInGroups[1].length,saved?.minutes??90,saved?.theme):'<h2>Who’s here?</h2>'+(target?.focus?'<p>'+esc(target.drill.title)+' · '+esc(target.focus.map(p=>p.display).join(', '))+'</p>':
   target?'<p>'+esc(target.skill)+' · '+esc(target.players.map(m=>m.display).join(', '))+'</p>':block?'<p>'+blockLabel(block)+' · Changes apply to this session.</p>':'<p>Plan a combined practice. Changes stay in this demo and leave RSVPs alone.</p>')+
   (session?'<p>Timer paused. Rebalancing keeps elapsed time and recalculates the current rotation.</p>':block?'':pick('minutes','Minutes',[60,75,90,120],saved?.minutes??90)))+
   '<fieldset class="openCourts"><legend>Open courts</legend>'+(target?.coveragePlan?target.open:courtNumbers).map(n=>'<label><input name="openCourt" type="checkbox" value="'+n+'" '+((saved?saved.open.includes(n):n<=(d.profile.practiceCourts??6))?'checked':'')+'>'+n+'</label>').join('')+'</fieldset>'+
   (target?.focus||target?.coveragePlan||block?'':'<div class="planSettings">'+btn('all','All '+team.length)+btn('short',team.length===24?'19 arrived':'Five absent')+'</div>')+
   '<output aria-live="polite"></output>'+btn('build',saved?'Rebalance courts':'Build rotations')+(incomplete()?btn('discard','Discard draft'):saved?btn('back','Discard changes'):'')+
   checkInGroups.map((group,i)=>!group.length?'':'<details'+((target?.coveragePlan||target?.focus)&&i===target.side?' open':'')+'><summary>'+(block?block.name:squadLabels[i]??'Additional demo players')+' check-in</summary>'+group.map(m=>
   '<label class="check"><input type="checkbox" value="'+esc(m.id)+'" '+((saved?saved.ids.includes(m.id):i<2)?'checked':'')+'>'+esc(m.display)+
    (target?.focus?.some(p=>p.id===m.id)?'<small>Goal</small>':'')+'</label>').join('')+'</details>').join('')
  if(auto){
   const customize=document.createElement('details')
   customize.className='autoCustomize'
   customize.innerHTML='<summary>Choose players & courts</summary><p>Counts fill in roster order. Check each squad to change who’s here.</p>'
   customize.append(...dialog.querySelectorAll('.openCourts,.planSettings,details'))
   dialog.append(customize)
   const scale=dialog.querySelector('.largePractice')
   dialog.querySelector('[data-board=build]').after(scale)
   dialog.querySelector('[data-board=build]').insertAdjacentHTML('beforebegin',btn('compare','Compare practice schedules ›'))
   const search=document.createElement('input')
   search.type='search'
   search.placeholder='Find a player'
   search.setAttribute('aria-label','Find a practice player')
   search.oninput=()=>{
    const term=search.value.trim().toLowerCase()
    for(const squad of customize.querySelectorAll('details')){
     for(const label of squad.querySelectorAll('.check'))label.hidden=!label.textContent.toLowerCase().includes(term)
     squad.hidden=!squad.querySelector('.check:not([hidden])')
     squad.open=!!term&&!squad.hidden
    }
   }
   customize.querySelector('.planSettings').after(search)
   scale.onclick=()=>{
    for(const name of ['headcount','courtCount']){
     const input=dialog.querySelector('[name='+name+']')
     input.value=String(name==='headcount'?maxPlayers:courtNumbers.length)
     setAutoCount(dialog,input)
    }
    preview()
   }
  }
  dialog.onchange=e=>{if(auto)setAutoCount(dialog,e.target);preview()}
  preview()
  dialog.scrollTop=0
 }
 const checked=selector=>[...dialog.querySelectorAll(selector+':checked')].map(el=>el.value)
 function settings(){
  const open=checked('[name=openCourt]').map(Number)
  return {ids:checked('.check input'),open,courts:open.length,minutes:session||saved?.schedule?saved.minutes:+dialog.querySelector('[name=minutes]').value}
 }
 const plan=s=>makeRotation(people.filter(m=>s.ids.includes(m.id)),s.courts,s.minutes)
 function preview(){
  const s=settings(),n=s.ids.length
  if(dialog.querySelector('.autoInputs'))previewAuto(dialog,d,s,people.filter(p=>s.ids.includes(p.id)))
  const initial=n>=2&&s.courts?plan(s)[0]:null
  const stations=initial?.stations??[]
  const active=stations.filter(g=>g.court).length
  dialog.querySelector('output').textContent=!s.courts?'Select an open court.':n<2?'Choose at least two players.':n+' players · '+active+(active===1?' court':' courts')+(initial.waves?' · '+initial.waves+' waves':stations.length>active?' · '+(stations.length-active)+' footwork stations':'')
  const scale=dialog.querySelector('.largePractice')
  if(scale)scale.hidden=n===maxPlayers&&s.courts===courtNumbers.length
  const short=stations.some(g=>g.players.length<required())
  if(short||s.courts&&n<required())dialog.querySelector('output').textContent='Choose at least '+required()+' players per group. Add players or reduce courts.'
  const noFocus=draft&&saved?.target?.focus&&!saved.target.focus.some(p=>s.ids.includes(p.id))
  if(noFocus)dialog.querySelector('output').textContent='Keep at least one player with this match goal.'
  dialog.querySelector('[data-board=build]').disabled=!stations.length||short||!!noFocus
  const comparison=dialog.querySelector('[data-board=compare]')
  if(comparison)comparison.disabled=!stations.length
 }
 function openPracticeBlock(base,schedule){
  const block=schedule.blocks[schedule.index]
  const ids=block.present??block.ids
  const subset=people.filter(p=>ids.includes(p.id))
  const needs=rotationNeeds(d,subset,p=>playerSessions(d,p.id),base.theme)
  schedule.open??=base.open.slice(0,schedule.courts)
  const open=block.open??schedule.open
  block.owners??=new Map()
  block.drills??=new Map()
  saved={...base,ids,schedule,needs,open,courts:open.length,owners:block.owners,drillOverrides:block.drills}
  session=null
  round=0
  refresh()
  show()
 }
 function nextBlock(){
  const sc=saved.schedule
  const index=sc?.index+1
  if(!sc?.blocks[index])return ''
  return btn('nextBlock','Next · '+blockLabel(sc.blocks[index]))
 }
 function logMinutes(){
  accountForPlay(session.ledger,session.rounds,session.elapsed)
 }
 function finish(){
  pause()
  session.elapsed=Math.min(session.elapsed,saved.minutes*60000)
  session.finished=true
  logMinutes()
  recordPractice(session.ledger.key,session.ledger,session.seen)
  finishPractice(session.seen)
  dialog.innerHTML=header+nextBlock()+practiceRecap(d,people,session,saved.ids)+(previous?.html??'')+
   '<details><summary>Session options</summary><p>Restart with this roster, courts and feedback.</p>'+btn('reset','Reset timer')+'</details>'
  dialog.scrollTop=0
  refresh()
 }
 function show(){
  dialog.onchange=null
  clearInterval(timer)
  const rounds=plan(saved),phase=session&&practicePhase(rounds,elapsed())
  if(session?.finished||(phase&&!phase.left))return finish()
  const focus=saved.target?.focus
  const summary=saved.needs??(saved.target?{target:true,priorities:[{station:saved.target.station,players:(focus??people).filter(p=>saved.ids.includes(p.id))}],assignments:[]}:previous&&practiceSummary(people,new Set(saved.ids),saved.ids,previous.notes))
  if(summary&&!saved.target&&!saved.needs)summary.assignments.push(...previous.pending.filter(r=>saved.ids.includes(r.player.id)))
  const picks=summary?applyPracticeFocus(rounds,summary,d.drills):[]
  for(const r of rounds)for(const group of r.stations){
   const override=saved.drillOverrides?.get(r.start+'-'+group.court)
   if(override&&group.court)group.drill=override
  }
  displayRounds=rounds
  if(session)session.rounds=rounds
  const intro=draft?(focus?matchDraft(saved.target,people.filter(p=>saved.ids.includes(p.id))):'<section class="practiceFocus"><small>Next practice · Draft</small>'+
   (saved.target?.coveragePlan?'<p><b>'+esc(saved.target.skill)+'</b></p>':'')+
   (picks.length?picks.map(({drill,reason,names})=>'<p><b>'+esc(drill.title)+'</b><br>'+reason+' · '+esc([...names.values()].join(', '))+'</p>').join(''):
    '<p>Balanced rotations. No follow-up drills fit the current groups.</p>')+
   '<p>Check attendance and courts before starting.</p></section>')+btn('edit','Adjust attendance or courts'):''
  const current=phase?(phase.index===null?null:rounds[phase.index]):rounds[round]
  const running=session?.start!=null
  const controls=phase?'<section class="courtTimer"><small role="status">'+phase.name+(phase.left&&!running?' · Paused':'')+'</small><time role="timer"></time>'+
   btn('toggle',running?'Pause':'Resume')+'</section>'+
   (phase.name==='Warm-up'?'<p>Warm up together. First rotation below.</p>':phase.name==='Cool-down'?'<p>Bring the team together for recovery and a recap.</p>':''):
   btn('start','Start practice · 10 min warm-up')
  const clock=minute=>Math.floor(minute/60)+':'+String(minute%60).padStart(2,'0')
  dialog.innerHTML=header+'<h2>'+saved.ids.length+' players · '+saved.minutes+' min</h2>'+
   (saved.schedule?'<div class="blockCard"><small>Session '+(saved.schedule.index+1)+' of '+saved.schedule.blocks.length+'</small><b>'+blockLabel(saved.schedule.blocks[saved.schedule.index])+'</b>'+
    (!phase&&saved.schedule.blocks.length>1?'<div class="campGrid">'+saved.schedule.blocks.map((b,i)=>'<button type="button" data-session="'+i+'" aria-pressed="'+(saved.schedule.index===i)+'">'+esc(b.name)+'</button>').join('')+'</div>':'')+'</div>':'')+
   intro+controls+(draft?btn('discard',draft.session?'Return to recap & discard draft':'Discard draft'):'')+(phase?'':'<p>Preview rotations · Ends with a 5 min cool-down</p>'+
   '<div class="roundStrip">'+btn('prev','‹')+'<div aria-live="polite"><small>Round '+(round+1)+' of '+rounds.length+'</small><b>'+clock(current.start)+' – '+clock(current.start+current.minutes)+'</b></div>'+btn('next','›')+'</div>')+
   waveList(rounds,current)+(draft?'':(current?btn('staff','Court staff & drills ›'):'')+btn('edit','Adjust attendance or courts'))+(phase&&!running?btn('finish','Finish & view recap'):'')+
   (current&&!draft?'<p class="evaluationHint" role="status">Tap a player for feedback, a drill or an award.</p>':'')+
   (current?.stations??[]).filter(g=>!current.wave||g.court).map((g,i)=>{
    const drill=d.drills.find(x=>x.id===g.drill)
    return '<section class="courtStation"><small>'+(g.court?'Court '+saved.open[g.court-1]:'Off court · Zone '+(i-saved.courts+1))+' · '+current.minutes+' min</small>'+
     drillGuide(drill)+'<div>'+g.players.map(m=>draft?'<b>'+esc(m.display)+'</b>':playerButton(d,m,drill)).join('')+'</div></section>'
   }).join('')+(previous?.html??'')+(phase?'<details><summary>Session options</summary><p>Closing the board pauses the clock. Resetting keeps your roster and courts.</p>'+btn('reset','Reset timer')+'</details>':'')
  enableWaveSearch(dialog)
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
    if(selected.isConnected)selected.outerHTML=playerButton(d,player,drill)
    const hint=dialog.querySelector('.evaluationHint')
    if(hint)hint.textContent='Saved for '+player.display+' · '+drill.title
    const focus=[...dialog.querySelectorAll('.courtPlayer')].find(b=>b.dataset.player===player.id)
    focus?.focus({preventScroll:true})
   })
   return
  }
  const action=e.target.closest('button')?.dataset.board
  const block=e.target.closest('[data-session]')?.dataset.session
  if(block!=null&&saved?.schedule&&!session)return openPracticeBlock(saved,{...saved.schedule,index:+block})
  if(action==='compare'){
   const s=settings()
   const theme=dialog.querySelector('[name=practiceTheme]').value
   return comparePlans(d,s,people.filter(p=>s.ids.includes(p.id)),sc=>openPracticeBlock({...s,theme},sc))
  }
  if(action==='nextBlock'&&session?.finished){
   beginNextPractice(session.seen)
   return openPracticeBlock(saved,{...saved.schedule,index:saved.schedule.index+1})
  }
  if(action==='staff'){
   pause()
   const index=session?practicePhase(displayRounds,elapsed()).index:round
   if(session)show()
   return stationView(d,saved,displayRounds[index],show)
  }
  if(action==='close'){pause();dialog.close();return}
  const award=e.target.closest('[data-medalist]')?.dataset
  const result=award?.medalist??e.target.closest('[data-goal-result]')?.dataset.goalResult
  if(action==='profiles'||result){
   const attending=people.filter(m=>session.seen.has(m.id))
   const first=coachNotes(d).find(r=>session.seen.has(r.player.id))?.player??attending[0]
   openDevelopment(d,result??first.id,attending,finish,award?.medal)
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
   saved={...saved,target:null,needs:null,schedule:null,owners:null,ids:[...session.seen]}
   session=null
   round=0
   refresh()
   show()
  }
  if(action==='discard'||action==='reviewGoals'){
   ;({session,saved,previous}=draft)
   draft=null
   if(action==='reviewGoals'){
    refresh()
    dialog.close()
    document.querySelector('.coachPriorities [data-board=weekly]')?.click()
    return
   }
   if(session)finish()
   else{refresh();dialog.close()}
  }
  if(action==='start'){
   if(draft){if(draft.session)beginNextPractice(draft.session.seen);draft=null}
   session={elapsed:0,start:Date.now(),seen:new Set(saved.ids),rounds:displayRounds,ledger:{key:Symbol(),through:0,totals:new Map()}}
   refresh()
   show()
  }
  if(action==='finish'){finish();return}
  if(action==='toggle'){
   if(session.start==null)session.start=Date.now()
   else pause()
   show()
  }
  if(action==='reset'){pause();removePractice(session.ledger.key);finishPractice(null);session=null;round=0;refresh();show()}
  if(action==='all'||action==='short'){
   dialog.querySelectorAll('.check input').forEach((el,i)=>{el.checked=i<team.length&&(action==='all'||![1,6,10,14,20].includes(i))})
   preview()
  }
  if(action==='build'){
   const s=settings()
   if(session)logMinutes()
   const sc=saved?.schedule
   if(sc){
    const block=sc.blocks[sc.index]
    block.present=s.ids
    block.open=s.open
    block.owners=new Map()
    block.drills=new Map()
    if(!session)return openPracticeBlock(saved,sc)
   }
   saved=dialog.querySelector('.autoInputs')?autoSettings(d,dialog,s,people.filter(p=>s.ids.includes(p.id))):
    {...s,target:saved?.target,theme:saved?.theme,needs:saved?.needs&&{...saved.needs,priorities:saved.needs.priorities.map(p=>({...p,players:p.players.filter(m=>s.ids.includes(m.id))})).filter(p=>p.players.length||!p.weight)}}
   if(sc)saved.schedule=sc
   if(session)for(const id of saved.ids)session.seen.add(id)
   round=0
   refresh()
   show()
  }
  if(action==='prev'||action==='next'){round+=action==='prev'?-1:1;show()}
 }
 dialog.oncancel=pause
 dialog.onclose=()=>{clearInterval(timer);dialog.remove()}
 // The demo lets an athlete complete a goal while a coach's draft is still saved.
 // Keep a running practice intact, and recheck goals before resuming a draft.
 const changed=draft&&saved?.target?.focus?.filter(p=>{
  const goal=goalFor(d,p.id)
  return saved.ids.includes(p.id)&&(!goal?.match||goal.stage!=='assigned'||goal.station!==saved.target.station)
 })
 if(draft&&saved?.target?.coveragePlan&&!rotationCurrent(d,squadsFor(d,people.slice(d.roster.length)),saved.target.coveragePlan)){
  dialog.innerHTML=header+'<h2>Practice coverage changed</h2><p>Check the schedule, players and open courts in Program overview before rebuilding rotations.</p>'+btn('discard','Discard draft')
 }else if(changed?.length){
  dialog.innerHTML=header+'<h2>Match goals changed</h2><p>'+esc(changed.map(p=>p.display).join(', '))+
   ' · '+esc(saved.target.drill.title)+'</p><p>Review the latest goals before planning this group again.</p>'+
   btn('reviewGoals','Discard draft & review goals')
 }else if(saved&&!incomplete()&&(!autoMode||draft||session||saved.target||saved.schedule))show()
 else edit()
 dialog.showModal()
}
export function coachPriorities(d,original,refreshResults,plan,program){
 if(!d.supervised||d.me.role!=='coach')return
 const events=d.events.filter(e=>!e.cancelled&&!e.closed)
 const live=events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay)
 const pending=events.find(e=>!e.started&&d.roster.some(m=>!e.answers.some(a=>a.actor===m.id)))
 const section=document.createElement('section')
 const away=nextDual(d)
 const reserves=combinedRoster(d).slice(d.roster.length)
 const calendarTools={
  staff:e=>calendarCoverage(d,e,squadsFor(d,reserves)),
  openLines:e=>[vacancies(e),vacancies(e,1)],
  rules:lineupSettings,
  lineup:(e,afterSave,side)=>lineupPreview(d,e,()=>{refresh();afterSave?.()},reserves,side),
  sheets:e=>savedSheets(d,e,reserves),
  update:(e,type,beforeShare)=>familyPreview(d,(...args)=>{beforeShare?.();program.share(...args)},e,type),
  prep:(e,check)=>openMatchPrep(d,e,calendarTools,refresh,check),
  travel:(e,afterSeen,beforeShare,initialTab)=>openTravel(d,e,close=>calendarTools.update(e,'bus',()=>{
   close()
   beforeShare?.()
  }),()=>{refresh();afterSeen?.()},program.pickupGuardian,initialTab),
  readiness:e=>matchPrep.read(d,e,calendarTools)
 }
 const readiness=()=>{
  const groups=squadsFor(d,reserves)
  return seasonReadiness(d,groups,away,away&&calendarTools.readiness(away),away&&lineupReadiness(away,reserves,groups))
 }
 const draftDay=date=>planWeek(d,reserves,blocked,group=>practiceBuilder(d,refresh,group),date,refresh,calendarTools)
 const blocked=()=>draft?'Review or discard the current draft before planning another group.':session&&!session.finished?'Finish the current practice before planning a group.':saved&&!session?'Complete the current rotation plan before starting a group.':''
 // The varsity projection can be final while JV is still playing the same dual.
 const fixture=live&&original.events.find(e=>e.id===live.id)
 coachHome(d,section,fixture,pending,away)
 section.querySelector('.coachQuick').insertAdjacentHTML('afterend','<div class="campGrid coachExtras">'+
  '<button type="button" data-board="trial">Tryout Day ›</button><button type="button" data-board="minutes">Court time ›</button></div>')
 const refreshWeek=coachWeek(d,section,()=>({
  practice:saved,goal:goalFor(d,program.athleteId),
  rules:away&&lineupSettings(away)[0],vacant:away&&vacancies(away),
  courts:currentLines(live).filter(l=>l.side===0)
 }))
 const inbox=section.querySelector('.goalInbox')
 const refreshAgenda=()=>refreshFollowUps(d,reserves,section.querySelector('[data-board=followUps]'))
 function reviewQueue(){
  refreshWeek()
  refreshAgenda()
  const ready=combinedRoster(d).filter(m=>goalFor(d,m.id)?.stage==='practiced')
  inbox.hidden=!ready.length
  inbox.innerHTML=ready.map(m=>'<button type="button" data-review-goal="'+esc(m.id)+'"><small>Ready for review</small><b>'+esc(m.display)+' · '+esc(goalFor(d,m.id).skill)+'</b></button>').join('')
 }
 section.addEventListener('goalchange',reviewQueue)
 reviewQueue()
  const refresh=()=>{
   refreshWeek()
   refreshAgenda()
   const groups=squadsFor(d,reserves)
   const active=groups[0].length+groups[1].length
   section.querySelector('[data-board=builder]').textContent=draft?'Review next practice':session?.finished?'View practice recap':saved?'Resume practice · '+saved.ids.length+' players':'Plan combined practice · '+active+' players'
   section.querySelector('[data-board=week] span').textContent=weekCount()?'Practice week · '+weekCount():'Practice week'
   if(away)section.querySelector('[data-board=lineup] span').textContent=vacancies(away)?'Lineup · '+vacancies(away)+' open':'Lineup · '+lineupCount(away)+'/'+lineupCount(away)
   if(away)section.querySelector('.homeAway strong').textContent=vacancies(away)?vacancies(away)+' varsity open':'Varsity filled'
   if(away){
    const prep=calendarTools.readiness(away)
    section.querySelector('[data-board=prep] span').textContent=prepCount(prep)
    section.querySelector('[data-board=tripReview]').hidden=!prep.tripChanges
   }
   section.querySelector('.programCounts').textContent=groups.map((group,i)=>group.length+' '+squadLabels[i]).join(' · ')
   section.querySelector('.programStatus').textContent=coverageLabel(d,groups)
   const report=readiness()
   section.querySelector('[data-board=readiness] span').textContent=away?
    (report.checks.length-report.left)+' of '+report.checks.length+' ready · '+away.title:
    report.reviews.length+' placements to review · No dual scheduled'
  }
 section.insertAdjacentHTML('beforeend','<div class="programTools"><small>Team planning</small><button type="button" class="programLink" data-board="overview" aria-haspopup="dialog"><span class="programStatus"></span><b>Program overview</b><span class="programCounts"></span></button><div class="planSettings">'+
  (away?teamTool('lineup','Lineup'):'')+teamTool('roster','Manage roster')+teamTool('week','Practice week')+teamTool('news','Family updates')+
  teamTool('teamDevelopment','Team development')+teamTool('identity','Team identity')+teamTool('reps','Playing time')+teamTool('celebrate','Season celebration')+'</div></div>'+
  '<div class="planSettings reports">'+btn('weekly','Weekly coaching report')+btn('recap','Season recap')+btn('report','Player reports')+btn('season','Season setup')+'</div>')
 section.querySelector('.programLink').insertAdjacentHTML('afterend','<button type="button" data-board="readiness" aria-haspopup="dialog"><b>Season readiness</b><span></span></button>')
 refresh()
 section.onclick=e=>{
  const goal=e.target.closest('[data-review-goal]')?.dataset.reviewGoal
  if(goal)return openDevelopment(d,goal,combinedRoster(d))
  const key=e.target.closest('button')?.dataset.board
  if(key==='center'||key==='readiness')seasonCenter(d,reserves,fixture,away,section,refresh,toolIcons,readiness,calendarTools,key)
  if(key==='followUps')openFollowUps(d,reserves,refreshAgenda)
  if(key==='overview')programOverview(d,reserves,refresh,blocked,group=>practiceBuilder(d,refresh,group))
  if(key==='roster')rosterManager(d,reserves,releasePicks,refresh)
  if(key==='trial')tryoutRoom(d,reserves,releasePicks,refresh)
  if(key==='reps'||key==='minutes'){
   const groups=squadsFor(d,reserves)
   const attendees=practiceParticipants()
   const extras=combinedRoster(d,maxPlayers).slice(d.roster.length+reserves.length).filter(p=>attendees.has(p.id))
   if(extras.length)groups.push(extras)
   playingPanel(d,seasonRows(d,groups,currentLines(live)),away?()=>lineupPreview(d,away,refresh,reserves):null)
  }
  if(key==='season')seasonSetup(d,reserves,away,program.identity)
  if(key==='week')draftDay(e.target.closest('button').dataset.date)
  if(key==='news')familyPreview(d,program.share)
  if(key==='prep'&&away)calendarTools.prep(away)
  if(key==='tripReview'&&away)calendarTools.travel(away)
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
  if(key==='auto')practiceBuilder(d,refresh,null,true)
  if(key==='announce')familyPreview(d,program.share,null,'team')
  if(key==='report')openDevelopment(d,program.athleteId,combinedRoster(d),null,null,'report')
  if(key==='simulate'&&away)lineupPreview(d,away,refresh,reserves,0,true)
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
 if(fixture)mountMatchDay(original,fixture,reserves,section.querySelector('[data-board=match]'),refreshResults,blocked,null,program.weather,refreshWeek,
  ()=>calendarTools.travel(live,null,null,'return'))
 coachWalkthrough(d,section)
 refreshWeek()
 if(plan&&!blocked())practiceBuilder(d,refresh,plan)
 return {
  ...calendarTools,
  coverage:(e,duties)=>programOverview(d,reserves,refresh,blocked,group=>practiceBuilder(d,refresh,group),e,duties),
  draft:draftDay
 }
}
