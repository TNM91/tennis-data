import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {formatCaptainPracticeDate} from '../../lib/captain-practice-invite'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {practiceId} from '../../lib/native-player-practice-contract'
import {practiceReminderLimit,type PracticeReminderReview,type PracticeReminderSend} from '../../lib/native-practice-reminder-contract'
import {updateTimestamp} from '../../lib/native-updates-contract'
import type {NativePractice} from './captain-practices-data'
import {html} from './match-details'
import type {TeamScope} from './team-room-data'
import websiteUi from '../generated/website-ui.json'

export function openPracticeReminder(client:SupabaseClient,owner:string,scope:TeamScope,practice:NativePractice,current:()=>boolean,onBack?:()=>void){
 const dialog=document.createElement('dialog')
 const previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-reminder-dialog'
 dialog.setAttribute('aria-label','Practice reminder')
 let disposed=false,busy=false,review:PracticeReminderReview|null=null,pending:PracticeReminderSend|null=null
 let scheduled:{id:string;date:string;count:number}|null=null
 let availableDays:number[]=[]
 let count:number|null=null,notice='',stale=false
 const active=()=>!disposed&&current()
 const focus=()=>dialog.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})
 const dispose=()=>{
  disposed=true
  document.removeEventListener('visibilitychange',resume)
  dialog.remove()
  if(current()&&previous?.isConnected)previous.focus({preventScroll:true})
 }
 const close=()=>{if(!busy&&active()){dispose();onBack?.()}}
 const request=async(body?:PracticeReminderSend|{cancelId:string}|(PracticeReminderSend&{days:number}),plan=false)=>{
  const {data,error}=await client.auth.getSession()
  if(error||data.session?.user.id!==owner||!data.session.access_token||!active())throw Error('Sign in again to view the reminder.')
  const options={
   url:'https://www.tenaceiq.com/api/mobile/captain/practices/reminder?'+new URLSearchParams({
    team:scope.teamName,league:scope.leagueName,flight:scope.flight,eventId:practice.id,...(!body?{plan:'1'}:{}),
   }),
   headers:{Authorization:'Bearer '+data.session.access_token,'Cache-Control':'no-store','Content-Type':'application/json'},
   responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:20000,
   webFetchExtra:{cache:'no-store' as const},
  }
  const result=plan?await CapacitorHttp.patch({...options,data:body}):body?await CapacitorHttp.post({...options,data:body}):await CapacitorHttp.get(options)
  if(!active())throw Error('Practice reminder closed.')
  if([403,404,409].includes(result.status)){
   stale=true
   throw Error('This practice changed. Refresh the recipient list before sending.')
  }
  const value=result.data
  if(result.status!==200||value?.ok!==true||value.owner!==owner||value.eventId!==practice.id||
     value.scope?.teamName!==scope.teamName||value.scope?.leagueName!==scope.leagueName||value.scope?.flight!==scope.flight)
   throw Error('Practice reminder unavailable.')
  return value
 }
 const load=async()=>{
  if(!active()||busy)return
  busy=true;review=null;pending=null;stale=false;notice='';render()
  try{
   const value=await request()
   if(!active())return
   if(!updateTimestamp(value.updatedAt)||typeof value.date!=='string'||!isValidCalendarDate(value.date)||
      typeof value.alreadySent!=='boolean'||!Array.isArray(value.recipients)||
      value.recipients.length>practiceReminderLimit||
      value.recipients.some((r:PracticeReminderReview['recipients'][number])=>!practiceId(r?.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>300)||
      new Set(value.recipients.map((r:PracticeReminderReview['recipients'][number])=>r.id)).size!==value.recipients.length)throw Error()
   scheduled=value.scheduled??null
   if(scheduled&&(!practiceId(scheduled.id)||!isValidCalendarDate(scheduled.date)||!Number.isInteger(scheduled.count)))throw Error()
   availableDays=[1,2,3].filter(days=>typeof value.today==='string'&&Date.parse(value.date)-days*86400000>Date.parse(value.today))
   review={updatedAt:value.updatedAt,date:value.date,alreadySent:value.alreadySent,recipients:value.recipients}
   notice=''
  }catch{if(active())notice=stale?'This practice is unavailable for reminders.':'Couldn’t check recipients. Refresh to try again.'}
  finally{busy=false;if(active()){render();focus()}}
 }
 const plan=async(days:number)=>{
  if(!active()||busy||!review||stale||pending||review.alreadySent)return
  const intent=scheduled?{cancelId:scheduled.id}:{requestId:crypto.randomUUID(),updatedAt:review.updatedAt,recipientIds:review.recipients.map(r=>r.id),days}
  busy=true;render()
  try{
   const result=await request(intent,true)
   if(!active())return
   if(scheduled?result.scheduled!==null:result.scheduled?.id!==('requestId' in intent?intent.requestId:null))throw Error()
   if(!Array.isArray(result.recipients)||result.recipients.some((r:{id:string;name:string})=>!practiceId(r?.id)||typeof r.name!=='string'))throw Error()
   if(review)review.recipients=result.recipients
   scheduled=result.scheduled
   notice=scheduled?'':'Reminder cancelled.'
  }catch{stale=true;notice='Schedule not confirmed. Refresh recipients to check.'}
  finally{busy=false;if(active()){render();focus()}}
 }
 const send=async()=>{
  if(!active()||busy||stale||!review?.recipients.length||review.alreadySent||count!==null)return
  pending??={requestId:crypto.randomUUID(),updatedAt:review.updatedAt,recipientIds:review.recipients.map(r=>r.id)}
  busy=true;notice='';render()
  try{
   const result=await request(pending)
   if(!active())return
   if(!Number.isInteger(result.count)||result.count<0||result.count>pending.recipientIds.length)throw Error()
   count=result.count;notice=''
  }catch{if(active())notice=stale?'This practice changed or a reminder was already sent. Refresh before sending.':'Send could not be confirmed. Retry this same reminder to check it.'}
  finally{busy=false;if(active()){render();focus()}}
 }
 const render=()=>{
  if(!active())return
  dialog.innerHTML=`<header class="practice-reminder-heading"><span aria-hidden="true">${websiteUi.icons.alerts}</span><h1 tabindex="-1">${count===null?'Remind players':count?'Reminder sent':'No reminder needed'}</h1></header>
  <section class="practice-reminder-context"><p class="stat-eyebrow">Practice</p><h2>${html(practice.title)}</h2>${review?'<p>'+html(formatCaptainPracticeDate(review.date))+'</p>':''}</section>
  ${count!==null?`<section class="practice-reminder-outcome" data-reminder-outcome="${count?'sent':'none'}"><p>${count?`Reminder added to Updates for ${count} ${count===1?'player':'players'}.`:'Nobody on this list still needs a reminder.'}</p><p class="practice-reminder-note">Return to sign-ups to check the latest replies.</p></section>`:
   review?.alreadySent?'<section class="practice-reminder-outcome" data-reminder-outcome="already"><p>A reminder has already been sent for this practice.</p></section>':
   review?.recipients.length?`<section class="practice-reminder-recipients" aria-labelledby="practice-reminder-recipients-title"><h2 id="practice-reminder-recipients-title">${review.recipients.length} ${review.recipients.length===1?'teammate':'teammates'} to remind</h2><p>Only teammates who still need to reply will get an alert in Updates.</p><p class="practice-reminder-note">Your player search doesn't limit recipients.</p>
    <ul role="list" aria-label="Reminder recipients">${review.recipients.map(r=>{
     const initials=r.name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]||'').join('').toLocaleUpperCase()||'?'
     return `<li><span class="practice-reminder-avatar" aria-hidden="true">${html(initials)}</span><strong>${html(r.name)}</strong></li>`
    }).join('')}</ul></section>`:
   review?'<section class="practice-reminder-outcome" data-reminder-outcome="empty"><p>No players are eligible for a reminder.</p></section>':''}
  ${count===null&&!pending&&review&&!review.alreadySent&&!stale&&scheduled?`<section class="practice-plan"><strong>Reminder set · ${html(formatCaptainPracticeDate(scheduled.date))}</strong><p>Morning delivery · Central time. Editing the practice cancels this reminder.</p>
   <button class="secondary" data-cancel-plan ${busy?'disabled':''}>Cancel reminder</button></section>`:''}
  <p role="status" aria-atomic="true">${html(busy?(pending?'Rechecking replies and sending…':'Checking practice replies…'):notice)}</p>
  <div class="practice-reminder-actions">
  ${count===null&&!stale&&!scheduled&&review&&!review.alreadySent&&review.recipients.length?
   `<button type="button" data-send ${busy?'disabled':''}>${pending?'Retry same reminder':'Send reminder'}</button>`:''}
  ${count===null&&!stale&&!scheduled&&!pending&&review&&!review.alreadySent&&review.recipients.length&&availableDays.length?
   `<details class="practice-plan"><summary>Schedule instead</summary><p>Send once in Updates around 8–9 AM Central. Ask for replies by that evening. Late replies are welcome.</p>
   <label>Days before practice<select data-days>${availableDays.map(d=>'<option value="'+d+'">'+d+(d===1?' day':' days')+' before</option>').join('')}</select></label>
   <button class="secondary" data-plan ${busy?'disabled':''}>Schedule reminder</button></details>`:''}
  ${count===null&&(!pending||stale)&&!review?.alreadySent?
   `<button type="button" class="secondary" data-refresh ${busy?'disabled':''}>Refresh recipients</button>`:''}
  <button type="button" class="secondary" data-close ${busy?'disabled':''}>Back to sign-ups</button></div>`
  dialog.querySelector('[data-plan]')?.addEventListener('click',()=>void plan(Number(dialog.querySelector<HTMLSelectElement>('[data-days]')?.value)))
  dialog.querySelector('[data-cancel-plan]')?.addEventListener('click',()=>void plan(0))
  dialog.querySelector('[data-send]')?.addEventListener('click',()=>{void send()})
  dialog.querySelector('[data-refresh]')?.addEventListener('click',()=>{void load()})
  dialog.querySelector('[data-close]')?.addEventListener('click',close)
 }
 const resume=()=>{
  if(!active()||document.visibilityState!=='visible')return
  render()
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 document.addEventListener('visibilitychange',resume)
 document.body.append(dialog)
 dialog.showModal()
 void load()
 focus()
 return {dispose,back:close,isOpen:()=>!disposed}
}
