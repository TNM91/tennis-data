import {events,notices,type SchoolBoard,type SchoolPost} from '../../lib/school-dashboard'
import {drills} from '../../lib/school-practice'
import {guardianTopics,type GuardianTopic} from './workspaces'
import {guardianWeek} from './guardian-week'
import {bindGuardianPhone,type PhonePreference} from './guardian-phone'
import {html} from './html'
import {nativeActionIcon} from './native-action-icons'
import websiteUi from '../generated/website-ui.json'
import './guardian-notifications.css'

type Alert={
 topic:GuardianTopic; title:string; detail:string; at:number
 target:{post:SchoolPost}|{entry:string}
}
type Snapshot=Pick<SchoolBoard,'role'|'guardianActivity'|'posts'|'coaching'>
export type FamilyNotifications={
 phone?:PhonePreference
 open:boolean; muted:GuardianTopic[]
 save:(muted:GuardianTopic[])=>Promise<void>
 expanded:(open:boolean)=>void
 visit:(post:SchoolPost)=>void
}
const labels={schedule:'Schedule & updates',approvals:'Drill approvals',attendance:'Missed sessions',feedback:'Coach feedback'}
const titles={...events,...notices}

// Rebuild from the authorized activity view. A badge indicates an outstanding
// action, never a read receipt or a count of absences.
export function familyNotifications(b:Snapshot,lesson:boolean,now=new Date()){
 const week=guardianWeek(b,now)
 const cancellations:Alert[]=[],updates:Alert[]=[],requests:Alert[]=[],recent:Alert[]=[]
 if(!week)return {actions:[],recent}
 for(const post of b.posts){
  const at=Date.parse(post.starts??post.posted)
  if(!post.starts){
   if(!lesson&&!post.seen&&!post.cancelled)updates.push({topic:'schedule',title:'Team update',detail:titles[post.topic],at,target:{post}})
  }else if(post.cancelled){
   if(!post.seen)cancellations.push({topic:'schedule',title:lesson?'Lesson cancelled':titles[post.topic]+' cancelled',detail:'Review cancellation',at,target:{post}})
  }else if(!post.answer&&at>week.time){
   requests.push({topic:'schedule',title:lesson?'Lesson':titles[post.topic],detail:'RSVP needed',at,target:{post}})
  }
 }
 cancellations.sort((a,b)=>a.at-b.at)
 updates.sort((a,b)=>b.at-a.at)
 requests.sort((a,b)=>a.at-b.at)
 const approvals:Alert[]=week.review.map(({item,at})=>({topic:'approvals',title:'Review drill check-in',
  detail:drills[item.drill],at,target:{entry:item.post}}))
 for(const {item,at} of week.recent){
  if(item.attendance==='away')recent.push({topic:'attendance',title:lesson?'Missed lesson':'Missed practice',
   detail:'Marked absent',at,target:{entry:item.post}})
 }
 for(const {item,at,title,reply} of week.feedback){
  recent.push({topic:'feedback',title:reply?'Coach replied':'Coach feedback',detail:title,at,target:{entry:item.post}})
 }
 return {actions:[...cancellations,...requests,...approvals,...updates],recent:recent.sort((a,b)=>b.at-a.at)}
}

