import {suggestLines} from './lineup.mjs'
import {travelLabel} from './personal-week.mjs'
export {esc,schoolTime,locationLabel,drillGuide,snapshotBody}
import {seasonPulse} from './season-dashboard.mjs'
import {practiceWeek,liveGroups} from './practice-week.mjs'
const $=id=>document.getElementById(id)
export function signPaper(page){
 const dark=page.matches('.paper-award,.diploma')
 const mark=dark?document.querySelector('.schoolBrand img:first-child'):
  $(page.matches('.paper-banner')?'honorLogo':'paperLogo')?.content.firstElementChild
 if(!mark)return
 const signature=mark.cloneNode()
 if(dark)signature.alt='TiQ'
 signature.className='sheetLogo'
 const target=page.querySelector('footer')||page
 target.append(signature)
}
let key='',timer,lastView,busy=false
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const roles={director:'Athletic director',coach:'Coach',safety:'School safety lead',alternate:'District alternate',backup:'Independent backup',guardian:'Guardian',athlete:'Athlete'}
const hero=(title,sub,tag)=>`<section class="hero"><svg viewBox="0 0 180 160" fill="none" stroke="#a9e6ff" stroke-width="1.4" aria-hidden="true"><path d="M12 44h156v72H12zM12 53h156M12 107h156M90 38v84M48 53v54M132 53v54M48 80h84"/></svg><small>${esc(tag)}</small><h1>${esc(title)}</h1><p>${esc(sub)}</p></section>`
const card=(tag,title,body)=>`<article><small>${esc(tag)}</small><h2>${esc(title)}</h2>${body}</article>`
const form=(action,fields,title,attrs='')=>`<form data-action="${action}" ${attrs}>${fields}<button type="submit">${esc(title)}</button></form>`
const field=(label,name,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" ${extra} required></label>`
const select=(label,name,options)=>`<label>${label}<select name="${name}" required>${Object.entries(options).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select></label>`
const choices=(...list)=>Object.fromEntries(list.map(s=>[s,s]))
const check=(name,label)=>`<label class="check"><input type="checkbox" name="${name}" required>${label}</label>`
const note=(label,max=360)=>`<label>${label}<textarea name="body" maxlength="${max}" required></textarea></label>`
const button=(action,label,id='')=>`<button type="button" data-act="${action}" data-id="${id}">${esc(label)}</button>`
const entry=(title,body)=>`<div class="entry"><b>${esc(title)}</b><p>${esc(body)}</p></div>`
const time=t=>new Date(t).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'})
function status(text,invite){
 $('status').textContent=text
 if(invite){const box=document.createElement('code');box.textContent=invite;$('status').append(box)}
 if(text)$('status').scrollIntoView({block:'nearest'})
}
function reviewInvite(info,credentials){
 const guardian=info.role==='guardian', athlete=info.role==='athlete'
 const facts=entry(info.school,[info.season,info.squad].filter(Boolean).join(' · '))
 const intro=guardian?entry('Linked athlete',info.child)+'<p>Review the team schedule, travel plans, attendance and your athlete’s replies. Coaching notes stay with the athlete and their coaches.</p>':athlete?'<p>Reply to practices and matches. Your guardian can see your replies and attendance. Both assigned coaches can read your training notes.</p>':'<p>Your school must verify your staff appointment before you can join.</p>'
 const fields=field('Create a passphrase','password','password','autocomplete="new-password" minlength="14" maxlength="160" placeholder="At least 14 characters"')+
  (guardian?check('permission','I am this athlete’s guardian and agree to their use of the school team tools for this season.'):'')
 $('content').innerHTML='<div class="grid">'+card('Your invitation',roles[info.role],facts+intro+'<p>If anything looks wrong, stop and contact your school.</p>'+form('activate',fields,'Accept invitation')+button('signIn','Cancel'))+
  card('Next steps','Before your first practice',guardian||athlete?'<p>Both invitations need school approval. The school must verify the family link before the athlete can join.</p><p>Guardians can withdraw permission under Family access or contact the school directly. If no approved guardian remains, athlete access pauses.</p>':'<p>Ask your district for a new staff code each time you sign in.</p>')+'</div>'
 const target=document.querySelector('form[data-action=activate]')
 target.invitation={handle:credentials.handle,code:credentials.code,policy:info.policy}
 $('content').scrollIntoView({block:'start'})
}
function familyAccess(d){
 return '<article><small>Family access</small><details><summary>Season permission · '+esc(d.child)+'</summary><p>Granted '+esc(time(d.permission.granted))+' for '+esc(d.season)+'.</p><p>Withdrawing ends your access now. Your athlete loses access if no other approved guardian remains. School records stay on file. Contact your school to restore access.</p>'+
 form('withdrawPermission',check('confirmed','I understand that this ends my family access.'),'Withdraw permission')+'</details></article>'
}
function firstDay(d){
 const family=d.me.role==='guardian'
 return '<article><small>'+esc(d.me.squad)+' · Getting started</small><details><summary>'+(family?'Supporting '+esc(d.child):'Your first practice')+'</summary>'+
 '<p>'+(family?'Check the calendar for travel plans and acknowledge changes. Your athlete sends their own availability.':'Reply to your next practice in the calendar. Open your player profile for assigned drills and use the training log to check in with both coaches.')+'</p><p>Use Report concern to choose a verified contact. This local pilot only records fictional reports.</p></details></article>'
}
function signIn(activate=false){
 document.querySelector('.liveStudio')?.close()
 live=null
 if($('returnMobile'))$('returnMobile').hidden=false
 key='';lastView=null;status('')
 $('intro').innerHTML=hero('School tennis','Private access for school teams and families.','TenAceIQ Schools')
 const fields=field('School ID','handle','text','autocomplete="username" autocapitalize="none"')+
 (activate?field('Invitation code','code','password','autocomplete="off"'):'<label>One-time code · Staff only<input type="password" name="pass" autocomplete="one-time-code" autocapitalize="none" placeholder="Athletes and guardians skip this"></label>')+
 (activate?'':field('Passphrase','password','password','autocomplete="current-password"'))
 $('content').innerHTML='<div class="grid">'+card('School account',activate?'Accept invitation':'Sign in',form(activate?'previewInvite':'login',fields,activate?'Review invitation':'Sign in'))+
 card('Access guide',activate?'How approval works':'Joining your team?',activate?'<p>Use the one-time code from your school and create a unique passphrase of at least 14 characters. Your school verifies your role after acceptance.</p>'+button('signIn','Back to sign in'):'<p>Use your school invitation first. Staff need a new code from the district for each sign-in. Codes expire in 10 minutes.</p>'+button('accept','Use invitation'))+'</div>'
}
export function banner(el,d,profile,preview=false){
 const {mascot,palette,logo}=profile
 const initials=d.school.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()
 el.className='school '+palette
 el.innerHTML='<div class="crest">'+(logo?'<canvas width="128" height="128" role="img" aria-label="School logo"></canvas>':esc(initials))+'</div><div><small>'+esc(preview?'School preview':roles[d.me.role])+'</small><h1>'+esc(d.school)+'</h1><p>'+esc([mascot,d.me.squad,d.season].filter(Boolean).join(' · '))+'</p></div>'
 if(logo){
  const pixels=Uint8ClampedArray.from(atob(logo),c=>c.charCodeAt(0))
  el.querySelector('canvas').getContext('2d').putImageData(new ImageData(pixels,128,128),0,0)
 }
 if(profile.crest==='round')el.querySelector('.crest').classList.add('roundCrest')
}
function schoolEditor(d){
 const p=d.profile
 return '<article><small>Program setup</small><details id="identity"><summary>School identity &amp; squads</summary>'+
 form('profile','<div id="preview"></div>'+field('Mascot or team name','mascot','text','maxlength="32" placeholder="Hawks" value="'+esc(p.mascot)+'"').replace(' required','')+
 select('Team color','palette',choices('Royal','Pine','Crimson','Violet','Gold'))+
 select('Squads','program',{'Varsity,JV':'Varsity and JV',Varsity:'Varsity only',JV:'JV only'})+
 '<label>School logo · PNG or JPEG, up to 2 MB<input id="photoFile" type="file" accept="image/png,image/jpeg"></label><p id="photoStatus" role="status">Use a school emblem without people or student details.</p><button type="button" id="clearLogo">Use initials</button><div id="permission" hidden>'+check('authorized','I have permission to use this school logo.')+'</div>',
 'Save school profile','data-rev="'+p.rev+'"')+'</details></article>'
}
export async function readSchoolLogo(file){
 if(file.size>2097152||!['image/png','image/jpeg'].includes(file.type))throw Error()
 const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer())
 if(!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)&&bytes.join()!=='137,80,78,71,13,10,26,10')throw Error()
 const image=await createImageBitmap(file)
 try{
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d'),scale=128/Math.max(image.width,image.height)
  const w=image.width*scale,h=image.height*scale
  ctx.drawImage(image,(128-w)/2,(128-h)/2,w,h)
  const pixels=ctx.getImageData(0,0,128,128).data
  let binary=''
  for(const byte of pixels)binary+=String.fromCharCode(byte)
  return btoa(binary)
 }finally{image.close()}
}
function bindEditor(d){
 const f=document.querySelector('form[data-action=profile]')
 f.elements.palette.value=d.profile.palette
 f.elements.program.value=d.profile.squads.join(',')
 const draw=()=>banner($('preview'),d,{palette:f.elements.palette.value,mascot:f.elements.mascot.value,logo:f.logoData??d.profile.logo},true)
 const save=f.querySelector('[type=submit]')
 function setLogo(value,message){
  f.logoData=value
  $('photoStatus').textContent=message
  $('permission').hidden=!value
  f.elements.authorized.disabled=!value
  f.elements.authorized.checked=false
  $('clearLogo').hidden=!(value??d.profile.logo)
  save.disabled=false
  draw()
 }
 f.addEventListener('input',draw)
 const photo=$('photoFile')
 $('clearLogo').onclick=()=>{photo.value='';setLogo('','School initials selected.')}
 photo.onchange=async()=>{
  const file=photo.files[0]
  if(!file)return
  save.disabled=true
  try{
   const logo=await readSchoolLogo(file)
   if(f.isConnected&&photo.files[0]===file)setLogo(logo,'Preview ready. Confirm permission before saving.')
  }catch{
   if(!f.isConnected||photo.files[0]!==file)return
   photo.value=''
   setLogo(undefined,'Choose a valid PNG or JPEG up to 2 MB. Saved logo unchanged.')
  }
 }
 setLogo(undefined,$('photoStatus').textContent)
}
function seasonDashboard(d){
 const pulse=seasonPulse(d)
 if(!pulse)return ''
 const {bars,trend,checks,gains,reassessed,results,best,next}=pulse
 const change=trend===null?'':trend===0?'Steady':(trend>0?'+':'')+trend+' pts'
 const partial=bars.some(b=>b.count<d.roster.length)
 return '<details class="seasonPulse" id="seasonPulse"><summary>Season dashboard</summary>'+
  '<div class="pulseBody"><small>'+esc(d.me.squad)+' · Coach only</small><h3>Practice attendance <b>'+change+'</b></h3>'+
  (bars.length?'<div class="pulseBars">'+bars.map(b=>
   '<button type="button" data-act="jumpEvent" data-id="'+esc(b.id)+'" aria-label="'+esc(b.title)+' '+b.date+', '+b.pct+'% attendance, '+b.count+' marked">'+
   '<strong>'+b.pct+'%</strong><svg aria-hidden="true" width="14" height="62" viewBox="0 0 16 100" preserveAspectRatio="none"><rect width="16" height="100" rx="6" fill="#213f62"/><rect width="16" height="'+b.pct+'" y="'+(100-b.pct)+'" rx="6" fill="currentColor"/></svg>'+b.date+'</button>').join('')+'</div>'+
   '<p>'+(trend!==null?'Last three vs. previous three. ':'')+'Present or late out of all marked, including excused. '+(partial?'Some dates have fewer marks than today’s roster. ':'')+'Tap a date for roll call.</p>':
   '<p>Mark attendance at practice to start tracking turnout.</p>')+
  '<h3>Check in with</h3>'+(checks.length?checks.map(m=>button('dayProfile',m.display+' · '+m.reasons.join(' · '),m.id)).join(''):'<p>No repeat absences or recent skill drops recorded.</p>')+
  (checks.length?'<p>Two absences in the last three recorded practices or a lower skill rating since the last check.</p>':'')+
  '<h3>Player progress</h3>'+(reassessed?'<p>'+gains.length+' of '+reassessed+' reassessed players improved since their first rating.</p>'+
  gains.map(m=>button('dayProfile',m.display+' · '+m.skills.join(', '),m.id)).join(''):'<p>Rate a skill twice to see growth.</p>')+
  '<h3>Lineup results</h3><p>Final duals · wins and losses</p><div class="pulseScores">'+
  Object.entries(results).map(([label,score])=>'<span>'+label+' <strong>'+score.join('–')+'</strong></span>').join('')+'</div>'+
  (best?'<p>Returning pair · '+esc(best.names.join(' + '))+' · '+best.score.join('–')+'</p>':'')+
  (next?button('dayLineup','Review lineup · '+next.title,next.id):'')+'</div></details>'
}
function coachOverview(d){
 if(!d.supervised)return ''
 const events=d.events.filter(e=>!e.cancelled&&!e.closed)
 const duals=events.filter(e=>e.kind==='Dual').sort((a,b)=>Number(!!b.dual&&b.started)-Number(!!a.dual&&a.started)||a.starts.localeCompare(b.starts))
 const missing=events.filter(e=>e.started&&e.attendance.length<d.roster.length)
 const open=d.records.filter(r=>r.kind==='Assignment'&&r.drill&&!r.completed)
 const needs=d.roster.map(m=>{
  const count=open.filter(x=>x.student===m.id).length
  const report=d.reports?.find(r=>r.student===m.id)
  const note=[report?.draft&&report.draft.author!==d.me.id?'Review report':'',count?count+' drills open':'',
   !d.records.some(r=>r.student===m.id&&r.skill)?'Assess skills':'',report?.published&&!report.checkIn?'Preseason reply pending':''].filter(Boolean)
  return note.length?button('dayProfile',m.display+' · '+note.join(' · '),m.id):''
 }).filter(Boolean)
 const tasks=missing.map(e=>button('dayAttendance',e.title+' · '+(d.roster.length-e.attendance.length)+' unmarked',e.id)).join('')
 const upcoming=events.filter(e=>!e.started).slice(0,5).map(e=>button('jumpEvent',e.title+' · '+schoolTime(e.starts),e.id)).join('')
 const matches=duals.map(e=>{
  const m=e.dual,waiting=m?.lines.filter(l=>l.result==='Pending').length
  const missing=m?.lines.filter(l=>l.result==='Pending'&&l.players.some(id=>!d.roster.some(r=>r.id===id)||e.answers.some(r=>r.actor===id&&r.answer==='Unavailable'))).length
  return '<div class="dualBrief"><small>'+esc(schoolTime(e.starts))+'</small><h3>'+esc(e.title)+'</h3><p>'+esc(locationLabel(e))+'</p>'+
   (m?'<strong>'+m.won+' – '+m.lost+'</strong><p>'+(waiting?waiting+' lines pending':'Ready to finalize')+(missing?' · '+missing+' lineup conflicts':'')+'</p>':'<p>'+e.answers.filter(r=>r.answer==='Going').length+' confirmed · Lineup needed</p>')+
   '<div class="courtPair">'+button('dayLineup',m?'Review lineup':'Plan lineup',e.id)+(m?button('dayScores','Court scores',e.id):'')+'</div></div>'
 }).join('')
 return seasonDashboard(d)+'<article class="coachOverview"><small>'+esc(d.me.squad)+' · Coach dashboard</small><h2>Team priorities</h2>'+
  '<div class="courtStats"><div><strong>'+missing.length+'</strong>Attendance due</div><div><strong>'+open.length+'</strong>Open drills</div><div><strong>'+duals.length+'</strong>Open duals</div></div>'+
  (d.tryouts?.rows.length?button('goTryouts','Open Tryout Day'):'')+
  '<details id="dualHub"><summary>Match Day · '+duals.length+'</summary>'+button('goLadder','Open challenge ladder')+(matches||'<p>No open duals.</p>')+'</details>'+
  (tasks?'<details><summary>Finish attendance</summary>'+tasks+'</details>':'')+
  (needs.length?'<details><summary>Player follow-ups · '+needs.length+'</summary>'+needs.join('')+'</details>':'')+
  (upcoming?'<details><summary>Upcoming sessions</summary>'+upcoming+'</details>':'')+'</article>'
}
function coachDay(d){
 if(!d.supervised||!d.roster.length)return coachGuide(d)
 const open=d.events.filter(e=>!e.cancelled&&!e.closed)
 const remaining=e=>d.roster.length-e.attendance.length
 const today=e=>e.starts.slice(0,10)===d.schoolDay
 const due=open.filter(e=>e.started&&remaining(e)>0)
 const next=open.find(e=>today(e)&&e.started&&e.dual)||due.find(today)||open.find(e=>!e.started)||open.filter(today).at(-1)
 const practice=next?.kind==='Practice'?next:open.filter(e=>e.kind==='Practice'&&e.plan&&e.started).at(-1)
 const assessed=new Set(d.records.filter(r=>r.kind==='Assessment').map(r=>r.student))
 const first=d.roster.find(m=>!assessed.has(m.id))
 const recent=d.records.find(r=>r.kind==='Assessment')
 const player=first||d.roster.find(m=>m.id===recent?.student)
 let session=''
 if(next){
  const going=next.answers.filter(r=>r.answer==='Going').length
  const stats=next.started?[[next.attendance.length,'Recorded'],[remaining(next),'To mark'],[d.roster.length,'Roster']]:
   [[going,'Going'],[d.roster.length-next.answers.length,'Awaiting'],[next.answers.length-going,'Out']]
  const when=new Date(next.starts+'Z').toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'})
  session='<small>'+esc(d.me.squad)+' · '+(today(next)?'Today':'Next up')+' · '+esc(next.kind)+'</small><h2>'+esc(next.title)+'</h2><p>'+esc(when)+' CT · '+esc(locationLabel(next))+'</p>'+
   '<div class="dayStats">'+stats.map(([n,label])=>'<div><b>'+n+'</b>'+label+'</div>').join('')+'</div>'
  if(next.started&&remaining(next))session+=button('dayAttendance','Take attendance',next.id)
  if(next.kind==='Practice'){
   if(next.plan){
    const {blocks,courts}=next.plan
    session+='<p>'+blocks.reduce((n,b)=>n+b.minutes,0)+' min · '+blocks.length+' drills · '+courts+' court'+(courts===1?'':'s')+'</p>'+
     button('openLive','Run practice timer',next.id)+button('dayRun','View court rotations',next.id)
   }else session+=button('dayPlan','Plan drills',next.id)
  }else session+=button(next.dual?'dayScores':'dayLineup',next.dual?'Score courts · '+next.dual.won+'–'+next.dual.lost:'Set court assignments',next.id)
  if(!next.started&&next.answers.length<d.roster.length)session+=button('dayReplies','Review replies',next.id)
 }else session='<small>'+esc(d.me.squad)+' · Coach</small><h2>Plan your next session</h2>'+button('schedule',d.events.length?'Schedule practice or dual':'Plan first session')
 const outstanding=due.filter(e=>e!==next)
 if(outstanding.length){
  const e=outstanding[0]
  session+=button('dayAttendance','Finish attendance · '+e.title+' · '+e.starts.slice(5,10),e.id)
 }
 const insight=first?'First assessment · '+first.display:recent.skill+' · '+player.display+' · '+recent.level
 const follow='<div class="dayFocus"><small>Development · '+assessed.size+'/'+d.roster.length+' assessed</small>'+
  button('dayProfile',insight,player.id)+(practice?.plan?button('dayAssign','Assign drill or feedback · '+practice.title,practice.id):!d.records.some(r=>r.kind==='Assignment')?button('assign','Choose an athlete'):'')+'</div>'
 const dual=open.find(e=>e.kind==='Dual'&&!e.dual?.final)
 return '<article class="coachDay" aria-label="Coach today">'+session+follow+
  '<div class="coachLinks">'+(d.matchDay?button('goPulse','Season dashboard'):'')+button('goLadder','Ladder')+button('goAwards','Honors')+(dual?button('dayLineup','Lineup',dual.id):'')+'</div></article>'
}
function openCoachTool(action,id){
 if(lastView?.me.role!=='coach'||!lastView.supervised)return
 if(action==='dayProfile'){
  showPlayer(id)
  const picker=document.querySelector('[name=profilePlayer]')
  picker.focus({preventScroll:true})
  picker.closest('article').scrollIntoView({block:'start'})
  return
 }
 const selectors={dayScores:'.courtScores',dayLineup:'.lineup',dayAttendance:'.attendance',dayRun:'.run',dayPlan:'.planner',dayAssign:'form[data-event]',dayReplies:'.eventReplies'}
 const target=$('event-'+id)?.querySelector(selectors[action])
 if(!target)return
 const panel=target.closest('details')
 if(panel)panel.open=true
 const focus=action==='dayAttendance'?Array.from(target.querySelectorAll('select')).find(s=>!s.value):panel?.querySelector('summary')
 if(!focus)target.tabIndex=-1
 ;(focus||target).focus({preventScroll:true})
 ;(action==='dayAttendance'&&focus?focus.closest('form'):panel||target).scrollIntoView({block:'start'})
}
function coachGuide(d){
 const steps=[[d.supervised,'Confirm two coaches and reporting contacts'],[d.roster.length>0,'Enroll an athlete with a guardian'],[d.events.length>0,'Schedule a practice or dual'],[d.records.some(r=>r.kind==='Assignment'),'Assign the first drill']]
 const remaining=steps.filter(([done])=>!done)
 if(!remaining.length)return ''
 const next=remaining[0][1]
 const action='<p>Ask the athletic director to complete enrollment and staff checks.</p>'
 return card(d.me.squad+' · Coach setup',next,'<progress aria-label="Coach setup" max="4" value="'+(4-remaining.length)+'"></progress><p>'+(4-remaining.length)+' of 4 complete</p>'+action)
}
function programOverview(d,roster){
 const total=key=>d.summaries.reduce((n,s)=>n+s[key],0)
 const ready=d.summaries.filter(s=>s.ready).length
 const tasks=[]
 const staffNeeded=d.summaries.filter(s=>!s.ready).map(s=>s.squad)
 if(staffNeeded.length)tasks.push(button('officeJump','Check staff · '+staffNeeded.join(' + '),'staffSetup'))
 tasks.push(button('officeJump','Safety readiness','schoolSafety'))
 const access=roster.filter(m=>m.state==='accepted'||(m.state==='invited'&&m.deadline<=d.asOf))
 const missing=roster.filter(m=>m.role==='athlete'&&m.state!=='active'&&!roster.some(g=>g.child===m.id))
 const outstanding=[...new Set([...access,...missing])]
 if(outstanding.length){
  const queue=outstanding.map(m=>{
   const needsLink=missing.includes(m)
   const expired=m.state==='invited'&&m.deadline<=d.asOf
   const next=expired?'Expired invitation':needsLink?'Link guardian':m.role==='athlete'?'Review enrollment':roles[m.role]
   return button('setupMember',m.display+' · '+next,m.id)
  }).join('')
  tasks.push('<details class="officeQueue"><summary>Review access · '+outstanding.length+'</summary>'+queue+'</details>')
 }
 const placed=d.summaries.reduce((n,s)=>n+(s.ready?s.placed:0),0)
 if(placed)tasks.push(button('officeJump','Review placements · '+placed,'enroll'))
 const undecided=d.candidates.filter(c=>c.decision==='Tryout').length
 if(undecided)tasks.push(button('officeJump','Finish tryout decisions · '+undecided,'placements'))
 const stats=d.summaries.map(s=>{
  const ratio=s.marked?Math.round(100*s.attended/s.marked)+'%':'—'
  const record=s.wins+'W · '+s.losses+'L · '+s.ties+'T'
  const flags=[]
  if(s.unmarked)flags.push(s.unmarked+(s.unmarked===1?' practice without attendance':' practices without attendance'))
  if(s.openDuals)flags.push(s.openDuals+(s.openDuals===1?' dual awaiting results':' duals awaiting results'))
  return '<section class="squadStat"><div><b>'+esc(s.squad)+'</b><span class="'+(s.ready?'staffOK':'staffGap')+'">'+(s.ready?'Staff ready':s.coaches<2?s.coaches+'/2 coaches':'Safety contacts needed')+'</span></div>'+
   '<div class="totals">'+[[s.active,'Active'],[s.pending,'Pending'],[s.placed,'Placed']].map(([n,label])=>'<div><b>'+n+'</b>'+label+'</div>').join('')+'</div>'+
   '<div class="officeMetric"><span>Final duals</span><b>'+record+'</b></div>'+
   '<div class="officeMetric"><span>Practice attendance</span><b>'+(s.marked?s.attended+' / '+s.marked:'—')+'</b></div>'+
   (s.marked?'<progress aria-label="'+esc(s.squad)+' attended out of recorded marks" max="'+s.marked+'" value="'+s.attended+'"></progress><p>'+ratio+' of recorded marks were present or late.</p>':'<p>No attendance recorded yet.</p>')+
   (flags.length?'<p class="officeFlag">Coach follow-up · '+flags.join(' · ')+'</p>':'')+'</section>'
 }).join('')
 const summary='<div class="officeHeader"><small>'+esc(d.season)+'</small><h2>Program overview</h2><p>'+total('active')+' active athletes · '+ready+' of '+d.summaries.length+' squads ready</p></div>'
 return '<article class="officeOverview">'+summary+stats+(tasks.length?'<div class="officeTasks"><small>Director actions</small>'+tasks.join('')+'</div>':'')+
  '<details><summary>How counts work</summary><p>Active athletes have access. Pending athletes have an invitation or need approval. Placed athletes are waiting for invitations.</p><p>Attendance counts present and late marks for current athletes, including excused absences in the total. Coach follow-ups cover previous days only. Cancelled events are excluded.</p></details></article>'
}
function tryoutAssignments(d){
 const pending=d.candidates.filter(m=>m.decision==='Tryout')
 if(!pending.length)return ''
 const available=d.summaries.filter(s=>s.ready).map(s=>s.squad)
 const unassigned=pending.filter(m=>!m.review)
 const bulk=unassigned.length>1&&available.length?'<details><summary>Assign a group</summary>'+form('assignGroup',
  select('Evaluating coaches','squad',{'':'Choose squad',...choices(...available)})+
  '<p>Choose up to 25 players.</p>'+unassigned.map(m=>'<label class="check"><input type="checkbox" data-candidate="'+esc(m.handle)+'" data-rev="'+m.rev+'">'+esc(m.display)+' · '+esc(m.handle)+'</label>').join(''),'Assign selected players')+'</details>':''
 return '<details id="assignments"><summary>Assign tryout coaches · '+pending.length+'</summary><p>Only the assigned coaching pair can score a player. Make final placements in Tryout decisions.</p>'+bulk+
  pending.map(m=>{
   const r=m.review
   const options={'':r?'Remove assignment':'Choose squad',...choices(...available)}
   return '<details id="assign-'+esc(m.handle)+'"><summary>'+esc(m.display)+' · '+esc(r?r.active?r.squad:'Reassign':'Unassigned')+'</summary>'+
    '<p>'+esc(m.handle)+'</p>'+((available.length||r)?form('assignTryout',
    '<label>Evaluating coaches<select name="squad" '+(r?'':'required')+'>'+lineOptions(options,r?.squad||'')+'</select></label>'+
    (r?check('confirmed','Replace the assignment and clear existing scores and recommendation.'):''),
    r?'Update assignment':'Assign coaches','data-id="'+esc(m.handle)+'" data-rev="'+m.rev+'"'):'<p>Verify two coaches and both safety contacts first.</p>')+'</details>'
  }).join('')+'</details>'
}
function tryoutDay(d,levels){
 const {day,rows,skills}=d.tryouts
 const common='data-day="'+day.day+'" data-version="'+day.rev+'"'
 const attendance=form('tryoutAttendance','<label>Available courts<select name="courts">'+lineOptions(choices('1','2','3'),String(day.courts))+'</select></label>'+
  rows.map(r=>'<label class="check"><input type="checkbox" name="present" value="'+esc(r.handle)+'" '+(day.present.includes(r.handle)?'checked':'')+'>'+esc(r.display)+' · '+esc(r.handle)+'</label>').join('')+
  '<p>Saving regroups players for today. Saved scores stay with each player.</p>','Save check-in',common)
 const rounds=day.rounds.map((round,i)=>'<details class="stationRound" id="rotation-'+i+'"><summary>Wave '+round.wave+' · Round '+round.round+' of 3</summary>'+
  round.slots.map(slot=>'<section class="stationSlot"><small>Court '+slot.court+'</small><h3>'+slot.label+'</h3>'+slot.group.map(handle=>{
   const r=rows.find(x=>x.handle===handle),base=slot.station*2
   const fields=['first','second'].map((name,j)=>'<label>'+skills[base+j]+'<select required name="'+name+'">'+lineOptions(levels,r.scores?.[base+j]||'')+'</select></label>').join('')
   return '<details><summary>'+esc(r.display)+(r.scores?.[base]?' · ✓':'')+'</summary><p>'+esc(handle)+'</p>'+
    form('stationScore',fields+(r.recommendation?'<p>New scores withdraw the existing recommendation.</p>':''),'Save station',common+' data-id="'+esc(handle)+'" data-rev="'+r.rev+'" data-round="'+i+'" data-station="'+slot.station+'"')+'</details>'
  }).join('')+'</section>').join('')+'</details>').join('')
 const compare=rows.filter(r=>r.scores).map(r=>button('reviewPlayer',r.display+' · '+r.scores.filter(Boolean).length+'/6 scored',r.handle)+
  '<div class="skillStrip">'+r.scores.map((n,i)=>'<span data-level="'+(n||0)+'">'+esc(skills[i].split(' ')[0])+'<b>'+(n||'–')+'</b></span>').join('')+'</div>').join('')
 return '<div id="tryoutDay" tabindex="-1"><small>Tryout Day · '+day.day+'</small><h2>'+day.present.length+' of '+rows.length+' checked in</h2>'+
  '<details id="checkTryouts"><summary>Check in players</summary>'+attendance+'</details>'+
  (rounds?'<p>Up to four per court. Finish all three rounds before the next wave.</p>'+rounds:'')+
  (compare?'<details class="compareSkills"><summary>Compare evaluations</summary><p>1 Learning · 2 Developing · 3 Match ready · 4 Under pressure</p>'+compare+'</details>':'')+'</div>'
}
function tryoutPanel(d){
 if(!d.tryouts?.rows.length)return ''
 const {rows,skills}=d.tryouts
 const complete=rows.filter(r=>r.recommendation).length
 const levels={'':'Select level','1':'1 · Learning','2':'2 · Developing','3':'3 · Match ready','4':'4 · Under pressure'}
 return card(d.me.squad+' · Coach review','Tryout evaluations',tryoutDay(d,levels)+
  '<div class="tryoutLead"><b>'+complete+' / '+rows.length+' reviewed</b><progress aria-label="Reviewed candidates" value="'+complete+'" max="'+rows.length+'"></progress><p>Only your coaching pair sees the scores. The director makes final placements.</p></div>'+
  rows.map(r=>{
   const attrs='data-id="'+esc(r.handle)+'" data-rev="'+r.rev+'"'
   const fields=skills.map((name,i)=>'<label>'+name+'<select required name="skill'+i+'">'+lineOptions(levels,r.scores?.[i]||'')+'</select></label>').join('')
   const scoring=form('scoreTryout',fields+(r.recommendation?'<p>Saving new scores withdraws the previous recommendation.</p>':''),'Save evaluation',attrs)
   let review=''
   if(r.scores?.every(Boolean)){
    const ready=r.scores.filter(n=>Number(n)>=3).length
    const suggested=ready===skills.length?'Varsity':'JV'
    const available=d.profile.squads.includes(suggested)
    const summary=skills.map((skill,i)=>'<div><span>'+skill+'</span><strong>'+r.scores[i]+'/4</strong></div>').join('')
    review='<div class="tryoutScores"><small>'+ready+' of 6 match ready</small><h3>'+(available?'Consider '+suggested:'Review placement')+'</h3>'+summary+
     '<p>Varsity guideline · Level 3 or higher in all six skills. Use your judgment based on observed play.</p></div>'+
     form('recommendTryout','<label>Recommend a squad<select required name="squad">'+lineOptions({'':'Choose squad',...choices(...d.profile.squads)},r.recommendation||'')+'</select></label>'+
     check('confirmed','I reviewed this player’s evaluation.'),r.recommendation?'Update recommendation':'Send to director',attrs)
   }
   return '<details class="tryoutRow" id="tryout-'+esc(r.handle)+'"><summary>'+esc(r.display)+' · '+esc(r.recommendation|| (r.scores?'Review':'Score'))+'</summary><p>'+esc(r.handle)+'</p>'+
    (review?review+'<details><summary>Adjust scores</summary>'+scoring+'</details>':scoring)+'</details>'
  }).join(''))
}
function rosterBalance(d,preview){
 const pending=preview?[...document.querySelectorAll('#placements select[data-person]')]:[]
 return d.summaries.map(s=>{
  const cap=d.targets.find(t=>t.squad===s.squad)?.capacity
  const placed=pending.length?pending.filter(x=>x.value===s.squad).length:s.placed
  const used=s.active+s.pending+placed
  const delta=cap-used
  return '<div class="spotTile"><small>'+esc(s.squad)+'</small><strong>'+used+(cap?' / '+cap:'')+'</strong><b>'+
   (!cap?'No target':delta<0?-delta+' over target':delta===0?'At target':delta+' open')+'</b><p>'+s.active+' active · '+s.pending+' pending · '+placed+' placed</p></div>'
 }).join('')
}
function rosterPlanning(d){
 const targets=d.summaries.map(s=>{
  const row=d.targets.find(t=>t.squad===s.squad)
  return form('rosterTarget',field(s.squad+' roster target','capacity','number','min="1" max="150" value="'+(row?.capacity||'')+'"'),'Save '+s.squad+' target','data-squad="'+esc(s.squad)+'" data-rev="'+(row?.rev||0)+'"')
 }).join('')
 return '<details id="capacity"><summary>Roster targets</summary><p>Targets guide placement. You can exceed them.</p>'+targets+'</details><div id="spotPreview" class="spotGrid" aria-live="polite">'+rosterBalance(d,false)+'</div>'
}
function transitionPanel(d){
 const players=d.members.filter(m=>m.role==='athlete'&&m.state==='active')
 if(!players.length)return ''
 const intent=m=>d.intents.find(i=>i.student===m.id)
 const options=choices('Undecided','Returning','Graduating','Not returning')
 const totals=d.profile.squads.map(s=>{
  const group=players.filter(m=>m.squad===s)
  const returning=group.filter(m=>intent(m)?.status==='Returning').length
  const graduating=group.filter(m=>intent(m)?.status==='Graduating').length
  const undecided=group.filter(m=>!intent(m)||intent(m).status==='Undecided').length
  const cap=d.targets.find(t=>t.squad===s)?.capacity
  return entry(s+' · '+returning+' returning',graduating+' graduating · '+undecided+' undecided'+(cap?' · '+Math.max(0,cap-returning)+' spots if target stays the same':''))
 }).join('')
 const forms=players.map(m=>'<details><summary>'+esc(m.display)+' · '+esc(intent(m)?.status||'Undecided')+'</summary>'+
  form('seasonIntent','<label>'+esc(m.squad)+' · '+esc(m.handle)+'<select name="intent">'+lineOptions(options,intent(m)?.status||'Undecided')+'</select></label>',
  'Save season plan','data-student="'+m.id+'" data-rev="'+(intent(m)?.rev||0)+'"')+'</details>').join('')
 return '<details id="transition"><summary>Returning players & seniors</summary>'+totals+
  '<p>Planning only. Review class year and availability with each player. No accounts or student records transfer.</p>'+forms+
  '<h3>Preseason checklist</h3><ol><li>'+(d.nextSeason.name?'Draft saved · '+esc(d.nextSeason.name):'Name the next season below.')+'</li><li>Verify staff and reporting contacts in the new season.</li><li>Invite returning players and confirm guardian permissions again.</li></ol></details>'
}
function seasonPanelOffice(d){
 const importForm='<details id="intake"><summary>Add tryout roster</summary><p>Paste up to 25 fictional rows from two or three spreadsheet columns. Use school ID, name and optional placement. Separate with tabs or commas.</p>'+
  form('intake','<label>Roster<textarea required name="rows" maxlength="3000" placeholder="jlee, Jordan Lee, Varsity&#10;msoto, Morgan Soto"></textarea></label><p>No invitations are sent.</p>','Add to tryouts')+'</details>'
 const decisions=choices('Tryout',...d.profile.squads,'Waitlist','Not selected')
 const rows=d.candidates.map(m=>'<label class="candidate">'+esc(m.display)+' · '+esc(m.handle)+(m.review?'<small>'+esc(!m.review.active?'Reassign coaches':m.review.recommendation?'Coach recommends '+m.review.recommendation:'Awaiting '+m.review.squad+' coaches')+'</small>':'')+'<select data-person="'+esc(m.handle)+'" data-rev="'+m.rev+'" data-original="'+esc(m.decision)+'">'+lineOptions(decisions,m.decision)+'</select></label>').join('')
 const placement=rows?'<details id="placements"><summary>Tryout decisions · '+d.candidates.length+'</summary><p>Save up to 25 changes together before creating invitations. Moving a player out of Tryout closes the review and clears their scores.</p>'+form('placement',rows,'Save placements')+'</details>':''
 const options=d.candidates.filter(m=>d.summaries.some(s=>s.squad===m.decision&&s.ready)).map(m=>'<label class="check"><input type="checkbox" data-person="'+esc(m.handle)+'" data-rev="'+m.rev+'">'+esc(m.display)+' · '+esc(m.handle)+' · '+esc(m.decision)+'</label>').join('')
 const enroll=options?'<details id="enroll"><summary>Invite placed athletes</summary><p>Choose up to 25. Each code appears once. Link a verified guardian and approve each athlete separately.</p>'+form('enroll',options+check('eligible','I verified enrollment and age 13+ for each selected athlete.'),'Create athlete invitations')+'</details>':''
 const next='<details><summary>Next season'+(d.nextSeason.name?' · '+esc(d.nextSeason.name):'')+'</summary><p>Prepare a separate season with the same school branding and squads. Your school operator must verify the director again. Accounts and records stay here.</p>'+
  form('prepareSeason',field('Season name','name','text','maxlength="64" value="'+esc(d.nextSeason.name)+'"'),'Save season draft','data-rev="'+d.nextSeason.rev+'"')+'</details>'
 return card('Athletic director · '+d.season,'Tryouts & enrollment',importForm+tryoutAssignments(d)+rosterPlanning(d)+placement+enroll+transitionPanel(d)+next)
}
function showInvitations(list){
 status('One-time invitations · 24 hours. Share each code privately before leaving this screen.')
 const area=$('status')
 for(const invitation of list){
  const row=document.createElement('details'),label=document.createElement('summary')
  label.textContent=invitation.handle
  row.append(label)
  row.ontoggle=()=>{
   row.querySelector('code')?.remove()
   if(!row.open)return
   for(const other of area.querySelectorAll('details'))if(other!==row){
    other.querySelector('code')?.remove()
    other.open=false
   }
   const code=document.createElement('code')
   code.textContent=invitation.code
   row.append(code)
  }
  area.append(row)
 }
 const done=document.createElement('button')
 done.textContent='Dismiss codes'
 done.onclick=()=>status('')
 area.append(done)
}
function schoolSetup(data,roster){
 const rows=[]
 const add=(name,detail,action,id='')=>rows.push({name,detail,action,id})
 add('School & director',data.school+' · '+data.me.display,'')
 add('School identity',data.profile.rev?data.profile.squads.join(' + '):'Choose squads, colors and an optional logo',data.profile.rev?'':'setupProfile')
 function staffStep(role,squad,needed=1){
  const members=roster.filter(m=>m.role===role&&(!squad||m.squad===squad))
  const active=members.filter(m=>m.verified&&m.state==='active').length
  const name=squad?squad+' coaches':roles[role]
  if(active>=needed)return add(name,squad?'Both coaches approved':members.find(m=>m.state==='active').display,'')
  const pending=members.filter(m=>m.state!=='active')
  const review=pending.find(m=>m.state==='accepted'&&m.verified)
  const expired=pending.find(m=>m.state==='invited'&&m.deadline<=data.asOf)
  const label=squad?active+'/2 approved · ':''
  if(review)return add(name,label+'Review '+review.display,'setupMember',review.id)
  if(expired)return add(name,label+'Expired · Review '+expired.display,'setupMember',expired.id)
  if(active+pending.length<needed)return add(name,label+(pending.length?'Invite another coach':'Send invitation'),'setupInvite',squad||role)
  const person=pending.find(m=>m.state==='accepted')||pending[0]
  add(name,label+(person.state==='accepted'?'District check · ':'Invited · ')+person.display,'setupMember',person.id)
 }
 staffStep('safety')
 staffStep('alternate')
 for(const squad of data.profile.squads)staffStep('coach',squad,2)
 const done=rows.filter(row=>!row.action).length
 const ready=data.summaries.filter(s=>s.ready)
 if(done===rows.length)return card('Program ready','Staff approved','<p>Invite athletes to '+esc(ready.map(s=>s.squad).join(' and '))+'. Link each athlete to a verified guardian before approval.</p>'+button('setupInvite','Invite an athlete','athlete'))
 return card('School setup · '+done+' of '+rows.length,'Get ready for the season',
  '<progress aria-label="School setup" max="'+rows.length+'" value="'+done+'"></progress><div class="setupList">'+rows.map(({name,detail,action,id},i)=>{
   const body='<span aria-hidden="true">'+(action?i+1:'✓')+'</span><div><b>'+esc(name)+'</b><span>'+esc(detail)+'</span></div>'
   return action?'<button type="button" data-act="'+action+'" data-id="'+esc(id)+'">'+body+'<span aria-hidden="true">›</span></button>':'<div aria-label="Complete">'+body+'</div>'
  }).join('')+'</div>'+(ready.length?button('setupInvite','Invite athletes · '+ready.map(s=>s.squad).join(' + '),'athlete'):'<p>Each squad needs two approved coaches and both reporting contacts before athletes can join.</p>'))
}
function setupAction(action,id){
 if(!lastView?.members)return
 if(action==='setupGuardian'){
  const form=document.querySelector('form[data-action=invite]')
  form.elements.role.value='guardian'
  updateRole()
  form.elements.child.value=id
  form.elements.relationship.checked=false
  form.elements.handle.focus({preventScroll:true})
  form.scrollIntoView({block:'start'})
  return
 }
 if(action==='setupInvite'){
  const form=document.querySelector('form[data-action=invite]')
  const squad=lastView.profile.squads.includes(id)?id:null
  form.elements.role.value=squad?'coach':id
  updateRole()
  if(squad)form.elements.squad.value=squad
  if(id==='athlete')form.elements.squad.value=lastView.summaries.find(s=>s.ready).squad
  form.elements.handle.focus({preventScroll:true})
  form.scrollIntoView({block:'start'})
  return
 }
 const target=$(action==='setupProfile'?'identity':'member-'+id)
 target.open=true
 target.querySelector('summary').focus({preventScroll:true})
 target.scrollIntoView({block:'start'})
}
function schoolPlan(d){
 const p=d.planPreview
 const date=n=>new Date(n).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Chicago'})
 const ready=d.summaries.filter(s=>s.ready).map(s=>s.squad)
 const heading=p.active?'Year preview active':p.rev?'Year preview ended':'Explore the annual plan'
 const coverage=ready.length?esc(ready.join(' and '))+' ready for invitations.':'Verify coaches and both reporting contacts before inviting athletes.'
 const term=p.rev?'<p class="termDates">'+date(p.started)+' – '+date(p.ends)+'</p>':''
 const checkout=p.canExtend?form('previewYear',
  '<div class="planTotal"><span>One school · 12 months</span><b>$'+p.price+'</b></div><p>'+date(p.start)+' – '+date(p.end)+'</p>'+
  check('confirmed','I understand this is a simulation. No payment or automatic renewal.'),
  p.rev?'Preview another year':'Preview one year','data-rev="'+p.rev+'"'):'<p>Renewal preview opens in the last 30 days.</p>'
 return '<article class="schoolPlan" tabindex="-1" id="schoolPlan"><small>TenAceIQ Schools · Local pilot</small>'+
  '<div class="planPrice"><h2>$'+p.price+'<span> / year</span></h2><b>Per school</b></div>'+
  '<p>Varsity and JV together. Coaches, athletes and families pay no extra fees.</p>'+
  '<details '+(!d.profile.rev&&!p.rev?'open':'')+'><summary>'+heading+'</summary>'+term+
  '<p>Tryouts, practices, team matches, tournaments and individual development.</p>'+checkout+
  '<p>School access still ends '+date(d.expires)+'. This preview never extends access.</p></details>'+
  '<div class="planStep"><small>Getting started</small><p>'+coverage+'</p>'+
  button('planSetup',d.profile.rev?'Review school setup':'Set up my school')+'</div></article>'
}
function safetyReadiness(data,roster){
 const approved=m=>m?.state==='active'&&m.verified
 const contacts=['safety','alternate','backup'].map(role=>roster.find(m=>m.role===role))
 const required=contacts.slice(0,2).filter(approved).length
 const squads=data.profile.squads.map(name=>({name,staff:roster.filter(m=>m.role==='coach'&&m.squad===name)}))
 const covered=squads.filter(s=>s.staff.filter(approved).length>=2).length
 const pending=roster.filter(m=>['safety','alternate','backup','coach'].includes(m.role)&&!approved(m))
 const stage=m=>m.state==='invited'?(m.deadline<=data.asOf?'Invitation expired':'Invitation pending'):m.verified?'Ready for approval':'District check required'
 const metric=(label,value,ok)=>'<div class="'+(ok?'covered':'gap')+'"><b>'+value+'</b>'+label+'</div>'
 const row=(label,detail,ok)=>'<div class="coverageLine"><b>'+esc(label)+'</b><span class="'+(ok?'covered':'gap')+'">'+esc(detail)+'</span></div>'
 const lines=contacts.map((m,i)=>{
  const role=['safety','alternate','backup'][i]
  const label=['School lead','District alternate','Independent backup'][i]
  return row(label,m?m.display+' · '+(approved(m)?'Approved':stage(m)):'Vacant',approved(m))+
   (!m?button('setupInvite','Invite '+label.toLowerCase(),role):role==='backup'?button('setupMember','Review backup appointment',m.id):'')
 }).join('')
 const coaching=squads.map(({name,staff})=>{
  const count=staff.filter(approved).length
  const vacancies=2-staff.length
  return row(name+' coaches',count+' approved · 2 required',count>=2)+(vacancies>0?button('setupInvite','Invite '+name+' coach',name):'')
 }).join('')
 const queue=pending.filter(m=>m.role!=='backup').map(m=>button('setupMember',m.display+' · '+(m.squad||roles[m.role])+' · '+stage(m),m.id)).join('')
 return '<div id="schoolSafety" tabindex="-1">'+card('Director · Staff coverage','Safety readiness',
  '<div class="coverageStats">'+metric('Contacts',required+'/2',required===2)+metric('Squads',covered+'/'+squads.length,covered===squads.length)+metric('Backup',approved(contacts[2])?'1/1':'0/1',approved(contacts[2]))+'</div>'+
  lines+coaching+(queue?'<h3>Staff follow-up</h3>'+queue:'')+
  '<details><summary>Escalation plan · Unmonitored</summary><p>'+
  (approved(contacts[2])?'The school has approved a separate backup':'A separate backup still needs approval')+
  '. The backup does not replace either required contact. Reporters choose who receives their report.</p><p>Before enrollment with real students, name an on-call responder, agree on a response deadline and test a separate reporting route when no listed contact is safe. This pilot sends no alerts.</p></details>')+'</div>'
}
function director(data){
 const roster=data.members.filter(m=>m.role!=='director'&&m.state!=='revoked')
 const students=roster.filter(m=>m.role==='athlete')

 const setup='<div id="staffSetup" tabindex="-1">'+schoolSetup(data,roster)+'</div>'+safetyReadiness(data,roster)
 const overview=programOverview(data,roster)
 const top=roster.length||data.candidates.length?overview+setup+schoolPlan(data):schoolPlan(data)+setup+overview
 const memberName=id=>data.members.find(m=>m.id===id)?.display||'Operator'
 const fields=select('Role','role',Object.fromEntries(Object.entries(roles).slice(1)))+field('School ID','handle','text','maxlength="40"')+field('Display name','display')+
 '<div data-for="coach athlete">'+select('Squad','squad',choices(...data.profile.squads))+'</div>'+
 '<div data-for="athlete">'+check('eligible','School has verified eligible high school enrollment and age 13+.')+'</div>'+
 '<div data-for="guardian">'+(students.length?select('Linked athlete','child',Object.fromEntries(students.map(m=>[m.id,m.display+' · '+m.handle])))+check('relationship','Relationship verified in school records.'):'<p>Invite an athlete before linking a guardian.</p>')+'</div>'
 const list=roster.sort((a,b)=>Number(b.state==='accepted')-Number(a.state==='accepted')).map(m=>{
  const linked=m.role==='athlete'?roster.filter(g=>g.child===m.id):[]
  const needsFamily=m.role==='athlete'&&!linked.some(g=>g.state==='active'&&g.permission)
  const state=m.state==='invited'&&data.asOf>=m.deadline?'expired':m.state==='accepted'&&['coach','safety','alternate','backup'].includes(m.role)?(m.verified?'Ready for approval':'District check'):m.state
  const pendingDistrict=['coach','safety','alternate','backup'].includes(m.role)&&!m.verified
  const approval=needsFamily?(linked.length?'<p>Approve a linked guardian first.</p>'+button('setupMember','Review guardian',linked[0].id):button('setupGuardian','Invite guardian',m.id)):m.state==='accepted'&&pendingDistrict?'<p>Waiting for an independent district staff check. Refresh after the district confirms this appointment.</p>':m.state==='accepted'?form('approve',field('School verification reference','reference')+check('checked','Identity, role, permissions and clearance verified independently.'),'Approve access','data-id="'+m.id+'"'):''
  return '<details class="member" id="member-'+esc(m.id)+'"><summary>'+esc(m.display)+' · '+esc(roles[m.role])+'<span class="state">'+esc(state)+'</span></summary><p>'+esc([m.handle,m.squad,m.child&&'Linked to '+memberName(m.child),m.permission&&'Permission granted '+time(m.permission.granted)].filter(Boolean).join(' · '))+'</p>'+approval+
  '<details><summary class="danger">Revoke access</summary><p>Ends access immediately. Removing an athlete also ends linked family access. Removing the last guardian suspends the athlete.</p>'+button('revoke','Confirm revocation',m.id)+'</details></details>'
 }).join('')
 return '<div class="stack">'+top+seasonPanelOffice(data)+schoolEditor(data)+card('Program office','Invite members','<p>Appoint a safety lead and a separate district alternate. Use independent school records before approval.</p>'+form('invite',fields,'Create one-time invitation'))+'</div><div class="stack">'+
 '<div id="members" tabindex="-1">'+card('Access review','Members · '+roster.length,list||'<p>No invitations yet.</p>')+'</div>'+
 card('School administration','Access history','<details><summary>Recent activity</summary>'+data.audit.map(e=>entry(e.action,time(e.at)+' · '+memberName(e.actor))).join('')+'</details>')+'</div>'
}
function courtRange(e){
 return e?.firstCourt?e.firstCourt+(e.lastCourt===e.firstCourt?'':'-'+e.lastCourt):''
}
function locationLabel(e){
 return e.venue+(e.firstCourt?' · Court'+(e.firstCourt===e.lastCourt?' ':'s ')+courtRange(e):'')+(e.minutes?' · '+e.minutes+' min':'')
}
function bookingFields(e){
 return field('Duration · minutes','minutes','number','min="15" max="480" value="'+(e?.minutes??(e?.kind==='Dual'?120:90))+'"')+
  '<label>Courts · optional<input name="range" placeholder="e.g. 2 or 2-5" maxlength="5" value="'+esc(e?.range??courtRange(e))+'"></label>'
}
function seasonBuilder(){
 return '<details id="seasonBuilder"><summary>Plan multiple dates</summary><p>Repeat practices or paste your school’s duals. Review up to 12 dates before sharing with your squad.</p><div id="seasonDraft"></div></details>'
}
function bindSeason(){
 const panel=$('seasonBuilder')
 if(!panel)return
 let rows=[],edit=-1
 const host=$('seasonDraft')
 function editor(row={}){
  const repeats=edit<0?select('Weekly dates including the first','repeat',Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,i?i+1+' weeks':'One date']))):''
  const paste=edit<0?'<details class="pasteDuals"><summary>Paste duals from a spreadsheet</summary><p>Copy four columns without headers. Use date, Central time, opponent and Home or Away. Separate columns with tabs. Edit each preview to set courts and travel.</p>'+
   form('pasteDuals','<label>School schedule<textarea name="duals" maxlength="3000" required placeholder="2027-04-12&#9;16:00&#9;Westview&#9;Away"></textarea></label><p>Example · 2027-04-12 · 16:00 · Westview · Away</p>','Preview duals')+'</details>':''
  host.innerHTML=paste+form('addDate',select('Event','kind',choices('Practice','Dual'))+
   field('Title or opponent','title','text','maxlength="64" value="'+esc(row.title)+'"')+
   field('School time · Central','starts','datetime-local','value="'+esc(row.starts)+'"')+
   repeats+select('Location','venue',choices('School courts','School gym','Opponent courts'))+
   bookingFields(row)+select('Transportation','travel',choices(...lastView.travelOptions)),edit<0?'Preview dates':'Update preview')+
   (rows.length?'<button type="button" data-back>Back to preview</button>':'')
  const pasted=host.querySelector('form[data-action=pasteDuals]')
  if(pasted)pasted.onsubmit=e=>{
   e.preventDefault()
   e.stopPropagation()
   const lines=pasted.elements.duals.value.trim().split(/\r?\n/)
   if(lines.length+rows.length>12)return status('Each draft holds up to 12 dates.')
   const next=rows.slice()
   for(const [i,line] of lines.entries()){
    const cols=line.split('\t').map(s=>s.trim())
    const [date,time,opponent,side]=cols
    if(cols.length!==4||!opponent||!/^\d{4}-\d\d-\d\d$/.test(date)||!/^\d{1,2}:\d\d$/.test(time)||!/^(home|away)$/i.test(side))
     return status('Check row '+(i+1)+'. Use YYYY-MM-DD, 24-hour time, opponent and Home or Away in four columns.')
    const away=side.toLowerCase()==='away'
    next.push({kind:'Dual',title:(away?'Away at ':'Home vs ')+opponent,starts:date+'T'+time.padStart(5,'0'),minutes:120,venue:away?'Opponent courts':'School courts',travel:'No group travel'})
   }
   preview(next)
  }
  const f=host.querySelector('form[data-action=addDate]')
  for(const key of ['kind','venue','travel'])if(row[key])f.elements[key].value=row[key]
  const sync=()=>{
   const dual=f.elements.kind.value==='Dual'
   if(f.elements.repeat){
    f.elements.repeat.closest('label').hidden=dual
    if(dual)f.elements.repeat.value='1'
   }
  }
  sync()
  f.elements.kind.onchange=()=>{sync();f.elements.minutes.value=f.elements.kind.value==='Dual'?120:90}
  f.onsubmit=e=>{
   e.preventDefault()
   e.stopPropagation()
   const {repeat,...data}=Object.fromEntries(new FormData(f))
   data.minutes=Number(data.minutes)
   const count=Number(repeat||1)
   if(edit<0&&rows.length+count>12)return status('Choose fewer dates. Each draft holds 12 events.')
   const next=rows.slice()
   if(edit>=0)next[edit]=data
   else for(let i=0;i<count;i++)next.push({...data,starts:new Date(Date.parse(data.starts+'Z')+i*604800000).toISOString().slice(0,16)})
   preview(next)
  }
  host.querySelector('[data-back]')?.addEventListener('click',()=>preview(rows))
 }
 async function preview(next,save=false){
  if(busy)return
  busy=true
  status('')
  const session=key
  try{
   const result=await api({action:save?'saveSeason':'previewSeason',rows:next})
   if(!host.isConnected||session!==key)return
   if(save){
    rows=[]
    host.innerHTML='<p>Saved to the team calendar.</p>'
    render(await api({action:'view'}))
    status(result.saved+' events added to the team calendar.')
    return
   }
   rows=next
   panel.dataset.draft=rows.length?'yes':'no'
   const blocked=result.warnings.some(w=>w.length)
   host.innerHTML='<div class="seasonReview"><small>Private draft · '+rows.length+' / 12</small>'+
    result.rows.map((r,i)=>'<section><small>'+esc(r.kind)+' · '+esc(schoolTime(r.starts))+'</small><b>'+esc(r.title)+'</b><p>'+esc(locationLabel(r))+'</p><p>'+esc(r.travel)+'</p>'+
     (result.warnings[i].length?'<p class="overlap">'+esc(result.warnings[i].join(' · '))+'</p>':'')+
     '<div class="lineButtons"><button type="button" data-edit="'+i+'">Edit</button><button type="button" data-remove="'+i+'">Remove</button></div></section>').join('')+
    (blocked?'<p role="status">Resolve overlapping dates before saving.</p>':'<button type="button" data-save>Save to team calendar</button>')+
    (rows.length<12?'<button type="button" data-add>Add another date</button>':'')+'</div>'
   for(const b of host.querySelectorAll('[data-edit]'))b.onclick=()=>{edit=Number(b.dataset.edit);editor(rows[edit]);panel.scrollIntoView()}
   for(const b of host.querySelectorAll('[data-remove]'))b.onclick=()=>{
    const kept=rows.filter((_,i)=>i!==Number(b.dataset.remove))
    if(kept.length)preview(kept)
    else{rows=[];delete panel.dataset.draft;edit=-1;editor()}
   }
   host.querySelector('[data-add]')?.addEventListener('click',()=>{edit=-1;editor({kind:rows.at(-1).kind});panel.scrollIntoView()})
   host.querySelector('[data-save]')?.addEventListener('click',()=>preview(rows,true))
   panel.scrollIntoView({block:'start'})
  }catch(error){
   if(save&&error.message.includes('conflict')){
    busy=false
    return preview(next)
   }
   status(error.message)
  }finally{busy=false}
 }
 panel.ontoggle=()=>{if(panel.open&&!host.hasChildNodes())editor()}
}
function eventForm(e){
 return form('event',select('Event','kind',choices(...(e?.cancelled?[e.kind]:e?.kind==='Dual'?['Dual','Practice']:['Practice','Dual'])))+
 field('Title','title','text','value="'+esc(e?.title)+'"')+field('School time · Central','starts','datetime-local','value="'+esc(e?.starts)+'"')+
 select('Location','venue',choices(...new Set([e?.venue||'School courts','School courts','School gym','Opponent courts'])))+
 bookingFields(e)+select('Transportation','travel',choices(...new Set([e?.travel||'No group travel',...lastView.travelOptions])))+
 (e?.cancelled?check('restore','Reopen this event and request fresh replies.'):'')+(e?.plan?'<div hidden data-plan="'+e.plan.version+'">'+check('discard','Remove this practice plan and switch to a dual. Training notes will stay saved.').replace(' required',' disabled')+'</div>':''),
 e?'Update and request new replies':'Schedule event',e?'data-id="'+e.id+'" data-rev="'+e.rev+'"':'')
}
function weeklyPlanner(d){
 if(!d.supervised||d.me.role!=='coach')return ''
 const week=practiceWeek(d)
 const sessions=week.map(({event:e,groups,going,unassessed},i)=>{
  const minutes=e.plan?.blocks.reduce((n,b)=>n+b.minutes,0)||0
  const suggestions=groups.map(({skill,drill,players},j)=>{
   const saved=e.plan?.blocks.some(b=>b.drill===drill.id)
   const short=drill.players>going
   const key=i+'-'+j
   const tools=saved?players.map(m=>button('weekAssign','Prepare assignment · '+m.display,key+'-'+m.id)).join(''):
    short?'<p>Needs '+drill.players+' confirmed players.</p>':button('weekDraft','Review in planner',key)
   return '<section class="focusGroup"><small>'+esc(skill)+' · '+players.length+'</small><h3>'+esc(players.map(m=>m.display).join(', '))+'</h3>'+
    drillGuide(drill)+'<p>'+drill.players+' per drill · '+drill.minutes+' min'+(saved?' · In plan':players.length<drill.players&&!short?' · Pair with another group':'')+'</p>'+tools+'</section>'
  }).join('')
  return '<details class="weekSession" '+(i===0?'open':'')+'><summary><small>'+esc(schoolTime(e.starts))+'</small>'+esc(e.title)+'</summary>'+
   '<p>'+going+' going · '+(minutes?minutes+' min planned':'Needs a plan')+'</p>'+
   button('dayPlan',e.plan?'Open plan':'Plan this session',e.id)+suggestions+
   (unassessed.length?'<p>Needs a skill assessment</p>'+unassessed.map(m=>button('dayProfile','Assess · '+m.display,m.id)).join(''):'')+
   (!going?'<p>Focus groups appear as athletes reply Going.</p>'+button('dayReplies','Check replies',e.id):'')+'</details>'
 }).join('')
 return '<article class="practiceWeek"><small>'+esc(d.me.squad)+' · Next 7 days</small><h2>Practice week</h2>'+
  (week.length?'<p>'+week.filter(w=>w.event.plan).length+' of '+week.length+' planned · '+week.reduce((n,w)=>n+(w.event.plan?.blocks.length||0),0)+' drill blocks</p>'+sessions+
  '<details><summary>How groups work</summary><p>Each confirmed athlete appears once per practice. We use the earliest skill level from their latest assessments, favoring the most recent in a tie. These groups guide your planning. Saved drills run on every court with the usual rotations.</p></details>':'<p>No practices coming up this week.</p>')+
  button('schedule','Schedule a practice')+'</article>'
}
function weekTool(action,key){
 const [i,j,...parts]=key.split('-')
 const session=practiceWeek(lastView)[i],group=session?.groups[j]
 if(!group)return
 const {event}=session,{drill}=group
 const root=$('event-'+event.id)
 if(action==='weekAssign'){
  const player=group.players.find(m=>m.id===parts.join('-'))
  const f=root.querySelector('form[data-event]')
  if(!player||!f||!event.plan.blocks.some(b=>b.drill===drill.id))return
  openCoachTool('dayAssign',event.id)
  if(f.elements.body.value.trim())return status('Finish your current coaching note before choosing another athlete.')
  f.elements.student.value=player.id
  f.elements.kind.value='Assignment'
  f.elements.drill.value=drill.id
  f.elements.body.focus()
  return
 }
 const f=root.querySelector('form[data-action=plan]')
 openCoachTool('dayPlan',event.id)
 const rows=[...f.querySelectorAll('fieldset')]
 const existing=rows.find(r=>r.querySelector('select').value===drill.id)
 if(existing)return existing.querySelector('select').focus()
 if(rows.length>=6)return status('Six blocks already planned. Remove a block before adding a drill.')
 const used=rows.reduce((n,r)=>n+Number(r.querySelector('input').value),0)
 const remaining=(event.minutes??90)-used
 if(remaining<5)return status('Free up at least five minutes before adding a drill.')
 f.querySelector('.blocks').insertAdjacentHTML('beforeend',blockFields(lastView.drills,{drill:drill.id,minutes:Math.min(30,remaining,Math.max(5,drill.minutes))}))
 updatePlan(f)
 f.querySelector('fieldset:last-child select').focus()
 status('Drill added to your draft. Review the blocks and save to update practice.')
}
function drillGuide(d){
 return '<details class="guide"><summary>'+esc(d.title)+'</summary><p>'+esc(d.focus)+'</p><p>'+esc(d.setup.join(' '))+'</p><ol>'+d.steps.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol>'+ (d.safety?'<p>'+esc(d.safety)+'</p>':'')+'</details>'
}
function blockFields(drills,b){
 const options=drills.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===b.drill?'selected':'')+'>'+esc(x.title)+' · '+x.players+'P</option>').join('')
 return '<fieldset><legend>Drill</legend><select aria-label="Drill" name="drill">'+options+'</select><div class="minuteRow"><label>Minutes<input type="number" min="5" max="30" required name="minutes" value="'+b.minutes+'"></label><button type="button" data-block="remove">Remove</button></div></fieldset>'
}
let live=null
function practiceLive(id){
 const d=lastView,e=d.events.find(x=>x.id===id&&!x.cancelled&&x.kind==='Practice')
 if(d.me.role!=='coach'||!d.supervised||!e?.plan)return
 const key=[d.me.id,id,e.rev,e.plan.version].join('/')
 const {blocks}=e.plan
 const courts=Array.from({length:e.plan.courts},(_,i)=>(e.firstCourt||1)+i)
 const original=d.roster.filter(m=>e.answers.some(a=>a.actor===m.id&&a.answer==='Going')).map(m=>m.id)
 if(live?.key!==key)live={key,index:0,left:blocks[0].minutes*60000,end:0}
 const state=live
 const players=()=>state.players?.filter(id=>d.roster.some(m=>m.id===id))??original
 const stationsFor=(ids,open)=>liveGroups(ids,open,d.drills.find(x=>x.id===blocks[state.index].drill).players,state.index)
 function editRotation(){
  state.end=0
  const current=new Set(players())
  const box=(name,value,label,on)=>'<label><input type="checkbox" name="'+name+'" value="'+esc(value)+'" '+(on?'checked':'')+'>'+esc(label)+'</label>'
  modal.innerHTML='<div class="studioTop"><small>Practice Live</small><button type="button" data-live="cancel">Cancel</button></div>'+
   '<h2>Adjust rotation</h2><p>Timer paused. Changes only affect this device. Attendance, RSVPs and the saved plan stay the same.</p>'+
   '<fieldset class="rotationOptions"><legend>Open courts</legend>'+courts.map(n=>box('court',n,'Court '+n,(state.courts??courts).includes(n))).join('')+'</fieldset>'+
   '<fieldset class="rotationOptions"><legend>Players on court</legend>'+d.roster.map(m=>box('person',m.id,m.display+(original.includes(m.id)?'':' · '+(e.answers.find(a=>a.actor===m.id)?.answer||'No RSVP')),current.has(m.id))).join('')+'</fieldset>'+
   '<button type="button" data-live="restore">Use RSVPs and all courts</button>'+
   '<div class="rotationApply"><output aria-live="polite"></output><button type="button" data-live="apply">Apply rotation</button></div>'
  const read=name=>[...modal.querySelectorAll('[name='+name+']:checked')].map(el=>el.value)
  const apply=modal.querySelector('[data-live=apply]')
  const preview=()=>{
   const ids=read('person'),open=read('court').map(Number)
   const groups=stationsFor(ids,open)
   apply.disabled=!groups.length
   const min=d.drills.find(x=>x.id===blocks[state.index].drill).players
   const sizes=groups.map(g=>g.players.length)
   modal.querySelector('output').textContent=!open.length?'Select an open court.':!groups.length?'This drill needs at least '+min+' players.':
    ids.length+' playing · '+groups.length+(groups.length===1?' court':' courts')+' in use · '+[...new Set(sizes)].sort((a,b)=>a-b).join('–')+' per court'
  }
  modal.onchange=preview
  modal.querySelector('[data-live=restore]').onclick=()=>{
   for(const input of modal.querySelectorAll('input'))input.checked=input.name==='court'||original.includes(input.value)
   preview()
  }
  apply.onclick=()=>{
   state.players=read('person')
   state.courts=read('court').map(Number)
  }
  preview()
  modal.scrollTop=0
  modal.querySelector('[data-live=cancel]').focus()
 }
 const modal=document.createElement('dialog')
 modal.className='liveStudio'
 document.body.append(modal)
 const tick=()=>{
  if(!modal.querySelector('time'))return
  if(state.end){
   state.left=Math.max(0,state.end-Date.now())
   if(!state.left){state.end=0;draw();return}
  }
  const seconds=Math.ceil(state.left/1000)
  modal.querySelector('time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
 }
 function draw(){
  const block=blocks[state.index],drill=d.drills.find(x=>x.id===block.drill)
  modal.onchange=null
  const stations=stationsFor(players(),state.courts??courts)
  if(!stations.length)state.end=0
  const control=(action,label,disabled=false)=>'<button type="button" data-live="'+action+'" '+(disabled?'disabled':'')+'>'+label+'</button>'
  modal.innerHTML='<div class="studioTop"><small>Practice Live · '+(state.index+1)+' / '+blocks.length+'</small>'+control('close','Close')+'</div><h2>'+esc(drill.title)+'</h2>'+
   '<div class="liveClock"><time></time><p role="status">'+(state.end?'On court':state.left?'Ready when you are':'Time to rotate')+'</p></div>'+
   '<div class="liveControls">'+control('toggle',state.end?'Pause':state.left?'Start':'Restart',!stations.length)+control('reset','Reset')+'</div>'+
   '<div class="liveControls">'+control('back','Previous',!state.index)+control('next',state.index===blocks.length-1?'Finish practice':'Next station')+'</div>'+
   '<div class="rotationBar"><small>'+players().length+(players().length===1?' player':' players')+' · '+stations.length+(stations.length===1?' court':' courts')+' in use</small>'+control('adjust','Adjust rotation')+'</div>'+
   '<p>'+esc(drill.focus)+'</p>'+drillGuide(drill)+
   (stations.map(g=>'<section class="liveCourt"><small>Court '+g.court+'</small>'+g.players.map(pid=>{
    const player=d.roster.find(m=>m.id===pid)
    return '<div><b>'+esc(player?.display)+'</b>'+control('note-'+pid,'Feedback')+control('award-'+pid,'Award')+'</div>'
   }).join('')+'</section>').join('')||'<p>Needs at least '+drill.players+' players. Adjust the rotation or choose another station.</p>')+
   '<p>Close to return to the calendar. The timer runs on this device only.</p>'
  tick()
 }
 modal.onclick=ev=>{
  const action=ev.target.closest('button')?.dataset.live
  if(!action)return
  tick()
  if(action==='close')return modal.close()
  if(action==='adjust')return editRotation()
  if(action==='restore')return
  if(action==='apply'||action==='cancel'){
   draw()
   modal.scrollTop=0
   modal.querySelector('[data-live=adjust]').focus({preventScroll:true})
   return
  }
  if(action.startsWith('note-')||action.startsWith('award-')){
   const student=action.slice(action.indexOf('-')+1)
   modal.close()
   if(action.startsWith('award-')){
    openCoachTool('dayProfile',student)
    const award=document.querySelector('#playerProgress form[data-kind=Award]')
    if(award){award.closest('details').open=true;award.elements.honor.focus()}
    else status('All individual awards have been given to this athlete.')
    return
   }
   openCoachTool('dayAssign',id)
   const f=$('event-'+id).querySelector('form[data-event]')
   if(!f||f.elements.body.value.trim())return status('Finish your current coaching note first.')
   f.elements.student.value=student
   f.elements.kind.value='Feedback'
   f.elements.drill.value=blocks[state.index].drill
   f.elements.body.focus()
   return
  }
  if(action==='toggle'){
   if(!state.left)state.left=blocks[state.index].minutes*60000
   state.end=state.end?0:Date.now()+state.left
  }else{
   if(action==='next'&&state.index===blocks.length-1){
    live=null
    modal.close()
    if(e.started)openCoachTool('dayAttendance',id)
    return status('Rotation complete. Review attendance and player feedback.')
   }
   state.index+=action==='back'?-1:action==='next'?1:0
   state.end=0
   state.left=blocks[state.index].minutes*60000
  }
  draw()
  modal.scrollTop=0
 }
 draw()
 modal.showModal()
 const interval=setInterval(tick,500)
 modal.onclose=()=>{clearInterval(interval);modal.remove()}
}
function matchCenter(d){
 if(!d.supervised||d.me.role!=='coach')return ''
 const duals=d.events.filter(e=>e.dual&&!e.cancelled&&!e.dual.final)
 if(!duals.length)return ''
 return '<article class="command"><small>'+esc(d.me.squad)+' · Match Day</small><h2>Command center</h2>'+duals.map(e=>{
  const {lines,won,lost,total}=e.dual
  const goal=Math.floor(total/2)+1
  const left=total-won-lost
  const summary=!left?'Ready to finalize':won>=goal?'Win secured':lost>=goal?'Opponent has clinched':goal-won>left?'Tie still possible':(goal-won)+' more to win'
  return '<section><h3>'+esc(e.title)+'</h3><p>'+esc(schoolTime(e.starts))+'</p><div class="matchMeter"><b>'+won+' – '+lost+'</b><span>'+summary+'<br>'+left+' undecided</span></div>'+
   [...lines].sort((a,b)=>Number(b.result==='Pending')-Number(a.result==='Pending')).map(l=>'<div class="courtStatus"><div><small>'+l.format+' '+l.number+'</small><b>'+esc(l.players.map(id=>d.roster.find(m=>m.id===id)?.display||'Former player').join(' / '))+'</b></div><strong>'+l.result+'</strong></div>').join('')+
   button('dayScores',left?'Update court results':'Review final score',e.id)+'</section>'
 }).join('')+'</article>'
}
function playerCard(d,id){
 const name=d.roster?.find(m=>m.id===id)?.display||d.me.display
 const rows=d.records.filter(r=>r.student===id&&r.skill)
 const skills=d.development.skills.map(skill=>{
  const history=rows.filter(r=>r.skill===skill)
  if(!history.length)return ''
  const rank=r=>d.development.levels.indexOf(r.level)+1
  const delta=rank(history[0])-rank(history.at(-1))
  return '<div class="skillTrack"><b>'+esc(skill)+'</b><span>'+esc(history[0].level)+(delta?' · '+(delta>0?'+':'')+delta:'')+'</span><progress value="'+rank(history[0])+'" max="'+d.development.levels.length+'"></progress></div>'
 }).join('')
 const canView=typeof TIQ_OFFLINE_SCHOOL!=='undefined'&&TIQ_OFFLINE_SCHOOL&&(d.me.role==='coach'&&d.supervised||d.me.role==='athlete'&&d.me.id===id)
 return '<section class="playerBadge"><small>'+esc(d.me.squad)+' · Player card</small><h3>'+esc(name)+'</h3>'+(skills?skills+'<p>Change in levels since the first assessment</p>':'<p>Your first skill assessment will appear here.</p>')+
  (canView?'<button type="button" data-development="'+esc(id)+'">View development</button>':'')+'</section>'
}
function challengeControls(d){
 const q=d.challengeQueue
 const rank=d.matchDay.ladder.rank
 if(!q||!rank||rank<2)return ''
 return '<div class="challengeRequest"><p>'+(q.pending?'Waiting for a coach to arrange your challenge.':'Ask a coach to arrange a match for position #'+(rank-1)+'.')+'</p>'+
  form(q.pending?'closeChallenge':'requestChallenge','',q.pending?'Withdraw request':'Request challenge','data-rank="'+rank+'" data-version="'+q.version+'"')+'</div>'
}
function awardsNight(d){
 const coach=d.me.role==='coach',letters=d.letters
 const name=id=>d.roster?.find(m=>m.id===id)?.display||d.me.display
 const titles=[...d.trophies.map(t=>({...t,team:true})),...d.records.filter(r=>r.kind==='Award'),...d.championships]
 let rules=''
 if(letters){
  const {policy,rows,locked}=letters
  const version='data-version="'+(policy?.version||0)+'"'
  for(const r of rows)if(r.at)titles.push({...r,honor:'Varsity letter'})
  const fields=(label,k)=>field(label,k,'number','min="0" max="200" step="1" value="'+(policy?.[k]??'')+'"')
  rules='<h3>Varsity letters</h3>'+(coach&&!locked?'<details><summary>Set letter criteria</summary><p>Count practices attended or late and final duals played. A dual counts once even if an athlete plays twice. The first letter locks these criteria for the season.</p>'+
   form('letterPolicy',fields('Minimum practices','practices')+fields('Minimum duals','duals'),'Save criteria',version)+'</details>':'')+
   (policy?'<p>Required · '+policy.practices+' practices and '+policy.duals+' duals</p>'+rows.map(r=>entry(name(r.student),r.practices+' practices · '+r.duals+' duals · '+(r.at?'Letter awarded':r.eligible?'Eligible':'In progress'))+
   (coach&&r.eligible&&!r.at?form('grantLetter',check('confirmed','Confirm the varsity letter for '+esc(name(r.student))+'.'),'Award letter',version+' data-student="'+r.student+'"'):'')).join(''):'<p>Season criteria have not been set.</p>')
 }
 return '<details class="awardsNight"><summary>'+(coach?'Awards night':'My certificates')+'</summary><p>Open one certificate at a time. Only the recipient, honor, school and season appear.</p>'+
 titles.map(t=>'<details class="certificate"><summary>'+esc(t.team?d.me.squad:name(t.student))+' · '+esc(t.honor)+'</summary><div class="diploma"><small>'+esc(d.school)+'</small><h2>'+esc(t.honor)+'</h2><p>Presented to</p><h3>'+esc(t.team?d.me.squad:name(t.student))+'</h3><b>'+esc(d.season)+'</b></div><button type="button" data-print>Print certificate</button></details>').join('')+rules+'</details>'
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-print]')
 if(!b)return
 const copy=b.previousElementSibling.cloneNode(true)
 copy.id='printAward'
 document.body.append(copy)
 try{window.print()}finally{copy.remove()}
})
function practicePanel(d,e){
 if(!d.supervised||e.kind!=='Practice')return ''
 const coach=d.me.role==='coach',plan=e.plan
 const attrs='data-id="'+e.id+'" data-rev="'+e.rev+'" data-version="'+(plan?.version||0)+'"'
 let html=''
 if(plan){
  let offset=0
  const clock=mins=>new Date(Date.parse(e.starts+'Z')+mins*60000).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'})
  const timeline=plan.blocks.map((b,i)=>{
   const drill=d.drills.find(x=>x.id===b.drill)
   const start=clock(offset)
   offset+=b.minutes
   const groups=plan.groups[i]
   const courts=groups.map(g=>'<p><strong>Court '+g.court+'</strong>'+ (coach?' · '+esc(g.players.map(id=>d.roster.find(s=>s.id===id)?.display).join(', ')):'')+'</p>').join('')
   const empty=coach||e.answers.some(r=>r.answer==='Going')?'This drill needs '+drill.players+' confirmed '+(drill.players===1?'player.':'players.'):'Reply Going to join the rotation.'
   return '<section class="station"><small>'+start+' · '+b.minutes+' min</small>'+drillGuide(drill)+(courts||'<p>'+empty+'</p>')+'</section>'
  }).join('')
  html=(coach?button('openLive','Practice Live',e.id):'')+'<div class="run"><small>Practice plan · '+offset+' min</small><h3>'+clock(0)+' – '+clock(offset)+'</h3><p>Rotations follow current replies. Refresh before play.</p>'+timeline+'</div>'
  if(coach&&d.roster.length){
   const options=Object.fromEntries(plan.blocks.map(b=>[b.drill,d.drills.find(x=>x.id===b.drill).title]))
   html+='<details><summary>Assign a drill or give feedback</summary><p>Only the selected athlete and both coaches can read this note.</p>'+form('record',
    select('Athlete','student',Object.fromEntries(d.roster.map(m=>[m.id,m.display])))+
    select('Drill','drill',options)+select('Entry','kind',choices('Assignment','Feedback'))+note('Coaching note'),'Share with athlete',attrs+' data-event="'+e.id+'"')+'</details>'
  }
 }
 if(coach){
  const blocks=plan?.blocks??['split-step-rhythm','serve-target-call','return-depth-lane'].map(id=>({drill:id,minutes:d.drills.find(x=>x.id===id).minutes}))
  html+='<details class="planner"><summary>'+(plan?'Edit practice plan':'Build practice plan')+'</summary><p>Use the same drill on each court. Groups shift courts between blocks. Rotate extra players through each drill.</p>'+form('plan',
   field('Courts available','courts','number','min="1" max="12" value="'+(plan?.courts??1)+'"')+
   '<div class="blocks">'+blocks.map(b=>blockFields(d.drills,b)).join('')+'</div><button type="button" data-block="add">Add drill</button><output aria-live="polite"></output>',
   'Save practice plan',attrs)+'</details>'
 }
 return html
}
function updatePlan(f){
 const rows=[...f.querySelectorAll('fieldset')]
 rows.forEach((row,i)=>{
  row.querySelector('legend').textContent='Block '+(i+1)
  row.querySelector('button').disabled=rows.length===1
 })
 f.querySelector('[data-block=add]').disabled=rows.length>=6
 f.querySelector('output').textContent=rows.length+' blocks · '+rows.reduce((sum,row)=>sum+Number(row.querySelector('input').value),0)+' minutes'
}
document.addEventListener('input',e=>{
 const f=e.target.closest('form[data-action=plan]')
 if(f)updatePlan(f)
})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-block]')
 if(!b)return
 const f=b.closest('form')
 if(b.dataset.block==='remove')b.closest('fieldset').remove()
 else f.querySelector('.blocks').insertAdjacentHTML('beforeend',blockFields(lastView.drills,{drill:lastView.drills[0].id,minutes:lastView.drills[0].minutes}))
 updatePlan(f)
})
function developmentStats(d,id){
 const records=d.records.filter(r=>r.student===id)
 const drills=records.filter(r=>r.kind==='Assignment'&&r.drill)
 const done=drills.filter(r=>r.completed!=null).length
 const practices=d.events.filter(e=>e.kind==='Practice'&&!e.cancelled)
 const marked=practices.map(e=>e.attendance?.find(r=>r.student===id)?.status||e.attended).filter(Boolean)
 const attended=marked.filter(value=>value==='Present'||value==='Late').length
 const {skills,levels}=d.development
 const improved=skills.filter(skill=>{
  const history=records.filter(r=>r.skill===skill)
  return history.length>1&&levels.indexOf(history[0].level)>levels.indexOf(history.at(-1).level)
 })
 const assessed=records.some(r=>r.kind==='Assessment')
 const results=d.matchDay.personal[id]
 const record=format=>results?.[format]&&(results[format].Won+results[format].Lost)?results[format].Won+'–'+results[format].Lost:'—'
 const awards=records.filter(r=>r.kind==='Award').map(r=>r.honor)
 const opportunities=[
  ['Practice standout',done>=3&&attended>=3,done+' drills reported complete · '+attended+' practices attended'],
  ['Doubles partner',results?.Doubles.Won>=3,results?.Doubles.Won+' doubles wins']
 ]
 const opportunity=opportunities.find(([name,eligible])=>eligible&&!awards.includes(name))
 return {drills,done,attended,marked:marked.length,improved,assessed,record,opportunity}
}
function squadProgress(d){
 if(!d.roster.length)return ''
 const rows=d.roster.map(m=>{
  const s=developmentStats(d,m.id)
  const pending=s.drills.length-s.done
  const report=d.reports?.find(r=>r.student===m.id)
  const note=report?.draft?(report.draft.author===d.me.id?'Report awaiting review':'Review season report'):s.opportunity?'Award to review':report?.published?'Report published':!s.assessed?'First assessment due':s.improved.length?s.improved.length+' skill'+(s.improved.length===1?'':'s')+' improved':'Assessed'
  const weekly=report?.training?' · Offseason '+trainingWeek(report).length+'/'+report.published.weekly+' this week'+(report.checkIn?' · '+report.checkIn.readiness+' · '+report.checkIn.skill:' · No preseason check-in'):''
  return '<button type="button" data-act="dayProfile" data-id="'+esc(m.id)+'"><b>'+esc(m.display)+'</b><span>'+esc(note)+(pending?' · '+pending+(pending===1?' drill':' drills')+' open':'')+weekly+'</span></button>'
 })
 return '<details class="rosterProgress"><summary>Squad progress · '+rows.length+'</summary>'+rows.join('')+'</details>'
}
function seasonSnapshot(d,id){
 const s=developmentStats(d,id)
 const tiles=[['Practices',s.marked?s.attended+'/'+s.marked:'—'],['Drills',s.drills.length?s.done+'/'+s.drills.length:'—'],['Singles',s.record('Singles')],['Doubles',s.record('Doubles')]]
 const coach=d.me.role==='coach'
 const growth=s.improved.length?'<p class="growth">Improved since first review · '+esc(s.improved.join(', '))+'</p>':''
 const award=coach&&s.opportunity?'<div class="awardIdea"><small>Consider an award</small><p>'+esc(s.opportunity[2])+'</p>'+button('considerHonor','Review '+s.opportunity[0],s.opportunity[0])+'</div>':''
 const pending=s.drills.find(r=>r.completed==null)
 return '<section class="progressSummary"><small>'+esc(d.season)+' · Season snapshot</small><div class="progressTiles">'+tiles.map(([label,value])=>'<div><b>'+esc(value)+'</b>'+label+'</div>').join('')+'</div>'+
  growth+'<details><summary>How to read your stats</summary><p>Practices count present or late out of recorded sessions, including excused absences. Drills count athlete-reported completions of linked assignments. Singles and doubles show wins and losses in final duals. A dash means no records yet.</p></details>'+
  (pending?button('openDrill','Open drill · '+d.drills.find(drill=>drill.id===pending.drill).title,pending.id):'')+'</section>'+award
}
function linkedDrill(d,r){
 if(!r.drill)return ''
 const done=r.completed!=null
 const action=d.me.role==='athlete'?button(done?'reopenDrill':'completeDrill',done?'Undo completion':'Mark drill complete',r.id):''
 const progress=r.kind==='Assignment'?'<p role="status">'+(done?'Athlete reported complete · '+esc(time(r.completed)):'Awaiting athlete check-in')+'</p>'+action:''
 return '<div class="linked" id="drill-'+esc(r.id)+'" tabindex="-1"><small>'+esc(r.practice)+'</small>'+drillGuide(d.drills.find(x=>x.id===r.drill))+progress+'</div>'
}
function trainingWeek(row){
 return row.training.days.filter(x=>x.drill===row.published.drill&&x.day>=row.training.week).map(x=>x.day)
}
function offseasonTracker(row,coach){
 const {today,week,days}=row.training
 const done=trainingWeek(row),plan=row.published,logged=done.includes(today)
 const strip=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((name,i)=>{
  const date=new Date(week+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+i)
  const day=date.toISOString().slice(0,10),hit=done.includes(day)
  return '<span class="'+(day===today?'current ':'')+(hit?'hit':'')+'">'+name+'<b aria-label="'+(hit?'Completed':'Day '+date.getUTCDate())+'">'+(hit?'✓':date.getUTCDate())+'</b></span>'
 }).join('')
 const remaining=Number(plan.weekly)-done.length
 const label=remaining<=0?'Weekly goal met':remaining+(remaining===1?' session left':' sessions left')
 const action=coach?'':form(logged?'undoOffseason':'logOffseason','',logged?'Undo today’s session':'Log today’s session',
  'data-version="'+plan.version+'" data-drill="'+esc(plan.drill)+'" data-day="'+today+'"')
 return '<section class="trainingWeek" tabindex="-1"><small>Offseason · This week</small><div><strong>'+done.length+' / '+plan.weekly+'</strong><b>'+label+'</b></div>'+
  '<div class="trainingDays">'+strip+'</div>'+action+'<p>'+days.length+' session'+(days.length===1?'':'s')+' across all drills · Central time</p>'+
  '<p>'+(coach?'Reported by the player.':'One entry per drill each day. Both coaches can see your progress.')+'</p></section>'
}
function preseasonPanel(d,row,coach){
 const {count,best,earned}=row.training.milestones
 const answer=row.checkIn
 const milestones=[1,5,10].map(n=>'<span class="'+(count>=n?'earned':'')+'">'+(count>=n?'✓ ':'')+n+(n===1?' day':' days')+'</span>').join('')
 const award=earned?trophy(d,'Four-week rally',earned+'T12:00:00','Logged practice in four consecutive weeks.'):
  '<p>Four-week rally · Log a session each week for four straight weeks to earn the trophy.</p>'
 const options=(name,label,list)=>select(label,name,answer?choices(answer[name],...list):{'':'Choose one',...choices(...list)})
 const edit=coach?'':'<details><summary>'+(answer?'Update check-in':'Check in for preseason')+'</summary>'+
  form('preseasonCheck','<p>Only you and your two assigned coaches can see these answers.</p>'+
   options('readiness','What play feels comfortable?',d.development.readiness)+
   options('skill','First practice focus',d.development.skills)+options('format','Preferred format',d.development.formats),
   'Share with coaches','data-version="'+row.published.version+'" data-rev="'+(answer?.rev||0)+'"')+'</details>'
 return '<section class="preseason" tabindex="-1"><small>Personal milestones</small><div class="dayBadges">'+milestones+'</div>'+
  '<p>'+count+' training '+(count===1?'day':'days')+' · Best streak of '+best+(best===1?' week':' weeks')+'</p>'+award+
  '<h3>Preseason check-in</h3>'+(answer?entry(answer.readiness,answer.skill+' · '+answer.format+' · '+time(answer.at)):coach?'<p>No check-in yet.</p>':'')+edit+'</section>'
}
function seasonReport(d,student,awards){
 if(!d.reports)return ''
 const row=d.reports.find(r=>r.student===student),draft=row?.draft,published=row?.published
 const coach=d.me.role==='coach'
 if(!coach&&!published)return ''
 const attrs='data-student="'+esc(student)+'" data-version="'+(row?.version||0)+'"'
 const plan=r=>{
  const drill=d.drills.find(x=>x.id===r.drill)
  return entry('Coach feedback',r.feedback)+entry('Offseason goal',r.goal)+
   (drill?'<small>'+r.weekly+'× a week · '+drill.minutes+' min · '+drill.players+' player'+(drill.players===1?'':'s')+'</small>'+drillGuide(drill):'')
 }
 const current=draft||published
 const editor=coach?'<details class="reportEditor"><summary>'+(draft?'Edit draft':published?'Draft an update':'Write report')+'</summary>'+
  form('draftReport','<p>Both assigned coaches can read drafts. The other coach approves before the player sees an update.</p>'+
   '<label>Coach feedback<textarea name="feedback" maxlength="360" required>'+esc(current?.feedback)+'</textarea></label>'+
   '<label>Offseason goal<textarea name="goal" maxlength="180" required>'+esc(current?.goal)+'</textarea></label>'+
   select('Offseason drill','drill',Object.fromEntries([['','Choose a drill'],...d.drills.map(x=>[x.id,x.title+' · '+x.minutes+' min'])].sort(([a],[b])=>Number(b===current?.drill)-Number(a===current?.drill))))+
   '<label>Sessions per week<select name="weekly">'+['1','2','3'].map(n=>'<option '+(n===(current?.weekly||'2')?'selected':'')+'>'+n+'</option>').join('')+'</select></label>','Save report draft',attrs)+'</details>':''
 const review=draft?'<div class="reportDraft"><small>Coach draft · '+esc(draft.display)+'</small>'+plan(draft)+
  (draft.author===d.me.id?'<p>Waiting for the other coach to review.</p>':form('publishReport',check('confirmed','I reviewed this draft for '+esc(d.roster.find(m=>m.id===student)?.display)+'. Share it with this athlete.'),'Publish report',attrs))+'</div>':''
 const live=published?'<div class="reportLive"><small>Published · '+esc(time(published.at))+'</small>'+plan(published)+
  '<p>Written by '+esc(published.display)+' · Reviewed by '+esc(published.reviewer)+'</p>'+offseasonTracker(row,coach)+preseasonPanel(d,row,coach)+'</div>':''
 return '<section class="seasonReport" tabindex="-1"><small>'+esc(d.season)+'</small><h3>Season report</h3>'+
  (awards.length?entry('Season honors',awards.map(a=>a.honor).join(' · ')):'')+review+editor+live+'</section>'
}
function progressCard(d,student){
 const {levels,skills,individual}=d.development
 const coach=d.me.role==='coach'
 const records=d.records.filter(r=>r.student===student)
 const reviews=records.filter(r=>r.skill)
 const awards=records.filter(r=>r.kind==='Award').concat(d.championships.filter(r=>r.student===student)).sort((a,b)=>b.at-a.at)
 const remaining=individual.filter(name=>!awards.some(r=>r.honor===name))
 const rows=skills.map(skill=>{
  const history=reviews.filter(r=>r.skill===skill)
  if(!history.length)return ''
  const current=history[0],first=history.at(-1)
  const bars=levels.map((level,i)=>'<i class="'+(i<=levels.indexOf(current.level)?'filled':'')+'"></i>').join('')
  return '<details class="skill"><summary>'+esc(skill)+'<span>'+esc(history.length>1&&first.level!==current.level?first.level+' → '+current.level:current.level)+'</span><div aria-hidden="true">'+bars+'</div></summary>'+
   '<p>'+esc(history.length===1?'First assessment':'Started at '+first.level+' · '+history.length+' assessments')+'</p>'+
   history.map(r=>entry(r.level+' · '+r.display,time(r.at)+' · '+r.body)).join('')+'</details>'
 }).join('')
 const last=reviews[0]
 const goal=last?'<div class="focusNote"><small>Next practice · '+esc(last.skill)+'</small><p>'+esc(last.body)+'</p><p>'+esc(last.display)+' · '+esc(time(last.at))+'</p></div>':'<p>Start with a skill to track progress through the season.</p>'
 const who='data-student="'+esc(student)+'"'
 const assess=coach?'<details><summary>Assess a skill</summary>'+form('record',
   select('Skill','skill',choices(...skills))+select('Current level','level',choices(...levels))+
   '<p>Use match ready for consistent play in points and under pressure for repeatable execution on big points.</p>'+note('Next practice goal'),
   'Save assessment',who+' data-kind="Assessment"')+'</details>':''
 const give=coach&&remaining.length?'<details><summary>Recognize this athlete</summary>'+form('record',select('Individual award','honor',choices(...remaining))+note('What stood out'),'Give individual award',who+' data-kind="Award"')+'</details>':''
 return playerCard(d,student)+'<p class="privacy">Visible to the athlete and both assigned coaches.</p>'+seasonSnapshot(d,student)+seasonReport(d,student,awards)+assess+give+goal+rows+
  (awards.length?'<h3>Individual honors</h3>'+awards.map(r=>r.draw?'<div tabindex="-1" id="champion-'+r.draw+'">'+trophy(d,r.honor,r.at,r.body)+'</div>':trophy(d,r.honor||'Coach award',r.at,r.body)).join(''):'')
}
function trophy(d,honor,at,reason){
 const cup='<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="#ffe4a1" stroke-width="3" stroke-linejoin="round"><path d="M18 15H6Q6 34 24 35M46 15H58Q58 34 40 35M32 40V51M21 55H43"/><path fill="#d99939" d="M16 9H48Q47 41 32 42Q17 41 16 9Z"/><path fill="#fff1bd" stroke="none" d="M32 15L35 21L42 22L37 27L38 34L32 31L26 34L27 27L22 22L29 21Z"/></svg>'
 return '<div class="honor '+esc(d.profile.palette)+'">'+cup+'<div><small>'+esc(d.profile.mascot||d.school)+' · '+esc(d.me.squad)+'</small><b>'+esc(honor)+'</b><p>'+esc(d.season)+' · '+esc(new Date(at).toLocaleDateString('en-US'))+'</p></div>'+(d.profile.logo?'<canvas width="128" height="128" aria-hidden="true"></canvas>':'')+(reason?'<p>'+esc(reason)+'</p>':'')+'</div>'
}
function developmentPanel(d){
 if(!d.development)return ''
 const coach=d.me.role==='coach'
 const remaining=d.development.team.filter(name=>!d.trophies.some(t=>t.honor===name))
 const give=coach&&remaining.length?'<details><summary>Award the squad</summary>'+form('teamHonor',
  select('Team achievement','honor',choices(...remaining))+check('confirmed','Show this trophy to the entire squad. Each title can be awarded once per season.'),'Give team trophy')+'</details>':''
 const trophies=card(d.me.squad+' · '+d.season,'Team trophy case',awardsNight(d)+d.trophies.map(t=>trophy(d,t.honor,t.at)).join('')+give+(!coach&&!d.trophies.length?'<p>Team honors will appear here.</p>':''))
 const picker=coach&&d.roster.length?select('Player profile','profilePlayer',Object.fromEntries([['','Choose an athlete'],...d.roster.map(m=>[m.id,m.display])])):''
 const body=coach?(squadProgress(d)+picker||'<p>Enroll an athlete to start tracking progress.</p>'):progressCard(d,d.me.id)
 return card('Season progress',coach?'Athlete development':'My development',body+'<div id="playerProgress"></div>')+trophies
}
function drawEmblems(profile){
 if(!profile.logo)return
 const pixels=Uint8ClampedArray.from(atob(profile.logo),c=>c.charCodeAt(0))
 const image=new ImageData(pixels,128,128)
 for(const canvas of document.querySelectorAll('.honor canvas'))canvas.getContext('2d').putImageData(image,0,0)
}
function showPlayer(id){
 if(!lastView.roster?.some(m=>m.id===id))id=''
 const dropdown=document.querySelector('[name=profilePlayer]')
 if(!dropdown)return
 dropdown.value=id
 $('playerProgress').innerHTML=id?progressCard(lastView,id):''
 drawEmblems(lastView.profile)
}
function lineOptions(options,selected){
 return Object.entries(options).map(([v,label])=>'<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(label)+'</option>').join('')
}
function courtRow(d,e,line){
 const frozen=e.dual?.final
 const slots=line.format==='Singles'?1:2
 const people=Array.from({length:slots},(_,index)=>{
  const chosen=line.players[index]
  const options={'':'Choose player'}
  for(const m of d.roster){
   const answer=e.answers.find(r=>r.actor===m.id)?.answer
   if(answer!=='Unavailable'||chosen===m.id)options[m.id]=m.display+' · '+(answer||'Awaiting')
  }
  if(chosen&&!options[chosen])options[chosen]='Former player'
  return '<label>'+(index?'Partner':'Player')+'<select data-slot required '+(frozen?'disabled':'')+'>'+lineOptions(options,chosen)+'</select></label>'
 }).join('')
 return '<fieldset data-format="'+line.format+'"><legend>'+line.format+'</legend>'+people+
  '<label>Our result<select data-result>'+lineOptions(choices(...(frozen?['Won','Lost']:['Pending','Won','Lost'])),line.result)+'</select></label>'+
  (frozen?'':'<button type="button" data-line="remove">Remove line</button>')+'</fieldset>'
}
function readLines(form){
 return [...form.querySelectorAll('fieldset')].map(row=>({format:row.dataset.format,players:[...row.querySelectorAll('[data-slot]')].map(s=>s.value),result:row.querySelector('[data-result]').value}))
}
function updateSuggestions(f){
 const box=f.querySelector('.suggestions')
 if(!box)return
 const event=lastView.events.find(e=>e.id===f.dataset.id)
 const rows=readLines(f)
 const open=rows.filter(row=>row.players.includes(''))
 const list=suggestLines(lastView,event,rows)
 const names=new Map(lastView.roster.map(m=>[m.id,m.display]))
 const replies=new Map(event.answers.map(a=>[a.actor,a.answer]))
 const conflicts=new Set(rows.flatMap(row=>row.players).filter(id=>id&&(!names.has(id)||replies.get(id)==='Unavailable')))
 const warning=conflicts.size?'<p class="lineWarning">Check availability · '+esc([...conflicts].map(id=>names.get(id)||'Former player').join(', '))+'</p>':''
 const details=list.map(({index,players,reason})=>'<div class="proposed"><small>'+esc(f.querySelectorAll('legend')[index].textContent)+'</small><b>'+esc(players.map(id=>names.get(id)).join(' / '))+'</b><span>'+esc(reason)+'</span></div>').join('')
 const count=event.answers.filter(a=>a.answer==='Going').length
 const remaining=open.length-list.length
 const note=remaining?'<p>'+remaining+' open '+(remaining===1?'line needs':'lines need')+' a manual pick or more confirmed players.</p>':''
 box.innerHTML='<small>Lineup picks · '+count+' confirmed</small>'+warning+
  (list.length?'<p>Confirmed players only. Your picks stay in place.</p>'+details+note+'<button type="button" data-picks="apply">Fill suggested lines</button>':
   note||'<p>All slots filled. Review your lineup before saving.</p>')
 box.querySelector('[data-picks]')?.addEventListener('click',()=>{
  const changed=[]
  for(const {index,players} of list){
   f.querySelectorAll('fieldset')[index].querySelectorAll('[data-slot]').forEach((el,i)=>{
    if(!el.value){el.value=players[i];changed.push(el)}
   })
  }
  f.dataset.edited='true'
  box.innerHTML='<small>Private draft</small><p>Review the picks below. Only Save dual shares your lineup.</p>'+warning+note+'<button type="button">Undo suggestions</button>'
  const undo=box.querySelector('button')
  undo.onclick=()=>{
   for(const el of changed)el.value=''
   updateSuggestions(f)
   box.querySelector('button')?.focus()
  }
  undo.focus({preventScroll:true})
  box.scrollIntoView({block:'nearest'})
 })
}
function renumber(f){
 const n={Singles:0,Doubles:0}
 for(const row of f.querySelectorAll('fieldset')){
  const format=row.dataset.format
  row.querySelector('legend').textContent=format+' '+(++n[format])
 }
 const size=n.Singles+n.Doubles
 if(f.closest('details').open)updateSuggestions(f)
 for(const b of f.querySelectorAll('[data-line]'))b.disabled=b.dataset.line==='remove'?size===1:size>=18
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-line]')
 if(!b)return
 const f=b.form
 f.dataset.edited='true'
 if(b.dataset.line==='remove')b.closest('fieldset').remove()
 else{
  const dual=lastView.events.find(x=>x.id===f.dataset.id)
  f.querySelector('.courts').insertAdjacentHTML('beforeend',courtRow(lastView,dual,{format:b.dataset.line,players:[],result:'Pending'}))
 }
 renumber(f)
})
function athleteMatch(d){
 if(!d.matchDay)return ''
 const assigned=d.events.filter(e=>!e.cancelled&&e.dual?.lines.length)
 const e=assigned.find(e=>!e.closed&&!e.pastDay)||assigned.filter(e=>e.closed).at(-1)
 if(!e)return ''
 const {won,lost,lines}=e.dual
 const when=new Date(e.starts+'Z').toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'})
 const state=e.closed?'Final':won+lost?'In progress':'Your assignment'
 return '<article class="athleteMatch"><small>'+state+' · '+esc(d.me.squad)+'</small><h2>'+esc(e.title)+'</h2><p>'+esc(when)+' CT · '+esc(locationLabel(e))+'</p>'+
  '<div class="matchTotal">Team score <b>'+won+' – '+lost+'</b></div>'+
  lines.map(l=>'<div class="myCourt">'+esc(l.format)+' '+l.number+'<strong>'+esc(l.result)+'</strong></div>').join('')+
  button('jumpEvent',e.closed?'See final result':'Open my dual',e.id)+'</article>'
}
function scorePad(d,e){
 const m=e.dual
 if(!m||m.final)return ''
 const rows=m.lines.map((l,i)=>{
  const names=l.players.map(id=>d.roster.find(r=>r.id===id)?.display||'Former player').join(' / ')
  return '<fieldset><legend>'+esc(l.format)+' '+l.number+'</legend><p>'+esc(names)+'</p><div class="scoreChoices">'+
   ['Pending','Won','Lost'].map(value=>'<label><input type="radio" name="line'+i+'" value="'+value+'" '+(l.result===value?'checked':'')+'><span>'+value+'</span></label>').join('')+'</div></fieldset>'
 }).join('')
 return '<details class="courtScores"><summary>Score courts</summary>'+
  form('scorePad',rows+'<output aria-live="polite"></output><label class="check"><input type="checkbox" name="finish">Finalize and count toward season records</label>',
  'Post results','data-id="'+e.id+'" data-version="'+m.version+'" data-rev="'+e.rev+'"')+'</details>'
}
function tallyPad(f){
 const scores=[...f.querySelectorAll('input[type=radio]:checked')].map(r=>r.value)
 const count=value=>scores.filter(s=>s===value).length
 f.querySelector('output').textContent='Preview · '+count('Won')+'–'+count('Lost')+' · '+count('Pending')+' pending'
 f.elements.finish.disabled=scores.includes('Pending')
 if(f.elements.finish.disabled)f.elements.finish.checked=false
 f.querySelector('[type=submit]').textContent=f.elements.finish.checked?'Finalize dual':'Post results'
}
function dualPanel(d,e){
 if(!d.matchDay||e.kind!=='Dual')return ''
 const coach=d.me.role==='coach',m=e.dual
 const summary=m?'<div class="dualScore"><small>'+(m.final?'Final':(m.won+m.lost)+' of '+m.total+' decided')+'</small><h3>'+esc(d.profile.mascot||d.me.squad)+' <b>'+m.won+' – '+m.lost+'</b></h3><p>One team point per line</p></div>':''
 if(!coach)return summary+(m?.lines.map(l=>entry('Your line · '+l.format+' '+l.number,l.result==='Pending'?'Awaiting result':l.result)).join('')||'')
 const lineup=(m?.lines||[]).map(l=>{
  const players=l.players.map(id=>{
   const player=d.roster.find(r=>r.id===id)
   const response=e.answers.find(r=>r.actor===id)?.answer
   if(!player)return '<strong>Former player</strong>'
   const flag=l.result!=='Pending'||response==='Going'?'':'<span class="'+(response==='Unavailable'?'conflict':'waiting')+'">'+esc(response||'Awaiting RSVP')+'</span>'
   return '<div>'+esc(player.display)+flag+'</div>'
  })
  return '<div class="matchLine"><b>'+esc(l.format)+' '+l.number+'</b><strong>'+esc(l.result)+'</strong>'+players.join('')+'</div>'
 }).join('')
 if(!d.roster.length&&!m)return '<p>Enroll athletes before setting a lineup.</p>'
 const rows=m?.lines||[{format:'Singles',players:[],result:'Pending'}]
 const controls=m?.final?check('correct','Confirm corrected results. This updates season records.'):'<div class="lineButtons"><button type="button" data-line="Singles">+ Singles</button><button type="button" data-line="Doubles">+ Doubles</button></div><p>Saving shares assignments and current results with the squad. Each player sees only their lines and the team score.</p>'+ '<label class="check"><input type="checkbox" name="final">Finalize and update standings</label>'
 return summary+scorePad(d,e)+lineup+'<details class="lineup"><summary>'+(m?.final?'Correct scores':m?'Lineup & results':'Build lineup')+'</summary><p>One point per line. Each athlete can play once in each format.</p>'+
 form('dual',(m?.final?'':'<div class="suggestions" aria-live="polite"></div>')+'<div class="courts">'+rows.map(l=>courtRow(d,e,l)).join('')+'</div>'+controls,m?.final?'Save corrections':'Save dual','data-id="'+e.id+'" data-rev="'+e.rev+'" data-version="'+(m?.version||0)+'"')+'</details>'
}
function seasonHighlights(d){
 const coach=d.me.role==='coach'
 const finals=d.events.filter(e=>e.dual?.final&&!e.cancelled).sort((a,b)=>b.starts.localeCompare(a.starts))
 const outcome=e=>e.dual.won===e.dual.lost?'T':e.dual.won>e.dual.lost?'W':'L'
 const results=finals.slice(0,5).map(e=>'<button type="button" data-act="jumpEvent" data-id="'+esc(e.id)+'"><span>'+outcome(e)+'</span><span>'+esc(e.title)+'<small>'+esc(schoolTime(e.starts))+'</small></span><strong>'+e.dual.won+'–'+e.dual.lost+'</strong></button>').join('')
 const streak=finals.findIndex(e=>outcome(e)!=='W')
 const wins=streak<0?finals.length:streak
 const {stats}=d.matchDay
 const total=stats.for+stats.against
 const score='<div class="seasonScore"><small>'+esc(d.season)+' · Team duals</small><b>'+stats.won+'W · '+stats.lost+'L · '+stats.tied+'T</b>'+
  (total?'<progress aria-label="Lines won" max="'+total+'" value="'+stats.for+'"></progress><p>'+stats.for+' of '+total+' lines won'+(wins>1?' · '+wins+' straight wins':'')+'</p>':'<p>Final duals count toward your record.</p>')+'</div>'
 const players=(coach?d.roster:[d.me]).map(m=>({m,...developmentStats(d,m.id)}))
 const improved=players.filter(p=>p.improved.length)
 const drills=players.reduce((sum,p)=>sum+p.done,0)
 const titles=new Set(d.championships.map(r=>r.draw)).size
 const summary='<div class="courtStats seasonTotals">'+[[coach?'Players improved':'Skills improved',coach?improved.length:players[0].improved.length],['Drills done',drills],['Draw titles',titles]].map(([label,n])=>'<div><strong>'+n+'</strong>'+label+'</div>').join('')+'</div>'
 const review=coach?players.filter(p=>p.opportunity||p.improved.length).sort((a,b)=>Number(!!b.opportunity)-Number(!!a.opportunity)).map(p=>
  '<button type="button" data-act="dayProfile" data-id="'+esc(p.m.id)+'"><b>'+esc(p.m.display)+'</b><span>'+esc([p.improved.length?'Improved · '+p.improved.join(', '):'',p.opportunity?'Review · '+p.opportunity[0]:''].filter(Boolean).join(' · '))+'</span></button>').join(''):
  (improved.length?entry('Skills improved',improved[0].improved.join(', ')):'')+button('seasonDevelopment','View my development')
 const honors=d.trophies.length||coach?button('seasonHonors',coach&&d.development.team.some(name=>!d.trophies.some(t=>t.honor===name))?'Review team awards':'View team trophies'):''
 return score+(results?'<details class="seasonResults"><summary>Recent duals · '+Math.min(finals.length,5)+'</summary>'+results+'</details>':'')+
  '<h3>'+(coach?'Squad highlights':'My highlights')+'</h3>'+summary+
  (coach?'<details class="seasonRecap"><summary>Season review · '+players.filter(p=>p.opportunity||p.improved.length).length+'</summary><p>Compare the first and latest assessments for each skill. Open a profile to review progress and give an award.</p>'+review+'</details>':review)+honors
}
function seasonPanel(d){
 if(!d.matchDay)return ''
 const {personal,ladder}=d.matchDay
 const coach=d.me.role==='coach'
 const name=id=>d.roster.find(m=>m.id===id)?.display||'Former player'
 const record=id=>['Singles','Doubles'].map(k=>k+' '+(personal[id]?.[k].Won??0)+'–'+(personal[id]?.[k].Lost??0)).join(' · ')
 const score=seasonHighlights(d)
 if(!coach)return card(d.me.squad+' · Final duals','Season record',score+entry('Your results',record(d.me.id))+challengeControls(d)+(ladder.rank?entry('Challenge ladder','Your position · #'+ladder.rank):''))
 const remaining=d.roster.filter(m=>!ladder.positions.includes(m.id))
 const version='data-version="'+ladder.version+'"'
 const add=remaining.length?form('seed',select('Unranked athlete','student',Object.fromEntries(remaining.map(m=>[m.id,m.display]))),'Add to ladder',version):''
 const ladderRows=ladder.positions.map((id,i)=>{
  const defender=ladder.positions[i-1]
  const rank=entry('#'+(i+1)+' · '+name(id),record(id))
  const pending=d.challengeQueue?.find(r=>r.student===id)
  const request=pending?'<div class="challengeRequest"><strong>Requested · '+esc(time(pending.at))+'</strong>'+form('closeChallenge','','Close request',version+' data-student="'+id+'"')+'</div>':''
  return rank+request+(i?'<details><summary>Record challenge vs #'+i+'</summary>'+form('challenge',select('Winner','winner',{'':'Choose winner',[id]:name(id),[defender]:name(defender)}),'Save challenge',version+' data-student="'+id+'" data-defender="'+defender+'"')+'</details>':'')
 }).join('')
 const history=ladder.history.map(h=>entry(name(h.challenger)+' vs '+name(h.defender),name(h.winner)+' won · '+time(h.at))).join('')
 return card(d.me.squad+' · Final duals','Season record',score+
  '<details><summary>Player records</summary>'+d.roster.map(m=>entry(m.display,record(m.id))).join('')+'</details>'+
  (d.challengeQueue?.length?'<p class="challengeRequest">Challenge requests · '+d.challengeQueue.length+'</p>':'')+'<details class="ladder"><summary>Challenge ladder</summary><p>Add players in seed order. A win over the next player up swaps positions. Challenges stay separate from dual results.</p>'+ladderRows+add+(history?'<h3>Recent challenges</h3>'+history:'')+'</details>')
}
function schoolTime(value){
 return new Date(value+'Z').toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'UTC'})+' CT'
}
function coachCommunications(d,pending){
 const upcoming=d.events.filter(e=>!e.cancelled&&!e.closed&&!e.started)
 const queue=upcoming.filter(e=>e.reminder)
 const stats=['athlete','guardian'].map(role=>pending.reduce((sum,n)=>sum+n.tracking.find(g=>g.role===role).waiting.length,0))
 const tools=upcoming.map(e=>button('dayComms',e.title+' · '+schoolTime(e.starts),e.id)).join('')
 return '<div class="comms"><small>Outstanding replies</small><div class="dayStats"><div><b>'+stats[0]+'</b>Athlete</div><div><b>'+stats[1]+'</b>Guardian</div><div><b>'+queue.length+'</b>Queued</div></div>'+
  queue.map(e=>'<div class="queued"><small>RSVP reminder</small><b>'+esc(e.title)+'</b><span>'+esc(schoolTime(e.reminder.due))+'</span>'+button('dayComms','Manage reminder',e.id)+'</div>').join('')+
  (tools?'<details><summary>Event reminders & weather</summary>'+tools+'</details>':'')+'</div>'
}
function noticePanel(d){
 const coach=d.me.role==='coach'
 const titles={cancel:'Weather cancellation',announce:'Team announcement',remind:'Reply requested',change:'Schedule changed'}
 function item(n){
  const event=d.events.find(e=>e.id===n.event)
  const when=event?'<h3>'+esc(event.title)+'</h3><p>'+esc(schoolTime(event.starts))+' · '+esc(locationLabel(event))+'</p>':''
  const responses=n.tracking?.map(group=>{
   const done=group.total-group.waiting.length
   const family=group.role==='guardian'
   return '<div><b>'+done+' / '+group.total+'</b><p>'+(family?'Guardians':'Athletes')+'</p></div>'
  }).join('')
  const awaiting=n.tracking?.flatMap(group=>group.waiting.map(name=>'<li>'+esc(name)+(group.role==='guardian'?' · Guardian':' · Athlete')+'</li>'))
  const tracking=responses?'<div class="receipts">'+responses+'</div>'+(awaiting.length?'<details><summary>Awaiting · '+awaiting.length+'</summary><ul>'+awaiting.join('')+'</ul></details>':'<p>All current recipients confirmed.</p>'):''
  const action=coach?tracking:n.ack!=null?'<strong>Confirmed · '+esc(time(n.ack))+'</strong>':
   n.kind==='remind'||n.kind==='change'?button('jumpEvent','Review & reply',n.event):button('ackNotice','Acknowledge',n.id)
  return '<section class="notice '+n.kind+'"><small>'+titles[n.kind]+'</small>'+when+'<p class="message">'+esc(n.body)+'</p><p>Coach '+esc(n.author)+' · '+esc(time(n.at))+'</p>'+action+'</section>'
 }
 const compose=coach&&d.supervised?'<details><summary>New announcement</summary><p>Visible to both coaches and all active squad athletes and guardians. Leave out personal details.</p>'+form('announce',note('Squad message'),'Post announcement')+'</details>':''
 const important=n=>['cancel','change'].includes(n.kind)
 const pending=d.notices.filter(n=>coach?n.tracking?.some(g=>g.waiting.length):n.ack==null&&(!d.preferences||important(n)||d.preferences[n.kind==='announce'?'announcements':'reminders']))
 pending.sort((a,b)=>Number(important(b))-Number(important(a)))
 const history=d.notices.filter(n=>!pending.includes(n))
 if(!compose&&!d.notices.length)return ''
 return card(d.me.squad+' · In app only','Team updates',
  pending.filter(important).map(item).join('')+(coach&&d.supervised?coachCommunications(d,pending):'')+compose+pending.filter(n=>!important(n)).map(item).join('')+(history.length?'<details><summary>More updates · '+history.length+'</summary>'+history.map(item).join('')+'</details>':''))
}
function eventActions(d,e){
 if(!d.supervised||d.me.role!=='coach'||e.dual?.final||e.attendance?.length)return ''
 const attrs='data-id="'+e.id+'" data-rev="'+e.rev+'"'
 const sent=d.notices.some(n=>n.kind==='remind'&&n.event===e.id)
 const labels={eve:'Day before · 4 PM CT',morning:'Event day · 7 AM CT'}
 const later=e.reminder?form('stopReminder','<p>Scheduled for '+esc(schoolTime(e.reminder.due))+'</p>','Cancel reminder',attrs+' data-token="'+e.reminder.token+'"'):
  e.windows?.length?form('scheduleReminder',select('Remind later','window',Object.fromEntries(e.windows.map(k=>[k,labels[k]])))+'<p>Posts on the next team sync before start time. Changing the schedule clears the reminder.</p>','Schedule reminder',attrs):''
 const reminder=e.started?'':sent?'<p>Reminder posted for this schedule.</p>':'<p>Only athletes and guardians still waiting to reply will see this in the app.</p>'+later+form('remind','',e.reminder?'Post now instead':'Remind nonresponders',attrs)
 const cancel=e.dual?.won||e.dual?.lost?'':'<details><summary class="danger">Weather cancellation</summary>'+form('cancel',check('confirmed','Cancel '+esc(e.title)+' and post an in-app notice for all squad families.'),'Cancel event',attrs)+'</details>'
 return '<details class="eventComms"><summary>Reminders & weather</summary>'+reminder+cancel+'</details>'
}
function attendanceTools(d,e){
 if(!d.supervised||!d.roster?.length||!e.started)return ''
 const rows=d.roster.map(m=>{
  const saved=e.attendance.find(row=>row.student===m.id)
  return form('attendance','<label>'+esc(m.display)+'<select name="status" required>'+
   lineOptions({'':'Choose attendance',...choices(...d.attendanceOptions)},saved?.status)+'</select></label>',saved?'Correct':'Record',
   'data-id="'+e.id+'" data-rev="'+e.rev+'" data-student="'+m.id+'" data-version="'+(saved?.version||0)+'"')
 }).join('')
 return '<details class="attendance"><summary>Attendance · '+e.attendance.length+'/'+d.roster.length+'</summary><p>Record what happened. Guardians see only their athlete’s status. Recording attendance locks the schedule.</p>'+rows+'</details>'
}
function travelInfo(d,e){
 const label=e.travel==='No group travel'?'':'<p class="journey">Travel · '+esc(travelLabel(e))+'</p>'
 if(!label||!e.travelReplies?.length)return label
 return label+'<details><summary>Guardian travel confirmations</summary>'+e.travelReplies.map(r=>entry(d.roster.find(m=>m.id===r.child)?.display,r.confirmed+' of '+r.total+' reviewed')).join('')+'</details>'
}
function familyStats(items){
 return '<div class="coverageStats">'+items.map(([label,n])=>'<div class="covered"><b>'+n+'</b>'+label+'</div>').join('')+'</div>'
}
function snapshotBody(s){
 return familyStats([['Skills',s.skills.length],['Drills done',s.drills],['Awards',s.awards]])+
  (s.skills.length?'<p>Skills assessed · '+esc(s.skills.join(' · '))+'</p>':'')
}
function sharePanel(d){
 const s=d.preview,available=s&&(s.skills.length||s.drills||s.awards)
 return '<article id="shareProgress"><small>Family · '+esc(d.season)+'</small><details><summary>Share my progress</summary>'+
  (available?snapshotBody(s)+'<p>Only these totals and skill names are shared. Coach notes and ratings stay private. Future changes need a new snapshot.</p>':'<p>No progress available to share right now.</p>')+
  d.familyLinks.map(m=>'<section class="familyLink"><h3>'+esc(m.display)+'</h3><p>'+(m.shared?'Shared '+esc(time(m.shared)):'Nothing shared')+'</p>'+
   (available?form('shareProgress','',m.shared?'Update snapshot':'Share snapshot','data-id="'+m.id+'" data-preview="'+d.previewKey+'"'):'')+
   (m.shared?button('removeProgress','Remove snapshot',m.id):'')+'</section>').join('')+'</details></article>'
}
function familyHome(d,report){
 const history=d.events.filter(e=>e.attended).reverse()
 const current=d.events.filter(e=>!e.cancelled&&!e.closed&&!e.pastDay&&!e.attended)
 const inactive=d.events.filter(e=>!current.includes(e)).reverse()
 const seen=e=>e.answers.some(r=>r.actor===d.me.id)
 const awaiting=current.filter(e=>!seen(e))
 const next=current.find(e=>!e.started)
 function eventCard(e){
  const athlete=e.answers.find(r=>r.actor===d.me.child)?.answer
  const needsTravel=e.travel!=='No group travel'
  const review=needsTravel?check('travelReviewed','I reviewed the transportation plan. This does not authorize a ride.'):''
  const reply=seen(e)?'<strong>'+(needsTravel?'Travel plan reviewed':'Event confirmed')+'</strong>':
    form('reply','<input type="hidden" name="answer" value="Acknowledged">'+review,needsTravel?'Confirm travel review':'Confirm event','data-id="'+e.id+'" data-rev="'+e.rev+'"')
  return '<section class="eventItem familyEvent" id="event-'+e.id+'" tabindex="-1"><small>'+esc(e.kind)+' · '+esc(schoolTime(e.starts))+'</small><h3>'+esc(e.title)+'</h3><p>'+esc(locationLabel(e))+'</p>'+travelInfo(d,e)+'<p>'+esc(d.child)+' · '+esc(athlete||'No RSVP yet')+'</p>'+reply+'</section>'
 }
 const upcoming=current.filter(e=>!e.started)
 const started=current.filter(e=>e.started)
 const calendar=card(d.me.squad+' · Central time','Family calendar',
  (upcoming.map(eventCard).join('')||'<p>No upcoming events.</p>')+started.map(eventCard).join('')+
  (inactive.length?'<details><summary>Past & cancelled · '+inactive.length+'</summary>'+inactive.map(e=>entry(e.title,time(e.starts)+' · '+(e.cancelled?'Cancelled':e.attended||'Final'))).join('')+'</details>':''))
 const summary=card('Family · '+d.season,d.child,'<div class="familyCount"><b>'+awaiting.length+'</b><p>'+(awaiting.length===1?'Event':'Events')+' to confirm</p></div>'+
  (awaiting.length?button('jumpEvent','Review next event',awaiting[0].id):next?button('jumpEvent','Open next event',next.id):'')+
  '<div class="familyLinks">'+button('familyJump','Progress','familyProgress')+button('familyJump','Permission','familyPermission')+'</div>')
 const settings=card('In-app notifications','Update preferences',form('preferences',
  ['announcements','reminders'].map(k=>'<label class="check"><input type="checkbox" name="'+k+'" '+(d.preferences[k]?'checked':'')+'>'+ (k==='announcements'?'Highlight team announcements':'Highlight RSVP reminders')+'</label>').join('')+
  '<p>Other notices stay in More updates. Cancellations and upcoming schedule changes always stay highlighted until confirmed.</p>','Save preferences'))
 const marks=status=>history.filter(e=>e.attended===status).length
 const logged='<div id="familyProgress" tabindex="-1">'+card('Family · '+d.child,'Season snapshot',
  d.snapshot?snapshotBody(d.snapshot)+'<p>Shared '+esc(time(d.snapshot.shared))+' · Updates when your athlete shares again.</p>':'<p>No shared snapshot available. Your athlete can share progress from My development.</p>')+
  card('Coach recorded','Attendance history',history.length?familyStats([['Attended',marks('Present')+marks('Late')],['Excused',marks('Excused')],['Absent',marks('Absent')]])+
   (marks('Late')?'<p>Late arrivals counted as attended · '+marks('Late')+'</p>':'')+history.slice(0,3).map(e=>entry(e.title,schoolTime(e.starts)+' · '+e.attended)).join('')+
   (history.length>3?'<details><summary>Earlier attendance</summary>'+history.slice(3).map(e=>entry(e.title,schoolTime(e.starts)+' · '+e.attended)).join('')+'</details>':''):'<p>No attendance recorded yet.</p>')+'</div>'
 const notifications=d.notices.filter(n=>!['remind','change'].includes(n.kind)||current.some(e=>e.id===n.event))
 return '<div class="stack">'+summary+firstDay(d)+noticePanel({...d,notices:notifications})+tournamentAgenda(d)+calendar+'</div><div class="stack">'+logged+'<div id="familyPermission">'+familyAccess(d)+'</div>'+settings+report+'</div>'
}
function courtEditor(d,draw,game){
 if(game.bye||game.winner)return ''
 const s=game.slot
 const attrs='data-id="'+draw.id+'" data-version="'+draw.version+'" data-game="'+game.id+'"'
 const fields=field('Start · Central','starts','datetime-local','value="'+esc(s?.starts)+'"')+
  '<div class="courtPair">'+field('Court','range','number','min="1" max="99" value="'+esc(s?.court)+'"')+
  field('Minutes','minutes','number','min="15" max="480" value="'+(s?.minutes||90)+'"')+'</div>'+
  select('Venue','venue',choices(s?.venue||'School courts','School courts','Opponent courts'))+
  select('Transportation','travel',choices(s?.travel||d.travelOptions[0],...d.travelOptions))+
  '<p>'+(s?'Changes reset replies for this match.':'Players and families see the court once their spot is confirmed.')+'</p>'
 return '<details class="courtEditor"><summary>'+(s?'Court '+s.court+' · '+esc(schoolTime(s.starts)):'Schedule court')+'</summary>'+
  form('bookCourt',fields,'Save court',attrs)+(s?form('clearCourt',check('confirmed','Remove this assignment and notify affected families.'),'Remove court',attrs):'')+'</details>'
}
function fixturePriority(s){
 if(s.phase.endsWith('delay'))return 0
 if(s.readiness.some(r=>r.answer==='Unavailable'))return 1
 if(s.phase==='On court')return 3
 if(s.readiness.some(r=>r.answer==='Awaiting'||r.reviewed<r.total))return 2
 return 4
}
function fixtureActions(s){
 const attrs='data-id="'+s.draw+'" data-game="'+s.game+'" data-version="'+s.version+'"'
 const change=(phase,label)=>form('courtStatus','',label,attrs+' data-phase="'+phase+'"')
 const delayed=s.phase.endsWith('delay'),playing=s.phase==='On court'
 return '<div class="courtPair">'+
  (delayed?change('Scheduled','Lift delay'):playing?button('openScore','Record result',s.draw+'-'+s.game):s.settled?change('On court','Start match'):'')+
  button('openFixture','Edit court',s.draw+'-'+s.game)+'</div>'+
  '<details class="delayMenu"><summary>Update match status</summary><p>Players and guardians see the change in their schedule. Replies stay on file.</p>'+
  (s.phase==='Weather delay'?'':change('Weather delay','Weather delay'))+
  (s.phase==='Court delay'?'':change('Court delay','Court delay'))+
  (playing?change('Scheduled','Return to scheduled'):delayed&&s.settled?change('On court','Resume play'):'')+'</details>'
}
function tournamentAgenda(d){
 if(!d.tournamentDates?.length)return ''
 const coach=d.me.role==='coach',family=d.me.role==='guardian'
 const dates=[...d.tournamentDates]
 if(coach)dates.sort((a,b)=>fixturePriority(a)-fixturePriority(b))
 const rollup=coach?'<div class="courtStats">'+[
  ['Delayed',dates.filter(s=>fixturePriority(s)===0).length],
  ['On court',dates.filter(s=>s.phase==='On court').length],
  ['Awaiting',dates.flatMap(s=>s.readiness).filter(r=>r.answer==='Awaiting').length]
 ].map(([label,n])=>'<div><strong>'+n+'</strong>'+label+'</div>').join('')+'</div>':''
 return card('Tournament calendar',coach?'Court assignments':family?'Family match schedule':'Your court',rollup+dates.map(s=>{
  const removed=s.kind==='Removed'
  const reply=(answer,label)=>form('courtReply','',label,'data-token="'+s.token+'" data-answer="'+answer+'"')
  const controls=coach?(s.readiness.length?s.readiness.map(r=>entry(d.roster.find(m=>m.id===r.student)?.display||'Player',r.answer+' · '+r.reviewed+'/'+r.total+' guardians reviewed')).join(''):'<p>No school players assigned yet.</p>')+
   fixtureActions(s):
   removed?reply('Reviewed','Dismiss'):family?s.answer?'<strong>Schedule reviewed</strong>':reply('Reviewed','Mark reviewed'):
   (s.answer?'<strong>Your reply · '+s.answer+'</strong>'+reply(s.answer==='Ready'?'Unavailable':'Ready',s.answer==='Ready'?'Change to unavailable':'Change to ready'):
    '<div class="courtPair">'+reply('Ready','Ready')+reply('Unavailable','Unavailable')+'</div>')
  return '<section class="fixture"><small>'+esc(s.name)+' · '+esc(s.format)+'</small><h3>'+esc(s.title)+'</h3>'+
   (removed?'':s.phase.endsWith('delay')?'<div class="holdFlag">'+s.phase+'<p>Play is on hold. The time below is the scheduled start.</p></div>':
    s.phase==='On court'?'<strong class="playingFlag">● On court</strong>':coach&&!s.settled?'<p>Waiting for the previous round</p>':'')+
   (coach?'':'<b>'+(removed?'Assignment removed':s.kind==='Advanced'?(family?'Your player advanced':'You advanced'):s.kind)+'</b>')+
   (removed?'':'<div class="courtTime"><span>Court <strong>'+s.court+'</strong></span><div>'+esc(schoolTime(s.starts))+'<p>'+s.minutes+' min · '+esc(s.venue)+'</p></div></div><p>'+esc(s.travel)+'</p>')+controls+'</section>'
 }).join(''))
}
function postseasonPanel(d){
 if(!d.draws)return ''
 if(d.me.role!=='coach'){
  if(!d.draws.length)return ''
  return card('Postseason','My tournament path',d.draws.map(draw=>
   '<section class="myDraw"><small>'+draw.format+' · Seed '+draw.mine+'</small><h3>'+esc(draw.title)+'</h3>'+
   draw.path.map(line=>entry(line.name+' · '+line.status,[line.opponent?'vs seed '+line.opponent:line.status==='Upcoming'?'Opponent pending':'',line.finish].filter(Boolean).join(' · '))).join('')+
   (draw.path.at(-1)?.status==='Champion'?button('showChampionship','View championship trophy',draw.id):'')+'</section>').join(''))
 }
 const create=d.roster.length?'<details class="newDraw"><summary>New tournament draw</summary><p>Enter the draw in seed order. Leave visiting slots blank to identify opponents by seed only. Byes go to the highest seeds.</p>'+
  form('createDraw',field('Tournament and division','title','text','maxlength="55" placeholder="Conference · Flight 1"')+
  select('Draw format','format',choices('Singles','Doubles'))+
  select('Entries including visitors','size',Object.fromEntries(Array.from({length:15},(_,i)=>[i+2,String(i+2)])))+
  '<div class="drawSeeds"></div>'+check('publish','I checked the seeds. Publishing locks entries and shows each athlete their own path.'),'Publish draw')+'</details>':'<p>Enroll athletes before creating a draw.</p>'
 return card('Postseason · '+d.me.squad,'Tournament draws',create+d.draws.map(draw=>{
  const names=seed=>!seed?'To be decided':'#'+seed+' '+(draw.entries[seed-1]?.map(id=>d.roster.find(m=>m.id===id)?.display||'Former player').join(' / ')||'Visitor')
  const winner=draw.rounds.at(-1).games[0].winner
  const games=draw.rounds.flatMap(round=>round.games)
  const count=games.filter(g=>g.winner&&!g.bye).length
  const heading=winner?'Champion · '+names(winner):count+' of '+(draw.entries.length-1)+' decided'
  const roundHtml=draw.rounds.map(round=>{
   const rows=round.games.map(game=>{
    const sides=game.sides.map(seed=>'<div class="seedSide">'+(seed===game.winner&&seed?'<strong>'+esc(names(seed))+' ✓</strong>':esc(!seed&&game.bye?'Bye':names(seed)))+'</div>').join('')
    const edit=game.bye||!game.sides.every(Boolean)?'':'<details class="drawResult"><summary>'+(game.winner?'Correct result':'Enter winner')+'</summary>'+
     form('drawResult','<label>Winning seed<select required name="winner"><option value="">Select winner</option>'+game.sides.map(seed=>'<option value="'+seed+'">'+esc(names(seed))+'</option>').join('')+'</select></label>'+
     select('Finish','finish',choices(...new Set([game.finish||'Played','Played','Walkover','Retirement'])))+
     (game.winner?check('correct','Changing the winner removes later results on this path and updates championship honors.'):''),
     game.winner?'Save correction':round.name==='Final'?'Confirm champion':'Advance winner',
     'data-id="'+draw.id+'" data-version="'+draw.version+'" data-game="'+game.id+'"')+'</details>'
    return '<div class="drawGame" id="fixture-'+draw.id+'-'+game.id+'">'+sides+(game.finish?'<small>'+game.finish+'</small>':'')+courtEditor(d,draw,game)+edit+'</div>'
   }).join('')
   return '<details class="drawRound" '+(round.games.some(g=>!g.winner&&g.sides.every(Boolean))||winner&&round.name==='Final'?'open':'')+'><summary>'+round.name+'</summary>'+rows+'</details>'
  }).join('')
  return '<details class="schoolDraw" id="draw-'+draw.id+'"><summary>'+esc(draw.title)+' · '+draw.format+'</summary><div class="drawLead"><small>Single elimination · '+draw.entries.length+' entries</small><b>'+esc(heading)+'</b><progress aria-label="Matches decided" max="'+(draw.entries.length-1)+'" value="'+count+'"></progress></div>'+roundHtml+'</details>'
 }).join(''))
}
function bindDraw(d){
 const f=document.querySelector('form[data-action=createDraw]')
 if(!f)return
 const wrap=f.querySelector('.drawSeeds')
 const options=Object.fromEntries([['','Visitor'],...d.roster.map(m=>[m.id,m.display])])
 function update(){
  const previous=[...wrap.querySelectorAll('.drawSeed')].map(row=>[...row.querySelectorAll('select')].map(s=>s.value))
  wrap.innerHTML=Array.from({length:Number(f.elements.size.value)},(_,i)=>{
   const fields=(f.elements.format.value==='Doubles'?['Player','Partner']:['Player']).map((role,j)=>
    '<label>'+role+'<select aria-label="Seed '+(i+1)+' '+role+'">'+lineOptions(options,previous[i]?.[j]||'')+'</select></label>').join('')
   return '<div class="drawSeed"><small>Seed '+(i+1)+'</small>'+fields+'</div>'
  }).join('')
 }
 f.onchange=e=>{
  if(e.target!==f.elements.publish)f.elements.publish.checked=false
  if(['size','format'].includes(e.target.name))update()
 }
 update()
}
function safetyDesk(d){
 const pending=d.cases.filter(c=>c.status==='New')
 const overdue=pending.filter(c=>c.overdue)
 const completed=d.cases.filter(c=>c.status==='Received')
 const coverage=d.coverage
 const followUp=coverage?'<section class="coverageReview" tabindex="-1"><small>'+(d.me.role==='backup'?'Independent backup':'District')+' follow-up</small><h3>Check reporting coverage</h3>'+
  '<p>A report outside your inbox is overdue or its contact is unavailable. Its contents remain private.</p>'+
  '<ol><li>Check staff availability through the school’s independent reporting process.</li><li>Use the designated backup if a contact is unavailable or involved. Keep names and details out of team messages.</li></ol>'+
  (coverage.reviewedAt!==null?'<p>Review logged · '+esc(time(coverage.reviewedAt))+'. Follow-up still needed.</p>':
   form('reviewCoverage',check('confirmed','I reviewed the backup procedure for this simulation.'),'Log coverage review','data-snapshot="'+coverage.snapshot+'"'))+
  '<p>This log does not notify anyone, move a report or mark it received.</p></section>':''
 const summary='<article class="safetyDesk"><small>Restricted inbox</small><h2>Safeguarding</h2>'+
  '<div class="courtStats"><div><strong>'+pending.length+'</strong>Pending</div><div class="'+(overdue.length?'lateCount':'')+'"><strong>'+overdue.length+'</strong>Overdue</div><div><strong>'+completed.length+'</strong>Received</div></div>'+
  '<p>Overdue after 24 hours in this simulation. No live monitoring or external alerts.</p>'+followUp+'</article>'
 const item=c=>'<section class="reportReceipt">'+
  (c.overdue?'<strong class="routeWarning">Acknowledgment overdue</strong>':'')+
  entry(c.display+' · '+roles[c.role],time(c.at)+' · '+(c.status==='New'?'New':'Acknowledged'))+
  '<p class="caseBody">'+esc(c.body)+'</p>'+
  (c.status==='New'?'<p>Receipt due · '+esc(time(c.due))+'</p>'+form('ackCase','','Mark received','data-id="'+c.id+'" data-rev="'+c.rev+'"'):'')+'</section>'
 return summary+card('Oldest pending first','My reports',
  (pending.map(item).join('')||(completed.length?'<p>No reports awaiting acknowledgment.</p>':'<p>No reports assigned.</p>'))+
  (completed.length?'<h3>Received</h3><p>Acknowledgment does not mean resolution.</p>'+completed.map(item).join(''):''))
}
function reportHistory(d){
 if(!d.receipts.length)return ''
 const missing=d.receipts.some(r=>(!r.available||r.overdue)&&r.status==='New')
 const rows=d.receipts.map(r=>{
  const pending=r.status==='New'
  const label=!pending?'Acknowledged':r.available?'Awaiting acknowledgment':'Contact unavailable'
  const choices=d.contacts.filter(m=>m.id!==r.recipient)
  const actions=choices.map(m=>{
   const name=esc(m.display)+' · '+esc(roles[m.role])
   const replacement=m.role===r.role&&!r.available
   return '<details class="routeChoice"><summary>'+(replacement?'New appointment · ':'')+name+'</summary>'+
    form('moveConcern',check('confirmed','Share my name and the original report with '+name+'.'),'Move report',
     'data-id="'+r.id+'" data-rev="'+r.history.length+'" data-recipient="'+m.id+'"')+'</details>'
  }).join('')
  return '<section class="reportReceipt" id="receipt-'+r.id+'" tabindex="-1"><small>Report '+esc(r.id.slice(0,8))+' · '+esc(time(r.at))+'</small>'+
   '<h3>'+esc(r.display)+'</h3><p>'+esc(roles[r.role])+' · '+label+'</p>'+
   (r.history.length?'<details><summary>Previous contacts</summary>'+r.history.map(h=>entry(h.display+' · '+roles[h.role],'Moved away · '+time(h.at))).join('')+'</details>':'')+
   (pending&&!r.available?'<p class="routeWarning">Your report has not been forwarded. Contact the school or district directly.</p>':r.overdue?'<p class="routeWarning">No acknowledgment within 24 hours. You can choose another contact or contact the district directly.</p>':'')+
   (pending&&actions?'<details class="routeOptions"><summary>Choose another contact</summary><p>The new contact will see the full report. The previous contact loses access here but may have already read it.</p>'+actions+'</details>':'')+'</section>'
 }).join('')
 return '<details id="reportHistory" '+(missing?'open':'')+'><summary>My report status · '+d.receipts.length+'</summary><p>Refresh to check for acknowledgment. Acknowledgment does not mean the issue is resolved.</p>'+rows+'</details>'
}
function team(d){
 const coach=d.me.role==='coach',guardian=d.me.role==='guardian'
 const events=guardian?'':d.events.map(e=>{
  if(e.cancelled)return '<div class="cancelled">'+entry(e.title,'Cancelled · '+time(e.starts))+(coach&&d.supervised?'<details><summary>Reschedule cancelled event</summary>'+eventForm(e)+'</details>':'')+'</div>'
  const answer=id=>e.answers.find(r=>r.actor===id)?.answer
  const responses=e.closed||coach&&!d.supervised?'':coach?'<details class="eventReplies"><summary>Practice and match replies</summary>'+d.roster.map(m=>entry(m.display,answer(m.id)||'Awaiting')).join('')+'</details>'+(e.attendance?.length?'':'<details><summary>Reschedule</summary>'+eventForm(e)+'</details>'):
   '<p>'+esc(answer(d.me.id)||'Awaiting your reply')+'</p>'+
   form('reply',select('Response','answer',choices('Going','Unavailable')),'Save reply','data-id="'+e.id+'" data-rev="'+e.rev+'"')
  return '<div id="event-'+e.id+'" class="eventItem" tabindex="-1">'+entry(e.title,(e.closed?'Final · ':e.rev>1?'Updated · ':'')+e.kind+' · '+schoolTime(e.starts)+' · '+locationLabel(e))+travelInfo(d,e)+practicePanel(d,e)+dualPanel(d,e)+responses+attendanceTools(d,e)+eventActions(d,e)+'</div>'
 }).join('')
 const schedule=card(d.me.squad+' · School time','Team calendar',(coach&&d.supervised?'<details><summary>Add practice or dual</summary>'+eventForm()+'</details>'+seasonBuilder():'')+(events||'<p>No events scheduled.</p>'))
 const report='<div id="reporting" tabindex="-1">'+card('Private reporting','Report a concern',
  '<p>Fictional reports only. For a real concern, contact your school directly. This pilot is unmonitored.</p>'+
  reportHistory(d)+
  (d.contacts.length?'<p>The person you select will see your name and report. '+(d.contacts.some(m=>m.role==='backup')?'If the district alternate is involved, choose the independent backup.':'If the listed contacts are involved, use a trusted reporting channel outside the app.')+'</p>'+
    form('report',select('Recipient','recipient',Object.fromEntries([['','Choose a contact'],...d.contacts.map(m=>[m.id,m.display+' · '+roles[m.role]])]))+
    note('Fictional report',600),'Record test report'):'<p>No reporting contact is available. Contact the school or district directly.</p>'))+'</div>'
 if(guardian)return familyHome(d,report)
 const eligible=d.supervised&&(!coach||d.roster.length)
 const fields=(coach?select('Athlete','student',Object.fromEntries(d.roster.map(m=>[m.id,m.display]))) : '')+
 select('Entry','kind',coach?choices('Feedback','Assignment','Attendance','Result'):choices('Practice question','Check-in'))+note('Tennis note')
 const people=d.coaches.map(c=>c.display).join(' and ')
 const notes=card('Supervised coaching','Training log',eligible?'<p>Visible to the athlete and both coaches, '+esc(people)+'. No links or contact information.</p>'+form('record',fields,'Share with group')+
 d.records.filter(r=>!r.skill&&r.kind!=='Award').map(r=>entry(r.kind+' · '+r.display+(coach?' → '+d.roster.find(m=>m.id===r.student)?.display:''),r.body)+linkedDrill(d,r)).join(''):'<p>Coaching needs an approved athlete, two active squad coaches and both safety contacts.</p>')
 return '<div class="stack">'+(coach?coachDay(d):athleteMatch(d))+matchCenter(d)+noticePanel(d)+weeklyPlanner(d)+tournamentAgenda(d)+(coach?coachOverview(d):firstDay(d))+postseasonPanel(d)+schedule+seasonPanel(d)+report+'</div><div class="stack">'+tryoutPanel(d)+developmentPanel(d)+(coach?'':sharePanel(d))+notes+'</div>'
}
export function render(d){
 document.querySelector('.liveStudio')?.close()
 if($('returnMobile'))$('returnMobile').hidden=true
 lastView=d
 $('intro').innerHTML='<section id="schoolBanner"></section><p class="signed">'+esc(d.me.display)+'</p>'+'<nav>'+button('view','Refresh')+(d.contacts?button('reporting','Report concern'):'')+button('logout','Sign out')+'</nav>'
 banner(document.getElementById('schoolBanner'),d,d.profile)
 const content=d.members?director(d):d.cases?safetyDesk(d):team(d)
 $('content').innerHTML='<div class="grid">'+content+'</div>'
 $('content').querySelectorAll('.diploma').forEach(signPaper)
 document.querySelectorAll('form[data-action=dual]').forEach(f=>{
  renumber(f)
  const controls=f.querySelector('.lineButtons')
  if(controls)f.prepend(controls)
  f.closest('details').addEventListener('toggle',e=>{
   if(e.target.open&&!f.querySelector('.suggestions')?.hasChildNodes())updateSuggestions(f)
  })
 })
 document.querySelectorAll('form[data-action=plan]').forEach(updatePlan)
 document.querySelectorAll('form[data-action=scorePad]').forEach(tallyPad)
 drawEmblems(d.profile)
 if(d.members)bindEditor(d)
 bindSeason()
 bindDraw(d)
 updateRole()
}
function updateRole(){
 const selected=document.querySelector('select[name=role]')?.value
 for(const el of document.querySelectorAll('[data-for]')){
  el.hidden=!el.dataset.for.split(' ').includes(selected)
  for(const input of el.querySelectorAll('select,input'))input.disabled=el.hidden
 }
}
let pageGeneration=0
async function api(p){
 if(typeof TIQ_OFFLINE_SCHOOL!=='undefined'&&TIQ_OFFLINE_SCHOOL)throw Error('Preview only. No changes were sent or saved.')
 const generation=pageGeneration
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(p)})
 const value=await r.json()
 if(generation!==pageGeneration)throw Error('Sign in again to continue.')
 if(!r.ok){if(p.action!=='check'&&(r.status===401||r.status===403&&p.action==='view'))signIn();throw Error(value.error)}
 return value
}
async function act(p){
 if(p.action==='goPulse'){
  const panel=$('seasonPulse')
  if(!panel)return
  panel.open=true
  panel.querySelector('summary').focus({preventScroll:true})
  panel.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='planSetup'){
  const target=$('staffSetup')
  const next=target.querySelector('button')||target
  next.focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='goLadder'||p.action==='goTryouts'||p.action==='goAwards'){
  const target=p.action==='goAwards'?document.querySelector('.awardsNight'):p.action==='goLadder'?document.querySelector('.ladder'):$('tryoutDay')
  if(target.tagName==='DETAILS')target.open=true
  ;(target.querySelector('summary')||target).focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='reviewPlayer'){
  const target=$('tryout-'+p.id)
  target.open=true
  target.querySelector('summary').focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
  return
 }
 if(['seasonDevelopment','seasonHonors'].includes(p.action)){
  const development=$('playerProgress')?.closest('article')
  const target=p.action==='seasonDevelopment'?development:development?.nextElementSibling
  if(!target)return
  const award=target.querySelector('form[data-action=teamHonor]')?.closest('details')
  if(award)award.open=true
  target.tabIndex=-1
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='openFixture'||p.action==='openScore'){
  const el=$('fixture-'+p.id)
  const editor=el.querySelector(p.action==='openFixture'?'.courtEditor':'.drawResult')
  el.closest('.schoolDraw').open=el.closest('.drawRound').open=editor.open=true
  editor.querySelector('summary').focus({preventScroll:true})
  el.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='showChampionship'){
  const target=$('champion-'+p.id)
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'center'})
  return
 }
 if(p.action==='officeJump'&&lastView?.members){
  const target=$(p.id)
  if(!target)return
  if(target.tagName==='DETAILS')target.open=true
  const focus=target.tagName==='DETAILS'?target.querySelector('summary'):target
  focus.focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='dayComms'){
  const panel=$('event-'+p.id)?.querySelector('.eventComms')
  if(panel){
   panel.open=true
   panel.querySelector('summary').focus({preventScroll:true})
   panel.scrollIntoView({block:'start'})
  }
  return
 }
 if(p.action==='considerHonor'){
  const select=document.querySelector('#playerProgress [name=honor]')
  if(!select)return
  select.closest('details').open=true
  select.value=p.id
  select.focus({preventScroll:true})
  select.closest('details').scrollIntoView({block:'start'})
  return
 }
 if(p.action==='openDrill'){
  const target=$('drill-'+p.id)
  if(!target)return
  target.querySelector('details').open=true
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='openLive')return practiceLive(p.id)
 if(p.action.startsWith('day'))return openCoachTool(p.action,p.id)
 if(p.action==='weekDraft'||p.action==='weekAssign')return weekTool(p.action,p.id)
 if(p.action.startsWith('setup'))return setupAction(p.action,p.id)
 if(p.action==='schedule'||p.action==='assign'){
  const target=document.querySelector(p.action==='schedule'?'form[data-action=event]':'form[data-action=record]:not([data-event])')
  if(!target)return
  if(p.action==='schedule')target.closest('details').open=true
  else target.elements.kind.value='Assignment'
  target.querySelector('select').focus()
  target.scrollIntoView({block:'center'})
  return
 }
 if(p.action==='reporting'){
  $('reporting').focus()
  $('reporting').scrollIntoView({block:'start'})
  return
 }
 if(p.action==='familyJump'){
  const el=$(p.id)
  if(p.id==='familyPermission')el.querySelector('details').open=true
  const target=p.id==='familyPermission'?el.querySelector('summary'):el
  target.focus({preventScroll:true})
  el.scrollIntoView({block:'start'})
  return
 }
 if(p.action==='jumpEvent'){const el=document.getElementById('event-'+p.id);el?.focus();el?.scrollIntoView({block:'start'});return}
 if(p.action==='review'){document.getElementById('members').focus();return}
 if(busy)return
 busy=true;status('')
 try{
  if(p.action==='accept')return signIn(true)
  if(p.action==='signIn')return signIn()
  const result=await api(p)
  if(p.action==='event'&&result.warnings){
   const f=[...document.querySelectorAll('form[data-action=event]')].find(el=>el.dataset.id===p.id)
   if(!f)return
   f.querySelector('.conflictReview')?.remove()
   const warning=document.createElement('div')
   warning.className='conflictReview'
   warning.innerHTML='<p class="overlap">'+esc(result.warnings.join(' · '))+'</p>'+check('override','Schedule despite this overlap.')
   f.querySelector('[type=submit]').before(warning)
   warning.querySelector('input').focus()
   return
  }
  if(p.action==='previewInvite')return reviewInvite(result,p)
  if(p.action==='withdrawPermission'){signIn();status('Permission withdrawn. Your family access has ended.');return}
  if(p.action==='logout')return signIn()
  if(p.action==='activate'){
   signIn();status(result.state==='active'?'Invitation accepted. Ask the district for your staff code.':'Invitation accepted. Wait for school approval before signing in.');return
  }
  if(result.key)key=result.key
  render(p.action==='view'?result:await api({action:'view'}))
  if(['grantLetter','letterPolicy','requestChallenge','closeChallenge','seed','challenge'].includes(p.action)){
   const target=document.querySelector(['grantLetter','letterPolicy'].includes(p.action)?'.awardsNight':lastView.me.role==='coach'?'.ladder':'.challengeRequest')
   if(target){if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'start'})}
   status('Saved.')
   return
  }
  if(['shareProgress','removeProgress'].includes(p.action)){
   const panel=$('shareProgress')
   panel.querySelector('details').open=true
   panel.querySelector('summary').focus()
   status(p.action==='shareProgress'?'Progress snapshot shared.':'Snapshot removed.')
   return
  }
  if(p.action==='reviewCoverage'){
   document.querySelector('.coverageReview')?.focus()
   return
  }
  if(p.action==='previewYear'){
   const panel=$('schoolPlan')
   panel.querySelector('details').open=true
   panel.focus({preventScroll:true})
   panel.scrollIntoView({block:'start'})
   return
  }
  if(['courtReply','bookCourt','courtStatus'].includes(p.action)){
   const el=p.action==='courtReply'?document.querySelector('[data-token="'+p.token+'"]')?.closest('.fixture'):document.querySelector('[data-act=openFixture][data-id="'+p.id+'-'+p.game+'"]')?.closest('.fixture')
   if(el){el.scrollIntoView({block:'center'});return}
  }
  if(result.draw){
   const target=$('draw-'+result.draw)
   target.open=true
   target.querySelector('summary').focus({preventScroll:true})
   target.scrollIntoView({block:'start'})
   return
  }
  if(p.action==='scheduleReminder'||p.action==='stopReminder'){
   const panel=document.querySelector('.comms')
   panel?.scrollIntoView({block:'center'})
   return
  }
  if(p.action==='completeDrill'||p.action==='reopenDrill'){
   const target=$('drill-'+p.id)
   target?.focus({preventScroll:true})
   target?.scrollIntoView({block:'nearest'})
   return
  }
  if(p.action==='dual'){
   const target=$('event-'+p.id)
   target?.focus({preventScroll:true})
   target?.scrollIntoView({block:'start'})
   return
  }
  if(['logOffseason','undoOffseason','preseasonCheck'].includes(p.action)){
   const tracker=document.querySelector(p.action==='preseasonCheck'?'.preseason':'.trainingWeek')
   tracker?.focus({preventScroll:true})
   tracker?.scrollIntoView({block:'center'})
   return
  }
  if(['draftReport','publishReport'].includes(p.action)){
   showPlayer(p.student)
   const report=document.querySelector('#playerProgress .seasonReport')
   report?.focus({preventScroll:true})
   report?.scrollIntoView({block:'start'})
   return
  }
  if(p.kind==='Assessment'||p.kind==='Award')showPlayer(p.student)
  if(p.action==='attendance'){
   const el=$('event-'+p.id)?.querySelector('.attendance')
   if(el){el.open=true;el.scrollIntoView({block:'nearest'})}
   return
  }
  if(result.recipientName){
   if(p.action==='moveConcern')$('reportHistory').open=true
   status('Test report '+result.id.slice(0,8)+(p.action==='moveConcern'?' moved to ':' recorded for ')+result.recipientName+'. Awaiting acknowledgment. No external alert was sent.')
   $('status').focus()
   return
  }
  if(result.invitations?.length)return showInvitations(result.invitations)
  if(['tryoutAttendance','stationScore','seasonIntent','rosterTarget'].includes(p.action)){
   const target=p.action==='seasonIntent'?$('transition'):p.action==='rosterTarget'?$('capacity'):$('rotation-'+(p.round||0))||$('tryoutDay')
   if(target){
    if(target.tagName==='DETAILS')target.open=true
    target.scrollIntoView({block:'start'})
   }
   return
  }
  if(p.action==='assignGroup'){
   $('assignments').open=true
   $('assignments').scrollIntoView({block:'start'})
   status('Assigned '+p.entries.length+' players to the '+p.squad+' coaches.')
   return
  }
  if(['assignTryout','scoreTryout','recommendTryout'].includes(p.action)){
   const assigning=p.action==='assignTryout'
   if(assigning)$('assignments').open=true
   const target=$((assigning?'assign-':'tryout-')+p.id)
   if(target){
    target.open=p.action==='scoreTryout'
    target.querySelector('summary').focus({preventScroll:true})
    target.scrollIntoView({block:'start'})
   }
   return
  }
  if(result.added||p.action==='placement'){
   const target=$(result.added?'placements':'enroll')||$('placements')
   target.open=true
   target.scrollIntoView({block:'start'})
   return
  }
  if(result.code)status('Give this one-time code privately to '+result.handle+'. Expires in 24 hours. It cannot be shown again.',result.code)
  else if(result.count!=null)status('Posted in the app for '+result.count+' recipients. No external alerts sent.')
  else if(!['view','login'].includes(p.action))status('Saved.')
 }catch(e){if(p.action==='logout'||e instanceof TypeError)signIn();status(e.message)}
 finally{busy=false}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)act({action:b.dataset.act,id:b.dataset.id})})
