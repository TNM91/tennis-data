import {seasonOverview,seasonSummary,coverage,type seasonTarget} from './season-outlook'
import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {seasonRows,type SeasonChange,type SeasonRow} from '../../lib/team-season-contract'
import {teamReplyLabels,type TeamMatchChoice} from '../../lib/team-match-replies-contract'
import {firstPartyTeamRooms,matchesTeamReleaseScope} from './first-party-team-transport'
import type {TeamMatchRoom} from './team-room-data'
import {seasonRowHtml} from './season-drafts'

export async function seasonRequest(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,change:SeasonChange){
 const own=async()=>{
  const {data,error}=await client.auth.getSession()
  if(error||!active()||data.session?.user.id!==owner)throw Error('Sign in again.')
  return data.session.access_token
 }
 const token=await own()
 const {teamName,leagueName,flight}=room
 const r=await CapacitorHttp.post({url:firstPartyTeamRooms,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  data:{action:'team_season',roomId:room.id,teamName,leagueName,flight,change},responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:15000})
 await own()
 if(r.status===409)throw Error('Schedule changed. Refresh before trying again.')
 if(r.status===400)throw Error('Check the dates. Only upcoming matches can be shared.')
 if(r.status!==200||!matchesTeamReleaseScope(r.data,owner)||r.data?.ok!==true||r.data.roomId!==room.id)throw Error('Could not verify the schedule. Refresh to check.')
 return seasonRows(r.data.rows)
}

export function seasonChoices(choice:TeamMatchChoice|null){
 return `<div role="group" aria-label="Your availability" class="season-choices">${(['in','maybe','out'] as const).map(c=>
  `<button class="secondary" type="button" data-season-choice="${c}" aria-pressed="${choice===c}">${teamReplyLabels[c]}</button>`).join('')}</div>`
}

export function mountSharedSeason(host:HTMLElement,captain:boolean,revision:string|null,live:boolean,preference:ReturnType<typeof seasonTarget>,
 send:(change:SeasonChange)=>Promise<SeasonRow[]>,updated:(activated:boolean)=>void,
 remind?:(row:SeasonRow,button:HTMLButtonElement)=>void,targetId?:string){
 const desk=host.querySelector('details')!,body=host.querySelector<HTMLElement>('[data-season-list]')!,status=host.querySelector('p')!
 let pending=false
 let rows:SeasonRow[]=[],filter=false,opened='',target=preference.count,fromLineup=preference.fromLineup
 const render=()=>{
  const overview=captain&&rows.length>0&&rows.every(row=>row.counts!==null)
  const gap=(row:SeasonRow)=>!!row.counts&&coverage(row.counts,target).short>0
  if(!overview||!rows.some(gap))filter=false
  body.innerHTML=(overview?seasonOverview(rows,target,filter,fromLineup):'')+rows.map((row,index)=>{
   const {id,match,choice}=row
   const open=!overview||id===opened
   return `<article ${filter&&!gap(row)?'hidden':''}>
    ${overview?seasonSummary(row,target,open):''}
    ${open?`<div class="season-detail">
     ${seasonRowHtml(match)}
     ${seasonChoices(choice)}
     ${captain&&remind?'<button type="button" class="secondary" data-season-remind>Remind nonresponders</button>':''}
     ${captain?`${!live&&index===0?'<button type="button" data-activate>Make next match</button>':''}
      <button type="button" class="secondary" data-cancel-date>Cancel team date</button>`:''}
    </div>`:''}
   </article>`
  }).join('')
  const select=body.querySelector<HTMLSelectElement>('[data-player-target]')
  if(select)select.onchange=()=>{
   target=Number(select.value);fromLineup=false
   status.textContent=preference.save(target)?'Saved for this team on this device.':'Used for this view only.'
   render();body.querySelector<HTMLElement>('[data-player-target]')?.focus({preventScroll:true})
  }
  const toggle=body.querySelector<HTMLButtonElement>('[data-short-only]')
  if(toggle)toggle.onclick=()=>{
   filter=!filter;render();body.querySelector<HTMLElement>('[data-short-only]')?.focus({preventScroll:true})
  }
  const first=body.querySelector<HTMLButtonElement>('[data-first-gap]')
  const show=(i:number)=>{
   opened=rows[i].id;render()
   const heading=body.querySelectorAll('article')[i].querySelector<HTMLElement>('[data-date-toggle]')
   heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'start'})
  }
  if(first)first.onclick=()=>show(rows.findIndex(gap))
  body.querySelectorAll('article').forEach((entry,i)=>{
   const {id}=rows[i]
   const heading=entry.querySelector<HTMLButtonElement>('[data-date-toggle]')
   if(heading)heading.onclick=()=>{
    if(opened!==id){show(i);return}
    opened='';render();body.querySelectorAll<HTMLElement>('[data-date-toggle]')[i].focus({preventScroll:true})
   }
   const reminder=entry.querySelector<HTMLButtonElement>('[data-season-remind]')
   if(reminder)reminder.onclick=()=>remind?.(rows[i],reminder)
    entry.querySelectorAll<HTMLButtonElement>('[data-season-choice]').forEach(b=>b.onclick=()=>void load({kind:'reply',id,choice:b.dataset.seasonChoice as TeamMatchChoice}))
    entry.querySelectorAll<HTMLButtonElement>('[data-activate],[data-cancel-date]').forEach(b=>b.onclick=()=>{
     const activate=b.hasAttribute('data-activate')
     if(b.dataset.confirm!=='yes'){
      b.dataset.confirm='yes'
      b.textContent=activate?'Confirm and carry over replies':'Remove date and replies for everyone?'
      return
     }
     void load(activate?{kind:'activate',id,expected:revision}:{kind:'cancel',id})
    })
  })
 }
 const load=async(change:SeasonChange)=>{
  if(pending||!host.isConnected)return
  pending=true
  status.textContent=change.kind==='list'?'Checking season…':'Saving…'
  body.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(b=>b.disabled=true)
  try{
   rows=await send(change)
   if(targetId)rows=rows.filter(row=>row.id===targetId)
   if(!host.isConnected)return
   if(change.kind!=='list')updated(change.kind==='activate')
   if(change.kind==='activate')return
   status.textContent=!rows.length?(targetId?'This date has changed or is no longer available.':'No upcoming season dates.'):change.kind==='reply'?'Availability saved.':change.kind==='cancel'?'Match removed from team calendars.':captain?'':'Choose your availability for each date.'
   if(change.kind==='cancel')opened=''
   if(change.kind==='reply'&&filter&&!rows.some(r=>r.id===change.id&&r.counts&&coverage(r.counts,target).short))filter=false
   render()
   if(change.kind==='reply')body.querySelectorAll('article')[rows.findIndex(r=>r.id===change.id)]?.querySelector<HTMLButtonElement>('[data-season-choice][aria-pressed=true]')?.focus({preventScroll:true})
  }catch{
   status.textContent='Could not confirm this schedule. Close and reopen Team season to refresh.'
  }finally{pending=false}
 }
 if(targetId)desk.open=true
 desk.ontoggle=()=>{if(desk.open)void load({kind:'list'})}
}