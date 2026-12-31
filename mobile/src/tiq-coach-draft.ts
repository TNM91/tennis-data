import type {SupabaseClient} from '@supabase/supabase-js'
import {loadCoachChatConnections} from './coach-chats-data'
import type {TiqCoach,TiqHistory} from '../../lib/tiq-self-assessment'
import {html} from './html'
import {loadTiqAccount} from './tiq-account-data'
import {coachDraft,type coachHighlights,type WeekReport} from './tiq-week-report'

export type CoachDraftAction=(id:string,name:string,body:string)=>void
export function mountCoachDraft(host:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,
 report:WeekReport,items:ReturnType<typeof coachHighlights>,compose:CoachDraftAction){
 mountCoachSelection(host,client,owner,active,items,selected=>coachDraft(report,items,selected),compose)
}

export function mountCoachSelection(host:HTMLElement,client:SupabaseClient,owner:string,active:()=>boolean,
 items:readonly {id:string;text:string;label?:string}[],draft:(checked:string[])=>string,compose:CoachDraftAction,
 checkReport?:(current:()=>boolean)=>Promise<boolean>,inline?:Pick<TiqHistory,'coaches'|'moreCoaches'>&{privateOnly?:boolean}){
 if(!items.length)return
 host.innerHTML=inline?'<div class="week-coach"><div data-compose></div></div>':`<details class="week-coach"><summary>${checkReport?'Request coach review':'Ask my coach'}</summary>
  <p>Choose highlights for one message. Your full report stays private.</p>
  <div data-compose></div></details>`
 const details=host.querySelector('details')
 const area=host.querySelector<HTMLElement>('[data-compose]')!
 let visit=0
 function retry(message:string){
  area.innerHTML=`<p role="status">${message}</p><button type="button" class="secondary">Check again</button>`
  area.querySelector('button')!.onclick=()=>void load()
 }
 async function load(initial?:typeof inline){
  const request=++visit
  const valid=()=>active()&&area.isConnected&&(!details||details.open)&&request===visit
  area.innerHTML='<p role="status">Checking your coach connections…</p>'
  try{
   const {coaches,moreCoaches}=initial??await loadTiqAccount(client,owner,valid)
   if(!valid())return
   if(!coaches.length)return retry('Connect with a coach in Coach & training to ask for feedback.')
   const unique=(coach:TiqCoach,list:TiqCoach[])=>list.filter(c=>c.name.trim().toLowerCase()===coach.name.trim().toLowerCase()).length===1
   const chat=inline?.privateOnly?await loadCoachChatConnections(client,owner,valid):undefined
   if(!valid())return
   const eligible=coaches.filter(c=>!chat||chat.connections.some(link=>link.id===c.id&&link.role==='player'))
   if(!eligible.length)return retry('No private coach conversation is available.')
   const available=eligible.filter(c=>unique(c,coaches))
   if(!available.length)return retry('Two connections have the same name. Confirm their names in Coach & training first.')
   const only=inline&&coaches.length===1&&!moreCoaches?available[0]:undefined
   area.innerHTML=`${only?`<div class="pi-recipient"><small>Private draft</small><strong>To ${html(only.name)}</strong></div>`:`<label>Coach<select data-week-coach><option value="">Choose a coach</option>
    ${available.map(c=>`<option value="${html(c.id)}">${html(c.name)}</option>`).join('')}</select></label>`}
    ${available.length!==eligible.length?'<p>Connections with duplicate names are left out.</p>':''}
    ${checkReport?'<button type="button" class="secondary" data-coach-replies disabled>Read coach replies</button>':''}
    <fieldset><legend>${inline?'Choose what to share':'Include in my message'}</legend>
     ${items.map(item=>`<label><input type="checkbox" value="${html(item.id)}"><span>${html(item.label??item.text)}</span></label>`).join('')}
    </fieldset><div data-preview hidden><small>Message preview</small><p></p></div>
    <p role="status">${inline?'Review and edit before sending.':'You can edit the draft in Coach Messages before sending.'}</p>
    <button type="button" class="secondary" data-open-draft disabled>Open coach draft</button>`
   const select=area.querySelector('select')
   const recipient=()=>only??available.find(c=>c.id===select?.value)
   const checks=Array.from(area.querySelectorAll('input'))
   const preview=area.querySelector<HTMLElement>('[data-preview]')!
   const button=area.querySelector<HTMLButtonElement>('[data-open-draft]')!
   const replies=area.querySelector<HTMLButtonElement>('[data-coach-replies]')
   const body=()=>draft(checks.filter(c=>c.checked).map(c=>c.value))
   function update(){
    const text=body()
    preview.hidden=!text
    preview.querySelector('p')!.textContent=text
    button.disabled=!text||!recipient()
    if(replies)replies.disabled=!recipient()
   }
   for(const check of checks)check.onchange=update
   let previous=select?.value
   if(select)select.onchange=()=>{
    // Optional details were chosen for one recipient only.
    if(previous&&previous!==select.value)for(const check of checks)check.checked=false
    previous=select.value
    update()
   }
   update()
   async function open(action:HTMLButtonElement,readOnly:boolean){
    const coach=recipient(),text=readOnly?'':body()
    if(action.disabled||!coach||(!readOnly&&!text)||!valid())return
    for(const field of [select,...checks,button])if(field)field.disabled=true
    if(replies)replies.disabled=true
    action.textContent='Checking connection…'
    try{
     const [latest,unchanged]=await Promise.all([loadTiqAccount(client,owner,valid),checkReport&&!readOnly?checkReport(valid):true])
     if(!valid())return
     if(!unchanged){
      area.innerHTML='<p role="status">Your report changed. Refresh your plan and review the latest details before sharing.</p>'
      return
     }
     if(!unique(coach,latest.coaches)||!latest.coaches.some(c=>c.id===coach.id&&c.name===coach.name&&c.updatedAt===coach.updatedAt))
      return retry('Your connection changed. Please choose your coach again.')
     if(inline?.privateOnly){
      const latestChat=await loadCoachChatConnections(client,owner,valid)
      if(!valid())return
      if(!latestChat.connections.some(c=>c.id===coach.id&&c.role==='player'))return retry('This conversation is no longer available.')
     }
     compose(coach.id,coach.name,text)
     if(valid()){if(details)details.open=false;area.replaceChildren()}
    }catch{if(valid())retry('Couldn’t confirm your coach. Nothing was sent.')}
   }
   button.onclick=()=>void open(button,false)
   if(replies)replies.onclick=()=>void open(replies,true)
  }catch{if(valid())retry('Coach connections are unavailable. Nothing was sent.')}
 }
 if(!details){void load(inline);return}
 details.ontoggle=()=>{
  if(details.open)void load()
  else{visit++;area.replaceChildren()}
 }
}
