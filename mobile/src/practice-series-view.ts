import {seriesDashboard,validSeriesDays,type SeriesDay} from './practice-series-dashboard'
import type {SupabaseClient} from '@supabase/supabase-js'
import {CapacitorHttp} from '@capacitor/core'
import {formatCaptainPracticeDate,formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {practiceId} from '../../lib/native-player-practice-contract'
import {html} from './html'
import type {NativePractice} from './captain-practices-data'
import type {TeamScope} from './team-room-data'
import websiteUi from '../generated/website-ui.json'

type DateRow={date:string;time:string;conflict?:boolean;upcoming?:boolean;status?:string}
type Series={mode:'preview'|'existing';dates:DateRow[];snapshot:string;names?:string[];revision?:string}

export function openPracticeSeries(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,current:()=>boolean,refresh:()=>void,openDate:(id:string,filter:'all'|'unanswered'|'waitlist')=>void){
 const dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-occurrence-dialog practice-series'
 dialog.setAttribute('aria-label','Practice series')
 let disposed=false,busy=false,confirmStop=false,changed=false,step=p.recurrence==='biweekly'?14:7,total=4
 let series:Series|null=null,message='',saved=''
 type Person={id:string;name:string;waitingDate:string}
 let target:SeriesDay|null=null,people:Person[]=[],selected:Person|null=null
 const active=()=>!disposed&&current()
 const dispose=()=>{disposed=true;dialog.remove();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const close=()=>{
  if(busy)return
  if(target){
   if(selected&&!saved)selected=null
   else{const sent=Boolean(saved);target=null;selected=null;people=[];saved='';if(sent){void request('preview');return}}
   render();return
  }
  if(confirmStop){confirmStop=false;render();return}
  dispose();if(changed&&current())refresh()
 }
 const request=async(action:'preview'|'create'|'stop'|'offers'|'offer')=>{
  if(!active()||busy)return
  const snapshot=series?.snapshot
  if(action!=='preview'&&!snapshot)return
  const offering=action==='offers'||action==='offer'
  const eventId=target?.id||p.id
  busy=true;message='';confirmStop=false;if(!offering)series=null;render()
  try{
   const session=await client.auth.getSession()
   if(!active()||session.error||session.data.session?.user.id!==owner)throw Error()
   if(!offering&&action!=='preview')changed=true
   const res=await CapacitorHttp.post({
    url:'https://www.tenaceiq.com/api/mobile/captain/practices/series',
    headers:{Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
    webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000,
    data:{eventId,...(selected?{personId:selected.id}:{}),team:scope.teamName,league:scope.leagueName,flight:scope.flight,step,total,action,
     ...(action!=='preview'?{snapshot}:{}),...(action==='create'?{requestId:crypto.randomUUID()}:{})}
   })
   const check=await client.auth.getSession()
   if(!active()||check.error||check.data.session?.user.id!==owner)throw Error()
   if(res.status===409){message='Practice or roster changed. Go back and refresh practices.';return}
   const value=res.data,r=value?.result
   if(res.status!==200||value?.ok!==true||value.owner!==owner||value.eventId!==eventId||!r)throw Error()
   if(action==='offers'){
    if(r.mode!=='offers'||!Array.isArray(r.people)||r.people.length>200||r.people.some((x:Person)=>!practiceId(x.id)||typeof x.name!=='string'||!isValidCalendarDate(x.waitingDate)))throw Error()
    people=r.people
   }else if(action==='offer'){
    if(r.mode!=='offered'||!selected)throw Error()
    saved='Invitation sent to '+selected.name+' in Updates.'
   }else if(action==='create'&&r.mode==='created'&&r.count===total&&Number.isInteger(r.alerts)&&r.alerts>=0&&r.alerts<=200){
    saved=total+' practices added. '+r.alerts+(r.alerts===1?' invitation':' invitations')+' in Updates. Each date has a separate RSVP list.'
   }else if(action==='stop'&&r.mode==='stopped'&&Number.isInteger(r.count)&&r.count>=0&&r.count<=6){
    saved=r.count+(r.count===1?' practice cancelled.':' practices cancelled.')+' Let your team know in chat.'
   }else{
    if(!['existing','preview'].includes(r.mode)||!Array.isArray(r.dates)||!r.dates.length||r.dates.length>7||
     !/^[a-f0-9]{32}$/.test(r.snapshot)||r.dates.some((d:DateRow)=>!isValidCalendarDate(d.date)||typeof d.time!=='string'||
       (r.mode==='existing'?typeof d.upcoming!=='boolean':typeof d.conflict!=='boolean')))throw Error()
    if(r.mode==='existing'&&!validSeriesDays(r.dates))throw Error()
    if(r.mode==='preview'&&(r.dates.length!==total||Date.parse(r.revision)!==Date.parse(p.updatedAt)||!Array.isArray(r.names)||
     !r.names.length||r.names.length>200||r.names.some((name:unknown)=>typeof name!=='string')))throw Error()
    series=r
   }
  }catch{message=action==='preview'?'Couldn’t check the series. Refresh and try again.':'Change not confirmed. Refresh to check the series before retrying.'}
  finally{busy=false;if(offering&&message){target=null;selected=null;people=[];series=null}if(active())render()}
 }
 const offerPanel=()=>{
  if(!target)return ''
  const when=html(formatCaptainPracticeDate(target.date)+' · '+(formatCaptainPracticeTime(target.time)||'Time TBD'))
  return `<section class="series-offer">
   <p class="stat-eyebrow">Open practice</p><strong>${when}</strong>
   ${saved?'':selected?`<p>Invite <strong>${html(selected.name)}</strong> privately in Updates? Their waitlist place stays the same. This won’t reserve a spot.</p>
    <button data-send-offer>Send invitation</button>`:
    people.length?`<p>These teammates are waiting on another date and haven’t replied for this one.</p>
     <ol class="series-roster">${people.map((person,i)=>`<li><button class="secondary" data-pick="${i}"><span class="series-row"><strong>${html(person.name)}</strong> ›</span><small>Waitlisted · ${html(formatCaptainPracticeDate(person.waitingDate))}</small></button></li>`).join('')}</ol>`:
    '<p>No eligible teammates left to invite for this date.</p>'}
  </section>`
 }
 const render=()=>{
  const plan=series?.mode==='preview',rows=target?[]:series?.dates||[],later=rows.filter(d=>d.upcoming),conflict=rows.some(d=>d.conflict)
  dialog.innerHTML=`<header class="practice-occurrence-heading"><span aria-hidden="true">${websiteUi.icons.calendar}</span><h1 tabindex="-1">${target?'Invite from waitlist':confirmStop?'Cancel future dates?':'Practice series'}</h1></header>
  <p class="practice-occurrence-team">${html(scope.teamName)}${target?'':' · '+html(formatCaptainPracticeDate(p.date))}</p>
  ${plan?`<div class="series-options"><label>Repeat<select data-step><option value="7" ${step===7?'selected':''}>Weekly</option><option value="14" ${step===14?'selected':''}>Every 2 weeks</option></select></label>
  <label>Add dates<select data-total>${[2,4,6].map(n=>'<option '+(total===n?'selected':'')+'>'+n+'</option>').join('')}</select></label></div>
  <p>${html(p.facility||'Location not set')} · ${p.capacity===null?'No limit':p.capacity+' spots per date'}</p>`:''}
  ${busy?'':target?offerPanel():series?.mode==='existing'&&!confirmStop?seriesDashboard(series.dates as SeriesDay[]):series?`<ol class="series-dates">${(confirmStop?later:rows).map(d=>`<li><strong>${html(formatCaptainPracticeDate(d.date))}</strong><span>${d.conflict?'Already booked':d.status==='cancelled'?'Cancelled':html(formatCaptainPracticeTime(d.time)||'Time TBD')}</span></li>`).join('')}</ol>`:''}
  ${plan?`<details><summary>Review roster (${series?.names?.length})</summary>${series?.names?.map(n=>'<p>'+html(n)+'</p>').join('')}</details>
   ${conflict?'<p role="alert">Your team already has practice at this time. Choose a different schedule.</p>':
    `<p>You’re in for each date. Teammates RSVP separately from one invite in Updates.</p>
    <button data-create-series>Add ${total} dates &amp; invite</button>`}`:
   later.length?confirmStop?`<p>Only these dates will be cancelled. The original practice stays on the calendar. Tell your team in chat.</p>
   <button data-confirm-stop>Cancel ${later.length} future ${later.length===1?'date':'dates'}</button>`:
   '<button class="secondary" data-stop>Cancel future dates</button>':''}
  <p role="status">${html(busy?'Checking practice dates…':saved||message)}</p>
  ${message?'<button class="secondary" data-reload>Refresh series</button>':''}
  <button class="secondary" data-back ${busy?'disabled':''}>${target?selected&&!saved?'Back to players':'Back to series':confirmStop?'Keep dates':'Back to practice'}</button>`
  for(const selector of ['[data-step]','[data-total]'])dialog.querySelector<HTMLSelectElement>(selector)?.addEventListener('change',e=>{
   const n=Number((e.target as HTMLSelectElement).value)
   if(selector==='[data-step]')step=n;else total=n
   void request('preview')
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-roster-date],[data-no-reply],[data-waiting]').forEach(button=>button.onclick=()=>{
   if(busy||!active())return
   const id=button.dataset.rosterDate||button.dataset.noReply||button.dataset.waiting
   if(!id)return
   dispose();openDate(id,button.dataset.noReply?'unanswered':button.dataset.waiting?'waitlist':'all')
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-offers]').forEach(button=>button.onclick=()=>{
   target=(series?.dates as SeriesDay[]).find(d=>d.id===button.dataset.offers)||null
   if(target)void request('offers')
  })
  dialog.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(button=>button.onclick=()=>{
   selected=people[Number(button.dataset.pick)];render()
  })
  dialog.querySelector('[data-send-offer]')?.addEventListener('click',()=>void request('offer'))
  dialog.querySelector('[data-create-series]')?.addEventListener('click',()=>void request('create'))
  dialog.querySelector('[data-stop]')?.addEventListener('click',()=>{confirmStop=true;render()})
  dialog.querySelector('[data-confirm-stop]')?.addEventListener('click',()=>void request('stop'))
  dialog.querySelector('[data-reload]')?.addEventListener('click',()=>void request('preview'))
  dialog.querySelector('[data-back]')?.addEventListener('click',close)
  dialog.scrollTop=0;dialog.querySelector('h1')?.focus({preventScroll:true})
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 document.body.append(dialog);dialog.showModal();void request('preview')
 return {dispose,back:close,isOpen:()=>!disposed}
}
