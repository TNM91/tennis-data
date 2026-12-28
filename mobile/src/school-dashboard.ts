import {familyCenter,bindFamilyCenter} from './family-center'
import {bindReport,coachingPanel} from './coaching-report'
import {guardianBrief,bindGuardianBrief,scheduleAttention} from './guardian-brief'
import {centerIntent} from '../../lib/family-center'
import {answers,events,notices,schoolBoard,type SchoolAction,type SchoolBoard,type SchoolPost} from '../../lib/school-dashboard'
import {html} from './html'
import {nativeActionIcon} from './native-action-icons'
import websiteUi from '../generated/website-ui.json'
import {decorateSchool} from './school-crest'
import type {GuardianTopic,WorkspaceChoices} from './workspaces'
import {practiceHtml,practicePermission,bindPractice} from './school-practice'
import {practiceAccessRead,samePracticeAccess,watchPracticeAccess} from './school-practice-access'
import {guardianShortcut,showGuardianActivity} from './school-guardian'
import {matchHtml,matchPermission,recentMatches,bindMatch} from './school-match'
import {bindPlanner} from './school-lineup'
import {courtAlerts} from './school-courts'
import {bindArrivals,focusArrival} from './school-arrivals'
import {bindReadiness,bindSquads,manageSquads,squadHtml,type SquadView} from './school-squads'
import {seasonHtml,seasonLink,bindSeason} from './school-season'
import {weeklyHtml,bindWeek} from './school-week'
import type {SessionPlan} from '../../lib/school-practice'

type Page='schedule'|'updates'|'access'|'fixtures'
function schoolDock(b:SchoolBoard,page:Page,badge:string){
 const tab=(id:string,label:string,icon:string)=>`<button type="button" class="secondary" data-page="${id}" ${id==='fixtures'?'aria-label="Match Day schedule"':''} ${page===id?'aria-current="page"':''}>
  <span aria-hidden="true">${icon}</span><span>${label}</span>${id==='updates'?badge:''}</button>`
 const icons=websiteUi.icons
 return `<nav class="ws-dock" aria-label="${b.center?.lesson?'Lesson':'School'} dashboard">
  ${tab('schedule','Schedule',icons.calendar)}
  ${b.center?.lesson?'':b.role==='staff'&&b.matches.enabled?tab('roster','Roster',nativeActionIcon('members')):b.coaching.enabled||b.matches.enabled?tab('season','Season',icons.progress):''}
  ${b.center?.lesson?'':tab('updates','Updates',icons.inbox)}
  ${b.matches.enabled?tab('fixtures','Match Day',icons.compete):''}
  ${tab('access','Access',nativeActionIcon('settings'))}</nav>`
}
const titles={...events,...notices}
const stamp=(s:string,zone=true)=>html(new Date(s).toLocaleString(undefined,{
 weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',...(zone?{timeZoneName:'short'}:{})
}))
const dateLabel=(s:string)=>html(new Date(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))
const button=(name:string,attrs:string,primary=false)=>`<button type="button" ${attrs} class="${primary?'':'secondary'}">${name}</button>`

