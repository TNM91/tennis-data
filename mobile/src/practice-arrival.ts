import {bindRecapFocus,personalRecap,type RecapLaunch} from './practice-insights'
import {bindPracticeClock,livePractice,remainingLabel} from './practice-live'
import {html} from './html'
import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {CalendarTeamPractice} from '../../lib/native-calendar-practices-contract'
import {privateTeamRoomId} from '../../lib/private-team-contract'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {eventCalendarStart} from '../../lib/calendar-date'

export function playerRotationCard(raw:unknown){
 const plan=raw as {live?:unknown;attended?:boolean;round:number;started:boolean;rounds:{won:number;lost:number;court:number;round:number;players:number;side:string|null;partner:string|null}[]}
 if(!Array.isArray(plan?.rounds)||!plan.rounds.length||plan.rounds.length>6||typeof plan.started!=='boolean'||
  !Number.isInteger(plan.round)||plan.round<1||plan.round>plan.rounds.length||!plan.started&&plan.round!==1||
  plan.rounds.some((r,i)=>r?.round!==i+1||!Number.isInteger(r.court)||r.court<1||r.court>999||![2,3,4].includes(r.players)||
   (r.players===4?!['A','B'].includes(r.side||'')||r.partner!==null&&(typeof r.partner!=='string'||r.partner.length>100):r.side!==null||r.partner!==null)))return ''
 const current=plan.rounds[plan.round-1]
 const label=(r:typeof current)=>r.players===2?'Singles':r.players===3?'Three-player rotation':'Team '+r.side+(r.partner?' · With '+html(r.partner):'')
 const next=plan.rounds[plan.round]
 const live=livePractice(plan.live)
 if(live&&live.round!==plan.round)return ''
 if(live?.finished){
  const scored=plan.rounds.filter(r=>[r.won,r.lost].every(n=>Number.isInteger(n)&&n>=0&&n<=99)&&r.won+r.lost>0)
  return `<div class="cal-seat-heading">Practice recap<button type="button" class="secondary" data-seat-refresh>Refresh</button></div>
   ${personalRecap(scored.map(r=>({...r,side:r.players===2?'Singles':'Team '+r.side})),typeof plan.attended==='boolean'?plan.attended:undefined)}`
 }
 const timer=live?`<div class="cal-seat-time"><span data-live-state>${live.pausedMs?'Paused':'Live'}</span>
 <b ${live.endsAt?'data-round-end="'+live.endsAt+'"':''}>${remainingLabel(live.pausedMs??((live.endsAt??0)-Date.now()))}</b></div>`:''

 return `<div class="cal-seat-heading"><span>${plan.started?'Round':'Starting round'} ${plan.round} of ${plan.rounds.length}</span><button type="button" class="secondary" data-seat-refresh>Refresh</button></div>
 ${timer}<strong>Court ${current.court}</strong><p>${label(current)}</p>
 ${next?'<small>Up next · Court '+next.court+' · '+label(next)+'</small>':''}
 ${plan.rounds.length>1?`<details><summary>All rotations</summary><ol>${plan.rounds.map(r=>`<li ${r===current?'aria-current="step"':''}><span>Round ${r.round} · Court ${r.court}</span><small>${label(r)}</small></li>`).join('')}</ol></details>`:''}`
}

export function practiceArrivalPanel(p?:CalendarTeamPractice,now=new Date()){
 if(!p||!privateTeamRoomId(p.scope.leagueName)||p.response!=='in'||!['confirmed','proposed'].includes(p.status)||
  p.date!==todayDateKey(now,'America/Chicago'))return ''
 const end=p.endTime&&eventCalendarStart(p.date,p.endTime,'America/Chicago')
 if(end&&end<=now)return ''
 return `<section class="practice-arrival" aria-label="Practice check-in">
  <div role="region" class="cal-player-seat" aria-label="Your practice court" hidden></div>
  <strong>Your arrival</strong>
  <small>Update your captain without changing your RSVP.</small>
  <div class="cal-arrival-actions"><button type="button" class="secondary" data-arrival="here" disabled>I’m here</button>
   <button type="button" class="secondary" data-arrival="late" disabled>Running late</button></div>
  <p role="status">Checking arrival…</p>
  <button class="secondary" type="button" data-review-out>Can’t make it · Review RSVP</button>
 </section>`
}

