import type {SchoolBoard} from '../../lib/school-dashboard'
import {jerseyLabel,type CourtNotice} from '../../lib/school-courts'
import {squads} from '../../lib/school-match'
import type {Roster} from '../../lib/school-squads'
import {scoring} from '../scripts/schools/dual-score.mjs'
import {html} from './html'

const headings={assigned:'Court assigned',changed:'Assignment changed',removed:'Assignment removed'}
export function courtAlerts(b:SchoolBoard){
 const pending=b.courtNotices.filter(n=>!n.confirmed)
 if(!pending.length)return ''
 const item=(n:CourtNotice)=>{
  const post=b.posts.find(p=>p.id===n.post)!
  const starts=new Date(post.starts!).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
  return `<button data-match="${n.post}" class="secondary week-action"><span>${headings[n.state]}<span>${html(starts)}</span></span><b aria-hidden="true">›</b></button>`
 }
 return `<section class="court-alerts"><small>${b.role==='guardian'?'Review for your athlete':'Match Day updates'}</small>
   ${pending.slice(0,2).map(item).join('')}
   ${pending.length>2?`<details class="week-more"><summary>${pending.length-2} more updates</summary>${pending.slice(2).map(item).join('')}</details>`:''}</section>`
}
export function familyCourt(b:SchoolBoard){
 const d=b.matches.detail!,notice=b.courtNotices.find(n=>n.post===d.post)
 if(!notice)return ''
 const guardian=b.role==='guardian',line=d.lines[0]
 const copy=notice.confirmed?'A guardian has reviewed this update.':guardian?
  'Confirm you saw this update. Your RSVP stays the same.':'A linked guardian can confirm this update.'
 return `<section class="court-ticket">
   <small>${headings[notice.state]}${b.myJersey!=null?' · #'+b.myJersey:''}</small>
   ${line?`<div class="ticket-court"><strong><span>Court</span> ${line.court}</strong>
     <div><h2>${squads[line.squad]} · ${line.doubles?'Doubles':'Singles'}</h2><p>${scoring[line.mode]}</p></div></div>`:
    '<h2>No court assigned</h2><p>The previous assignment no longer applies.</p>'}
   <p class="ticket-status">${copy}</p>
   ${guardian&&!notice.confirmed?'<button type="button" data-confirm-court>Confirm I’ve seen this</button>':''}
  </section>`
}
export function courtReceipts(b:SchoolBoard){
 const {roster,courtReceipts:rows}=b
 if(!roster||!rows.length)return ''
 const lines=b.matches.detail!.lines
 const pending=rows.filter(row=>!row.confirmed)
 const reviewed=rows.length-pending.length
 const label=`${reviewed} of ${rows.length} reviewed`
 const status=(confirmed:boolean)=>lines.flatMap(l=>{
  const seats=rows.filter(row=>row.line===l.id&&row.confirmed===confirmed)
  if(!seats.length)return []
  const players=seats.map(s=>jerseyLabel(roster,l[s.seat]!)).join(' + ')
  return [`<button type="button" class="secondary week-action" data-jump="${l.id}"><span>${squads[l.squad]} · Court ${l.court}<span>${players}</span></span><b aria-hidden="true">›</b></button>`]
 }).join('')
 return `<section class="court-receipts"><small>Guardian confirmations</small>
   <h2>${label}</h2><progress max="${rows.length}" value="${reviewed}" aria-label="Assignments reviewed by a guardian"></progress>
   <p>One guardian per player confirms receipt. Availability is separate.</p>
   ${pending.length?`<details class="week-more"><summary>Awaiting review · ${pending.length}</summary>${status(false)}</details>`:''}
   ${reviewed?`<details class="week-more"><summary>Reviewed · ${reviewed}</summary>${status(true)}</details>`:''}
  </section>`
}

export function bindNumbers(box:HTMLElement,r:Roster,save:(handle:string,jersey:number|null)=>void){
 box.querySelectorAll<HTMLButtonElement>('[data-number-for]').forEach(button=>button.onclick=()=>{
  const handle=button.dataset.numberFor!
  const member=r.members.find(m=>m.handle===handle)!
  const previous=box.querySelector('[data-jersey-edit]')
  previous?.remove()
  const expanded=button.getAttribute('aria-expanded')==='true'
  box.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded','false')
  if(expanded)return
  button.setAttribute('aria-expanded','true')
  const edit=document.createElement('div')
  edit.dataset.jerseyEdit=''
  edit.innerHTML=`<small>Jersey number · ${handle.slice(0,8).toUpperCase()}</small>
   <div class="school-plan-fields"><input aria-label="Jersey number" placeholder="0–999" inputmode="numeric" maxlength="3" value="${member.jersey??''}" autocomplete="off">
    <button type="button" data-set-number>Save</button></div><span role="alert"></span>
   ${member.jersey!=null?'<button type="button" class="secondary" data-drop-number>Remove number</button>':''}`
  button.parentElement!.after(edit)
  const input=edit.querySelector('input')!,warning=edit.querySelector('span')!
  const apply=()=>{
   const jersey=Number(input.value)
   if(!/^[0-9]{1,3}$/.test(input.value)){warning.textContent='Use a number from 0 to 999.';return}
   if(r.members.some(m=>m.handle!==handle&&m.jersey===jersey)){warning.textContent='That number is already in use.';return}
   save(handle,jersey)
  }
  edit.querySelector<HTMLButtonElement>('[data-set-number]')!.onclick=apply
  input.oninput=()=>{warning.textContent=''}
  const drop=edit.querySelector<HTMLButtonElement>('[data-drop-number]')
  if(drop)drop.onclick=()=>{if(confirm(`Remove #${member.jersey} from this athlete’s season roster?`))save(handle,null)}
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply()}}
  input.focus()
  input.select()
  edit.scrollIntoView({block:'nearest'})
 })
}
