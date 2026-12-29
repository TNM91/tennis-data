import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import type {SchoolBoard} from '../../lib/school-dashboard'
import {attendance,cues,drills,durations,honors,medals,themes,type PracticeAction,type Practice,type Participant,type SessionPlan} from '../../lib/school-practice'
import {schoolRotation,schoolStations} from './school-rotation'
import {bindDrillCheckIn,drillCheckIn,needsDemo,needsReply} from './school-drill-checkin'
import {supervisedGuide} from './supervised-guide'
import {html} from './html'

type Save=(action:PracticeAction)=>void
const select=(label:string,name:string,values:Record<string,string>,selected:string|number)=>
 `<label>${label}<select name="${name}">${Object.entries(values).map(([id,text])=>
  `<option value="${id}"${String(selected)===id?' selected':''}>${html(text)}</option>`).join('')}</select></label>`
const nums=(values:number[])=>Object.fromEntries(values.map(n=>[n,String(n)]))
function recognition(d:Practice,staff:boolean){
 const medal=staff?undefined:d.members[0]?.medal,team=d.plan?.honor
 const personal=medal&&medal!=='none'?`<small>Player award</small><h2>${medals[medal]}</h2>`:''
 const group=team&&team!=='none'?`<small>Team award</small><h2>${honors[team]}</h2>`:''
 return personal||group?`<article class="school-honor">${personal}${group}</article>`:''
}

export function practicePermission(b:SchoolBoard){
 const c=b.coaching
 if(b.role==='staff')return `<section><small>Coaching</small><h2>Practice tools · ${c.enabled?'Allowed':'Off'}</h2>
  <p>${b.center?.lesson?'Your athlete appears on the practice roll once their guardian allows sharing.':'Your school approves coaching separately. All linked guardians must agree before an athlete appears on the practice roll.'}</p></section>`
 if(!c.enabled&&!c.consent)return ''
 return `<section><small>Practice privacy</small><h2>Individual records · ${c.shared?'On':'Off'}</h2>
  <p>The coach, athlete and linked guardians can see attendance, coaching cues, drills and awards for recent practices when all guardians agree.</p>
  <p>The ${b.center?.lesson?'lesson':'team'} plan stays available either way. Turning sharing off hides individual records without deleting them.</p>
  ${b.role==='guardian'?`<p>Your choice · <strong>${c.consent?'Allowed':'Off'}</strong></p>
   <button type="button" class="secondary" data-sharing>${c.consent?'Stop sharing practice records':'Allow practice records'}</button>`:''}</section>`
}

function routine(card:typeof LEVEL_UP_CARDS[number],summary=card.title){
 return `<details><summary>${html(summary)}</summary><p>${html(card.tennisGoal)}</p>
  <ol>${card.routine.map(line=>`<li>${html(line)}</li>`).join('')}</ol>
  ${card.safetyNote?`<p>${html(card.safetyNote)}</p>`:''}</details>`
}
function familySummary(d:Practice,b:SchoolBoard,lesson:boolean){
 const m=d.members[0]
 if(!m)return `<section><h2>Individual records are off</h2><p>Each linked guardian can review practice sharing in Access.</p>
  <button type="button" class="secondary" data-practice-access>Review access</button></section>`
 const drill=LEVEL_UP_CARDS.find(c=>c.id===m.drill)
 return `<section><small>${b.role==='athlete'?'Your practice':'Athlete recap'}</small>
  <h2>${d.checkIn?'Attendance · '+attendance[m.attendance]:'Ready for practice'}</h2>
  <p>Practice code · ${m.code}</p>
  ${m.cue==='none'?'':`<small>Coach’s cue</small><p>${cues[m.cue]}</p>`}
  ${!drill?'<p>No assigned drill yet.</p>':m.followUp?
   drillCheckIn(m,b.role,routine(drill,`Drill steps · ${drill.durationMinutes} min`),lesson):
   `<small>Assigned drill · ${drill.durationMinutes} min</small>${routine(drill)}`}
  ${drill?supervisedGuide(m.drill,d.starts,lesson):''}</section>`
}
function planner(d:Practice,lesson:boolean,preview?:SessionPlan['focus']){
 const p=d.plan
 return `<details class="school-compose" ${p&&!preview?'':'open'}><summary>${preview?'Review practice settings':lesson?(p?'Edit lesson plan':'Plan lesson'):p?'Edit plan & team award':'Build practice'}</summary>
  <form data-plan>${preview?`<p class="school-confirmed">${p?'Saved focus · '+html(themes[p.focus])+'. ':''}Only you see this preview until you save.</p>`:''}
  ${select('Practice focus','focus',themes,preview??p?.focus??'rally')}
  <div class="school-plan-fields">${select('Courts','courts',nums(Array.from({length:10},(_,i)=>i+1)),p?.courts??(lesson?1:4))}
   ${select('Minutes','minutes',nums(durations),p?.minutes??(lesson?60:90))}</div>
  ${d.started&&!lesson?select('Team award','honor',honors,p?.honor??'none'):''}
  <p data-breakdown></p>${preview?'<div class="season-stations" data-stations></div>':''}
  <p>${lesson?'The athlete and guardian will see this plan.':'Saving shares this plan with all linked families.'}</p><button type="submit">${lesson?'Save lesson plan':'Save team plan'}</button></form></details>`
}

