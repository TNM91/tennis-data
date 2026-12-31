import type {SupabaseClient} from '@supabase/supabase-js'
import type {CaptainBackups} from '../../lib/match-lineup-backups'
import {formatCalendarDay} from '../../lib/calendar-date'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {html} from './html'
import {courtLabels,lineupNames} from './team-match-lineup'
import {captainBackupsRequest,teamMatchRepliesRequest} from './team-match-replies-data'
import {TeamNextMatchError,teamNextMatchRequest,type TeamMatchRoom} from './team-room-data'

type Options={
 client:SupabaseClient;owner:string;room:TeamMatchRoom;revision:string;lineup:string
 current:()=>boolean;finish:(refresh:boolean,reviewed:boolean)=>void
}&({title:string;fromUpdate?:never}|{fromUpdate:{stamp:string|null};title?:never})

function reviewHtml(plan:CaptainBackups,replies:TeamMatchReplies,owner:string,title:string){
 const {captains}=plan.review!
 const saved=replies.savedLineup!
 const roster=replies.lineupRoster!
 const names=lineupNames(roster)
 const choices=new Map(roster.map(p=>[p.id,p.choice]))
 const reviewed=captains.filter(c=>c.reviewedAt).length
 const me=captains.find(c=>c.id===owner)!
 const starters=new Set(saved.courts.flatMap(c=>c.players))
 const obsolete=plan.pairs.some(([starter,reserve])=>!starters.has(starter)||starters.has(reserve))
 const receipts=captains.map(({id,reviewedAt,changed,reminder},index)=>{
  const label=id===owner?'You':names.get(id)??'Co-captain'
  const time=reviewedAt?new Date(reviewedAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''
  const canRemind=!obsolete&&id!==owner&&reminder==='ready'&&names.has(id)
  const state=reviewedAt?'✓ Reviewed':reminder==='sent'?'Reminder sent':changed?'Review again':'Waiting'
  return `<li data-fit="${reviewedAt?'pick':changed?'check':'waiting'}"><div class="review-member">
    <strong>${html(label)}</strong><span>${state}</span>
    ${canRemind?`<button type="button" class="secondary" data-remind-captain="${index}" aria-label="Remind ${html(label)} privately">Remind</button>`:''}</div>
    ${reviewedAt?`<time datetime="${html(reviewedAt)}">${html(time)}</time>`:''}</li>`
 })
 const pairs=new Map(plan.pairs)
 const labels=courtLabels(saved.courts)
 const player=(id:string)=>html(names.get(id)??'Former player')
 const lines=saved.courts.map(({players},index)=>{
  const backups=players.filter(id=>pairs.has(id)).map(id=>`<p>${player(pairs.get(id)!)} covers ${player(id)}</p>`)
  const warnings=players.flatMap(id=>[id,...(pairs.has(id)?[pairs.get(id)!]:[])]).filter(id=>choices.get(id)!=='in')
  return `<li><small>${labels[index]}</small><strong>${players.map(player).join(' &amp; ')}</strong>
    ${backups.join('')||'<p>No shared backup</p>'}
    ${warnings.length?`<p class="gp-issue">Check availability · ${warnings.map(player).join(', ')}</p>`:''}</li>`
 })
 return `<div class="gp-meetings"><div class="gp-art">
   <img src="./brand/tennis/bench-v2.webp" width="1200" height="400" alt="">
   <div><small>Reviewed</small><strong>${reviewed} / ${captains.length}</strong></div></div>
   <div class="gp-event"><h3>${html(title)}</h3><p>${replies.sharedLineup?.version===saved.version?'Published lineup':'Saved draft'} · ${lines.length} ${lines.length===1?'court':'courts'}</p></div>
  </div>
  <div class="gp-heading"><h3>Captains</h3><button type="button" class="secondary" data-review-refresh>Refresh</button></div>
  <ol aria-label="Captain status">${receipts.join('')}</ol>
  <h3>Starters &amp; shared backups</h3>
  <ol aria-label="Saved courts">${lines.join('')}</ol>
  ${obsolete?'<p class="gp-issue">Some backups no longer fit these courts. Update the shared backups before reviewing.</p>':
    me.reviewedAt?'<p class="review-ok">You’ve reviewed this plan.</p>':
    '<p class="gp-foot">Only captains see your review. Your lineup and assignments stay unchanged.</p><button type="button" data-review-confirm>Mark as reviewed</button>'}
  ${me.reviewedAt||obsolete?'<button type="button" class="secondary" data-review-done>Done</button>':''}`
}

export function openCaptainPlanReview(options:Options){
 const {client,owner,room,revision,lineup,fromUpdate}=options
 let title=options.title
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog captain-courtside opponent-plan captain-plan-review'
 dialog.setAttribute('aria-label','Captain review')
 dialog.innerHTML=`<div class="gp-head"><div><small>Captains only</small><h2 tabindex="-1">Captain review</h2></div>
  <button type="button" class="secondary" data-plan-back aria-label="Close review">×</button></div>
  <p role="status" tabindex="-1" data-plan-status></p><div data-plan-body></div>`
 const body=dialog.querySelector<HTMLElement>('[data-plan-body]')!
 const status=dialog.querySelector<HTMLElement>('[data-plan-status]')!
 let shown:CaptainBackups|undefined,replies:TeamMatchReplies|undefined
 let busy=false,expired=false,refresh=false
 const active=()=>dialog.open&&!expired&&options.current()
 const dispose=()=>{document.removeEventListener('visibilitychange',onVisibility);dialog.close();dialog.remove()}
 const close=()=>{
  if(!dialog.open)return
  const reviewed=!!shown?.review?.captains.find(c=>c.id===owner)?.reviewedAt
  dispose();options.finish(refresh,reviewed)
 }
 function invalidate(){
  expired=true
  clear('Reopen Next match to check the current lineup and captain reviews.')
 }
 function onVisibility(){if(document.visibilityState!=='visible')invalidate()}
 function report(message:string){
  status.textContent=message
  dialog.scrollTop=0
  const target=message?status:dialog.querySelector('h2')!
  target.focus({preventScroll:true})
 }
 function clear(message:string){
  refresh=true
  shown=undefined;replies=undefined
  body.replaceChildren()
  report(message)
 }
 async function load(action:'status'|'review'|'remind'='status',recipient?:string){
  if(busy||!active())return
  busy=true
  status.textContent=action==='remind'?'Checking before sending…':action==='review'?'Saving your review…':'Checking the saved plan…'
  body.querySelectorAll('button').forEach(button=>{button.disabled=true})
  try{
   let message=''
   let plan:CaptainBackups|undefined
   if(action!=='status'&&shown&&replies){
    try{
     if(action==='remind'&&recipient){
      const name=lineupNames(replies.lineupRoster!).get(recipient)
      if(!name||recipient===owner||shown.review?.captains.find(c=>c.id===recipient)?.reminder!=='ready')throw Error()
      plan=await captainBackupsRequest(client,owner,active,room,revision,{kind:'remind',lineup,stamp:shown.stamp,recipient})
      message=plan.review!.captains.find(c=>c.id===recipient)?.reviewedAt?
       name+' already reviewed the plan. No reminder sent.':name+' has a private reminder in Updates.'
     }else if(action==='review'){
      plan=await captainBackupsRequest(client,owner,active,room,revision,{kind:'review',lineup,stamp:shown.stamp})
      message=plan.review!.captains.every(c=>c.reviewedAt)?'All captains have reviewed this plan.':'Review saved. Only captains can see it.'
     }
    }catch(error){
     if(!(error instanceof TeamNextMatchError&&error.status===409))throw error
     if(!active())return
     refresh=true
     if(action==='remind')message='No reminder sent. Check the latest captain status.'
    }
   }
   if(!plan){
    const [latest,roster,schedule]=await Promise.all([
     captainBackupsRequest(client,owner,active,room,revision,{kind:'status',lineup}),
     teamMatchRepliesRequest(client,owner,active,room,revision),
     fromUpdate?teamNextMatchRequest(client,owner,active,room):undefined,
    ])
    if(!active())return
    if(fromUpdate){
     if(schedule?.revision!==revision||!schedule.nextMatch||latest.stamp!==fromUpdate.stamp){
      clear('This reminder is out of date. Open Next match to review the current plan.')
      return
     }
     title=schedule.nextMatch.opponent+' · '+formatCalendarDay(schedule.nextMatch.date)
    }
    if(!roster.lineupRoster||roster.savedLineup?.version!==lineup){
     clear('The lineup changed. Reopen Next match to review the latest courts.')
     return
    }
    if(shown&&latest.stamp!==shown.stamp){
     refresh=true
     message=action==='remind'?'Shared backups changed. No reminder sent.':'Shared backups changed. Check the new plan before marking it reviewed.'
    }
    plan=latest;replies=roster
   }
   if(!active()||!replies||!title)return
   shown=plan
   body.innerHTML=reviewHtml(plan,replies,owner,title)
   report(message)
  }catch(error){
   if(!active())return
   if(error instanceof TeamNextMatchError&&[403,409].includes(error.status)){
    clear(error.status===403?'Captain access could not be confirmed. Reopen Next match.':
     'The match or lineup changed. Reopen Next match to review the latest courts.')
    return
   }
   clear(action==='remind'?'Couldn’t confirm the reminder. Check its status before trying again.':
    'Couldn’t verify your review. Check the latest status before trying again.')
   body.innerHTML='<button type="button" class="secondary" data-review-refresh>Check again</button>'
  }finally{busy=false}
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.querySelector<HTMLButtonElement>('[data-plan-back]')!.onclick=close
 body.onclick=e=>{
  const button=(e.target as HTMLElement).closest('button')
  if(!button||button.disabled||!body.contains(button))return
  if(button.hasAttribute('data-review-done'))close()
  if(button.hasAttribute('data-review-refresh'))void load()
  if(button.hasAttribute('data-review-confirm'))void load('review')
  if(button.dataset.remindCaptain!==undefined){
   const captain=shown?.review?.captains[Number(button.dataset.remindCaptain)]
   if(captain?.reminder==='ready')void load('remind',captain.id)
  }
 }
 if(fromUpdate)document.addEventListener('visibilitychange',onVisibility)
 document.body.append(dialog)
 dialog.showModal()
 dialog.querySelector('h2')!.focus()
 void load()
 return {close,dispose,invalidate,isOpen:()=>dialog.open}
}
