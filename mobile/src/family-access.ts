import {CapacitorHttp} from '@capacitor/core'
import type {Session,SupabaseClient} from '@supabase/supabase-js'
import {familyState,safetyItems,type SafetyRequest,type FamilyChange,type FamilyState,type AgeChoice} from '../../lib/family-contract'
import {html} from './html'
import {nativeActionIcon} from './native-action-icons'
import {accountLinksHtml,bindAccountLinks} from './account-actions'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import type {SchoolRequest} from '../../lib/school-dashboard'
import {openSchoolDashboard} from './school-dashboard'
import {guardianPhone} from './guardian-phone'
import {bindRoundup} from './family-roundup'
import {refreshWorkspaces,saveWorkspaces,watchWorkspaces,workspaceState,updateFamilyFeedback} from './workspaces'
import {workspaceMenu} from './workspace-menu'
import {decorateSchool} from './school-crest'
import {bindDirectory,directoryControls,supervisedHeading,supervisedLinks} from './family-directory'
import {familyReference,familyReviewCard,familyReviewOrder} from './family-onboarding'

export async function familyRequest(session:Session,change?:FamilyChange|SafetyRequest|SchoolRequest){
 const options={url:'https://www.tenaceiq.com/api/mobile/family',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
  responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:12000}
 const response=change?await CapacitorHttp.post({...options,data:change}):await CapacitorHttp.get(options)
 if(response.status===409&&change?.action==='school')throw Error('school_conflict')
 if(response.status!==200||response.data?.ok!==true||response.data.owner!==session.user.id)throw Error('Unable to verify access')
 return response.data
}
export async function readFamily(session:Session,change?:FamilyChange):Promise<FamilyState>{
 return familyState(await familyRequest(session,change))
}

function focus(host:HTMLElement){
 const title=host.querySelector<HTMLElement>('h1,h2')
 title?.focus({preventScroll:true})
 if(!host.closest('dialog'))window.scrollTo(0,0)
}

function familyTitle(kicker:string,title:string,copy:string,action?:string){
 return `<header class="family-title"><div><small>${kicker}</small><h1 tabindex="-1">${title}</h1></div>${action??`<span aria-hidden="true">${nativeActionIcon('members')}</span>`}<p>${copy}</p></header>`
}
export function ageScreen(host:HTMLElement,choose:(band:AgeChoice)=>void,cancel:()=>void,existing=false){
 host.innerHTML=`<div class="family-home">${familyTitle('Your privacy','What’s your age range?','We use this to set your privacy and communication options. Your answer stays private.')}
 <form><fieldset><legend class="sr-only">Age range</legend>
 ${([['under13','Under 13'],['teen','13–17'],['adult','18 or older']] as const).map(([value,label])=>
  `<label class="age-choice"><input type="radio" name="band" value="${value}" required>${label}</label>`).join('')}
 </fieldset><p>${existing?'Check your choice before continuing. Contact support to correct it later.':'We don’t need your birthday.'}</p>
 <button disabled type="submit">Continue</button><button type="button" class="secondary" data-cancel>${existing?'Decide later':'Back'}</button></form>${accountLinksHtml}</div>`
 const form=host.querySelector('form')!
 form.onchange=()=>{form.querySelector('button')!.disabled=!form.checkValidity()}
 form.onsubmit=e=>{
  e.preventDefault()
  if(!form.checkValidity())return
  form.querySelector('button')!.disabled=true
  choose(new FormData(form).get('band') as AgeChoice)
 }
 form.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick=cancel
 bindAccountLinks(host)
 focus(host)
}