function coachRoll(d:Practice,receipt:string){
 if(!d.checkIn)return '<section><h2>Attendance</h2><p>Check-in opens 30 minutes before practice. Refresh when you’re ready to take attendance.</p></section>'
 if(!d.members.length)return '<section><h2>No athletes on the roll yet</h2><p>Athletes appear once all their linked guardians allow practice records in Access.</p></section>'
 const total=d.members.length,here=d.members.filter(m=>m.attendance==='present').length
 const requests=d.members.filter(needsDemo).length,waiting=d.members.filter(needsReply).length
 return `<section class="school-roll"><small>Attendance · ${here} of ${total} present</small><h2>Practice roll</h2>
  ${receipt?`<p tabindex="-1" role="status" data-roll-status class="school-confirmed">${html(receipt)}</p>`:''}
  ${waiting?`<button class="secondary drill-queue" type="button" data-drill-queue>${requests?`Help requested · ${requests}`:`Check-ins to review · ${waiting}`}</button>`:''}
  <p>Use the code on the athlete’s practice screen. Only athletes with guardian approval appear.</p>
  <label>Find an athlete<input type="search" data-find autocomplete="off" placeholder="Practice code or account hint"></label>
  <div data-roll></div><div data-coach></div></section>`
}

function editor(m:Participant,started:boolean){
 return `<form data-rep><small>${m.attendance==='unmarked'?'Quick check-in':'Player details'}</small>
  ${m.attendance==='unmarked'?`<div class="school-plan-fields" data-quick>
    <button type="button" data-present>Present</button><button class="secondary" type="button" data-absent>Absent</button></div>`:''}
  ${select('Attendance','attendance',attendance,m.attendance)}
  ${select('Assign a solo drill','drill',drills,m.drill)}
  <div data-supervised-preview></div>
  ${started&&m.attendance==='present'&&m.followUp?.report==='done'&&m.medal==='none'?'<button type="button" class="secondary" data-suggest-medal>Choose Practice focus award</button>':''}
  ${started?`<div data-earned>${select('Coach’s cue','cue',cues,m.cue)}${select('Player award','medal',medals,m.medal)}</div>`:''}
  <p>Shared with this athlete and their linked guardians.</p><button type="submit">Save player update</button></form>`
}

