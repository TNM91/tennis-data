import {answers,events,type SchoolBoard,type SchoolPost} from '../../lib/school-dashboard'
import type {GuardianRecord} from '../../lib/school-guardian'
import {html} from './html'
import {nativeActionIcon} from './native-action-icons'
import './coaching-access.css'

export const needsChoice=(item:GuardianRecord)=>item.followUp?.consent===false&&!item.declined
const when=(post:SchoolPost)=>html(new Date(post.starts!).toLocaleString(undefined,{
 weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
}))
export function scheduleAttention(posts:SchoolPost[]){
 return posts.filter(p=>p.starts?p.cancelled?!p.seen:!p.answer:!p.seen&&!p.cancelled)
}

export function guardianBrief(b:SchoolBoard,lesson:boolean,quiet:boolean){
 if(b.role!=='guardian')return ''
 const eventList=b.posts.filter(p=>p.starts)
 const next=eventList.find(p=>!p.cancelled)
 const alerts=scheduleAttention(b.posts)
 const waiting=alerts.filter(p=>p.starts&&!p.cancelled)
 const cancelled=alerts.filter(p=>p.starts&&p.cancelled)
 const news=alerts.filter(p=>!p.starts)
 const activity=b.guardianActivity
 const pending=activity?.items.filter(needsChoice).length??0
 const feedback=!activity&&b.coaching.shared?b.center?.feedback.length??0:0
 const action=(key:string,label:string,detail:string)=>`<button type="button" class="secondary brief-link" ${key}>
  <span>${label}<small>${detail}</small></span><span aria-hidden="true">›</span></button>`
 const focus=(post:SchoolPost)=>`data-brief-post="${post.id}"`
 const title=next?(lesson?'Lesson':events[next.topic as keyof typeof events]):''
 const decisions=activity?`<div class="brief-stats"><div><b>${pending}</b> To review</div><div><b>${activity.items.length-pending}</b> In history</div></div>`:''
 return `<section class="family-brief" aria-label="Guardian dashboard">
  <div class="ca-label">${nativeActionIcon('members')} ${activity?'Your overview':'Family dashboard'}</div>
  ${next?`<div class="brief-next"><small>Next up · ${next.answer?answers[next.answer]:'Reply needed'}</small>
    <h2>${title}</h2><time datetime="${html(next.starts!)}">${when(next)}</time></div>`:
   `<p>No upcoming ${lesson?'lessons':'events'}.</p>`}
  ${decisions}
  <div class="brief-links">
   ${cancelled.length?action(focus(cancelled[0]),'Schedule cancellation',when(cancelled[0])):''}
   ${waiting.length?action(focus(waiting[0]),'Reply for your family',(waiting[0]===next?'Going, maybe or out':when(waiting[0]))+(waiting.length>1?' · '+(waiting.length-1)+' more':'')):
      next?action(focus(next),'View schedule','Review your family’s reply'):''}
   ${!lesson&&news.length?action(focus(news[0]),'Team update','Read and acknowledge'):''}
   ${feedback?action('data-brief-feedback','Coach feedback',quiet?'Review updates':feedback+' new · View updates'):''}
   ${activity?'':action('data-guardian-hub','Family activity','Drill approvals, feedback &amp; safety')}
   ${action('data-brief-access','Sharing &amp; permissions','Practice records '+(b.coaching.shared?'on':'off')+' · '+(b.athleteReplies?'Athlete RSVPs on':'Guardian RSVPs only'))}
  </div>
 </section>`
}

export function bindGuardianBrief(host:HTMLElement,b:SchoolBoard,access:()=>void,visit:(p:SchoolPost)=>void){
 if(b.role!=='guardian')return
 const button=host.querySelector<HTMLButtonElement>('[data-brief-access]')
 if(button)button.onclick=access
 for(const item of host.querySelectorAll<HTMLButtonElement>('[data-brief-post]')){
  const post=b.posts.find(p=>p.id===item.dataset.briefPost)
  if(post)item.onclick=()=>{if(item.isConnected)visit(post)}
 }
 const feedback=host.querySelector<HTMLButtonElement>('[data-brief-feedback]')
 if(feedback)feedback.onclick=()=>{
  const first=host.querySelector<HTMLElement>('[data-feedback-item] button')
  first?.focus({preventScroll:true})
  first?.scrollIntoView({block:'center'})
 }
}
