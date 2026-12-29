import type {SupabaseClient} from '@supabase/supabase-js'
import {schoolBoard,events} from '../../lib/school-dashboard'
import {workspaceState,watchWorkspaces} from './workspaces'
import {familyRequest,openFamily} from './family-access'
import {localCalendarDate} from './calendar-data'
import {html} from './html'

// A read-only layer. Never insert school posts into personal calendar storage,
// export, invitation text, external calendars or notification payloads.
type DateRow={scope:string;post:string;school:string;when:Date;title:string;expires:number}
export function workspaceCalendar(client:SupabaseClient,owner:string,current:()=>boolean,dialog:HTMLDialogElement){
 let turn=0,rows:DateRow[]=[],loading=false,failed=false
 let expiry:ReturnType<typeof setTimeout>|undefined,close:(()=>void)|undefined
 const enabled=()=>{
  const {prefs,visible,band}=workspaceState(owner)
  return band==='adult'?visible.filter(s=>prefs.calendar.includes(s.id)):[]
 }
 function paint(){
  const host=dialog.querySelector<HTMLElement>('[data-ws-dates]')
  if(!current()||!host)return
  const allowed=enabled()
  const now=Date.now()
  const matches=rows.filter(row=>{
   const day=localCalendarDate(row.when)
   return now<row.expires&&allowed.some(s=>s.id===row.scope)&&day>=host.dataset.from!&&day<=host.dataset.to!
  })
  host.hidden=!allowed.length||document.hidden||!!dialog.querySelector<HTMLInputElement>('[data-cal-query]')?.value.trim()||(!matches.length&&!loading&&!failed)
  if(host.hidden){host.replaceChildren();return}
  host.innerHTML=`<h3>School tennis</h3>${loading?'<p role="status">Checking school dates…</p>':''}
    ${matches.map(row=>`<button class="secondary" type="button"><span>${html(row.title)} · ${html(row.school)}
     <time>${html(row.when.toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))}</time></span>
     <span aria-hidden="true">›</span></button>`).join('')}
    ${failed?'<p role="status">Some school dates couldn’t be verified. Refresh to try again.</p>':''}
    ${matches.length?'<small>Private to this app. School dates stay out of exports.</small>':''}`
  host.querySelectorAll('button').forEach((button,index)=>button.onclick=()=>{
   const row=matches[index]
   if(!current()||row.expires<=Date.now()||!enabled().some(s=>s.id===row.scope))return
   close=openFamily(client,owner,current,button,row.scope,row.post)
  })
 }
 function clear(){turn++;clearTimeout(expiry);rows=[];failed=loading=false}
 async function refresh(){
  clear()
  const list=enabled()
  if(document.hidden||!current()||!list.length){paint();return}
  const visit=turn
  loading=true;paint()
  const upcoming:DateRow[]=[]
  const read=async(space:typeof list[number])=>{
   const valid=()=>visit===turn&&current()&&!document.hidden&&enabled().some(s=>s.id===space.id&&s.role===space.role)
   if(!valid())return
   try{
    const session=(await client.auth.getSession()).data.session
    if(!valid())return
    if(session?.user.id!==owner)throw Error()
    const result=await familyRequest(session,{action:'school',scope:space.id,intent:'overview'})
    if(!valid())return
    const b=schoolBoard(result.board,space.id)
    const expires=Math.min(Date.parse(b.expires),space.expires??Infinity)
    if(b.role!==space.role||expires<=Date.now())throw Error()
    for(const p of b.posts){
     if(p.starts&&!p.cancelled&&Object.hasOwn(events,p.topic)){
      upcoming.push({scope:space.id,post:p.id,school:b.school,expires,when:new Date(p.starts),
       title:events[p.topic as keyof typeof events]})
     }
    }
   }catch{if(valid())failed=true}
  }
  // A guardian may have several teams. Bound concurrent requests and keep
  // one ordered paint so a late response cannot move the selected date.
  for(let i=0;i<list.length;i+=2){
   if(visit!==turn||!current()||document.hidden)return
   await Promise.all(list.slice(i,i+2).map(read))
  }
  if(visit!==turn||!current())return
  rows=upcoming.sort((a,b)=>a.when.getTime()-b.when.getTime()||a.school.localeCompare(b.school)||a.post.localeCompare(b.post))
  loading=false;paint()
  const expire=()=>{
   const remaining=rows.map(row=>row.expires).filter(t=>t>Date.now())
   if(remaining.length)expiry=setTimeout(()=>{paint();expire()},Math.min(2147483647,Math.max(1,Math.min(...remaining)-Date.now()+1)))
  }
  expire()
 }
 const unwatch=watchWorkspaces(()=>{
  const list=enabled()
  if(!list.length)clear()
  else rows=rows.filter(r=>list.some(s=>s.id===r.scope))
  paint()
 })
 document.addEventListener('visibilitychange',refresh)
 return {refresh,paint,dispose(){unwatch();clear();document.removeEventListener('visibilitychange',refresh);close?.()}}
}