function scheduleCard(b:SchoolBoard,p:SchoolPost,first:boolean,canAcknowledge=false){
 const current=new Date(p.starts!)
 const day=html(current.toLocaleDateString(undefined,{day:'numeric'}))
 const month=html(current.toLocaleDateString(undefined,{month:'short'}))
 const canReply=b.role==='guardian'||b.athleteReplies
 const t=p.totals
 const answer=p.answer?answers[p.answer]:'Awaiting reply'
 const summary=t?`<div class="school-stats">
  ${[['Going',t.going],['Maybe',t.maybe],['Out',t.out],['Awaiting',Math.max(0,(b.students??0)-t.going-t.maybe-t.out)]].map(([label,n])=>`<div><strong>${n}</strong>${label}</div>`).join('')}
 </div>`:`<p>${p.answer?'Reply · ':''}<strong>${answer}</strong>${p.by?' · '+(p.by==='guardian'?'Guardian':'Athlete'):''}</p>`
 return `<article data-post="${p.id}" class="school-fixture${p.cancelled?' is-off':''}" tabindex="-1">
  <div class="school-date"><div aria-hidden="true"><small>${month}</small><strong>${day}</strong></div>
   <div><small>${p.cancelled?'Cancelled':first?'Up next':'On the calendar'}</small><h2>${b.center?.lesson?'Lesson':titles[p.topic]}</h2></div></div>
  <time datetime="${html(p.starts!)}">${stamp(p.starts!)}</time>
  ${b.coaching.enabled&&!p.cancelled&&p.topic==='practice'?button('Open practice',`data-practice="${p.id}"`):''}
  ${b.matches.enabled&&!p.cancelled&&p.topic==='match'?`${b.role==='guardian'&&p.answer==='going'?
   '<p>Open Match Day to manage sharing this reply for lineup planning.</p>':''}${button('Open Match Day',`data-match="${p.id}"`)}`:''}
  ${p.cancelled?'<p>Removed from the schedule. Replies are closed.</p>'+(b.role==='guardian'&&canAcknowledge?
   p.seen?'<p class="school-confirmed">Cancellation seen</p>':button('Acknowledge cancellation','data-cancel-seen'):''):summary+
   (t?b.schedule?button('Cancel event','data-withdraw'):'':canReply?
    `<div role="group" class="school-choices" aria-label="Reply for ${titles[p.topic]} ${stamp(p.starts!)}">${(Object.keys(answers) as (keyof typeof answers)[]).map(k=>
      button(answers[k],`data-answer="${k}" aria-pressed="${p.answer===k}"`)).join('')}</div>`
    :'<p>Your guardian can reply for you or enable athlete replies in Access.</p>')}
 </article>`
}
function noticeCard(b:SchoolBoard,p:SchoolPost){
 const count=p.totals?.seen??0
 return `<article data-post="${p.id}" class="school-bulletin" tabindex="-1">
  <small>${b.role==='guardian'&&!p.seen?'New · ':''}School staff</small><h2>${titles[p.topic]}</h2>
  <time datetime="${html(p.posted)}">${stamp(p.posted,false)}</time>
  ${b.role==='staff'?`<p>${count} of ${b.guardians} guardians acknowledged</p>`+(b.announce?button('Withdraw update','data-withdraw'):'')
    :b.role==='guardian'?p.seen?'<p class="school-confirmed">Acknowledged</p>':button('Got it','data-ack',true):''}</article>`
}

function accessPanel(b:SchoolBoard){
 const lesson=b.center?.lesson
 const body=b.role==='staff'?`<p>${b.students} linked athletes · ${b.guardians} guardians</p>
 <p>Schedule events · ${b.schedule?'Allowed':'View only'}${lesson?'':'<br>Post team updates · '+(b.announce?'Allowed':'View only')}</p>
 <p>${lesson?'Only this family sees the lesson schedule.':'Your school authorizes each permission separately. Only linked families can see team posts.'}</p>`:
 `<p>${b.athleteReplies?'The athlete can reply to':'Only guardians can reply to'} ${lesson?'lessons. The athlete and guardian see the same reply.':'team events. All linked guardians and the athlete can see the same reply.'}</p>
 ${b.role==='guardian'?`<p>${lesson?'You can change your choice any time.':'Each linked guardian must allow athlete replies. You can change your choice any time.'}</p>
  <p>Your choice · <strong>${b.permission?'Allowed':'Off'}</strong></p>
  ${button(b.permission?'Turn off athlete replies':'Allow athlete replies','data-permission',!b.permission)}`:''}`
 return `<section><small>${lesson?'Lesson':'School'} permissions</small><h2>${b.role==='staff'?'Staff access':'Athlete RSVPs'}</h2>${body}
   <p>Access ends ${dateLabel(b.expires)}. ${b.role==='staff'&&!lesson?'Contact your school office to change staff access.':'Manage family links to end access earlier.'}</p></section>
   ${practicePermission(b)}
   ${matchPermission(b)}
   ${lesson?'':'<section><h2>Shared with the team</h2><p>School staff post the same updates to every linked family. Staff see RSVP totals. A coach can see an individual Going reply only when every linked guardian agrees for that match. Families see only their own replies. There are no private messages here.</p></section>'}`
}

