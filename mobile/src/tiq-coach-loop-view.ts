import type {SupabaseClient} from '@supabase/supabase-js'
import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {formatCalendarDay} from '../../lib/calendar-date'
import {getCoachAssignmentReview} from '../../lib/coach-storage'
import {html} from './html'
import type {LinkedDrill} from './tiq-coach-loop'
import {mountDrillReport,readCoachDrills} from './coach-match-impact'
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
 const {owner,today}=source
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

 function notice(message:string){
  area.innerHTML=`<p role="status">${message}</p><button type="button" class="secondary">Check again</button>`
  area.querySelector('button')!.onclick=load
 }
 function show(drill:LinkedDrill){
  const visit=++version
  const current=()=>valid()&&version===visit
  const {row,skill,coach,day}=drill
  const panel=area.querySelector<HTMLElement>('[data-coach-progress]')!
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
   ${!day?'<p>Check in from your assignment after practice. Then track this skill here in your match reviews.</p>':
    '<div class="prep-follow"></div>'}`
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
  if(day)mountDrillReport(panel.querySelector<HTMLElement>('.prep-follow')!,client,source,drill,format,current,compose,undefined,notice)
 }
 async function load(){
  const visit=++version
  const current=()=>valid()&&version===visit
  area.innerHTML='<p role="status">Checking coach drills…</p>'
  try{
   const drills=await readCoachDrills(client,owner,today,current)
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