function bindRoll(host:HTMLElement,d:Practice,save:Save,target?:string,lesson=false){
 const search=host.querySelector<HTMLInputElement>('[data-find]')
 if(!search)return
 const list=host.querySelector<HTMLElement>('[data-roll]')!,panel=host.querySelector<HTMLElement>('[data-coach]')!
 const ranked=d.members.slice().sort((a,b)=>Number(a.attendance!=='unmarked')-Number(b.attendance!=='unmarked'))
 function edit(m:Participant){
  panel.innerHTML=drillCheckIn(m,'staff','',lesson)+editor(m,d.started)
  bindDrillCheckIn(panel,m,d.post,save,lesson)
  const form=panel.querySelector('form')!
  const mark=form.querySelector<HTMLSelectElement>('[name=attendance]')!
  const earned=form.querySelector<HTMLElement>('[data-earned]')
  const quick=form.querySelector<HTMLElement>('[data-quick]')
  if(quick){
   const markOnly=(value:'present'|'away')=>save({intent:'record',post:d.post,handle:m.handle!,revision:m.revision,
    attendance:value,cue:'none',drill:m.drill,medal:'none'})
   quick.querySelector<HTMLButtonElement>('[data-present]')!.onclick=()=>markOnly('present')
   quick.querySelector<HTMLButtonElement>('[data-absent]')!.onclick=()=>markOnly('away')
   form.onchange=()=>{quick.hidden=true}
  }
  const drill=form.querySelector<HTMLSelectElement>('[name=drill]')!
  const recognize=form.querySelector<HTMLButtonElement>('[data-suggest-medal]')
  const update=()=>{
   if(earned)earned.hidden=mark.value!=='present'
   if(recognize)recognize.hidden=mark.value!=='present'||drill.value!==m.drill
  }
  const preview=()=>{
   form.querySelector('[data-supervised-preview]')!.innerHTML=supervisedGuide(drill.value as Participant['drill'],d.starts,lesson)
   update()
  }
  drill.onchange=preview
  preview()
  if(recognize)recognize.onclick=()=>{
   if(!form.isConnected||drill.value!==m.drill||mark.value!=='present')return
   const award=form.querySelector<HTMLSelectElement>('[name=medal]')!
   award.value='focus'
   award.focus()
  }
  mark.onchange=update
  form.onsubmit=e=>{
   e.preventDefault()
   const data=new FormData(form)
   const present=d.started&&mark.value==='present'
   if(!present&&(m.medal!=='none'||m.cue!=='none')&&!confirm('Changing attendance removes the coaching cue and player award. Continue?'))return
   save({intent:'record',post:d.post,handle:m.handle!,revision:m.revision,attendance:mark.value as Participant['attendance'],
    cue:present?data.get('cue') as Participant['cue']:'none',medal:present?data.get('medal') as Participant['medal']:'none',
    drill:data.get('drill') as Participant['drill']})
  }
 }
 const filter=(exact?:string)=>{
  const query=search!.value.trim().toUpperCase()
  const rows=ranked.filter(m=>exact?m.handle===exact:!query||m.code.includes(query)||m.hint?.toUpperCase().startsWith(query))
  list.innerHTML=rows.length?select('Athlete','player',Object.fromEntries(rows.map(m=>[m.handle!,m.code+' · '+m.hint+' · '+attendance[m.attendance]])),rows[0].handle!):'<p>No athlete matches that code.</p>'
  if(!rows.length){
   panel.innerHTML=''
   if(exact)list.innerHTML='<p role="status">This athlete is no longer on the shared practice roll. Return to the weekly report to refresh.</p>'
   return
  }
  const pick=list.querySelector('select')!
  pick.onchange=()=>edit(rows[pick.selectedIndex])
  edit(rows[0])
 }
 search.oninput=()=>filter()
 const queue=host.querySelector<HTMLButtonElement>('[data-drill-queue]')
 if(queue)queue.onclick=()=>{
  const next=ranked.find(needsDemo)??ranked.find(needsReply)
  if(!next)return
  search.value=next.code
  filter(next.handle!)
  const title=panel.querySelector<HTMLElement>('[data-drill-card] h3')
  title?.focus({preventScroll:true})
  title?.closest('[data-drill-card]')?.scrollIntoView({block:'start'})
 }
 if(target)search.value=target.slice(0,8).toUpperCase()
 filter(target)
}