// Scope selection only chooses which board to request. The server verifies each read and write.
export function openFamily(client:SupabaseClient,owner:string,current:()=>boolean,trigger:HTMLElement,direct:string|{schedule:true}='',focusPost?:string,staffDirectory?:{closed:()=>void},showAlerts=false){
 const dialog=document.createElement('dialog')
 dialog.className='family-sheet'
 dialog.setAttribute('aria-label',workspaceState(owner).lessons?'Family links and supervised coaching':'Schools family links')
 document.body.append(dialog)
 dialog.showModal()
 let turn=0,closed=false
 let linkExpiry:ReturnType<typeof setTimeout>|undefined
 const valid=()=>!closed&&current()&&dialog.open
 let board:ReturnType<typeof openSchoolDashboard>|undefined
 let notifyRoundup:ReturnType<typeof bindRoundup>
 let entry:string|undefined,news=false
 let scopeId='',menu:(()=>void)|undefined
 const reset=()=>{menu?.();menu=undefined;scopeId='';board?.dispose();board=undefined;dialog.classList.remove('ws-school')}
 const close=()=>{
  if(closed)return
  closed=true
  clearTimeout(linkExpiry)
  unwatch();reset();dialog.close();dialog.remove()
  document.removeEventListener('visibilitychange',refresh)
  document.removeEventListener('family-update',received)
  staffDirectory?.closed()
  if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})
 }
 const unwatch=watchWorkspaces(()=>{
  if(!valid()||scopeId&&!workspaceState(owner).spaces.some(s=>s.id===scopeId))close()
  else if(scopeId){
   const {prefs}=workspaceState(owner)
   decorateSchool(dialog,prefs.crests?.[scopeId])
   const badge=dialog.querySelector<HTMLElement>('.ws-dock .school-count')
   if(badge)badge.hidden=prefs.quiet.includes(scopeId)
   const count=dialog.querySelector<HTMLElement>('[data-action-count]')
   if(count)count.hidden=prefs.quiet.includes(scopeId)
   const toggle=dialog.querySelector<HTMLButtonElement>('[data-badges]')
   if(toggle){
    toggle.setAttribute('aria-pressed',String(!prefs.quiet.includes(scopeId)))
    const lesson=workspaceState(owner).spaces.some(s=>s.id===scopeId&&s.lesson)
    toggle.textContent=(lesson?'Lesson':'School')+' badges · '+(prefs.quiet.includes(scopeId)?'Off':'On')
   }
  }
 })
 const back=()=>{reset();void load()}
 dialog.oncancel=event=>{event.preventDefault();if(board)board.back();else close()}
 const footer='<button type="button" class="secondary" data-close>Done</button>'
 const checking=()=>{
  clearTimeout(linkExpiry)
  dialog.innerHTML=`<div class="family-home"><p role="status">Checking family links…</p>${footer}</div>`
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=close
 }
 let busy=false
 async function load(change?:FamilyChange){
  if(!valid()||busy||document.hidden)return
  const visit=++turn
  const fresh=()=>visit===turn&&valid()&&!document.hidden
  busy=true
  checking()
  try{
   const session=(await client.auth.getSession()).data.session
   if(!fresh())return
   if(!session||session.user.id!==owner)throw Error()
   const state=await readFamily(session,change)
   if(!fresh())return
   refreshWorkspaces(owner,state)
   if(!fresh())return
   const access=workspaceState(owner)
   dialog.setAttribute('aria-label',access.lessons?'Family links and supervised coaching':'Schools family links')
   const offices=state.offices.filter(o=>!staffDirectory||!access.prefs.hidden.includes(o.id))
   const links=supervisedLinks(state,access.prefs.hidden,!!staffDirectory)
   // Office links are deliberately absent from the persisted workspace list.
   // Recheck the visible directory when its first permission expires.
   const expires=Math.min(...links.map(link=>Date.parse(link.expires)))
   if(Number.isFinite(expires))linkExpiry=setTimeout(()=>{if(valid()&&!board)void load()},Math.min(2147483647,Math.max(1,expires-Date.now()+1)))
   const staffLinks=links.filter(link=>link.role==='office')
   const approved=change?.action==='approve'?change.id:undefined
   const personal=familyReviewOrder(links,access.prefs.quiet,approved)
   const renderStaffCard=(link:FamilyState['links'][number])=>{
    const active=link.status==='linked'
    const caption=active?'Linked':link.status==='athlete'?'Waiting for athlete':'Waiting for guardian'
    const when=new Date(link.expires).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
    return `<article class="family-link" data-id="${link.id}" data-staff-link><small><span>${caption}</span> · Link ${link.id.slice(0,8).toUpperCase()}</small>${supervisedHeading(link)}
     ${link.lesson?'<p>Supervised lessons · Only this family and instructor have access. No private messages.</p>':''}
     ${active&&offices.some(o=>o.id===link.officeId)?`<button type="button" data-dir-open="${link.officeId}">Open ${link.lesson?'lesson':'team'} schedule</button>`:''}
     <p>${active?'Linked through':'Request expires'} ${html(when)}</p>
     <button type="button" class="secondary" data-end>${active?'Unlink accounts':'Cancel request'}</button></article>`
   }
   const familyCards=personal.map(link=>familyReviewCard(link,access.prefs.quiet.includes(link.id),link.id===approved,personal)).join('')
   const staffCards=staffLinks.length?directoryControls(staffLinks)+staffLinks.map(renderStaffCard).join(''):''
   const schools=offices.filter(o=>!o.lesson)
   const request=schools.length?`<form><h2>Link a family</h2><label>School<select name="office">${schools.map(o=>`<option value="${o.id}">${html(o.school)}</option>`).join('')}</select></label>
    <label>Athlete account<input name="athlete" autocomplete="off" type="email" maxlength="320" required></label>
    <label>Guardian account<input name="guardian" autocomplete="off" type="email" maxlength="320" required></label>
    <label class="age-choice"><input type="checkbox" required>I checked this relationship against school records.</label>
    <button type="submit">Request approvals</button></form>`:''
   const intro=personal.length?'Private chat stays off. Practice sharing is a separate choice.':'The athlete approves first, then the guardian confirms. Private messaging stays off.'
   dialog.innerHTML=`<div class="family-home family-review-list">${familyTitle('Supervised coaching',staffDirectory?'Supervised athletes':'Family links',intro,footer)}
    ${change?.action==='request'?'<p role="status">Request saved. Ask the athlete to open Family links in the app. Their guardian can confirm after the athlete approves.</p>':''}
    ${change?.action==='end'?'<p role="status">Family link removed.</p>':''}
    <div data-roundup></div>
    ${familyCards}
    ${offices.map(o=>`<button type="button" data-school="${o.id}">Manage ${html(o.school)}</button>`).join('')}
    ${staffLinks.some(l=>l.status!=='linked')?`<button type="button" class="secondary family-row" data-awaiting-link><span><strong>Review pending invitations</strong><span>Waiting for an athlete or guardian</span></span><span aria-hidden="true">›</span></button>`:''}
    ${staffCards}
    ${familyCards||staffCards?'':'<p>No family links yet. Ask your school or contact TenAceIQ support for supervised lessons.</p>'}
    ${request}<button type="button" class="secondary" data-refresh>Refresh links</button></div>`
   bindDirectory(dialog,staffLinks)
   notifyRoundup=bindRoundup(dialog.querySelector<HTMLElement>('[data-roundup]')!,personal,access.visible.map(s=>s.id),
    async scope=>{
     if(!fresh()||board||!workspaceState(owner).visible.some(s=>s.id===scope&&s.role==='guardian'))throw Error()
     return (await familyRequest(session,{action:'school',intent:'guardianActivity',scope})).board
    },(id,row)=>{
     if(!fresh()||board||!workspaceState(owner).visible.some(s=>s.id===id))return
     focusPost=row.post??row.update;news=!!row.update;entry=row.entry
     dialog.querySelector<HTMLButtonElement>(`[data-school="${id}"]`)?.click()
    })
   const waiting=staffLinks.filter(l=>l.status!=='linked')
   const jump=dialog.querySelector<HTMLButtonElement>('[data-awaiting-link]')
   if(jump&&waiting.length)jump.onclick=()=>{
    const search=dialog.querySelector<HTMLInputElement>('[data-dir-query]')
    if(search)search.value=''
    dialog.querySelector<HTMLButtonElement>('[data-dir-filter="pending"]')?.click()
    const card=dialog.querySelector<HTMLElement>(`[data-id="${waiting[0].id}"]`)
    if(card){card.tabIndex=-1;card.focus({preventScroll:true});card.scrollIntoView({block:'center'})}
   }
   dialog.querySelectorAll<HTMLButtonElement>('[data-dir-open]').forEach(btn=>btn.onclick=()=>{
    if(!btn.isConnected||!valid()||busy||board)return
    const target=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-school]')).find(b=>b.dataset.school===btn.dataset.dirOpen)
    target?.click()
   })
   dialog.querySelectorAll<HTMLButtonElement>('[data-school],[data-review-access]').forEach(btn=>btn.onclick=()=>{
    if(!btn.isConnected||!valid()||busy||board||document.hidden)return
    const scope=btn.dataset.school??btn.dataset.reviewAccess!
    const space=workspaceState(owner).spaces.find(s=>s.id===scope)
    if(!space||btn.dataset.reviewAccess&&space.role!=='guardian')return
    scopeId=scope
    dialog.classList.add('ws-school')
    const switcher=(button:HTMLElement)=>{
     menu=workspaceMenu(owner,button,{current:scope,links:back,select:id=>{
      if(!valid())return
      if(!id){close();return}
      direct=id;back()
     }})
    }
    board=openSchoolDashboard(dialog,scope,space.role,space.athlete??'',async action=>{
     const session=(await client.auth.getSession()).data.session
     if(!valid()||session?.user.id!==owner||!board||scope!==scopeId)throw Error()
     return (await familyRequest(session,{action:'school',scope,...action})).board
    },valid,back,close,switcher,()=>workspaceState(owner).prefs,async choice=>{
     if(!valid()||!board||scope!==scopeId)throw Error()
     const {prefs,spaces}=workspaceState(owner)
     if(Array.isArray(choice)){
      if(!spaces.some(s=>s.id===scope&&s.role==='guardian'))throw Error()
      await saveWorkspaces(owner,{...prefs,mutedTopics:{...prefs.mutedTopics,[scope]:choice}})
      return
     }
     const quiet=prefs.quiet.filter(id=>id!==scope)
     if(!choice)quiet.push(scope)
     await saveWorkspaces(owner,{...prefs,quiet})
    },focusPost,space.lesson,(count,calendar)=>updateFamilyFeedback(owner,scope,count,calendar),
    {canAcknowledge:space.calendarCount!==undefined,start:btn.dataset.reviewAccess?'access':news?'updates':'schedule',entry,
     showAlerts,phone:space.role==='guardian'?guardianPhone(client,owner,scope,()=>valid()&&scope===scopeId):undefined})
    showAlerts=false;entry=undefined;news=false
    focusPost=undefined
   })
   dialog.querySelectorAll<HTMLElement>('[data-id]').forEach(card=>{
    const id=card.dataset.id!
    const approve=card.querySelector<HTMLButtonElement>('[data-approve]')
    if(approve)approve.onclick=()=>{if(card.isConnected)void load({action:'approve',id})}
    card.querySelector<HTMLButtonElement>('[data-end]')!.onclick=()=>{
     if(!card.isConnected||busy||board||!valid())return
     const link=links.find(l=>l.id===id)!
     const action=link.status==='linked'?'Unlink accounts for':approve?'Decline this request for':'Cancel this request for'
     const ref=link.role==='office'?id.slice(0,8).toUpperCase():familyReference(link,personal)
     if(confirm(action+' '+link.school+(ref?' (link '+ref+')':'')+'? A new verified request is needed to reconnect.'))void load({action:'end',id})
    }
   })
   const form=dialog.querySelector('form')
   if(form)form.onsubmit=e=>{
    e.preventDefault()
    const fields=new FormData(form)
    void load({action:'request',office:String(fields.get('office')),athlete:String(fields.get('athlete')),guardian:String(fields.get('guardian')),checked:true})
   }
  }catch{
   if(!fresh())return
   dialog.innerHTML=`<div class="family-home"><h2 tabindex="-1">Check family links</h2><p role="alert">We couldn’t confirm that request. Check your connection and refresh. If the link is missing, check with your school office.</p><button data-refresh>Refresh links</button>${footer}</div>`
  }finally{
   busy=false
   // A return during an in-flight change needs one new read. Never replay the change.
   if(visit!==turn&&valid()&&!document.hidden)void load()
  }
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=close
  dialog.querySelector<HTMLButtonElement>('[data-refresh]')!.onclick=()=>void load()
  if(typeof direct!=='string'){
   direct=''
   const schedule=dialog.querySelector<HTMLDetailsElement>('[data-roundup] details')
   if(schedule){
    schedule.open=true
    dialog.scrollTop=0
    schedule.querySelector('summary')?.focus({preventScroll:true})
    return
   }
  }else if(direct){
   const target=direct
   direct=''
   const option=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-school]')).find(o=>o.dataset.school===target)
   if(option&&workspaceState(owner).visible.some(s=>s.id===target)){option.click();return}
   showAlerts=false
   const notice=document.createElement('p')
   notice.setAttribute('role','status')
   notice.textContent='This workspace is no longer available. Check your links or ask your school office.'
   dialog.querySelector('header')?.after(notice)
  }
  dialog.scrollTop=0
  focus(dialog)
 }
 void load()
 const refresh=()=>{
  if(document.hidden)menu?.()
  if(board)board.refresh()
  else if(document.hidden){turn++;checking()}
  else void load()
 }
 document.addEventListener('visibilitychange',refresh)
 function received(event:Event){
  const detail=(event as CustomEvent<{owner:string;scope:string}>).detail
  if(!valid()||document.hidden||detail?.owner!==owner)return
  if(!board){notifyRoundup?.(detail.scope);return}
  if(!scopeId||detail.scope!==scopeId)return
  const home=dialog.querySelector<HTMLElement>('.school-board')
  if(!home||home.querySelector('[data-family-reload]'))return
  // Avoid replacing an active editor or moving a reader back to the top.
  if(dialog.scrollTop<4&&!dialog.querySelector('details[open],form:focus-within,.school-roll,[data-confirmation]')&&
   (document.activeElement===dialog||document.activeElement?.tagName==='H1')){
   board.refresh()
   return
  }
  const notice=document.createElement('button')
  notice.type='button';notice.dataset.familyReload='';notice.className='family-reload'
  notice.textContent='New family update · Refresh'
  notice.onclick=()=>{if(valid()&&notice.isConnected)board?.refresh()}
  home.prepend(notice)
 }
 document.addEventListener('family-update',received)
 dialog.onclose=close
 return close
}

