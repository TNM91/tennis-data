import {Haptics,NotificationType} from '@capacitor/haptics'
import {medalReceipts} from './coach-medals'
import {coachMedals} from '../../lib/coach-medals'
import {medalHtml} from './practice-awards'
import {assignmentDrillId,isCoachChallenge} from './coach-challenge'
import {html} from './match-details'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import type {SupabaseClient} from '@supabase/supabase-js'
import {getCoachAssignmentDueState} from '../../lib/coach-storage'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import websiteUi from '../generated/website-ui.json'
import {loadTrainingCoachWork,trainingAssignmentQueue,trainingCoachFeedback,type TrainingCoachWork} from './training-inbox-data'

const cacheMs=5*60_000
export function createCoachNextAssignment(client:SupabaseClient,currentOwner:()=>string|undefined){
 let cached:{owner:string;expires:number;read:Promise<TrainingCoachWork|null>}|null=null
 let mounted:{owner:string;active:()=>boolean;paint:(work:TrainingCoachWork|null)=>void}|null=null
 const clear=()=>{cached=null;mounted=null}
 const update=(owner:string,work:TrainingCoachWork|null)=>{
  if(currentOwner()!==owner)return
  cached=work?{owner,expires:Date.now()+cacheMs,read:Promise.resolve(work)}:null
  if(mounted?.owner===owner&&mounted.active())mounted.paint(work)
 }
 const subscribe=(owner:string,active:()=>boolean,paint:(work:TrainingCoachWork|null)=>void)=>{
  mounted={owner,active,paint}
  if(cached?.owner!==owner||Date.now()>=cached.expires){
   const read=loadTrainingCoachWork(client,owner,()=>currentOwner()===owner).catch(()=>null)
   cached={owner,expires:Date.now()+cacheMs,read}
  }
  const entry=cached
  void entry.read.then(work=>{
   if(cached!==entry||!active())return
   if(!work)entry.expires=Math.min(entry.expires,Date.now()+30_000)
   paint(work)
  })
 }
 const mountChallenge=(host:HTMLElement,owner:string,current:()=>boolean,open:(button:HTMLButtonElement,id:string,revision?:string)=>void,feedback:(button:HTMLButtonElement,id:string)=>void,
  onWork?:(work:TrainingCoachWork|null)=>void)=>{
  const award=document.createElement('button')
  award.type='button'
  award.className='lab-medal-alert secondary'
  award.hidden=true
  host.before(award)
  const active=()=>host.isConnected&&current()
  const paint=(work:TrainingCoachWork|null)=>{
   if(!active())return
   onWork?.(work)
   const pending=work?medalReceipts(owner).unseen(work):[]
   const newest=pending[0]
   award.hidden=!newest
   award.onclick=null
   award.replaceChildren()
   if(newest){
    award.innerHTML=`${medalHtml({id:newest.medal,tier:'Coach'})}<span><small>${pending.length===1?'New coach medal':pending.length+' new coach medals'}</small><strong>${coachMedals[newest.medal]}</strong><span>${html(newest.title)}</span></span><span aria-hidden="true">›</span>`
    award.onclick=()=>{
     if(!active()||!award.isConnected)return
     if(!matchMedia('(prefers-reduced-motion: reduce)').matches)void Haptics.notification({type:NotificationType.Success}).catch(()=>{})
     feedback(award,newest.id)
    }
   }
   host.replaceChildren()
   host.hidden=true
   if(!work)return
   const now=new Date()
   const queue=trainingAssignmentQueue(work,now)
   const eligible=(row:TrainingCoachWork['assignments'][number])=>isCoachChallenge(row)&&work.links.some(link=>link.id===row.studentLinkId&&link.status!=='paused')
   const activeChallenges=queue.active.filter(eligible)
   const next=activeChallenges[0]
   const done=queue.recorded.filter(eligible).length
   if(!next)return
   const due=getCoachAssignmentDueState(next.dueDate,now)
   const date=next.dueDate?formatWeekdayDate(next.dueDate):''
   const label=date?(due.tone==='future'?'Due '+date:due.label+' · '+date):'No deadline'
   const drill=assignmentDrillId(next)
   const card=LEVEL_UP_CARDS.find(item=>item.id===drill)
   const detail=typeof next.assignment.detail==='string'?next.assignment.detail:''
   const target=detail.match(/Aim for (?:[5-9]|10)\/10 or better in at least two rounds\./)?.[0]
   host.innerHTML=`<div><small>Coach challenge</small><span>${html(label)}</span></div>
    <h2>${html(next.title.slice('Challenge · '.length))}</h2>
    ${target?`<p>${html(target)}</p>`:''}
    <p>${done} of ${done+activeChallenges.length} challenge${done+activeChallenges.length===1?'':'s'} checked in</p>
    ${card?'<button type="button" data-practice>Open practice drill</button>':''}
    <button type="button" class="secondary" data-review>View challenge &amp; check in</button>`
   host.hidden=false
   host.querySelectorAll('button').forEach(button=>{button.onclick=()=>{
    if(active()&&button.isConnected)open(button,next.id,button.hasAttribute('data-practice')?next.updatedAt:undefined)
   }})
  }
  subscribe(owner,active,paint)
 }
 const mount=(host:HTMLElement,feedbackHost:HTMLElement,owner:string,current:()=>boolean,open:(button:HTMLButtonElement,id:string,kind:'assignment'|'feedback')=>void)=>{
  host.innerHTML=`<button type="button" class="secondary app-tool">
   <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.inbox}</span>
   <span class="app-tool-copy"><small>Next assignment</small><strong></strong><span data-assignment-due></span>
    <span class="lab-next-action">View assignment</span></span>
   <span aria-hidden="true">›</span>
  </button>`
  const button=host.querySelector<HTMLButtonElement>('button')!
  const title=button.querySelector('strong')!
  const due=button.querySelector<HTMLElement>('[data-assignment-due]')!
  feedbackHost.innerHTML=`<button type="button" class="secondary app-tool" aria-labelledby="coach-feedback-open coach-feedback-assignment">
   <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.coach}</span>
   <span class="app-tool-copy"><small>Latest coach feedback</small><strong id="coach-feedback-assignment"></strong>
    <span class="lab-next-action" id="coach-feedback-open">Read feedback</span></span>
   <span class="app-tool-arrow" aria-hidden="true">›</span>
  </button>`
  const feedbackButton=feedbackHost.querySelector<HTMLButtonElement>('button')!
  const feedbackTitle=feedbackButton.querySelector('strong')!
  const active=()=>host.isConnected&&current()
  let assignmentId:string|undefined,feedbackId:string|undefined
  const paint=(work:TrainingCoachWork|null)=>{
   if(!active())return
   const now=new Date()
   const next=work?trainingAssignmentQueue(work,now).active[0]:undefined
   const feedback=work?trainingCoachFeedback(work):undefined
   assignmentId=next?.id
   feedbackId=feedback?.assignment.id
   if(!next&&button===document.activeElement||!feedback&&feedbackButton===document.activeElement){
    host.parentElement?.querySelector<HTMLElement>('[data-app-destination="training-inbox"]')?.focus({preventScroll:true})
   }
   feedbackHost.hidden=!feedback
   feedbackTitle.textContent=feedback?.assignment.title??''
   host.hidden=!next
   if(!next)return
   const state=getCoachAssignmentDueState(next.dueDate,now)
   const link=work?.links.find(item=>item.id===next.studentLinkId)
   title.textContent=next.title
   due.textContent=[
    state.tone==='future'&&next.dueDate?`Due ${formatWeekdayDate(next.dueDate)}`:state.label,
    link?.status==='paused'?'Coach connection paused':'',
   ].filter(Boolean).join(' · ')
  }
  button.onclick=()=>{if(active()&&assignmentId)open(button,assignmentId,'assignment')}
  feedbackButton.onclick=()=>{if(active()&&feedbackId)open(feedbackButton,feedbackId,'feedback')}

  subscribe(owner,active,paint)
  return (work:TrainingCoachWork|null)=>{
   if(!active())return
   mounted={owner,active,paint}
   update(owner,work)
  }
 }
 return {mount,mountChallenge,clear,update}
}