document.addEventListener('change',e=>{
 if(['dual','scorePad'].includes(e.target.form?.dataset.action))e.target.form.dataset.edited='true'
 if(e.target.matches('[data-slot]'))e.target.closest('fieldset').querySelector('[data-result]').value='Pending'
 if(e.target.matches('[data-slot],[data-result]'))updateSuggestions(e.target.form)
 if(e.target.name==='role')updateRole()
 if(e.target.form?.dataset.action==='scorePad')tallyPad(e.target.form)
 if(e.target.name==='profilePlayer')showPlayer(e.target.value)
 const warning=e.target.form?.querySelector('[data-plan]')
 if(warning&&e.target.name==='kind'){
  warning.hidden=e.target.value!=='Dual'
  const box=warning.querySelector('input')
  box.disabled=warning.hidden
  box.required=!warning.hidden
  box.checked=false
 }
})
document.addEventListener('input',e=>{
 const f=e.target.form
 if(f?.dataset.action==='event'&&e.target.name!=='override')f.querySelector('.conflictReview')?.remove()
})
document.addEventListener('change',e=>{
 if(e.target.matches('#placements select[data-person]'))$('spotPreview').innerHTML=rosterBalance(lastView,true)
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target
 const p={...Object.fromEntries(new FormData(form)),...form.dataset}
 if(p.action==='letterPolicy'){p.practices=Number(p.practices);p.duals=Number(p.duals)}
 if(p.action==='requestChallenge')p.rank=Number(p.rank)
 if(p.action==='tryoutAttendance')p.handles=new FormData(form).getAll('present')
 if(p.action==='assignGroup')p.entries=[...form.querySelectorAll('[data-candidate]:checked')].map(el=>({id:el.dataset.candidate,rev:Number(el.dataset.rev)}))
 if(p.action==='bookCourt')p.minutes=Number(p.minutes)
 if(p.action==='createDraw'){
  p.publish=p.publish==='on'
  const seeds=[...form.querySelectorAll('.drawSeed')]
  p.entries=seeds.map(row=>{
   const players=[...row.querySelectorAll('select')].map(s=>s.value)
   return players.every(id=>!id)?null:players
  })
 }
 if(p.action==='drawResult'){
  p.winner=Number(p.winner)
  p.correct=p.correct==='on'
 }
 if(p.action==='event'){
  p.minutes=Number(p.minutes)
  p.checkConflict=p.override!=='on'
 }
 if(p.action==='activate')Object.assign(p,form.invitation,{permission:p.permission==='on'})
 if(p.action==='placement'||p.action==='enroll'){
  const rows=[...form.querySelectorAll('[data-person]')].filter(el=>p.action==='placement'?el.value!==el.dataset.original:el.checked)
  if(!rows.length||rows.length>25)return status('Select or change 1–25 candidates.')
  p.entries=rows.map(el=>({handle:el.dataset.person,rev:Number(el.dataset.rev),decision:el.value}))
 }
 if(p.action==='profile'){if(form.querySelector('[type=submit]').disabled)return;p.logo=form.logoData;p.authorized=p.authorized==='on'}
 if(p.rev)p.rev=Number(p.rev)
 if(p.discard==='on'){p.discard=true;p.version=Number(form.querySelector('[data-plan]').dataset.plan)}
 if(p.version)p.version=Number(p.version)
 if(p.action==='scorePad'){
  const m=lastView.events.find(event=>event.id===p.id)?.dual
  if(!m||m.version!==p.version)return status('Refresh before posting results.')
  const lines=m.lines.map((line,i)=>({...line,result:p['line'+i]}))
  return act({action:'dual',id:p.id,rev:p.rev,version:p.version,lines,final:p.finish==='on'})
 }
 if(p.action==='dual'){
  p.final=p.final==='on'||p.correct==='on'
  p.correct=p.correct==='on'
  p.lines=readLines(form)
 }
 if(p.action==='plan'){
  p.courts=Number(p.courts)
  p.blocks=[...form.querySelectorAll('fieldset')].map(row=>({drill:row.querySelector('select').value,minutes:Number(row.querySelector('input').value)}))
 }
 for(const k of ['checked','eligible','relationship','confirmed','restore','travelReviewed','announcements','reminders'])p[k]=p[k]==='on'
 act(p)
})
async function recheck(){
 if(!key||busy||document.hidden||timer)return
 timer=true
 const session=key
 try{
  const {version,noticeVersion,scoreVersion,courtVersion,reportVersion,tryoutVersion}=await api({action:'check'})
  if(key===session&&!busy&&lastView?.version!==version){
   const draft=document.querySelector('form[data-action=report] textarea')?.value
   await act({action:'view'})
   const area=document.querySelector('form[data-action=report] textarea')
   if(draft&&key===session&&area){
    area.value=draft
    status('Access changed. Your draft is still here. Choose a reporting contact again.')
   }
  }
  else if(key===session&&!busy&&((tryoutVersion!=null&&tryoutVersion!==lastView?.tryoutVersion)||(reportVersion!=null&&reportVersion!==lastView?.reportVersion)||(courtVersion!=null&&courtVersion!==lastView?.courtVersion)||(noticeVersion!=null&&noticeVersion!==lastView?.noticeVersion)||(scoreVersion!=null&&scoreVersion!==lastView?.scoreVersion))){
   if(document.querySelector('dialog[open],details[open],form:focus-within,form[data-edited],#seasonBuilder[data-draft=yes]')||[...document.querySelectorAll('textarea')].some(el=>el.value)){
    const refresh=document.querySelector('[data-act=view]')
    if(refresh)refresh.textContent='New updates · Refresh'
   }else await act({action:'view'})
  }
 }catch{
  if(key===session&&!busy){signIn();status('Reconnect and sign in to check access.')}
 }finally{timer=false}
}
if($('returnMobile'))window.addEventListener('pagehide',()=>{
 pageGeneration++
 if(key)void fetch('/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({action:'logout'}),keepalive:true}).catch(()=>{})
 signIn()
})
if(typeof TIQ_OFFLINE_SCHOOL==='undefined'||!TIQ_OFFLINE_SCHOOL){
document.addEventListener('visibilitychange',recheck)
window.addEventListener('focus',recheck)
setInterval(recheck,30000)
signIn()
}
