import type {SupabaseClient} from '@supabase/supabase-js'
import type {CalendarTeamPractice} from '../../lib/native-calendar-practices-contract'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {eventCalendarStart} from '../../lib/calendar-date'
import {privateTeamRoomId} from '../../lib/private-team-contract'
import {coverRequest} from './practice-cover'

export function captainReadinessPanel(p?:CalendarTeamPractice,now=new Date()){
 if(!p?.organizer||!privateTeamRoomId(p.scope.leagueName)||!['confirmed','proposed'].includes(p.status)||
    p.date!==todayDateKey(now,'America/Chicago'))return ''
 const end=p.endTime&&eventCalendarStart(p.date,p.endTime,'America/Chicago')
 if(end&&end<=now)return ''
 return `<section class="cal-captain-ready" aria-label="Practice readiness">
  <div class="cal-ready-head"><strong>Captain view</strong><button type="button" class="secondary" data-ready-refresh>Refresh</button></div>
  <div role="status" data-ready-counts></div>
  <button type="button" class="secondary" data-ready-manage hidden>Manage practice</button>
 </section>`
}

export function readinessCounts(raw:unknown){
 const data=raw as Record<string,number>
 if(!data||!['signed','here','waiting','absent','covered','pending','round',...(data.open===null?[]:['open'])].every(k=>
   Number.isInteger(data[k])&&data[k]>=0&&data[k]<=250))throw Error()
 const {signed,here,waiting,absent,covered,pending,round}=data
 if(here+absent>signed||pending+covered>absent||pending>1||pending+covered>waiting||round<1||round>6)throw Error()
 const short=absent-covered-pending
 const unknown=signed-here-absent
 const summary=[pending?'1 offer pending':'',covered?covered+' covered':'',unknown?unknown+' unmarked':''].filter(Boolean)
 const status=short?short+(short===1?' player needs':' players need')+' cover':pending?'Waiting on cover':covered?'Cover confirmed':unknown?'Checking attendance':signed?'All here':'No sign-ups yet'
 return `<div class="cal-ready-metrics"><span><b>${here}/${signed}</b>Here</span>
 <span><b>${data.open===null?'∞':data.open}</b>Open spots</span><span><b>${waiting}</b>Waitlist</span></div>
 <p data-short="${short>0}">Round ${round} · ${status}</p>
 ${summary.length?'<small>'+summary.join(' · ')+'</small>':''}`
}

export function bindCaptainReadiness(panel:HTMLElement,practice:CalendarTeamPractice,client:SupabaseClient,owner:string,current:()=>boolean,manage:(refresh:()=>void)=>void){
 const refresh=panel.querySelector<HTMLButtonElement>('[data-ready-refresh]')!
 const counts=panel.querySelector<HTMLElement>('[data-ready-counts]')!
 const button=panel.querySelector<HTMLButtonElement>('[data-ready-manage]')!
 const active=()=>current()&&panel.isConnected
 async function load(){
  if(!active()||refresh.disabled)return
  refresh.disabled=true
  button.hidden=true
  counts.textContent='Checking attendance…'
  try{
   const data=await coverRequest(client,owner,active,practice.id,{action:'readiness'})
   if(!active())return
   counts.innerHTML=readinessCounts(data)
   button.hidden=false
  }catch{
   if(active())counts.textContent='Readiness unavailable. Refresh to check again.'
  }finally{refresh.disabled=false}
 }
 refresh.onclick=()=>void load()
 button.onclick=()=>{if(active()&&!button.hidden)manage(()=>void load())}
 void load()
}