export function bindPracticeArrival(root:HTMLElement,p:CalendarTeamPractice,client:SupabaseClient,owner:string,current:()=>boolean,launch:RecapLaunch){
 const status=root.querySelector<HTMLElement>('[role=status]')!
 const seat=root.querySelector<HTMLElement>('.cal-player-seat')!
 const buttons=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-arrival]'))
 const active=()=>current()&&root.isConnected
 let revision=''
 const sync=async(state?:string)=>{
  if(!active()||state&&!revision)return
  const refresh=seat.querySelector<HTMLButtonElement>('[data-seat-refresh]')
  if(refresh)refresh.disabled=true
  buttons.forEach(b=>b.disabled=true)
  if(state)status.textContent='Saving arrival…'
  try{
   const session=await client.auth.getSession()
   if(!active()||session.error||session.data.session?.user.id!==owner)throw Error()
   const q=new URLSearchParams({team:p.scope.teamName,league:p.scope.leagueName,flight:p.scope.flight,eventId:p.id})
   const response=await CapacitorHttp.request({
    method:state?'PATCH':'GET',url:'https://www.tenaceiq.com/api/mobile/practices/arrival?'+q,
    headers:{Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
    webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:20000,
    ...(state?{data:{state,revision}}:{})
   })
   const after=await client.auth.getSession()
   if(!active())return
   const data=response.data,a=data?.arrival
   if(response.status===409){
    seat.hidden=true;seat.replaceChildren()
   revision=''
    buttons.forEach(b=>b.removeAttribute('aria-pressed'))
    status.textContent='Check-in unavailable. Refresh Calendar to check your spot and practice time.'
    return
   }
   if(after.error||after.data.session?.user.id!==owner||response.status!==200||data?.ok!==true||data.owner!==owner||
    data.eventId!==p.id||!a||typeof a.revision!=='string'||!a.revision||![null,'here','late'].includes(a.state)||
    state&&a.state!==state||a.date!==p.date||a.time!==p.time||a.endTime!==p.endTime||a.location!==p.location)throw Error()
   const expanded=seat.querySelector('details[open]')
   const focused=!!refresh&&document.activeElement===refresh
   seat.innerHTML=playerRotationCard(a.rotations)
   seat.hidden=!seat.innerHTML
   bindPracticeClock(seat)
   const details=seat.querySelector('details')
   if(details&&expanded&&details.className===expanded.className)details.open=true
   const update=seat.querySelector<HTMLButtonElement>('[data-seat-refresh]')
   if(update){
    update.onclick=()=>void sync()
    if(focused)update.focus({preventScroll:true})
   }
   if(!seat.hidden&&livePractice(a.rotations?.live)?.finished){
    revision=''
    bindRecapFocus(seat,client,owner,active,launch)
    root.setAttribute('aria-label','Practice recap')
    const open=root.closest('.cal-event-panel')?.querySelector<HTMLButtonElement>('[data-cal-practice]')
    if(open)open.textContent='View practice details'
    for(const item of Array.from(root.children))if(item instanceof HTMLElement&&item!==seat)item.hidden=true
    return
   }
   revision=a.revision
   status.textContent=a.state==='here'?'Checked in · Here':a.state==='late'?'Running late · Tap I’m here when you arrive.':'Choose your arrival status.'
   for(const b of buttons){
    const chosen=b.dataset.arrival===a.state
    b.setAttribute('aria-pressed',String(chosen));b.disabled=chosen
   }
  }catch{
   if(!active())return
   revision=''
   if(refresh?.isConnected)refresh.disabled=false
   status.hidden=false
   status.textContent=root.getAttribute('aria-label')==='Practice recap'?'Recap not refreshed. Try again.':'Arrival not confirmed. Reopen the practice to check.'
   buttons.forEach(b=>b.removeAttribute('aria-pressed'))
  }
 }
 for(const b of buttons)b.onclick=()=>void sync(b.dataset.arrival)
 void sync()
}
