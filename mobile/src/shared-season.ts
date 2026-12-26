import type {SeasonSetup} from '../../lib/captain-season-setup'
import {isCaptainChange,readSeasonDesk,type HubChange} from '../../lib/team-season-hub'
import {seasonLineupsHeader} from '../../lib/team-season-lineups'
import {fixtureId} from '../../lib/team-fixtures-contract'
import {mountSeasonCenter,type SeasonTools} from './season-center'
import {readCaptainRoster,type RosterChange} from '../../lib/captain-roster-contract'
import {seasonOverview,seasonSummary,coverage,type seasonTarget} from './season-outlook'
import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {seasonRows,validLineupWatch,type LineupWatch,type SeasonChange,type SeasonRow} from '../../lib/team-season-contract'
import {teamReplyLabels,type TeamMatchChoice} from '../../lib/team-match-replies-contract'
import {firstPartyTeamRooms,matchesTeamReleaseScope} from './first-party-team-transport'
import type {TeamMatchRoom} from './team-room-data'
import {seasonRowHtml} from './season-drafts'

async function postSeason(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,action:'team_season'|'lineup_watch'|'captain_roster'|'season_setup'|'season_hub',change:SeasonChange|LineupWatch|RosterChange|SeasonSetup|HubChange|null){
 const own=async()=>{
  const {data,error}=await client.auth.getSession()
  if(error||!active()||data.session?.user.id!==owner)throw Error('Sign in again.')
  return data.session.access_token
 }
 const token=await own()
 const {teamName,leagueName,flight}=room
 const data={action,roomId:room.id,teamName,leagueName,flight,change}
 if(new TextEncoder().encode(JSON.stringify(data)).length>32768)throw Error('Use a smaller batch. Skip some rows and import the rest separately.')
 const r=await CapacitorHttp.post({url:firstPartyTeamRooms,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',
  ...(action==='season_hub'&&change&&'kind' in change&&change.kind==='desk'?{[seasonLineupsHeader]:'1'}:{})},
  data,responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:15000})
 await own()
 if(action==='captain_roster'){
  if(r.status===409)throw Error('The roster changed. Check the latest names and emails.')
  if(r.status!==200||!matchesTeamReleaseScope(r.data,owner)||r.data?.ok!==true||r.data.roomId!==room.id)throw Error('Could not verify the roster. Check your captain access and connection.')
  return r.data
 }
 if(action==='season_hub'&&r.status===409)throw Error('Team details changed. Refresh before trying again.')
 if(r.status===409)throw Error('Schedule changed. Refresh before trying again.')
 if(r.status===400)throw Error('Check the dates. Only upcoming matches can be shared.')
 if(r.status!==200||!matchesTeamReleaseScope(r.data,owner)||r.data?.ok!==true||r.data.roomId!==room.id)throw Error('Could not verify the schedule. Refresh to check.')
 return r.data
}
export async function hubRequest(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,change:HubChange){
 const data=await postSeason(client,owner,active,room,'season_hub',change)
 if(change.kind==='sync-lineup'||change.kind==='approve-lineup'){
  const desk=readSeasonDesk(data.desk)
  const shared=desk.sharedLineups?.find(s=>s.id===change.id)
  if(!shared||!Number.isSafeInteger(data.alerted)||data.alerted<0||JSON.stringify(shared.courts)!==JSON.stringify(change.courts)||
    change.kind==='approve-lineup'&&(shared.approvedBy!==owner||shared.version!==change.expected))
   throw Error('Refresh to verify the shared draft.')
  return {desk,alerted:Number(data.alerted)}
 }
 if(isCaptainChange(change))return {desk:readSeasonDesk(data.desk)}
 if(change.kind==='answers'){
  if(data.saved!==change.answers.length)throw Error('Check your replies.')
  return {saved:change.answers.length}
 }
 if(data.stamp!==null&&!fixtureId(data.stamp)||change.kind==='revoke'&&data.stamp!==null)throw Error('Check the subscription.')
 if(change.kind==='rotate'){
  if(!data.stamp||typeof data.token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(data.token))throw Error('Check the link.')
  const url=new URL('/api/mobile/first-party/team-season/calendar.ics',firstPartyTeamRooms)
  url.searchParams.set('token',data.token)
  return {stamp:String(data.stamp),url:url.href}
 }
 return {stamp:data.stamp as string|null}
}
export async function setupRequest(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,change:SeasonSetup){
 const {roster,rows,notified}=await postSeason(client,owner,active,room,'season_setup',change)
 if(!Number.isSafeInteger(notified)||notified<0)throw Error('Missing season receipt.')
 return {roster:readCaptainRoster(roster),rows:seasonRows(rows),notified:Number(notified)}
}
export async function rosterRequest(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,change:RosterChange){
 return readCaptainRoster((await postSeason(client,owner,active,room,'captain_roster',change)).roster)
}
export async function seasonRequest(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,change:SeasonChange){
 return seasonRows((await postSeason(client,owner,active,room,'team_season',change)).rows)
}
export async function watchRequest(client:SupabaseClient,owner:string,active:()=>boolean,room:TeamMatchRoom,edit:LineupWatch|null){
 const {watch}=await postSeason(client,owner,active,room,'lineup_watch',edit)
 if(!validLineupWatch(watch,true))throw Error('Alert settings unavailable')
 return watch
}

