import type {SupabaseClient} from '@supabase/supabase-js'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import type {CaptainBackups} from '../../lib/match-lineup-backups'
import {html} from './html'
import {openCaptainPlanReview} from './captain-plan-review'
import {applyBackups,availableBackups,backupContext,backupStore,type BackupContext,type Backups} from './match-backups'
import {requestMatchDay} from './team-live-day'
import {captainBackupsRequest,teamMatchRepliesRequest} from './team-match-replies-data'
import {TeamNextMatchError,type TeamMatchRoom} from './team-room-data'

type Options={
 client:SupabaseClient;owner:string;room:TeamMatchRoom;revision:string;title:string
 initial:MatchLineupCourt[];saved?:string;shared?:string;current:()=>boolean
 fromUpdate?:string
 finish:(update?:{courts:MatchLineupCourt[];replies:TeamMatchReplies;count:number})=>void
}

function reviewShared(context:BackupContext,picks:Backups,previous:Backups){
 const reserves=new Map(context.bench.map(p=>[p.id,p.name]))
 const rows=new Map(context.rows.map(r=>[r.id,r]))
 const list=[...new Set([...picks.keys(),...previous.keys()])].map(starter=>{
  const row=rows.get(starter),before=previous.get(starter),after=picks.get(starter)
  const state=!after?'Removed':!before?'Added':before===after?'Kept':'Updated'
  const was=before&&after&&before!==after?'<p>Previously · '+html(reserves.get(before)??'Unavailable')+'</p>':''
  return `<li><small>${row?.label??'Off lineup'}</small><span>${state}</span>
    <strong>${html(row?.name??'Former starter')} → ${html(reserves.get((after??before)!)??'Unavailable')}</strong>${was}</li>`
 })
 return `<ol class="backup-confirm" aria-label="Backups to share">${list.join('')}</ol>
  <button type="button" data-share-confirm>${picks.size?previous.size?'Replace shared backups':'Share backups':'Clear shared backups'}</button>
  <button type="button" class="secondary" data-share-cancel>Go back</button>`
}

function backupHtml(context:BackupContext,picks:Backups,selected:Set<string>,editing:boolean,title:string,
 shared:boolean,previous:Backups,confirming:boolean){
 const {rows,bench,blocked,lines}=context
 if(blocked)return '<p>'+html(blocked)+'</p>'
 const hasPlan=previous.size>0
 const available=new Map(bench.map(p=>[p.id,p.name]))
 const covered=rows.filter(r=>picks.has(r.id))
 const gaps=rows.filter(r=>r.urgent&&!picks.has(r.id))
 const taken=new Set(picks.values())
 const shown=editing?rows:covered
 const heading=confirming?(!picks.size?'Clear shared backups?':hasPlan?'Replace shared backups?':'Share backups?'):editing?'Choose backups':'Review swaps'
 const caption=confirming?
  (picks.size?'Captains and co-captains can use and edit these picks for this match.':'Captains will return to their own device picks.')+
  ' The lineup stays unchanged. No players are notified.':
  editing?'Pick an unassigned teammate marked In for each starter you want to cover.':
  'Select the swaps you want in your private draft. Review and publish separately.'
 const preview=lines.map(line=>line.slice())
 for(const r of covered)if(selected.has(r.id))preview[r.index][r.slot]=available.get(picks.get(r.id)!)!
 const benchRow=(r:typeof rows[number])=>{
  const key=r.index+':'+r.slot
  const picked=picks.get(r.id)
  const options=bench.filter(p=>p.id===picked||!taken.has(p.id))
  const status='<small>'+r.label+'</small><span>'+r.status+'</span>'
  if(editing)return `<li data-risk="${r.urgent}"><div>${status}</div>
   <label><strong>${html(r.name)}</strong>
   ${r.locked?'<span>Unavailable for swaps</span>':`<select data-backup-pick="${key}" ${!options.length?'disabled':''} aria-label="Backup for ${html(r.name)} on ${r.label}">
    <option value="">${options.length?'No backup':'No backups available'}</option>
    ${options.map(p=>`<option value="${html(p.id)}" ${p.id===picked?'selected':''}>${html(p.name)}</option>`).join('')}
   </select>`}</label></li>`
  return `<li data-risk="${r.urgent}"><div>${status}</div>
   <label class="backup-swap"><input type="checkbox" data-swap-pick="${key}" ${selected.has(r.id)?'checked':''}
    aria-label="Replace ${html(r.name)} with ${html(available.get(picked!)!)} on ${r.label}">
    <span><strong>${html(r.name)} <span aria-hidden="true">→</span> ${html(available.get(picked!)!)}</strong>
    <span>Draft · ${preview[r.index].map(html).join(' &amp; ')}</span></span></label></li>`
 }
 const header=`<div class="gp-meetings">
   <div class="gp-art"><img src="./brand/tennis/bench-v1.webp" width="1200" height="400" alt="">
    <div><small>Covered</small><strong>${covered.length} / ${rows.length}</strong></div>
   </div><div class="gp-event"><h3>${html(title)}</h3></div>
  </div>
  ${hasPlan&&!confirming?`<div class="backup-scope" role="group" aria-label="Backup plan">
   <button type="button" data-scope="local" aria-pressed="${!shared}">My picks</button>
   <button type="button" data-scope="shared" aria-pressed="${shared}">Captains</button></div>`:''}
  <div class="backup-copy"><h3>${heading}</h3><p>${caption}</p></div>`
 if(confirming)return header+reviewShared(context,picks,previous)
 return header+`
  ${gaps.length?`<p class="gp-issue">${gaps.length} ${gaps.length===1?'starter needs':'starters need'} cover · ${gaps.map(r=>html(r.name)).join(', ')}</p>`:''}
  ${!bench.length?'<p>No backups available. Check replies and substitute requests in Match Day.</p>':''}
  <ol aria-label="${heading}">${shown.map(benchRow).join('')}</ol>
  ${editing?`<p class="gp-foot">${shared?'Review your changes before updating the captains’ plan.':'Backups stay on this device until you share them.'}</p>
   <button type="button" data-backup-save>Save backups</button>
   ${hasPlan?'<button type="button" class="secondary" data-backup-cancel>Cancel edits</button>':''}`:
   `<button type="button" data-backup-apply ${selected.size?'':'disabled'}>${selected.size?'Apply '+selected.size+(selected.size===1?' swap':' swaps')+' to draft':'Select a swap'}</button>
    <button type="button" class="secondary" data-backup-edit>Edit backups</button>`}`
}

