import type {SupabaseClient} from '@supabase/supabase-js'
import {CapacitorHttp} from '@capacitor/core'
import {formatCaptainPracticeDate} from '../../lib/captain-practice-invite'
import {html} from './match-details'
import type {NativePractice} from './captain-practices-data'
import type {TeamScope} from './team-room-data'

type Mark={arrival?:string;id:string;present:boolean|null;marked:number;attended:number}
const replies={in:'In',out:'Out',maybe:'Maybe',unanswered:'No reply',waitlist:'Waitlisted'}

type AttendanceEdit={id:string;expected:boolean|null;present:boolean|null}
async function requestAttendance(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,active:()=>boolean,edits:AttendanceEdit[]=[]){
 const write=edits.length>0
 const session=await client.auth.getSession()
 if(!active()||session.error||session.data.session?.user.id!==owner)throw Error()
 const response=await CapacitorHttp.request({
  method:write?'PATCH':'GET',
  url:'https://www.tenaceiq.com/api/mobile/captain/practices/attendance?'+new URLSearchParams({team:scope.teamName,league:scope.leagueName,flight:scope.flight,eventId:p.id,stamp:p.updatedAt,arrivals:'1'}),
  headers:{Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
  webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000,
  ...(write?{data:{changes:edits}}:{})
 })
 const check=await client.auth.getSession()
 if(!active()||check.error||check.data.session?.user.id!==owner)throw Error()
 if(response.status===409)return null
 const data=response.data,rows:Mark[]=data?.marks
 if(response.status!==200||data?.ok!==true||data.owner!==owner||data.eventId!==p.id||!Array.isArray(rows)||rows.length!==p.roster.length||
  rows.some(m=>!m||![true,false,null].includes(m.present)||!Number.isInteger(m.marked)||!Number.isInteger(m.attended)||m.attended<0||m.attended>m.marked||m.marked>8)||
  p.roster.some(person=>!rows.some(m=>m.id===person.id))||edits.some(x=>!rows.some(m=>m.id===x.id&&m.present===x.present)))throw Error()
 return rows
}

export async function countPracticeAttendance(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,active:()=>boolean){
 const marks=await requestAttendance(client,owner,scope,p,active)
 if(!marks)throw Error('Practice changed.')
 return marks.filter(mark=>mark.present===true).length
}

export function openAttendance(client:SupabaseClient,owner:string,scope:TeamScope,p:NativePractice,current:()=>boolean,onReturn?:()=>void){
 const dialog=document.createElement('dialog')
 const previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-roll'
 dialog.setAttribute('aria-label','Practice attendance')
 dialog.innerHTML=`<p class="stat-eyebrow">${html(formatCaptainPracticeDate(p.date))}</p>
 <h1>Attendance</h1><p>${html(p.title)}</p>
 <p class="rating-context">Private to you · RSVPs unchanged</p>
 <div data-summary></div><div data-players></div>
 <footer><p role="status"></p><button data-save hidden>Save attendance</button>
 <button class="secondary" data-back>Back to practice</button></footer>`
 const players=dialog.querySelector<HTMLElement>('[data-players]')!
 const summary=dialog.querySelector<HTMLElement>('[data-summary]')!
 const status=dialog.querySelector<HTMLElement>('[role=status]')!
 const save=dialog.querySelector<HTMLButtonElement>('[data-save]')!
 const exit=dialog.querySelector<HTMLButtonElement>('[data-back]')!
 const returnLabel=onReturn?'Back to results':'Back to practice'
 exit.textContent=returnLabel
 let closed=false,saving=false,discard=false,marks:Mark[]=[]
 const draft=new Map<string,boolean|null>()
 const active=()=>!closed&&current()
 const dispose=()=>{closed=true;dialog.remove();if(current())previous?.focus({preventScroll:true})}
 const changes=()=>marks.filter(m=>draft.get(m.id)!==m.present).map(m=>({id:m.id,expected:m.present,present:draft.get(m.id)??null}))
 const back=()=>{
  if(saving)return
  if(!discard&&changes().length){
   discard=true;status.textContent='Save your changes or discard them before leaving.'
   exit.textContent='Discard changes';exit.focus();return
  }
  dispose()
  if(current())onReturn?.()
 }
 const update=(message='')=>{
  discard=false;exit.textContent=returnLabel
  const states=[...draft.values()],here=states.filter(v=>v===true).length,away=states.filter(v=>v===false).length
  summary.innerHTML=`<div><b>${here}</b>Here</div><div><b>${away}</b>Absent</div><div><b>${states.length-here-away}</b>Unmarked</div>`
  for(const button of players.querySelectorAll<HTMLButtonElement>('button')){
   button.disabled=saving
   button.setAttribute('aria-pressed',String(draft.get(button.dataset.person!)===(button.value==='here')))
  }
  save.hidden=false;save.disabled=saving||!changes().length;exit.disabled=saving
  status.textContent=message
 }
 const load=async(write=false)=>{
  saving=write
  const edits=changes()
  if(write)update('Saving attendance…')
  else status.textContent='Loading attendance…'
  try{
   const rows=await requestAttendance(client,owner,scope,p,active,write?edits:[])
   if(!active())return
   if(!rows){
    players.replaceChildren();summary.replaceChildren();save.hidden=true;exit.disabled=false;marks=[]
    status.textContent='Practice or attendance changed. Go back and refresh before marking again.';return
   }
   marks=rows
   for(const m of marks)draft.set(m.id,m.present)
   if(!write)players.innerHTML=`<p class="rating-context">Tap again to clear. History includes marked players from your prior 8 practices.</p>`+
    p.roster.map(person=>{
     const m=marks.find(row=>row.id===person.id)!
     return `<section role="group" aria-label="${html(person.name)}"><strong>${html(person.name)}</strong>
      ${m.arrival==='here'||m.arrival==='late'?`<small class="reported-arrival">Player report · ${m.arrival==='here'?'Here':'Running late'}</small>`:''}
      <small>RSVP · ${replies[person.displayStatus]} · ${m.marked?m.attended+' of '+m.marked+' attended':'No history'}</small>
      <div><button class="secondary" data-person="${html(m.id)}" value="here">Here</button>
      <button class="secondary" data-person="${html(m.id)}" value="absent">Absent</button></div></section>`
    }).join('')
   saving=false;update(write?'Attendance saved.':'')
  }catch{
   if(!active())return
   saving=false
   if(write)update('Save not confirmed. Check your connection and retry.')
   else status.textContent='Couldn’t load attendance. Go back and reopen to retry.'
  }finally{saving=false}
 }
 players.onclick=e=>{
  if(saving||!(e.target instanceof HTMLButtonElement))return
  const id=e.target.dataset.person!,value=e.target.value==='here'
  draft.set(id,draft.get(id)===value?null:value);update()
 }
 save.onclick=()=>{if(!saving&&changes().length)void load(true)}
 exit.onclick=back
 dialog.oncancel=e=>{e.preventDefault();back()}
 document.body.append(dialog);dialog.showModal();void load()
 return {dispose,back,isOpen:()=>!closed}
}
