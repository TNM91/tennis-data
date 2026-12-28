import {html} from './html'
import {nativeActionIcon} from './native-action-icons'
import {bindCrest,crestEditor,crestHtml,readCrest} from './school-crest'
import {familyAlertCount,roleTitle,saveWorkspaces,watchWorkspaces,workspaceState,type SchoolSpace} from './workspaces'
import websiteUi from '../generated/website-ui.json'
import './workspace-menu.css'

const detail=(s:SchoolSpace)=>s.lesson&&s.role==='staff'?'Instructor':roleTitle[s.role]+(s.role==='guardian'?' · '+s.athlete:'')
export function switchHeader(brand:HTMLElement,owner:string,open:(button:HTMLButtonElement)=>void){
 const existing=brand.closest<HTMLButtonElement>('[data-switch-workspace]')
 const {visible,prefs}=workspaceState(owner)
 if(!visible.length){
  existing?.replaceWith(brand)
  return
 }
 const button=existing??document.createElement('button')
 const alerts=visible.some(s=>familyAlertCount(s)&&!prefs.quiet.includes(s.id))
 const schedule=visible.some(s=>s.calendarCount&&!prefs.quiet.includes(s.id))
 button.toggleAttribute('data-family-alert',alerts)
 button.setAttribute('aria-label','Switch workspace · Personal Tennis'+(schedule?' · New family updates':alerts?' · New coach feedback':''))
 if(existing)return
 button.type='button';button.dataset.switchWorkspace=''
 button.setAttribute('aria-haspopup','dialog')
 button.innerHTML='<span aria-hidden="true">'+nativeActionIcon('down')+'</span>'
 brand.replaceWith(button);button.prepend(brand)
 button.onclick=()=>open(button)
}

