import type {SchoolBoard} from '../../lib/school-dashboard'
import {guardianWeekCard,needsChoice} from './guardian-week'
import {guardianProgress} from './coaching-report'
import {bindFamilyNotifications,type FamilyNotifications} from './guardian-notifications'
import {concerns,isConcern,type GuardianAction,type GuardianRecord} from '../../lib/school-guardian'
import {attendance,drills,cues,medals,drillReports} from '../../lib/school-practice'
import {repliesFor} from './school-drill-checkin'
import {html} from './html'
import {nativeActionIcon} from './native-action-icons'

export const guardianShortcut=`<button type="button" class="secondary guardian-shortcut" data-guardian-hub>
 <span aria-hidden="true">${nativeActionIcon('members')}</span><span><strong>Family activity</strong>
 <span>Check-ins, permissions &amp; safety</span></span><span aria-hidden="true">›</span></button>`

const date=(when:string)=>html(new Date(when).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))
const stamp=(when:string)=>`<time datetime="${html(when)}">${date(when)}</time>`
function activityCard(row:GuardianRecord,starts:string,lesson=false){
 const u=row.followUp,waiting=needsChoice(row)
 const title=row.drill!=='none'?drills[row.drill]:lesson?'Lesson recap':'Practice recap'
 const status=waiting?'Your choice':row.declined?'Check-in off':!u?'Practice':!u.allowed?'Waiting for permission':
  u.response?'Coach replied':u.report?drillReports[u.report]:'Check-in on'
 return `<article class="guardian-entry" data-entry="${row.post}" tabindex="-1" aria-labelledby="recap-${row.post}">
  <div class="guardian-stamp">${stamp(starts)}<strong>${status}</strong></div>
  <h3 id="recap-${row.post}">${title}</h3>
  <p>Attendance · ${attendance[row.attendance]}</p>
  ${row.cue==='none'?'':`<p><b>Coach’s cue</b> · ${cues[row.cue]}</p>`}
  ${row.medal==='none'?'':`<p class="guardian-medal">★ ${medals[row.medal]}</p>`}
  ${u?.report?`<div class="guardian-step"><small>Athlete · ${stamp(u.reportedAt!)}</small><strong>${drillReports[u.report]}</strong></div>`:''}
  ${u?.response?`<div class="guardian-step"><small>Coach · ${stamp(u.respondedAt!)}</small><strong>${repliesFor(lesson)[u.response]}</strong></div>`:''}
  ${u?.consent&&!u.allowed?'<p>Waiting for the other linked guardians to approve this check-in.</p>':''}
  ${waiting?`<p>Allow one athlete check-in and one coach reply? The athlete, coach and all linked guardians can see both.</p>
    <div class="guardian-options"><button type="button" data-decision="on">Allow</button><button type="button" class="secondary" data-decision="off">Keep off</button></div>`:
    u?`<button type="button" class="secondary" data-decision="${u.consent?'off':'on'}">${u.consent?'Turn off check-in':'Allow check-in'}</button>`:''}
  <button type="button" class="secondary guardian-link" data-open-session>View practice <span aria-hidden="true">›</span></button>
 </article>`
}
type Callbacks={
 alerts:FamilyNotifications
 entry?:string
 lesson?:boolean
 reviewing:boolean|undefined
 onTab:(waiting:boolean)=>void
 submit:(change:GuardianAction)=>void
 openPractice:(post:string)=>void
 permissions:()=>void
 badges:(enabled:boolean)=>Promise<void>
}
export function showGuardianActivity(host:HTMLElement,b:SchoolBoard,athlete:string,badges:boolean,message:string,actions:Callbacks){
 if(!b.guardianActivity||b.role!=='guardian')throw Error('Guardian access unavailable')
 const {items,pending}=b.guardianActivity
 const badgeLabel=actions.lesson?'Lesson badges':'School badges'
 const provider=actions.lesson?'instructor':'school'
 const review=items.filter(needsChoice),history=items.filter(item=>!needsChoice(item))
 const openTopics=Object.keys(concerns).filter(isConcern).filter(topic=>!pending.includes(topic))
 host.innerHTML=`<header class="school-mast guardian-mast">
   <small>${html(b.school)}</small><h1 tabindex="-1">Family activity</h1>
   ${athlete?' <p>Athlete · '+html(athlete)+'</p>':''}</header>
   ${message?`<p class="school-confirmed" role="status" tabindex="-1" data-confirmation>${html(message)}</p>`:''}
   <details class="guardian-notifications" data-family-notifications></details>
   ${guardianWeekCard(b,!!actions.lesson)}
   ${guardianProgress(b)}
   <details class="guardian-tools"><summary>Communication settings</summary>
    <p>${b.athleteReplies?'Athlete RSVPs on':'Guardian RSVPs only'} · Practice records ${b.coaching.shared?'on':'off'}</p>
    <button type="button" class="secondary" data-permissions>Manage permissions</button>
    <button type="button" class="secondary" aria-pressed="${badges}" data-badges>${badgeLabel} · ${badges?'On':'Off'}</button>
    <p role="status" data-badge-status>Controls update counts for this ${provider} on this device.</p>
   </details>
   <details class="guardian-tools"><summary>Report a safety concern</summary>
    <p>TenAceIQ reviewers receive your sign-in email, the ${provider} name and the category you select. Reports stay out of shared updates.</p>
    <p>This queue is not monitored for emergencies.</p>
    ${pending.length?`<p>Awaiting review · ${pending.map(topic=>concerns[topic]).join(' · ')}</p>`:''}
    ${openTopics.length?`<form data-concern><label>Concern<select name="topic" required>
     <option value="">Choose a category</option>${openTopics.map(topic=>`<option value="${topic}">${concerns[topic]}</option>`).join('')}</select></label>
     <button type="submit" class="secondary">Send private report</button></form>`:''}
   </details>
   ${b.coaching.shared?`<h2>Last 14 days</h2><div class="guardian-tabs" role="group" aria-label="Practice activity">
    <button type="button" class="secondary" data-review>Review · ${review.length}</button>
    <button type="button" class="secondary" data-history>History · ${history.length}</button>
    </div><div data-activity-list></div>`:
    `<section><h2>Practice records are off</h2><p>Coaching access and permission from all linked guardians are required to show individual records.</p>
     <button type="button" class="secondary" data-permissions>Review access</button></section>`}`
 host.querySelectorAll<HTMLButtonElement>('[data-permissions]').forEach(btn=>btn.onclick=actions.permissions)
 const toggle=host.querySelector<HTMLButtonElement>('[data-badges]')!
 toggle.onclick=async()=>{
  toggle.disabled=true
  const status=host.querySelector<HTMLElement>('[data-badge-status]')!
  const enabled=toggle.getAttribute('aria-pressed')!=='true'
  try{
   await actions.badges(enabled)
   toggle.setAttribute('aria-pressed',String(enabled))
   toggle.textContent=badgeLabel+' · '+(enabled?'On':'Off')
   status.textContent='Saved on this device. Your updates are still available.'
  }catch{status.textContent='Couldn’t save your choice. Refresh and try again.'}
  finally{toggle.disabled=false}
 }
 const form=host.querySelector<HTMLFormElement>('[data-concern]')
 if(form)form.onsubmit=e=>{
  e.preventDefault()
  const topic=new FormData(form).get('topic')
  if(isConcern(topic)&&confirm(`Send “${concerns[topic]}” to TenAceIQ with your ${provider} name and sign-in email?`))
    actions.submit({intent:'guardianReport',topic})
 }
 const list=host.querySelector<HTMLElement>('[data-activity-list]')
 const openEntry=(post:string)=>{
  if(!list||!host.isConnected||document.hidden)return
  const item=items.find(row=>row.post===post)
  if(!item)return false
  draw(needsChoice(item))
  const target=list.querySelector<HTMLElement>(`[data-entry="${item.post}"]`)
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'center'})
  return !!target
 }
 bindFamilyNotifications(host,b,!!actions.lesson,actions.alerts,openEntry)
 host.querySelector<HTMLElement>('[data-action-count]')!.hidden=!badges
 if(!list)return
 const reviewButton=host.querySelector<HTMLButtonElement>('[data-review]')!
 const historyButton=host.querySelector<HTMLButtonElement>('[data-history]')!
 const draw=(waiting:boolean)=>{
  actions.onTab(waiting)
  reviewButton.setAttribute('aria-pressed',String(waiting))
  historyButton.setAttribute('aria-pressed',String(!waiting))
  const rows=waiting?review:history
  list.innerHTML=rows.length?rows.map(item=>activityCard(item,b.coaching.recent.find(p=>p.post===item.post)!.starts,actions.lesson)).join(''):
   `<section><h2>${waiting?'All caught up':'No recent activity'}</h2>
   <p>${waiting?'New drill approvals will appear here.':'Coaching cues, awards and reviewed drills will appear here.'}</p></section>`
  list.querySelectorAll<HTMLElement>('[data-entry]').forEach((card,index)=>{
   const {post,revision,drill,followUp}=rows[index]
   card.querySelector<HTMLButtonElement>('[data-open-session]')!.onclick=()=>actions.openPractice(post)
   card.querySelectorAll<HTMLButtonElement>('[data-decision]').forEach(btn=>btn.onclick=()=>{
    const enabled=btn.dataset.decision==='on'
    const question=enabled?'Allow one athlete check-in and one coach reply visible to all linked guardians?':
      followUp?.consent?'Hide this check-in and stop replies? Earlier updates return if all guardians allow it again.':'Keep this drill off? You can allow it later in History.'
    if(confirm(`${drills[drill]}\n\n${question}`))actions.submit({intent:'guardianDecision',post,revision,enabled})
   })
  })
 }
 reviewButton.onclick=()=>draw(true)
 historyButton.onclick=()=>draw(false)
 host.querySelectorAll<HTMLButtonElement>('[data-week-entry]').forEach(button=>button.onclick=()=>{
  if(!button.isConnected)return
  openEntry(button.dataset.weekEntry!)
 })
 if(actions.entry&&openEntry(actions.entry))return true
 draw(actions.reviewing!==false&&review.length>0)
}