function alertPanel(plan:LineupWatch|undefined,target:number,message:string,open:boolean,draftHours?:number){
 if(!plan)return '<p role="status">Couldn’t check shortage alerts. Reopen Team season to retry.</p>'
 const summary=plan.hours?`On · ${plan.hours}h · ${plan.needed} players`:'Off'
 return `<details class="lineup-watch" ${open?'open':''}>
  <summary>Shortage alerts <span>${summary}</span></summary>
  <p>Get one private alert in Updates per timed match. Your teammates won’t be notified.</p>
  <label>Notify me<select data-watch-hours>${[0,72,48,24].map(h=>`<option value="${h}" ${h===(draftHours??plan.hours)?'selected':''}>${h?h+' hours before':'Off'}</option>`).join('')}</select></label>
  <p>${target?`Alert below ${target} “In” ${target===1?'reply':'replies'}.`:'Choose players per match above.'}</p>
  <button type="button" class="secondary" data-watch-save>Save alerts</button>
  <p role="status" data-watch-status>${message}</p>
 </details>`
}



export function seasonChoices(choice:TeamMatchChoice|null){
 return `<div role="group" aria-label="Your availability" class="season-choices">${(['in','maybe','out'] as const).map(c=>
  `<button class="secondary" type="button" data-season-choice="${c}" aria-pressed="${choice===c}">${teamReplyLabels[c]}</button>`).join('')}</div>`
}