type MenuActions={select:(scope:string)=>void;links:()=>void;current?:string;settings?:boolean;demo?:()=>void}
export function workspaceMenu(owner:string,trigger:HTMLElement,actions:MenuActions){
 if(!workspaceState(owner).available||document.querySelector('.ws-menu[open]'))return
 const dialog=document.createElement('dialog')
 dialog.className='ws-menu'
 dialog.setAttribute('aria-labelledby','ws-title')
 document.body.append(dialog)
 let settings=!!actions.settings,saving=false
 const unwatch=watchWorkspaces(()=>{
  const access=workspaceState(owner)
  if(!access.available||!access.spaces.length||actions.current&&!access.spaces.some(s=>s.id===actions.current))close()
  else if(!saving)render()
 })
 const close=()=>{
  unwatch();dialog.close();dialog.remove()
  if(trigger.isConnected)trigger.focus({preventScroll:true})
 }
 const choose=(id:string)=>{
  if(id&&!workspaceState(owner).visible.some(s=>s.id===id))return
  close()
  if(id!==(actions.current??''))actions.select(id)
 }
 const render=()=>{
  const {spaces,visible,pending,prefs,band}=workspaceState(owner)
  const staff=spaces.filter(s=>s.role==='staff')
  const crests=Object.fromEntries(staff.map(s=>[s.id,readCrest(prefs.crests?.[s.id])]))
  const row=(s?:SchoolSpace)=>{
   const id=s?.id??'',current=id===(actions.current??'')
   const alerts=s&&familyAlertCount(s)&&!prefs.quiet.includes(id)?' · '+familyAlertCount(s)+(s.calendarCount?' to review':' new feedback'):''
   return `<button type="button" data-space="${id}" data-palette="${crests[id]?.color??'royal'}" ${current?'aria-current="true"':''}>
    ${s?crestHtml(s.school,crests[id]):'<span class="ws-lab" aria-hidden="true">'+websiteUi.icons.lab+'</span>'}
    <span><strong>${s?html(s.school):'Personal Tennis'}</strong><small>${s?html(detail(s))+alerts:band==='teen'?'Private practice':'Your game, teams & chats'}</small></span>
    <span aria-hidden="true">${current?'✓':'›'}</span></button>`
  }
  const option=(s:SchoolSpace,key:string,name:string,checked:boolean)=>`<label>
    <input type="checkbox" role="switch" data-choice="${key}" ${checked?'checked':''}><span>${name}</span></label>`
  const controls=(s:SchoolSpace)=>`<fieldset data-school-options="${s.id}">
    <legend>${html(s.school)}<small>${html(detail(s))}</small></legend>
    ${option(s,'show','Show in switcher',!prefs.hidden.includes(s.id))}
    ${band==='adult'?option(s,'calendar','Show dates in personal calendar',prefs.calendar.includes(s.id)):''}
    ${option(s,'alerts','Show in-app update badges',!prefs.quiet.includes(s.id))}
    ${s.role==='staff'?crestEditor(s.school,crests[s.id]):''}
    </fieldset>`
  dialog.innerHTML=`<div class="ws-inner">
   <div class="ws-menu-top"><div><small>TenAceIQ</small><h1 tabindex="-1" id="ws-title">${settings?'Workspaces':'Switch workspace'}</h1></div>
    <button type="button" class="secondary" data-ws-close>${settings&&!actions.settings?'Back':'Done'}</button></div>
   ${settings?`<form>
     <label>Open on launch<select name="start"><option value="">Personal Tennis</option>
     ${spaces.map(s=>`<option value="${s.id}" ${s.id===prefs.start?'selected':''}>${html(s.school+' · '+detail(s))}</option>`).join('')}</select></label>
     ${spaces.map(controls).join('')}
     <p>Applies to this device. Hiding a school keeps your access${band==='adult'?' and removes its dates from your personal calendar':''}.</p>
     <p role="alert" hidden></p><button type="submit">Save preferences</button></form>`:
     `<div class="ws-options">${row()}${visible.map(row).join('')}</div>`}
   ${pending||settings?`<button class="secondary" data-ws-links>${pending?'Review family links':'Manage family links'}</button>`:''}
   ${!settings&&spaces.length?'<button class="secondary" data-ws-settings>'+nativeActionIcon('settings')+' Workspace settings</button>':''}
   ${settings&&actions.demo?'<button class="secondary" data-ws-demo>Try fictional team demo</button>':''}
   </div>`
  const on=(attr:string,fn:()=>void)=>dialog.querySelector('[data-ws-'+attr+']')?.addEventListener('click',()=>{if(!saving)fn()})
  on('close',()=>{if(settings&&!actions.settings){settings=false;render()}else close()})
  on('settings',()=>{settings=true;render()})
  on('links',()=>{close();actions.links()})
  on('demo',()=>{close();actions.demo?.()})
  dialog.querySelectorAll<HTMLButtonElement>('[data-space]').forEach(b=>b.onclick=()=>choose(b.dataset.space!))
  const form=dialog.querySelector('form')
  if(form){
   const start=form.querySelector<HTMLSelectElement>('[name=start]')!
   for(const s of staff)bindCrest(form.querySelector(`[data-school-options="${s.id}"]`)!,s.school,crests[s.id])
   const get=(id:string,key:string)=>form.querySelector<HTMLInputElement>(`[data-school-options="${id}"] [data-choice="${key}"]`)
   const sync=()=>{
    for(const {id} of spaces){
     const hidden=!get(id,'show')!.checked
     if(hidden&&start.value===id)start.value=''
     const option=start.querySelector<HTMLOptionElement>(`[value="${id}"]`)!
     option.disabled=hidden
     for(const key of ['calendar','alerts']){
      const input=get(id,key)
      if(input)input.disabled=hidden
     }
    }
   }
   form.onchange=sync;sync()
   form.onsubmit=async e=>{
    e.preventDefault()
    if(saving)return
    const list=(key:string,checked:boolean)=>spaces.map(s=>s.id).filter(id=>get(id,key)?.checked===checked)
    if(form.querySelector('[data-preparing]')){
     const alert=form.querySelector<HTMLElement>('[role=alert]')!
     alert.hidden=false;alert.textContent='Wait for the school crest to finish preparing, then save.'
     return
    }
    const next={...prefs,hidden:list('show',false),start:start.value,calendar:list('calendar',true),quiet:list('alerts',false),crests}
    saving=true
    form.inert=true
    try{
     await saveWorkspaces(owner,next)
     if(!dialog.open)return
     close()
     if(actions.current&&next.hidden.includes(actions.current))actions.select('')
    }catch{
     const alert=form.querySelector<HTMLElement>('[role=alert]')!
     alert.hidden=false;alert.textContent='Couldn’t save your choices. Check your access and try again.'
     form.inert=false
    }finally{saving=false}
   }
  }
  dialog.scrollTop=0
  dialog.querySelector('h1')!.focus({preventScroll:true})
 }
 dialog.oncancel=e=>{e.preventDefault();if(!saving)close()}
 dialog.showModal();render()
 return close
}