export function openMatchBackups(options:Options){
 const {client,owner,room,revision,title}=options
 const courts=structuredClone(options.initial)
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog captain-courtside opponent-plan match-backups'
 dialog.setAttribute('aria-label','Backup lineup')
 dialog.innerHTML=`<div class="gp-head"><div><small data-backup-audience>Captain · Private</small><h2 tabindex="-1">Backup lineup</h2></div>
  <button type="button" class="secondary" data-plan-back aria-label="${options.fromUpdate?'Back to updates':'Back to lineup'}">×</button></div>
  <p data-plan-status role="status" tabindex="-1"></p>
  <button type="button" class="secondary" data-discard-backups hidden>Discard changes</button>
  <div data-plan-body></div>`
 const discard=dialog.querySelector<HTMLButtonElement>('[data-discard-backups]')!
 const status=dialog.querySelector<HTMLElement>('[data-plan-status]')!
 const body=dialog.querySelector<HTMLElement>('[data-plan-body]')!
 let store:ReturnType<typeof backupStore>
 let context:BackupContext
 let picks:Backups=new Map(),saved:Backups=new Map()
 let personal:Backups=new Map(),plan:CaptainBackups|undefined
 let shared=false,confirming=false,aligned=false
 let selected=new Set<string>()
 let editing=false,busy=false,expired=false,touched=false
 const active=()=>dialog.open&&!expired&&options.current()
 let review:ReturnType<typeof openCaptainPlanReview>|undefined
 const reviewButton='<button type="button" class="secondary" data-captain-review>Captain review</button>'
 const dispose=()=>{review?.dispose();dialog.close();dialog.remove()}
 const leave=()=>{dispose();options.finish()}
 discard.onclick=leave
 const close=()=>{
  if(review){review.close();return}
  if(busy&&!expired&&confirming)return
  if(!expired&&editing&&touched&&changed()){
   discard.hidden=false
   report('Your backup changes haven’t been saved.')
   return
  }
  leave()
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.querySelector<HTMLButtonElement>('[data-plan-back]')!.onclick=close
 document.body.append(dialog)
 dialog.showModal()
 const heading=dialog.querySelector('h2')!
 heading.focus()
 function report(message:string){
  status.textContent=message
  dialog.scrollTop=0
  const target=message?status:heading
  target.focus({preventScroll:true})
 }
 const changed=()=>picks.size!==saved.size||[...picks].some(([id,pick])=>saved.get(id)!==pick)
 function paint(focus?:string){
  const hasPlan=!!plan?.pairs.length
  dialog.querySelector('[data-backup-audience]')!.textContent=confirming||shared?'Captains only':'Captain · Private'
  body.innerHTML=backupHtml(context,picks,selected,editing,title,shared,new Map(aligned?plan?.pairs:[]),confirming)
  for(const button of body.querySelectorAll<HTMLButtonElement>('[data-scope]'))button.disabled=editing&&touched&&changed()
  if(!confirming&&!context.blocked){
   if(!plan)body.insertAdjacentHTML('beforeend','<p class="gp-foot">Shared backups unavailable. Your device picks are private.</p>')
   else if(!aligned)body.insertAdjacentHTML('beforeend','<p class="gp-foot">Save the starting lineup before sharing backups.</p>')
   else if(!editing&&!shared&&picks.size)body.insertAdjacentHTML('beforeend',
    '<button type="button" class="secondary" data-share-backups>Share with captains</button>')
   if(hasPlan&&aligned)body.querySelector('.backup-copy')?.insertAdjacentHTML('beforeend',
    '<p class="backup-priority">Match Day uses the captains’ plan.</p>')
  }
  if(!confirming&&aligned&&shared&&!(editing&&touched&&changed())){
   const summary=body.querySelector('.backup-scope')??body.querySelector('.gp-meetings')
   if(summary)summary.insertAdjacentHTML('afterend',reviewButton)
   else body.insertAdjacentHTML('beforeend',reviewButton)
  }
  const save=body.querySelector<HTMLButtonElement>('[data-backup-save]')
  if(save){
   if(!picks.size&&saved.size)save.textContent='Clear backups'
   if(!changed()&&picks.size)save.textContent='Review backups'
   if(shared&&changed())save.textContent=picks.size?'Review shared changes':'Review removal'
   save.disabled=!changed()&&!picks.size
  }
  if(focus)body.querySelector<HTMLElement>(focus)?.focus({preventScroll:true})
 }
 async function read(){
  const replies=await teamMatchRepliesRequest(client,owner,active,room,revision)
  if(!active()||!replies.lineupRoster||replies.savedLineup?.version!==options.saved||
     replies.sharedLineup?.version!==options.shared)return
  const day=replies.sharedLineup?(await requestMatchDay(client,owner,room,{revision,lineup:replies.sharedLineup},{kind:'read'},active)).day:undefined
  if(!active()||replies.sharedLineup&&!day?.captain)return
  aligned=!!replies.savedLineup&&JSON.stringify(courts)===JSON.stringify(replies.savedLineup.courts)
  return {replies,context:backupContext(courts,replies,day)}
 }
 function showPlan(message:string){
  touched=false;confirming=false
  saved=shared?new Map(plan!.pairs):personal
  picks=availableBackups(context,saved)
  editing=!picks.size
  selected=new Set(context.rows.filter(r=>r.urgent&&picks.has(r.id)).map(r=>r.id))
  paint()
  report(picks.size<saved.size&&!context.blocked?'Some saved backups no longer fit. Check the latest picks.':message)
 }
 function confirmShare(){
  confirming=true
  paint()
  report(plan?.pairs.length&&picks.size?'This will replace the entire shared plan.':'')
 }
 async function check(action:'load'|'save'|'apply'|'share'){
  if(!active()||busy)return
  busy=true
  discard.hidden=true
  status.textContent='Checking lineup and availability…'
  body.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(el=>{el.disabled=true})
  try{
   const fresh=await read()
   if(!active())return
   if(!fresh){
    body.replaceChildren()
    report('The match, lineup or captain access changed. Reload Next match before continuing.')
    return
   }
   if(action==='load'){
    context=fresh.context
    store=backupStore(owner,room.id,revision)
    personal=await store.load()
    if(!active())return
    try{plan=await captainBackupsRequest(client,owner,active,room,revision)}
    catch(error){
     if(options.fromUpdate||error instanceof TeamNextMatchError&&[403,409].includes(error.status))throw error
     plan=undefined
    }
    shared=!!plan?.pairs.length&&aligned
    if(!active())return
    if(options.fromUpdate&&!shared){
     dialog.querySelector('[data-backup-audience]')!.textContent='Captains only'
     body.innerHTML=`<div class="gp-meetings"><div class="gp-art">
      <img src="./brand/tennis/bench-v1.webp" width="1200" height="400" alt=""></div>
      <div class="gp-event"><h3>${html(title)}</h3></div></div>
      <p>Your private picks and the starting lineup are unchanged.</p>
      ${aligned?reviewButton:''}
      <button type="button" data-backup-done>Return to updates</button>`
     report('There are no shared backups for this match.')
     return
    }
    showPlan(options.fromUpdate&&plan?.stamp!==options.fromUpdate?
     'A captain changed the plan again. You’re viewing the latest backups.':'')
   }else if(JSON.stringify(fresh.context)!==JSON.stringify(context)){
    confirming=false
    context=fresh.context
    picks=availableBackups(context,picks)
    selected.clear()
    editing=editing||!picks.size
    paint()
    report('Availability or court details changed. Check the updated backups and try again.')
   }else if(action==='share'){
    if(!plan||!aligned||!options.saved||context.blocked||availableBackups(context,picks).size!==picks.size)throw Error()
    const result=await captainBackupsRequest(client,owner,active,room,revision,
     {kind:'save',lineup:options.saved,stamp:plan.stamp,pairs:[...picks]})
    if(!active())return
    plan=result
    shared=!!result.pairs.length
    showPlan(shared?'Shared with captains. Match Day will use these picks.':'Shared backups cleared. Your device picks are unchanged.')
   }else if(action==='save'){
    if(availableBackups(context,picks).size!==picks.size)throw Error()
    if(!await store.save(picks,active))throw Error()
    if(!active())return
    personal=new Map(picks)
    showPlan(picks.size?'Backups saved on this device.':'Backups cleared.')
   }else{
    if(shared){
     const latest=await captainBackupsRequest(client,owner,active,room,revision)
     if(!active())return
     if(latest.stamp!==plan?.stamp){
      plan=latest;shared=!!latest.pairs.length
      showPlan('Another captain changed the plan. Review the latest picks before applying.')
      return
     }
    }
    const next=applyBackups(courts,fresh.context,picks,selected)
    dispose()
    options.finish({courts:next,replies:fresh.replies,count:selected.size})
   }
  }catch(error){
   if(!active())return
   confirming=false
   body.innerHTML='<button type="button" class="secondary" data-backup-retry>Check again</button>'
   report(error instanceof TeamNextMatchError&&error.status===409?'The lineup, replies or shared plan changed. Reload to see the latest picks.':
    'Couldn’t verify your backups. Your lineup is unchanged.')
  }finally{busy=false}
 }
 body.onchange=e=>{
  const control=e.target as HTMLSelectElement|HTMLInputElement
  if(!active()||busy||!body.contains(control))return
  const key=control.dataset.backupPick??control.dataset.swapPick
  const row=context.rows.find(r=>r.index+':'+r.slot===key)
  if(!row||row.locked)return
  status.textContent=''
  discard.hidden=true
  if(control instanceof HTMLSelectElement){
   touched=true
   if(control.value)picks.set(row.id,control.value)
   else picks.delete(row.id)
   paint('[data-backup-pick="'+key+'"]')
  }else{
   if(control.checked)selected.add(row.id)
   else selected.delete(row.id)
   paint('[data-swap-pick="'+key+'"]')
  }
 }
 body.onclick=e=>{
  const button=(e.target as HTMLElement).closest('button')
  if(!active()||busy||!button||!body.contains(button)||button.disabled)return
  if(button.hasAttribute('data-captain-review')&&options.saved&&aligned&&!review){
   review=openCaptainPlanReview({client,owner,room,revision,title,lineup:options.saved,current:active,
    finish:refresh=>{
     review=undefined
     if(!active())return
     if(refresh)void check('load')
     else button.focus()
    },
   })
  }
  if(button.hasAttribute('data-backup-retry'))void check('load')
  if(button.hasAttribute('data-backup-done'))close()
  if(button.dataset.scope&&plan?.pairs.length){
   const next=button.dataset.scope==='shared'
   if(shared!==next){shared=next;showPlan('')}
  }
  if(button.hasAttribute('data-share-backups'))confirmShare()
  if(button.hasAttribute('data-share-cancel')){confirming=false;paint();report('')}
  if(button.hasAttribute('data-share-confirm'))void check('share')
  if(button.hasAttribute('data-backup-cancel'))showPlan('')
  if(button.hasAttribute('data-backup-edit')){editing=true;selected.clear();paint();report('')}
  if(button.hasAttribute('data-backup-save')){
   if(changed()&&shared)confirmShare()
   else if(changed())void check('save')
   else showPlan('')
  }
  if(button.hasAttribute('data-backup-apply'))void check('apply')
 }
 void check('load')
 return {close,dispose,invalidate(){
  expired=true
  review?.invalidate()
  discard.hidden=true
  body.replaceChildren()
  report('Reload Next match to check the latest replies and backups.')
 }}
}