export function mountSharedSeason(host:HTMLElement,captain:boolean,revision:string|null,live:boolean,preference:ReturnType<typeof seasonTarget>,
 send:(change:SeasonChange)=>Promise<SeasonRow[]>,updated:(activated:boolean)=>void,
 remind?:(row:SeasonRow,button:HTMLButtonElement)=>void,targetId?:string,
 settings?:(edit:LineupWatch|null)=>Promise<LineupWatch>,jumpTo?:string,tools?:SeasonTools){
 const desk=host.querySelector('details')!,body=host.querySelector<HTMLElement>('[data-season-list]')!,status=host.querySelector('p')!
 let pending=false,plan:LineupWatch|undefined,watchMessage='',editingWatch=false,draftHours:number|undefined
 let rows:SeasonRow[]=[],filter=false,opened='',target=preference.count,fromLineup=preference.fromLineup
 const center=tools&&!targetId?mountSeasonCenter(body,captain,tools,()=>{
  updated(false)
  void load({kind:'list'})
 },(id)=>{
  jumpTo=id;filter=false
  void load({kind:'list'})
 }):undefined
 const render=()=>{
  center?.refresh(rows,target)
  const overview=captain&&rows.every(row=>row.counts!==null)
  const gap=(row:SeasonRow)=>!!row.counts&&coverage(row.counts,target).short>0
  if(!overview||!rows.some(gap))filter=false
  body.innerHTML=(overview?seasonOverview(rows,target,filter,fromLineup):'')+
   (captain&&settings?alertPanel(plan,target,watchMessage,editingWatch,draftHours):'')+rows.map((row,index)=>{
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
  const save=body.querySelector<HTMLButtonElement>('[data-watch-save]')
  const hours=body.querySelector<HTMLSelectElement>('[data-watch-hours]')
  const feedback=body.querySelector<HTMLElement>('[data-watch-status]')
  if(hours&&feedback)hours.onchange=()=>{
   draftHours=Number(hours.value);editingWatch=true;watchMessage='';feedback.textContent=''
  }
  if(save&&hours&&feedback&&settings)save.onclick=async()=>{
   if(!plan||pending)return
   if(!target&&!plan.needed){feedback.textContent='Choose players per match first.';return}
   pending=true
   body.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(b=>b.disabled=true)
   feedback.textContent='Saving…'
   try{
    const saved=await settings({hours:Number(hours.value),needed:target||plan.needed,stamp:plan.stamp})
    if(!host.isConnected)return
    plan=saved;draftHours=undefined
    watchMessage=saved.hours?'Alerts saved.':'Shortage alerts are off.'
    editingWatch=true
    render()
    body.querySelector<HTMLElement>('[data-watch-save]')?.focus({preventScroll:true})
   }catch{
    feedback.textContent='Couldn’t confirm settings. Reopen Team season to check.'
    body.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(b=>b.disabled=false)
   }finally{pending=false}
  }
  const select=body.querySelector<HTMLSelectElement>('[data-player-target]')
  if(select)select.onchange=()=>{
   target=Number(select.value);fromLineup=false
   editingWatch=!!plan?.hours||!!body.querySelector('.lineup-watch[open]')
   watchMessage=plan?.hours&&plan.needed!==target?'Save alert settings to use the new number.':''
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
  center?.reset()
  pending=true
  status.textContent=change.kind==='list'?'Checking season…':'Saving…'
  body.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(b=>b.disabled=true)
  try{
   if(change.kind==='list'&&captain&&settings){
    ;[rows,plan]=await Promise.all([send(change),settings(null).catch(()=>undefined)])
    watchMessage='';editingWatch=false;draftHours=undefined
    if(plan?.hours){target=plan.needed;fromLineup=false}
   }else rows=await send(change)
   if(targetId)rows=rows.filter(row=>row.id===targetId)
   if(!host.isConnected)return
   if(change.kind!=='list')updated(change.kind==='activate')
   if(change.kind==='activate')return
   status.textContent=!rows.length?(targetId?'This date has changed or is no longer available.':'No upcoming season dates.'):change.kind==='reply'?'Availability saved.':change.kind==='cancel'?'Match removed from team calendars.':captain?'':'Choose your availability for each date.'
   if(change.kind==='cancel')opened=''
   if(jumpTo){
    opened=jumpTo
    if(!rows.some(row=>row.id===opened))status.textContent='This match is no longer on the season schedule.'
   }
   if(change.kind==='reply'&&filter&&!rows.some(r=>r.id===change.id&&r.counts&&coverage(r.counts,target).short))filter=false
   render()
   if(tools?.start){
    const start=tools.start
    tools.start=undefined
    if(start==='answers'&&rows.length)center?.answers()
    else if(start==='lineups'&&captain)center?.lineups()
    else desk.querySelector('summary')?.focus({preventScroll:true})
    desk.scrollIntoView({block:'start'})
   }
   if(jumpTo){
    jumpTo=undefined
    const heading=body.querySelector<HTMLElement>('[data-date-toggle][aria-expanded=true]')??status
    heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'})
   }
   if(change.kind==='reply')body.querySelectorAll('article')[rows.findIndex(r=>r.id===change.id)]?.querySelector<HTMLButtonElement>('[data-season-choice][aria-pressed=true]')?.focus({preventScroll:true})
  }catch{
   status.textContent='Could not confirm this schedule. Close and reopen Team season to refresh.'
  }finally{pending=false}
 }
 if(targetId||jumpTo||tools?.start)desk.open=true
 desk.ontoggle=()=>{if(desk.open)void load({kind:'list'})}
}