function composer(b:SchoolBoard,page:Page){
 const event=page==='schedule'
 if(!(event?b.schedule:b.announce))return ''
 const choices=Object.entries(b.center?.lesson?{practice:'Lesson'}:event?events:notices)
 return `<details class="school-compose"><summary>${b.center?.lesson?'Schedule a lesson':event?'Add an event':'Post a team update'}</summary>
  <form><fieldset><legend>${event?'Event type':'Choose a team message'}</legend>
  ${choices.map(([key,label])=>`<label class="age-choice"><input type="radio" required name="topic" value="${key}">${label}</label>`).join('')}</fieldset>
  ${event?`<label>Starts · ${html(Intl.DateTimeFormat().resolvedOptions().timeZone)}<input type="datetime-local" required name="starts"></label>`:''}
  <p>${b.center?.lesson?'Only the linked athlete and guardian will see this lesson.':'Visible in the app to every linked family for '+html(b.school)+'.'} No texts or emails are sent.</p>
  <p data-error role="alert"></p><button type="submit">${event?'Add to schedule':'Publish update'}</button></form></details>`
}

export function openSchoolDashboard(
 dialog:HTMLDialogElement,scope:string,role:SchoolBoard['role'],athlete:string,
 read:(action:SchoolAction)=>Promise<unknown>,valid:()=>boolean,back:()=>void,close:()=>void,
 switcher:(button:HTMLElement)=>void,prefs:()=>WorkspaceChoices,savePreferences:(choice:boolean|GuardianTopic[])=>Promise<void>,focusPost?:string,
 lesson?:boolean,feedbackCount?:(count:number,calendar:number)=>void,
 {canAcknowledge=false,start='schedule',showAlerts=false,entry,phone}:{
  canAcknowledge?:boolean;start?:'access'|'schedule'|'updates';entry?:string;showAlerts?:boolean;phone?:import('./guardian-phone').PhonePreference
 }={},
){
 let page:Page=start,serial=0,active=true,expiry:ReturnType<typeof setTimeout>|undefined
 let stopAccess:(()=>void)|undefined
 let selected:string|undefined
 let guardianOpen=role==='guardian'&&(showAlerts||!!entry)
 let notificationsOpen=guardianOpen&&showAlerts
 let reviewing:boolean|undefined
 let squadsOpen=false
 let squadView:SquadView|undefined
 let match:string|undefined,followUntil=0,timer:ReturnType<typeof setTimeout>|undefined
 let season:'season'|'week'|undefined,preview:SessionPlan['focus']|undefined,rollHandle:string|undefined
 const goBack=()=>{
  if(guardianOpen){
   if(selected)selected=undefined
   else guardianOpen=false
   void load()
   return
  }
  if(squadsOpen){squadsOpen=false;void load();return}
  if(!selected&&!match&&!season)return back()
  if(!selected&&!match)season=season==='week'?'season':undefined
  selected=match=preview=rollHandle=undefined
  followUntil=0
  if(page!=='fixtures')page='schedule'
  void load()
 }
 const accessPage=()=>{
  guardianOpen=false
  season=undefined
  selected=match=preview=rollHandle=undefined
  followUntil=0
  page='access'
  void load()
 }
 const live=()=>active&&valid()&&document.visibilityState!=='hidden'
 const controls=`<div class="school-toolbar">${button(nativeActionIcon('back')+'Family links','data-links')}
  ${button('Switch'+nativeActionIcon('down'),'data-ws-switch aria-label="Switch workspace" aria-haspopup="dialog"')}
  ${button('Done','data-close')}</div>`
 const bind=()=>{
  const previous=dialog.querySelector<HTMLButtonElement>('[data-links]')!
  if(guardianOpen)previous.innerHTML=nativeActionIcon('back')+(selected?'Activity':page==='access'?'Access':'Schedule')
  else if(squadsOpen)previous.innerHTML=nativeActionIcon('back')+(match?'Match Day':'Schedule')
  else if(selected||match||season){
   const destination=selected||match?season:season==='week'?'season':undefined
   previous.innerHTML=nativeActionIcon('back')+(destination==='week'?'Weekly report':destination?'Season hub':page==='fixtures'?'Match Day':'Schedule')
  }
  previous.onclick=goBack
  const picker=dialog.querySelector<HTMLButtonElement>('[data-ws-switch]')!
  picker.onclick=()=>switcher(picker)
  const squads=dialog.querySelector<HTMLButtonElement>('[data-manage-squads]')
  if(squads)squads.onclick=()=>{squadsOpen=true;void load()}
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=close
  const refresh=dialog.querySelector<HTMLButtonElement>('[data-school-refresh]')
  if(refresh)refresh.onclick=()=>void load()
 }
 function display(b:SchoolBoard,message:string,action:SchoolAction,passive=false){
  const focusId='post' in action&&action.intent!=='feedbackSeen'?action.post:focusPost,recorded=action.intent==='record'
  focusPost=undefined
  const detail=b.coaching.detail
  const visitPost=(post:SchoolPost)=>{
   if(!live())return
   guardianOpen=false
   page=post.starts?'schedule':'updates'
   focusPost=post.id
   void load()
  }
  const bindBrief=()=>bindGuardianBrief(dialog,b,accessPage,visitPost)
  if(guardianOpen&&!selected){
   dialog.innerHTML=`<div class="family-home school-board">${controls}<div data-guardian-view></div>${button('Refresh','data-school-refresh')}</div>`
   bind()
   dialog.scrollTop=0
   const positioned=showGuardianActivity(dialog.querySelector<HTMLElement>('[data-guardian-view]')!,b,athlete,!prefs().quiet.includes(scope),message,{
    submit:change=>void load(change),permissions:accessPage,badges:savePreferences,
    alerts:{phone,open:notificationsOpen,muted:prefs().mutedTopics?.[scope]??[],save:savePreferences,
     expanded:value=>{notificationsOpen=value},visit:visitPost},
    reviewing,lesson,entry,onTab:waiting=>{reviewing=waiting},
    openPractice:post=>{selected=post;void load()},
   })
   bindBrief()
   entry=undefined
   if(!positioned)(dialog.querySelector<HTMLElement>('[data-confirmation]')??dialog.querySelector('h1'))?.focus({preventScroll:true})
   return
  }
  if(squadsOpen){
   if(!b.roster||b.role!=='staff'||b.matches.detail)throw Error()
   dialog.innerHTML=`<div class="family-home school-board">${controls}
    ${message?`<p class="school-confirmed" role="status">${html(message)}</p>`:''}
    ${squadHtml(b)}${button('Refresh roster','data-school-refresh')}</div>`
   bind()
   dialog.scrollTop=0
   dialog.querySelector('h1')!.focus({preventScroll:true})
   bindSquads(dialog,b.roster,(change,view)=>{squadView=view;void load(change)},action.intent==='setJersey'?squadView:undefined)
   squadView=undefined
   return
  }
  if(season&&!selected&&!match){
   const view=season==='week'?weeklyHtml(b):seasonHtml(b,athlete)
   dialog.innerHTML=`<div class="family-home school-board">${controls}${view}${button('Refresh','data-school-refresh')}</div>`
   bind()
   const open:Parameters<typeof bindWeek>[2]=(target,post,focus,handle)=>{
    if(target==='match')match=post
    else{selected=post;preview=focus;rollHandle=handle}
    void load()
   }
   if(season==='week')bindWeek(dialog,b,open)
   else{
    bindSeason(dialog,b,open,accessPage)
    const week=dialog.querySelector<HTMLButtonElement>('[data-week]')
    if(week)week.onclick=()=>{season='week';void load()}
   }
   dialog.scrollTop=0
   dialog.querySelector('h1')!.focus({preventScroll:true})
   return
  }
  if(match||b.matches.detail){
   const d=b.matches.detail
   if(!d||d.post!==match||detail||selected)throw Error()
   if(d.closed||!d.started||b.role==='staff'||followUntil<=Date.now())followUntil=0
   const position=dialog.scrollTop
   const followFocused=dialog.querySelector('[data-follow]')===document.activeElement
   const line=action.intent==='game'||action.intent==='substitute'?action.line:action.intent==='lineup'?
    (action.line??d.lines.find(l=>l.court===action.court&&!l.games)?.id):undefined
   dialog.innerHTML=`<div class="family-home school-board">${controls}
    ${message?`<p class="school-confirmed" role="status">${html(message)}</p>`:''}
    ${matchHtml(b,!!followUntil)}${button(d.started?'Refresh scores':'Refresh lineup','data-school-refresh')}</div>`
   bind()
   const confirmCourt=dialog.querySelector<HTMLButtonElement>('[data-confirm-court]')
   const notice=b.courtNotices.find(n=>n.post===d.post)
   if(confirmCourt&&notice&&role==='guardian')confirmCourt.onclick=()=>void load({intent:'confirmCourt',ticket:notice.ticket,post:d.post})
   bindMatch(dialog,d,b.roster,action=>void load(action))
   bindArrivals(dialog,b,change=>void load(change),async()=>{
    const open=dialog.querySelector<HTMLElement>('[data-check-line][open]')?.dataset.checkLine
    await load()
    if(!live()||match!==d.post||open&&focusArrival(dialog,open))return
    dialog.querySelector<HTMLButtonElement>('[data-arrival-refresh]')?.focus()
   })
   bindReadiness(dialog,b,action=>void load(action))
   bindPlanner(dialog,b,action=>void load(action))
   const access=dialog.querySelector<HTMLButtonElement>('[data-match-access]')
   if(access)access.onclick=accessPage
   const follow=dialog.querySelector<HTMLButtonElement>('[data-follow]')
   if(follow)follow.onclick=()=>{
    clearTimeout(timer)
    followUntil=followUntil?0:Date.now()+15*60000
    display(b,'',action,true)
   }
   if(followUntil)timer=setTimeout(()=>{if(live()&&match===d.post)void load({intent:'match',post:d.post},true)},60000)
   if(action.intent==='arrival'&&focusArrival(dialog,action.line))return
   if(passive){
    dialog.scrollTop=position
    if(followFocused)follow?.focus({preventScroll:true})
   }else{
    const card=line?dialog.querySelector<HTMLElement>(`[data-line="${line}"]`):null
    dialog.scrollTop=0
    ;(card??dialog.querySelector<HTMLElement>('h1'))?.focus({preventScroll:true})
    if(card)card.scrollIntoView({block:'nearest'})
   }
   return
  }
  if(selected||detail){
   if(!detail||detail.post!==selected)throw Error()
   const focus=action.intent==='practice'&&!detail.started&&b.role==='staff'?preview:undefined
   preview=undefined
   dialog.innerHTML=`<div class="family-home school-board">${controls}
    ${message&&!recorded?`<p class="school-confirmed" role="status">${html(message)}</p>`:''}
    ${practiceHtml(b,recorded?message:'',focus,lesson)}${button('Refresh','data-school-refresh')}</div>`
   bind()
   const target=rollHandle
   bindPractice(dialog,detail,action=>{rollHandle=action.intent==='drillReply'?action.handle:undefined;void load(action)},target,lesson)
   if(target)dialog.querySelector('[data-find]')?.addEventListener('input',()=>{rollHandle=undefined},{once:true})
   const access=dialog.querySelector<HTMLButtonElement>('[data-practice-access]')
   if(access)access.onclick=accessPage
   dialog.scrollTop=0
   if(['drillReport','drillConsent','drillReply'].includes(action.intent)){
    const card=dialog.querySelector<HTMLElement>('[data-drill-card]')
    if(card){
     card.querySelector('h3')?.focus({preventScroll:true})
     card.scrollIntoView({block:'start'})
     return
    }
   }
   const saved=dialog.querySelector<HTMLElement>(target?'[data-find]':'[data-roll-status]')
   if(saved){
    const heading=saved.closest('.school-roll')!.querySelector('h2')!
    heading.tabIndex=-1
    ;(target?heading:saved).focus({preventScroll:true})
    saved.closest('.school-roll')!.scrollIntoView({block:'start'})
   }else dialog.querySelector('h1')!.focus({preventScroll:true})
   return
  }
  if(page==='fixtures'&&!b.matches.enabled)page='schedule'
  const fixtures=page==='fixtures'
  const schedule=b.posts.filter(p=>p.starts&&(!fixtures||p.topic==='match')),news=b.posts.filter(p=>!p.starts)
  const next=schedule.find(p=>!p.cancelled)
  const unread=(b.role==='guardian'?news.filter(p=>!p.seen).length:0)+b.courtNotices.filter(n=>!n.confirmed).length
  const newLabel=unread?`<span class="school-count" ${prefs().quiet.includes(scope)?'hidden':''}>${unread}</span>`:''
  const roleLabel={staff:lesson?'Instructor':'School staff',guardian:'Guardian',athlete:'Athlete'}[b.role]
  const empty=fixtures?'No upcoming matches':page==='schedule'?'No upcoming events':'No team updates'
  const recent=page==='schedule'&&b.coaching.recent.length?`<details class="school-compose school-recent"><summary>Recent practices · ${b.coaching.recent.length}</summary>
    ${b.coaching.recent.map(r=>button(stamp(r.starts,false),`data-practice="${r.post}"`)).join('')}</details>`:''
  const content=page==='access'?accessPanel(b):(fixtures?'<h2>Match Day</h2>':composer(b,page))+(page==='schedule'||fixtures?recentMatches(b.matches):'')+recent+
   (page==='schedule'||fixtures?schedule.length?schedule.map(p=>scheduleCard(b,p,p===next,canAcknowledge)).join(''):'':
     news.map(p=>noticeCard(b,p)).join(''))+
   ((page==='updates'?news:schedule).length||page==='schedule'&&b.role==='guardian'?'':`<section><h2>${empty}</h2><p>${lesson?'Upcoming lessons will appear here.':fixtures?'Team matches will appear here when scheduled.':page==='schedule'?'Practices, matches and team meetings will appear here.':'Check back here for the latest from school staff.'}</p></section>`)
  dialog.innerHTML=`<div class="family-home school-board">${controls}
   <header class="school-mast"><small>${roleLabel}</small><h1 tabindex="-1">${html(b.school)}</h1>
    ${lesson?'<p>Supervised lessons · One family</p>':b.role==='athlete'?'<p>Your team schedule &amp; updates</p>':athlete?`<p>Athlete · ${html(athlete)}</p>`:`<p>${b.students} athletes · ${b.guardians} guardians</p>`}
   </header>
   ${schoolDock(b,page,newLabel)}
   ${focusId&&!b.posts.some(p=>p.id===focusId)?'<p role="status">This event is no longer on your schedule.</p>':''}
   ${message?`<p class="school-confirmed" role="status">${html(message)}</p>`:''}
   ${page==='access'?'':courtAlerts(b)}
   ${page==='schedule'?guardianBrief(b,!!lesson,prefs().quiet.includes(scope)):''}
   ${page==='schedule'?coachingPanel(b):''}
   ${familyCenter(b,page,prefs().quiet.includes(scope))}
   ${b.role==='guardian'&&page==='access'&&!b.center?guardianShortcut:''}
   ${page==='schedule'&&!lesson?seasonLink(b):''}
   ${page==='schedule'&&b.role==='staff'&&b.matches.enabled?manageSquads:''}
   ${content}
   ${page==='schedule'&&schedule.length===40?'<p>Showing the next 40 events.</p>':''}
   ${page==='updates'?'<p>Latest 20 updates from the past 14 days. Shared with all linked families.</p>':''}
   ${button('Refresh','data-school-refresh')}</div>`
  bind()
  decorateSchool(dialog,prefs().crests?.[scope])
  const family=dialog.querySelector<HTMLButtonElement>('[data-guardian-hub]')
  const openGuardian=()=>{guardianOpen=true;notificationsOpen=false;reviewing=undefined;void load()}
  if(family)family.onclick=openGuardian
  bindFamilyCenter(dialog,b,action=>void load(action),openGuardian)
  bindReport(dialog,b,post=>read({intent:'practice',post}),(post,handle)=>{
   if(!live())return
   rollHandle=handle;selected=post;void load()
  })
  bindBrief()
  const hub=dialog.querySelector<HTMLButtonElement>('[data-season]')
  if(hub)hub.onclick=()=>{season='season';void load()}
  dialog.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(tab=>tab.onclick=()=>{
   if(tab.dataset.page==='roster'){squadsOpen=true;void load();return}
   if(tab.dataset.page==='season'){season='season';void load();return}
   page=tab.dataset.page as Page
   void load()
  })
  const permission=dialog.querySelector<HTMLButtonElement>('[data-permission]')
  const consent=dialog.querySelector<HTMLButtonElement>('[data-match-consent]')
  if(consent)consent.onclick=()=>{
   const enabled=!b.matches.consent
   if(confirm(enabled?'Allow staff, the athlete and linked guardians to see individual assignments, check-ins and results for this season?':'Stop new assignments and hide personal match records? Team totals will remain visible.'))
    void load({intent:'matchConsent',enabled})
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-match]').forEach(btn=>btn.onclick=()=>{
   match=btn.dataset.match
   void load()
  })
  const sharing=dialog.querySelector<HTMLButtonElement>('[data-sharing]')
  if(sharing)sharing.onclick=()=>{
   const enabled=!b.coaching.consent
   if(confirm(enabled?'Allow the coach and linked guardians to share this athlete’s practice records, including recent practices?':'Hide individual practice records for this athlete from the coach and family?'))
    void load({intent:'sharing',enabled})
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-practice]').forEach(btn=>btn.onclick=()=>{
   selected=btn.dataset.practice
   void load()
  })
  if(permission)permission.onclick=()=>void load({intent:'permission',enabled:!b.permission})
  const form=dialog.querySelector<HTMLFormElement>('.school-compose form')
  if(form)form.onsubmit=e=>{
   e.preventDefault()
   const data=new FormData(form),topic=String(data.get('topic')),request=crypto.randomUUID()
   if(page==='schedule'){
    const value=String(data.get('starts')),when=new Date(value)
    const local=new Date(when.getTime()-when.getTimezoneOffset()*60000)
    if(!Number.isFinite(when.getTime())||when.getTime()<=Date.now()||when>=new Date(b.expires)||
      when.getTime()>Date.now()+180*86400000||local.toISOString().slice(0,16)!==value.slice(0,16)){
     form.querySelector('[data-error]')!.textContent='Choose a valid future time within 180 days and before the season ends.'
     return
    }
    if(confirm('Add '+events[topic as keyof typeof events]+' on '+when.toLocaleString()+' for all linked families?'))
     void load({intent:'publish',topic:topic as keyof typeof events,request,starts:when.toISOString()})
   }else if(confirm('Share this update with all linked families?'))void load({intent:'publish',topic:topic as keyof typeof notices,request})
  }
  for(const p of b.posts){
   const card=dialog.querySelector<HTMLElement>(`[data-post="${p.id}"]`)
   if(!card)continue
   card.querySelectorAll<HTMLButtonElement>('[data-answer]').forEach(btn=>btn.onclick=()=>{
    const answer=btn.dataset.answer as keyof typeof answers
    if(answer!==p.answer)void load({intent:'reply',post:p.id,answer,revision:p.revision})
   })
   const ack=card.querySelector<HTMLButtonElement>('[data-ack]')
   const seen=card.querySelector<HTMLButtonElement>('[data-cancel-seen]')
   if(seen)seen.onclick=()=>void load({intent:'cancelSeen',post:p.id})
   if(ack)ack.onclick=()=>void load({intent:'ack',post:p.id})
   const cancel=card.querySelector<HTMLButtonElement>('[data-withdraw]')
   if(cancel)cancel.onclick=()=>{
    if(confirm(p.starts?'Cancel this event for every family?':'Withdraw this update for every family?'))void load({intent:'withdraw',post:p.id})
   }
  }
  dialog.scrollTop=0
  const target=focusId?dialog.querySelector<HTMLElement>(`[data-post="${focusId}"]`):null
  ;(target??dialog.querySelector<HTMLElement>('h1'))?.focus({preventScroll:true})
  if(target)target.scrollIntoView({block:'center'})
 }
 function clear(){
  stopAccess?.()
  stopAccess=undefined
  clearTimeout(timer)
  clearTimeout(expiry)
  serial++
  dialog.innerHTML=`<div class="family-home">${controls}<p role="status">Checking ${lesson?'lesson':'school'} access…</p></div>`
  bind()
 }
 function pausePractice(reason:'idle'|'unverified'){
  clear()
  const title=reason==='idle'?'Practice paused':'Practice records hidden'
  const detail=reason==='idle'?'Check access to see the latest shared records.':'We couldn’t confirm sharing permissions. Check your connection or review Family links.'
  dialog.innerHTML=`<div class="family-home">${controls}<h1 tabindex="-1">${title}</h1><p role="status">${detail}</p>${button('Check access','data-school-refresh')}</div>`
  bind()
  dialog.querySelector('h1')!.focus()
 }
 async function load(action:SchoolAction=squadsOpen?{intent:'squadRoster'}:match?{intent:'match',post:match}:selected?{intent:'practice',post:selected}:guardianOpen?{intent:'guardianActivity'}:{intent:season??(lesson===undefined?'overview':'center')},passive=false,previous?:SchoolBoard){
  if(!live())return
  if(passive){clearTimeout(timer);serial++}
  else if(!previous)clear()
  const n=serial
  try{
   let board=schoolBoard(await read(action),scope,action.intent)
   if(lesson!==undefined&&!centerIntent(action.intent)&&!guardianOpen&&!selected&&!match&&!season&&!squadsOpen&&live()&&n===serial){
    board=schoolBoard(await read({intent:'center'}),scope,'center')
   }
   if(!live()||n!==serial)return
   const delay=Date.parse(board.expires)-Date.now()
   if(board.role!==role||delay<=0)throw Error()
   if(board.center&&board.center.lesson!==lesson)throw Error()
   if(previous&&samePracticeAccess(previous,board))return
   stopAccess?.()
   stopAccess=undefined
   if(board.center&&role==='guardian')feedbackCount?.(board.center.feedback.length,scheduleAttention(board.posts).length)
   clearTimeout(expiry)
   expiry=setTimeout(()=>{if(live()&&n===serial)void load()},Math.min(delay,2147483647))
   const success={reply:'Family reply saved.',ack:'Update acknowledged.',publish:'Shared with linked families.',permission:'Permission updated.',withdraw:'Team updated.',overview:'',
    lineupConsent:'Reply sharing updated.',saveLineup:'Lineup saved. Families can view their own courts.',
    squadRoster:'',setSquad:'Season roster updated.',substitute:'Substitution saved.',
    setJersey:'Jersey number updated.',confirmCourt:'Review saved for your family.',
    arrival:'Check-in updated.',
    lockLineup:board.roster?.locked?'Lineup locked.':'Lineup unlocked.',
    week:'',season:'',practice:'',sharing:'Practice sharing updated.',plan:lesson?'Lesson plan saved.':'Team plan saved.',record:'Player update saved.',
    drillReport:'Check-in shared.',drillReply:'Feedback shared.',drillConsent:'Drill permission updated.',
    center:'',cancelSeen:'Cancellation acknowledged.',feedbackSeen:'Feedback marked as read.',openQuestion:'The team can vote for 72 hours.',closeQuestion:'Voting closed.',
    teamAnswer:'Your family vote is in.',teamPermission:'Practice question settings updated.',
    guardianActivity:'',guardianDecision:action.intent==='guardianDecision'&&action.enabled?'Your approval is saved.':'Check-in off.',
    guardianReport:'Report received by TenAceIQ. It will not appear in shared updates.',
    match:'',matchConsent:'Match sharing updated.',lineup:'Lineup saved.',game:'Score updated.',removeLine:'Court removed.',
    finish:'Final result added to season records.',reopen:'Match reopened. Finalize again after corrections.'}
   const recorded=action.intent==='record'
   const receipt=recorded?success.record+' · '+action.handle.slice(0,8).toUpperCase():success[action.intent]
   display(board,receipt,action,passive)
   const verify=practiceAccessRead(board)
   if(verify)stopAccess=watchPracticeAccess(dialog,async()=>{
    if(live()&&n===serial)await load(verify,false,board)
   },reason=>{if(live()&&n===serial)pausePractice(reason)})
  }catch(error){
   if(!live()||n!==serial)return
   if(previous){pausePractice('unverified');return}
   followUntil=0
   clearTimeout(timer)
   const detail=error instanceof Error&&error.message==='school_conflict'?
    ['drillReply','drillReport','drillConsent','guardianDecision'].includes(action.intent)?'The drill or its permissions changed. Refresh before trying again.':
    action.intent==='setJersey'?'The roster changed or that number is taken. Refresh and choose an available number.':
    action.intent==='confirmCourt'?'The assignment changed. Refresh to review your latest court.':
    action.intent==='arrival'||action.intent==='substitute'?'The court or check-in changed. Refresh before trying again.':
    squadsOpen?'The roster changed. Refresh before selecting players again.':
    match?'The lineup, eligibility, reply or score changed. Refresh to check the current match.':'Someone already changed this entry. Refresh to see the latest version.':
    guardianOpen?'Refresh to check access. For a safety concern, contact support@tenaceiq.com.':
    lesson?'Refresh to check your access. For help with a lesson link, contact support@tenaceiq.com.':
    'Refresh to check your access and the latest changes. If the link has ended, contact your school.'
   dialog.innerHTML=`<div class="family-home">${controls}<h1 tabindex="-1">Check ${lesson?'lesson':'school'} access</h1><p role="alert">${detail}</p>${button('Refresh','data-school-refresh')}</div>`
   bind()
   dialog.querySelector('h1')!.focus()
  }
 }
 void load()
 return {back:goBack,refresh:()=>{if(live())void load();else clear()},dispose:()=>{active=false;serial++;stopAccess?.();clearTimeout(expiry);clearTimeout(timer)}}
}