// Only replace the heading. Leave the athlete's current drill and progress intact.
export function showPrivateCoachNotice(host:HTMLElement,moveFocus=true){
 const links=host.querySelector<HTMLElement>('[data-private-links]')
 const header=host.querySelector<HTMLElement>('.family-home > .family-title')
 if(!links||!header)return
 if(!header.hasAttribute('data-coach-notice')){
  header.insertAdjacentHTML('beforebegin',familyTitle('Your privacy','Coach invitation',''))
  const notice=header.previousElementSibling as HTMLElement
  notice.dataset.coachNotice=''
  header.remove()
  const dismiss=document.createElement('button')
  const review=document.createElement('button')
  review.type='button';review.dataset.reviewFamily=''
  review.onclick=()=>{if(!links.hidden&&notice.isConnected)links.click()}
  notice.append(review)
  dismiss.type='button';dismiss.className='secondary';dismiss.textContent='Back to practice'
  dismiss.onclick=()=>{notice.replaceWith(header);focus(host)}
  notice.append(dismiss)
 }
 const review=host.querySelector<HTMLButtonElement>('[data-review-family]')!
 review.hidden=links.hidden
 review.textContent=links.hidden?'':'Review family links'
 host.querySelector('[data-coach-notice] p')!.textContent=links.hidden
  ?'Only adults can accept private coach invitations. Ask a parent or guardian about coaching options.'
  :'Only adults can accept private coach invitations. For supervised coaching, review Family links with your guardian.'
 if(moveFocus)focus(host)
}