export function bindFamilyNotifications(host:HTMLElement,b:SchoolBoard,lesson:boolean,options:FamilyNotifications,openEntry:(id:string)=>void){
 if(b.role!=='guardian'||!b.guardianActivity)return
 const root=host.querySelector<HTMLDetailsElement>('[data-family-notifications]')!
 const activity=familyNotifications(b,lesson)
 let muted=options.muted
 let reveal=false
 const stamp=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 const enabled=(item:Alert)=>!muted.includes(item.topic)
 root.innerHTML=`<summary><span class="gn-bell" aria-hidden="true">${websiteUi.icons.alerts}</span>Notifications
  <span class="gn-count" data-action-count></span><span class="gn-caret" aria-hidden="true">${nativeActionIcon('down')}</span></summary>
  <details class="gn-filter"><summary>${nativeActionIcon('settings')} Customize list</summary>
   <form><p>Choose what appears here for this athlete on this device. Weekly recaps and badges stay separate.</p>
   ${guardianTopics.map(topic=>`<label><input type="checkbox" role="switch" name="${topic}" ${muted.includes(topic)?'':'checked'}>${html(labels[topic])}</label>`).join('')}
   <button type="submit" class="secondary">Save choices</button></form></details>
  <p role="status" data-filter-status></p>
  ${options.phone?`<details class="gn-filter gn-phone" data-guardian-phone>
   <summary>${nativeActionIcon('phone')} Phone alerts</summary>
   <p>Get ${lesson?'lesson updates':'schedule changes, team updates'} and coach feedback for this athlete, even when filtered out of your list.</p>
   <div class="gn-preview"><strong>TenAceIQ</strong><span>Open the app to review an update.</span></div>
   <p>Names and details stay in the app.</p>
   <p role="status" data-phone-state></p><button type="button" data-phone-action disabled>Checking…</button>
  </details>`:''}
  <button type="button" class="secondary gn-reveal" data-reveal-filtered hidden></button>
  <div data-notification-list></div>`
 if(options.phone)bindGuardianPhone(root.querySelector<HTMLDetailsElement>('[data-guardian-phone]')!,options.phone)
 const count=root.querySelector<HTMLElement>('[data-action-count]')!
 const list=root.querySelector<HTMLElement>('[data-notification-list]')!
 const status=root.querySelector<HTMLElement>('[data-filter-status]')!
 const filtered=root.querySelector<HTMLButtonElement>('[data-reveal-filtered]')!
 const form=root.querySelector('form')!
 const draw=()=>{
  const visibleActions=activity.actions.filter(enabled),visibleRecent=activity.recent.filter(enabled)
  const hidden=activity.actions.length+activity.recent.length-visibleActions.length-visibleRecent.length
  filtered.hidden=!hidden
  filtered.textContent=reveal?'Return to my filters':`Show ${hidden} filtered update${hidden===1?'':'s'}`
  // Looking at a phone alert must not change saved filters or badge counts.
  count.textContent=visibleActions.length?String(visibleActions.length):''
  count.setAttribute('aria-label',visibleActions.length+' to review')
  if(!root.open){list.replaceChildren();return}
  const actions=reveal?activity.actions:visibleActions,recent=reveal?activity.recent:visibleRecent
  const group=(title:string,rows:Alert[])=>{
   if(!rows.length)return ''
   const row=(item:Alert)=>`<button type="button" class="secondary gn-row" data-topic="${item.topic}">
    <span><strong>${html(item.title)}</strong><span>${html(item.detail)}</span><time datetime="${new Date(item.at).toISOString()}">${html(stamp.format(item.at))}</time></span>
    <span aria-hidden="true">›</span></button>`
   return `<h2>${title}</h2>${rows.slice(0,3).map(row).join('')}${rows.length>3?`<details><summary>Show ${rows.length-3} more</summary>${rows.slice(3).map(row).join('')}</details>`:''}`
  }
  list.innerHTML=group('Needs attention',actions)+group('Last 7 days',recent)||
   `<p>${hidden?'Your filters hide these updates. You can view them once without changing your settings.':'All caught up. No recent updates.'}</p>`
  const rows=[...actions,...recent]
  list.querySelectorAll<HTMLButtonElement>('[data-topic]').forEach((button,i)=>button.onclick=()=>{
   if(!button.isConnected||!root.open||document.hidden)return
   const {target}=rows[i]
   if('post' in target)options.visit(target.post)
   else openEntry(target.entry)
  })
 }
 root.open=options.open
 filtered.onclick=()=>{
  if(!root.open||!root.isConnected||filtered.hidden)return
  reveal=!reveal
  draw()
 }
 root.ontoggle=()=>{
  if(!root.isConnected)return
  if(!root.open)reveal=false
  options.expanded(root.open)
  draw()
 }
 draw()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(form.inert||!root.isConnected)return
  const data=new FormData(form)
  const next=guardianTopics.filter(topic=>!data.has(topic))
  const badge=host.querySelector<HTMLButtonElement>('[data-badges]')!
  if(badge.disabled)return
  form.inert=true;badge.disabled=true;status.textContent=''
  try{
   await options.save(next)
   if(!root.isConnected)return
   muted=next
   reveal=false
   draw()
   const settings=root.querySelector<HTMLDetailsElement>('.gn-filter')!
   settings.open=false
   settings.querySelector('summary')?.focus({preventScroll:true})
   status.textContent='Notification choices saved on this device.'
  }catch{
   for(const topic of guardianTopics)form.querySelector<HTMLInputElement>(`[name="${topic}"]`)!.checked=!muted.includes(topic)
   status.textContent='Couldn’t save. Your previous choices still apply.'
  }finally{form.inert=false;badge.disabled=false}
 }
}
