import type {SupabaseClient} from '@supabase/supabase-js'
import type {TiqCoach} from '../../lib/tiq-self-assessment'
import {html} from './html'
import {loadTiqAccount} from './tiq-account-data'
import {coachDraft,type coachHighlights,type WeekReport} from './tiq-week-report'

export type CoachDraftAction=(id:string,name:string,body:string)=>void
export function mountCoachDraft(host:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,
 report:WeekReport,items:ReturnType<typeof coachHighlights>,compose:CoachDraftAction){
 if(!items.length)return
 host.innerHTML=`<details class="week-coach"><summary>Ask my coach</summary>
  <p>Choose highlights for one message. Your full report stays private.</p>
  <div data-compose></div></details>`
 const details=host.querySelector('details')!
 const area=host.querySelector<HTMLElement>('[data-compose]')!
 let visit=0
 function retry(message:string){
  area.innerHTML=`<p role="status">${message}</p><button type="button" class="secondary">Check again</button>`
  area.querySelector('button')!.onclick=load
 }
 async function load(){
  const request=++visit
  const valid=()=>active()&&details.isConnected&&details.open&&request===visit
  area.innerHTML='<p role="status">Checking your coach connections…</p>'
  try{
   const {coaches}=await loadTiqAccount(client,owner,valid)
   if(!valid())return
   if(!coaches.length)return retry('Connect with a coach in Coach & training to ask for feedback.')
   const unique=(coach:TiqCoach,list:TiqCoach[])=>list.filter(c=>c.name.trim().toLowerCase()===coach.name.trim().toLowerCase()).length===1
   const available=coaches.filter(c=>unique(c,coaches))
   if(!available.length)return retry('Two connections have the same name. Confirm their names in Coach & training first.')
   area.innerHTML=`<label>Coach<select data-week-coach><option value="">Choose a coach</option>
    ${available.map(c=>`<option value="${html(c.id)}">${html(c.name)}</option>`).join('')}</select></label>
    ${available.length!==coaches.length?'<p>Connections with duplicate names are left out.</p>':''}
    <fieldset><legend>Include in my message</legend>
     ${items.map(item=>`<label><input type="checkbox" value="${item.id}"><span>${html(item.text)}</span></label>`).join('')}
    </fieldset><div data-preview hidden><small>Message preview</small><p></p></div>
    <p role="status">You can edit the draft in Coach Messages before sending.</p>
    <button type="button" class="secondary" data-open-draft disabled>Open coach draft</button>`
   const select=area.querySelector('select')!
   const checks=Array.from(area.querySelectorAll('input'))
   const preview=area.querySelector<HTMLElement>('[data-preview]')!
   const button=area.querySelector('button')!
   const body=()=>coachDraft(report,items,checks.filter(c=>c.checked).map(c=>c.value))
   function update(){
    const text=body()
    preview.hidden=!text
    preview.querySelector('p')!.textContent=text
    button.disabled=!text||!select.value
   }
   for(const field of [select,...checks])field.onchange=update
   button.onclick=async()=>{
    const coach=available.find(c=>c.id===select.value),text=body()
    if(button.disabled||!coach||!text||!valid())return
    for(const field of [select,...checks,button])field.disabled=true
    button.textContent='Checking connection…'
    try{
     const latest=await loadTiqAccount(client,owner,valid)
     if(!valid())return
     if(!unique(coach,latest.coaches)||!latest.coaches.some(c=>c.id===coach.id&&c.name===coach.name&&c.updatedAt===coach.updatedAt))
      return retry('Your connection changed. Please choose your coach again.')
     compose(coach.id,coach.name,text)
    }catch{if(valid())retry('Couldn’t confirm your coach. Nothing was sent.')}
   }
  }catch{if(valid())retry('Coach connections are unavailable. Nothing was sent.')}
 }
 details.ontoggle=()=>{
  if(details.open)void load()
  else{visit++;area.replaceChildren()}
 }
}