export function privateHome(host:HTMLElement,band:FamilyState['band']|'offline',account:()=>void,retry:()=>void,signOut:()=>void,family:()=>void,identity:()=>Session|null){
 const teen=band==='teen',unknown=band==='unknown'||band==='offline'
 const title=teen?'Your practice':band==='offline'?'Check your connection':band==='unknown'?'Your privacy':'Account help'
 const intro=teen?'Solo drills and progress stay private. Personal chats, invitations and meetups are off.':
  band==='offline'?'We couldn’t check your privacy settings. Try again when you’re connected.':
  band==='unknown'?'Choose your age range to set up your tennis tools. Communication stays off until then.':
  'This account is restricted. Contact support for help with your information or an incorrect age range.'
 const drills=LEVEL_UP_CARDS.filter(c=>c.category==='solo-drill'&&!c.equipment.includes('partner')).slice(0,5)
 host.innerHTML=`<div class="family-home">${familyTitle('TenAceIQ · Private',title,intro)}
 ${unknown?'<button data-retry>'+ (band==='offline'?'Try again':'Choose age range')+'</button>':''}
 ${teen?`<div data-private-links hidden></div>
 <section><h2>Solo drills</h2><p role="status" data-progress></p>${drills.map(d=>`<details><summary>${html(d.title)} · ${d.durationMinutes} min</summary>
 <p>${html(d.tennisGoal)}</p><ol>${d.routine.map(step=>'<li>'+html(step)+'</li>').join('')}</ol>
 ${d.safetyNote?'<p>'+html(d.safetyNote)+'</p>':''}<label class="age-choice"><input type="checkbox">Completed this session</label></details>`).join('')}</section>`:''}
 <div data-earlier><button class="secondary" data-safety>Report or block a past message</button></div>
 <button class="secondary" data-settings>Account &amp; deletion</button>
 <button class="secondary" data-logout>Log out</button>${accountLinksHtml}</div>`
 const bind=(key:string,handler:()=>void)=>{const btn=host.querySelector<HTMLButtonElement>('[data-'+key+']');if(btn)btn.onclick=handler}
 const links=host.querySelector<HTMLElement>('[data-private-links]')
 if(links)links.onclick=family
 bind('retry',retry);bind('settings',account);bind('logout',signOut)
 const prior=host.querySelector<HTMLElement>('[data-earlier]')!
 async function history(intent:SafetyRequest['intent']='read',id?:string){
  const session=identity()
  if(!session||!prior.isConnected)return
  prior.innerHTML='<p role="status">Checking earlier chats…</p>'
  try{
   if(intent!=='read'){
    await familyRequest(session,{action:'safety',intent,id})
    if(!prior.isConnected||!identity())return
   }
   const items=safetyItems((await familyRequest(session,{action:'safety',intent:'read'})).items)
   if(!prior.isConnected||!identity())return
   const status=intent==='read'?'':intent==='leave'?'Group left.':intent==='block'?'Player blocked.':intent==='report'?'Report sent.':'Report sent and player blocked.'
   prior.innerHTML=`<section><h2 tabindex="-1">Earlier chats</h2><p role="status">${status}</p>
   <p>${items.length?'Choose a sender and time. A safety report sends that message privately to TenAceIQ.':'No earlier messages available.'} Contact support for older messages. If you’re in danger, call local emergency services.</p>
   ${items.map(item=>`<details data-id="${item.id}"><summary>${html(item.name)} · ${html(new Date(item.when).toLocaleString())}</summary>
    ${item.reported?'<p>Reported</p>':'<button data-action="report">Report youth safety concern</button>'}
    ${!item.reported&&!item.blocked?'<button data-action="report_block">Report and block</button>':''}
    ${item.blocked?'<p>Blocked</p>':'<button class="secondary" data-action="block">Block player</button>'}
    ${item.canLeave?'<button class="secondary" data-action="leave">Leave this group</button>':''}</details>`).join('')}</section>`
   prior.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>b.onclick=()=>{
    if(b.dataset.action==='leave'&&!confirm('Leave the group? You’ll lose access to its earlier messages.'))return
    void history(b.dataset.action as SafetyRequest['intent'],b.closest('details')!.dataset.id)
   })
   prior.querySelector('h2')!.focus()
  }catch{
   prior.innerHTML='<p role="alert">Couldn’t confirm earlier chat activity.</p><button type="button" class="secondary">Check earlier chats</button>'
   prior.querySelector('button')!.onclick=()=>void history()
  }
 }
 bind('safety',()=>void history())
 if(teen){
  const count=()=>{host.querySelector('[data-progress]')!.textContent=host.querySelectorAll('input:checked').length+' of '+drills.length+' complete this session'}
  host.querySelectorAll('input').forEach(el=>el.onchange=count)
  count()
 }
 bindAccountLinks(host)
 focus(host)
}
