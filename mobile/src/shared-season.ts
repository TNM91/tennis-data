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

export function mountSharedSeason(host:HTMLElement,captain:boolean,revision:string|null,live:boolean,
 send:(change:SeasonChange)=>Promise<SeasonRow[]>,updated:(activated:boolean)=>void){
 const desk=host.querySelector('details')!,body=host.querySelector('section')!,status=host.querySelector('p')!
 let pending=false
 const load=async(change:SeasonChange)=>{
  if(pending||!host.isConnected)return
  pending=true
  status.textContent=change.kind==='list'?'Checking season…':'Saving…'
  body.querySelectorAll('button').forEach(b=>b.disabled=true)
  try{
   const rows=await send(change)
   if(!host.isConnected)return
   if(change.kind!=='list')updated(change.kind==='activate')
   if(change.kind==='activate')return
   status.textContent=!rows.length?'No upcoming season dates.':change.kind==='reply'?'Availability saved.':change.kind==='cancel'?'Match removed from team calendars.':'Choose your availability for each date.'
   body.innerHTML=rows.map(({match,counts,choice},index)=>`<article>${seasonRowHtml(match)}
    ${counts?`<span>${counts[0]} in · ${counts[1]} maybe · ${counts[2]} out</span>`:''}
    ${seasonChoices(choice)}
    ${captain?`${!live&&index===0?'<button type="button" data-activate>Make next match</button>':''}
     <button type="button" class="secondary" data-cancel-date>Cancel team date</button>`:''}
   </article>`).join('')
   body.querySelectorAll('article').forEach((entry,i)=>{
    const {id}=rows[i]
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
    if(change.kind==='reply'&&change.id===id)entry.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true})
   })
  }catch{
   status.textContent='Could not confirm this schedule. Close and reopen Team season to refresh.'
  }finally{pending=false}
 }
 desk.ontoggle=()=>{if(desk.open)void load({kind:'list'})}
}