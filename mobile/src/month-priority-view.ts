import type {SupabaseClient} from '@supabase/supabase-js'
import type {TiqHistory} from '../../lib/tiq-self-assessment'
import {localCalendarDate} from './calendar-data'
import {mountCoachSelection,type CoachDraftAction} from './tiq-coach-draft'
import {monthActions,type monthPerformance} from './month-performance'
import {monthRequest,type MonthPriority} from './month-story'
import type {MonthImpact} from './month-impact'

export function bindMonthPriorities(body:HTMLElement,picks:MonthPriority[],report:ReturnType<typeof monthPerformance>,
 impact:MonthImpact,client:SupabaseClient,owner:string,tiq:TiqHistory|null,compose:CoachDraftAction|undefined,
 current:()=>boolean,bindCards:(root:HTMLElement)=>void,schedule:(root:HTMLElement,id:string,title:string,target:string)=>void){
 const root=body.querySelector<HTMLElement>('.month-priority')
 if(!root||!picks.length)return
 const select=root.querySelector<HTMLSelectElement>('[data-month-priority]')
 const action=root.querySelector<HTMLElement>('[data-month-actions]')!
 const selected=()=>picks.find(p=>p.skill.id===select?.value)??picks[0]
 const fresh=()=>current()&&root.isConnected&&localCalendarDate(new Date())===report.today
 function bind(pick:MonthPriority){
  const {skill}=pick
  // Calendar gets only the public drill cue. The private reason stays in My Lab.
  schedule(action,skill.drill.id,skill.drill.title,skill.target)
  const ask=action.querySelector<HTMLDetailsElement>('.ms-ask')
  if(!ask||!tiq||!compose||tiq.owner!==owner||tiq.student!==null)return
  const format=ask.querySelector('select')
  const host=ask.querySelector<HTMLElement>('[data-month-request]')!
  let visit=0
  const open=()=>{
   const version=++visit
   host.replaceChildren()
   if(!ask.open)return
   if(!fresh()){host.textContent='Reopen your recap to check the latest results.';return}
   const valid=()=>fresh()&&visit===version&&ask.isConnected&&ask.open&&!ask.closest('[hidden],details:not([open])')
   if(!valid())return
   const request=monthRequest(report,impact,pick,pick.format??(format?.value==='doubles'?'doubles':'singles'))
   mountCoachSelection(host,client,owner,valid,request.items,request.draft,compose,undefined,
    {coaches:tiq.coaches,moreCoaches:tiq.moreCoaches,privateOnly:true})
  }
  ask.ontoggle=open
  if(format)format.onchange=open
 }
 bind(selected())
 if(select)select.onchange=()=>{
  if(!current()||!select.isConnected)return
  const pick=selected()
  root.querySelector('[data-month-title]')!.textContent=pick.skill.drill.title
  // A new drill requires a fresh calendar receipt and a fresh coach draft.
  action.innerHTML=monthActions(pick,!!action.querySelector('.ms-ask'))
  bindCards(action)
  bind(pick)
 }
}

export function closeMonthRequest(body:HTMLElement){
 const ask=body.querySelector<HTMLDetailsElement>('.ms-ask')
 if(ask)ask.open=false
}