function roundsHtml(p:SessionPlan,d:Practice,count:number){
 const present=d.members.filter(m=>m.attendance==='present')
 const named=present.length>=2&&present.length<=125
 const keys=named?present.map(m=>m.code):Array.from({length:count},(_,i)=>String(i+1))
 const rounds=schoolRotation(p,keys)
 return `<details><summary>Court rotations · ${keys.length} ${named?'present':'planned'}</summary>
  <p>${named?'Player codes on each court.':'Number players from 1 to '+keys.length+' for this preview.'} Start with 10 minutes of warm-up. Keep resting groups supervised between turns.</p>
  ${rounds.map((r,i)=>`<div class="school-round"><small>${r.wave?'Wave '+r.wave+' of '+r.waves+' · ':''}Round ${i+1}</small>
   <strong>${r.start}–${r.start+r.minutes} min</strong>
   ${r.courts.map(c=>`<p><b>Court ${c.court}</b> · ${html(c.drill.title)}<br>${c.players.join(' · ')}</p>`).join('')}</div>`).join('')}
  <p>Finish with 5 minutes of cool-down.</p></details>`
}

export function practiceHtml(b:SchoolBoard,receipt:string,preview?:SessionPlan['focus'],lesson=false){
 const detail=b.coaching.detail!,staff=b.role==='staff'
 // Keep team plans available, but never render a stale individual record after consent changes.
 const d=!staff&&(!b.coaching.enabled||!b.coaching.shared)?{...detail,members:[]}:detail,p=d.plan
 const time=new Date(d.starts).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 const expected=Math.min(125,Math.max(2,b.posts.find(row=>row.id===d.post)?.totals?.going||b.students||2))
 return `<header class="school-mast school-session"><small>${html(b.school)}</small><h1 tabindex="-1">${preview?'Practice preview':p?html(themes[p.focus]):lesson?'Supervised lesson':'Team practice'}</h1>
  <p>${html(time)}</p></header>
  ${recognition(d,staff)}
  ${staff?planner(d,lesson,preview):familySummary(d,b,lesson)}
  ${staff?coachRoll(d,receipt):''}
  ${p?`<section><small>${preview?'Saved plan':lesson?'Lesson plan':'Practice plan'} · ${p.minutes} min</small><h2>${p.courts} ${p.courts===1?'court':'courts'} · ${p.minutes-15} min of reps</h2>
  <p>Warm up for 10 minutes, ${lesson?'work through the drills':'rotate through the stations'} and cool down for 5 minutes.</p>
  ${staff&&!lesson?roundsHtml(p,d,expected):''}
  ${schoolStations(p.focus).map(card=>routine(card)).join('')}</section>`:staff?'':'<section><h2>Practice plan pending</h2><p>Check back when your coach has shared the drills.</p></section>'}`
}

export function bindPractice(host:HTMLElement,d:Practice,save:Save,target?:string,lesson=false){
 const form=host.querySelector<HTMLFormElement>('[data-plan]')
 if(!form){
  if(d.members[0]&&host.querySelector('[data-drill-card]'))bindDrillCheckIn(host,d.members[0],d.post,save,lesson)
  return
 }
 const fields=()=>{
  const data=new FormData(form)
  return {courts:Number(data.get('courts')),minutes:Number(data.get('minutes')),focus:data.get('focus') as SessionPlan['focus'],
    honor:(data.get('honor')??'none') as SessionPlan['honor']}
 }
 const preview=()=>{
  const p=fields()
  const stations=form.querySelector<HTMLElement>('[data-stations]')
  const cards=schoolStations(p.focus)
  const timing='10 min warm-up · '+(p.minutes-15)+' min stations · 5 min cool-down.'
  form.querySelector('[data-breakdown]')!.textContent=stations?timing:timing+' '+cards.map(c=>c.title).join(' · ')
  if(stations&&stations.dataset.focus!==p.focus){
   stations.dataset.focus=p.focus
   stations.innerHTML='<small>Proposed drills</small>'+cards.map(card=>routine(card)).join('')
  }
 }
 form.onchange=preview
 preview()
 form.onsubmit=e=>{
  e.preventDefault()
  save({intent:'plan',post:d.post,revision:d.plan?.revision??0,...fields()})
 }
 bindRoll(host,d,save,target,lesson)
}
