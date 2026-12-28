import type {FamilyLink} from '../../lib/family-contract'
import {html} from './html'
import './family-onboarding.css'

// Keep the server's order for ties. Staff appointments are a separate list.
export function familyReviewOrder(links:FamilyLink[],quiet:string[],approved?:string){
 const rank=(l:FamilyLink)=>{
  if(l.id===approved)return 0
  if(l.status===l.role)return 1
  if(l.status==='linked')return !quiet.includes(l.id)&&(l.calendarCount||l.feedback)?2:4
  return 3
 }
 return links.filter(l=>l.role!=='office').sort((a,b)=>rank(a)-rank(b)||
  (a.status!=='linked'&&b.status!=='linked'?Date.parse(a.expires)-Date.parse(b.expires):0))
}

function progress(link:FamilyLink){
 const current=link.status==='athlete'?0:link.status==='guardian'?1:2
 return `<ol class="family-steps" aria-label="Family approval">
  ${['Athlete','Guardian','Linked'].map((label,index)=>{
   const done=index<current||current===2
   return `<li ${index===current?'aria-current="step"':''} class="${done?'complete':''}">
    <span aria-hidden="true">${done?'✓':index+1}</span>${label}${done?'<span class="sr-only"> complete</span>':''}
   </li>`
  }).join('')}
 </ol>`
}

// Use the same reference as staff when masked accounts look alike. Approval
// and navigation still use the full server ID, never a label or this prefix.
export function familyReference(link:FamilyLink,personal:FamilyLink[]){
 const similar=link.athlete===link.guardian||personal.some(other=>
  other.id!==link.id&&other.school===link.school&&other.athlete===link.athlete&&other.guardian===link.guardian)
 return similar?link.id.slice(0,8).toUpperCase():''
}

export function familyReviewCard(link:FamilyLink,quiet:boolean,justApproved:boolean,personal:FamilyLink[]=[]){
 if(link.role==='office')return ''
 const guardian=link.role==='guardian',linked=link.status==='linked',mine=link.status===link.role
 const waiting=!linked&&!mine
 const when=new Date(link.expires).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
 const count=quiet?0:(link.feedback??0)+(link.calendarCount??0)
 const status=linked?'Linked':mine?'Your approval':'Waiting for guardian'
 const ref=familyReference(link,personal)
 const next=ref
  ?`Check link <strong>${html(ref)}</strong> with your coach. ${guardian?'Confirm only as the athlete’s parent or legal guardian.':'Approve only if this is your parent or legal guardian.'}`
  :guardian
  ?'Confirm only if you know this team or coach and are the athlete’s parent or legal guardian.'
  :'Approve only if this is your parent or legal guardian. They confirm next.'
 const guide=linked
  ?guardian?'You can now see the schedule and reply for your athlete.':'You can now check the schedule with your guardian.'
  :waiting?'Ask your guardian to sign in with the account above and open Family links.':next
 const showSteps=!linked||justApproved
 return `<article class="family-link family-review" data-id="${link.id}" aria-labelledby="family-name-${link.id}">
  <div class="family-phase"><small><span>${status}</span>${count?' · '+count+' to review':''}</small>
   <span>${link.lesson?'Lesson':'Team'}</span></div>
  <h2 id="family-name-${link.id}">${html(link.school)}</h2>
  ${showSteps?progress(link):''}
  <dl class="family-accounts">
   <div><dt>Athlete</dt><dd>${html(link.athlete)}</dd></div>
   <div><dt>Guardian</dt><dd>${html(link.guardian)}</dd></div>
  </dl>
  ${showSteps?`<p${justApproved?' role="status"':''}>${guide}</p>`:''}
  <p class="family-until">${linked?'Linked through':waiting?'Request expires':'Respond by'} ${html(when)}${ref&&!mine?' · Link '+html(ref):''}</p>
  ${mine?`<button type="button" data-approve>${guardian?'Confirm guardianship':'Approve guardian'}</button>`:''}
  ${linked?`<button type="button" data-school="${link.id}">Open dashboard</button>
   ${guardian?`<button type="button" class="secondary" data-review-access="${link.id}">Sharing &amp; permissions</button>`:''}`:''}
  <button type="button" class="secondary family-end" data-end>${linked?'Unlink accounts':mine?'Decline':'Cancel request'}</button>
 </article>`
}
