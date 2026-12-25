import type {SupabaseClient} from '@supabase/supabase-js'
import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {formatCalendarDay} from '../../lib/calendar-date'
import {getCoachAssignmentReview} from '../../lib/coach-storage'
import {localCalendarDate} from './calendar-data'
import {html} from './html'
import {loadTiqAccount} from './tiq-account-data'
import {loadTrainingCoachWork} from './training-inbox-data'
import {coachMatchDraft,coachMatchProgress,linkedDrills,sameDrill,type LinkedDrill} from './tiq-coach-loop'
import type {ReviewCard} from './tiq-match-review'

export type CoachLoopOptions={
 client:SupabaseClient
 assignment?:(trigger:HTMLButtonElement,id:string)=>void
 compose?:(trigger:HTMLButtonElement,id:string,name:string,body:string)=>void
}
type Source={owner:string;today:string;cards:readonly ReviewCard[]}

export function mountCoachLoop(host:HTMLElement,source:Source,format:ReviewCard['format'],active:()=>boolean,
 options:CoachLoopOptions,tryFocus:(skill:TiqSkillId)=>void,openDrill?:(id:string,trigger:HTMLButtonElement)=>void){
 const {client,compose}=options
 const {owner,today,cards}=source
 host.innerHTML=`<button type="button" class="secondary" data-show-coach aria-expanded="false">Coach drills</button>
  <div class="prep-coach" hidden></div>`
 const toggle=host.querySelector('button')!
 const area=host.querySelector<HTMLElement>('.prep-coach')!
 const valid=()=>active()&&toggle.isConnected&&!area.hidden&&!host.closest('[hidden],details:not([open])')
 let version=0
 const close=()=>{
  version++
  area.hidden=true
  area.replaceChildren()
  toggle.textContent='Coach drills'
  toggle.setAttribute('aria-expanded','false')
 }
 async function read(current:()=>boolean){
  const [work,account]=await Promise.all([loadTrainingCoachWork(client,owner,current),loadTiqAccount(client,owner,current)])
  return linkedDrills(work,account.coaches,today)
 }
 function notice(message:string){
  area.innerHTML=`<p role="status">${message}</p><button type="button" class="secondary">Check again</button>`
  area.querySelector('button')!.onclick=load
 }
 function show(drill:LinkedDrill){
  const visit=++version
  const current=()=>valid()&&version===visit
  const {row,skill,coach,day}=drill
  const panel=area.querySelector<HTMLElement>('[data-coach-progress]')!
  const progress=coachMatchProgress(owner,cards,today,format,drill)
  const review=day?getCoachAssignmentReview(row.assignment):undefined
  const feedback=review?.nextFocus||review?.note
  const instruction=typeof row.assignment.detail==='string'?row.assignment.detail:row.focus
  const stamp=day?'Checked in '+formatCalendarDay(day):row.dueDate?'Due '+formatCalendarDay(row.dueDate):'Assigned'
  panel.innerHTML=`<small>${html(coach.name)} · ${html(stamp)}</small>
   <strong>${skill.drill.title}</strong>
   <p class="prep-instruction">${feedback?`<b>${review?.nextFocus?'Next focus':'Coach feedback'}</b><br>${html(feedback)}`:html(instruction||skill.target)}</p>
   <button type="button" data-try-coach>Try ${skill.skill.toLowerCase()} as my focus</button>
   ${!day&&options.assignment?'<button type="button" class="secondary" data-coach-assignment>Practice &amp; check in</button>':
    openDrill?'<button type="button" class="secondary" data-coach-rep>Open assigned drill</button>':''}
   ${!progress?'<p>Check in from your assignment after practice. Then track this skill here in your match reviews.</p>':
    `<div class="prep-follow"><small>${format} · ${skill.skill}</small>
      <strong>Before &amp; after check-in</strong>
      <div class="prep-tally"><span>${progress.before.played} before</span><span>${progress.after.played} after</span></div>
      <p>Up to five matches in the four weeks on each side. Only answered questions count.</p>
      ${progress.highlights.length?`<fieldset><legend>${compose?'Choose what to share':'Your reviews'}</legend>
       ${progress.highlights.map(h=>`<label>${compose?`<input type="checkbox" value="${h.key}">`:''}<span>${h.text}</span></label>`).join('')}
       </fieldset>${compose?`<p data-coach-preview hidden></p>
        <p role="status">Edit your draft for ${html(coach.name)} before sending it in Coach Messages.</p>
        <button type="button" class="secondary" data-coach-update disabled>Open coach draft</button>`:''}`:
       `<p>${progress.after.played?'Review your matches after check-in to see how this skill held up.':'No completed matches in the four weeks after check-in yet.'}</p>`}
     </div>`}`
  panel.querySelector<HTMLButtonElement>('[data-try-coach]')!.onclick=()=>{
   if(!current())return
   close()
   tryFocus(skill.id)
  }
  const rep=panel.querySelector<HTMLButtonElement>('[data-coach-rep]')
  if(rep)rep.onclick=()=>{if(current())openDrill?.(skill.drill.id,rep)}
  const assignment=panel.querySelector<HTMLButtonElement>('[data-coach-assignment]')
  if(assignment)assignment.onclick=()=>{
   if(!current())return
   close()
   options.assignment?.(toggle,row.id)
  }
  const send=panel.querySelector<HTMLButtonElement>('[data-coach-update]')
  if(!compose||!send)return
  const checks=Array.from(panel.querySelectorAll('input'))
  const preview=panel.querySelector<HTMLElement>('[data-coach-preview]')!
  const text=()=>coachMatchDraft(format,drill,progress,checks.filter(c=>c.checked).map(c=>c.value))
  for(const check of checks)check.onchange=()=>{
   const body=text()
   preview.textContent=body
   preview.hidden=send.disabled=!body
  }
  send.onclick=async()=>{
   const draft=text()
   if(!current()||send.disabled||!draft||panel.hidden)return
   for(const field of [...checks,send])field.disabled=true
   send.textContent='Checking connection…'
   try{
    const latest=await read(current)
    if(!current()||panel.hidden)return
    if(localCalendarDate()!==today||!latest.some(item=>sameDrill(item,drill)))
     return notice('Your connection or assignment changed. Nothing was sent. Reopen your plan to refresh.')
    compose(send,coach.id,coach.name,draft)
   }catch{if(current())notice('Couldn’t confirm this coach. Nothing was sent.')}
   finally{if(current()){for(const field of [...checks,send])field.disabled=false;send.textContent='Open coach draft'}}
  }
 }
 async function load(){
  const visit=++version
  const current=()=>valid()&&version===visit
  area.innerHTML='<p role="status">Checking coach drills…</p>'
  try{
   const drills=await read(current)
   if(!current())return
   if(!drills.length)return notice('No linked TiQ drills found. Ask a connected coach to set a Match Day focus.')
   area.innerHTML=`<small>Coach assignment</small>
    ${drills.length===1?`<strong>${html(drills[0].row.title)}</strong>`:`<button type="button" class="secondary" data-choose-drill aria-expanded="false"></button>
     <div role="group" aria-label="Choose an assignment" hidden data-drill-list>
      ${drills.map(({row,coach,day},i)=>`<button type="button" class="secondary" aria-pressed="${i===0}" data-drill-choice>
       ${html(row.title)}<span>${html(coach.name)} · ${day?formatCalendarDay(day):row.dueDate?'Due '+formatCalendarDay(row.dueDate):'Assigned'}</span></button>`).join('')}
     </div>`}<div data-coach-progress></div>`
   const pick=area.querySelector<HTMLButtonElement>('[data-choose-drill]')
   if(pick){
    const list=area.querySelector<HTMLElement>('[data-drill-list]')!
    const content=area.querySelector<HTMLElement>('[data-coach-progress]')!
    const choices=list.querySelectorAll<HTMLButtonElement>('button')
    const expand=(open:boolean)=>{
     list.hidden=!open
     content.hidden=open
     pick.setAttribute('aria-expanded',String(open))
    }
    pick.textContent=drills[0].row.title
    pick.onclick=()=>{if(valid()&&pick.isConnected)expand(list.hidden)}
    choices.forEach((button,i)=>button.onclick=()=>{
     if(!valid()||list.hidden||!button.isConnected)return
     choices.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
     pick.textContent=drills[i].row.title
     expand(false)
     show(drills[i])
     pick.focus({preventScroll:true})
     pick.scrollIntoView({block:'nearest'})
    })
   }
   show(drills[0])
  }catch{if(current())notice('Coach drills are unavailable. You can still use your own game plan.')}
 }
 toggle.onclick=()=>{
  if(!active()||!toggle.isConnected)return
  if(!area.hidden)return close()
  area.hidden=false
  toggle.textContent='Close coach drills'
  toggle.setAttribute('aria-expanded','true')
  void load()
 }
 return close
}
