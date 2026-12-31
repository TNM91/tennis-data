import type {SupabaseClient} from '@supabase/supabase-js'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import {teamReplyLabels,type TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {lineupReplyLabels} from '../../lib/team-match-lineup-contract'
import {html} from './html'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {nextMatchTime} from './team-match-time'
import {lineupConfirmationSummary} from './team-lineup-publication'
import {captainMatchStatus} from './captain-match-status'
import {captainPrepSummary,type TeamMatchSection} from './team-match-readiness'
import {teamMatchRepliesRequest} from './team-match-replies-data'
import {teamNextMatchRequest,type TeamMatchRoom,type TeamNextMatchSchedule} from './team-room-data'
import websiteUi from '../generated/website-ui.json'
import './team-match-brief.css'

export function teamMatchBriefAction(schedule:TeamNextMatchSchedule|null,replies:TeamMatchReplies|null,owner:string,captain:boolean):{label:string;section?:TeamMatchSection}{
 if(!schedule?.nextMatch)return schedule&&captain?{label:'Add match',section:'add'}:{label:'Open match'}
 if(captain&&schedule.revision){
  if(!replies?.lineupRoster)return {label:'Open match'}
  if(!schedule.nextMatch.time)return {label:'Set start time',section:'time'}
  if(!schedule.nextMatch.facility)return {label:'Add venue',section:'venue'}
  const status=captainMatchStatus(schedule,replies)
  if(status.state==='review')return {label:'Review lineup changes',section:'publication'}
  if(status.state==='unchecked'&&replies.sharedLineup)return {label:'Check lineup responses',section:'publication'}
  if(replies.savedLineup&&replies.savedLineup.version!==replies.sharedLineup?.version)return {label:'Review private lineup',section:'lineup'}
  if(!replies.sharedLineup)return replies.lineupRoster.some(player=>player.choice!=='out')?
   {label:'Plan lineup',section:'lineup'}:{label:'Review availability',section:'availability'}
  const summary=lineupConfirmationSummary(replies)
  if(summary.review)return {label:'Review lineup changes',section:'publication'}
  if(!summary.checked||summary.unknown)return {label:'Check lineup responses',section:'publication'}
  if(summary.awaiting)return {label:'Review confirmations',section:'publication'}
  return {label:'Open published lineup',section:'publication'}
 }
 if(!replies)return {label:'Open match'}
 if(replies.own?.choice!=='in')return {label:replies.own?'Update availability':'Reply to match',section:'availability'}
 if(replies.sharedLineup&&Object.hasOwn(replies.sharedLineup.names,owner))return {label:'Review your assignment',section:'publication'}
 return {label:'Open match'}
}

export function teamMatchBriefLineupHtml(replies:TeamMatchReplies|null,owner:string,captain:boolean,schedule?:TeamNextMatchSchedule|null){
 if(!replies)return '<p>Open Next match to check the team’s plan.</p>'
 const shared=replies.sharedLineup
 if(captain){
  if(!replies.lineupRoster)return '<p>Open Next match to check lineup access.</p>'
  const readiness=schedule?.nextMatch&&schedule.revision?captainMatchStatus(schedule,replies):null
  const state=readiness?`<p class="chat-match-brief-readiness" data-match-brief-readiness="${readiness.state}"><strong>${html(readiness.label)}</strong><span>${html(readiness.detail)}</span></p>`:''
  const privateEdits=replies.savedLineup&&replies.savedLineup.version!==shared?.version&&readiness?.state!=='unpublished'?'<p>Private edits are not published yet.</p>':''
  const prep=readiness&&readiness.state!=='unchecked'?captainPrepSummary(replies):''
  if(!shared)return state?prep+state:`<p>${replies.savedLineup?'Your private lineup is saved. Publish it when ready for your teammates.':'No court assignments published yet.'}</p>`
  if(readiness?.state==='unchecked')return state+privateEdits
  const summary=lineupConfirmationSummary(replies)
  const counts=summary.awaiting||summary.review?`<dl class="chat-match-brief-counts"><div><dt>To confirm</dt><dd>${summary.awaiting}</dd></div><div><dt>Needs review</dt><dd>${summary.review}</dd></div></dl>`:''
  return `${prep}${state}${summary.checked?`<p>${summary.confirmed} of ${summary.rows.length} assignments confirmed.</p>${counts}`:
   '<p>Assignment confirmations could not be checked.</p>'}
   ${summary.unknown?`<p>${summary.unknown} ${summary.unknown===1?'assignment needs':'assignments need'} rechecking.</p>`:''}
   ${privateEdits}`
 }
 const availability=replies.own?teamReplyLabels[replies.own.choice]:'Not replied'
 if(!shared)return `<p>Your availability · ${availability}</p><p>Your captain hasn’t published court assignments yet.</p>`
 let singles=0,doubles=0
 const own=shared.courts.map(court=>({court,label:court.format==='singles'?`Singles ${++singles}`:`Doubles ${++doubles}`}))
  .find(({court})=>court.players.includes(owner))
 if(!own)return '<p>You’re not assigned in the published lineup. Check with your captain.</p>'
 const status=replies.own?.choice==='out'?'You’re marked Out. Update availability if you can play.':
  replies.lineupReply?.version===shared.version?lineupReplyLabels[replies.lineupReply.choice]:'Confirm your assignment in Next match.'
 return `<p class="chat-match-brief-court"><strong>Your court · ${own.label}</strong>${own.court.format==='doubles'?
  `<span>Partner · ${own.court.players.filter(id=>id!==owner).map(id=>html(shared.names[id])).join(' &amp; ')}</span>`:''}</p><p>${status}</p>`
}

export function briefDay(schedule:TeamNextMatchSchedule|null,replies:TeamMatchReplies|null,now=new Date()){
 const match=schedule?.nextMatch
 if(!match)return schedule?'empty':'unknown'
 return schedule.revision&&replies?.sharedLineup&&match.date===todayDateKey(now,match.timeZone)?'today':'upcoming'
}

export function createTeamMatchBrief(client:SupabaseClient,owner:string,current:()=>boolean,matchHtml:(match:ReviewedNextMatch)=>string){
 let epoch=0,key='',room:TeamMatchRoom|null=null,root:HTMLDetailsElement|null=null
 let schedule:TeamNextMatchSchedule|null=null,replies:TeamMatchReplies|null=null,checkedAt:Date|null=null
 let state:'idle'|'loading'|'ready'|'error'='idle',notice='',opened=false,locked=false,disposed=false
 let pinned=''
 let openMatch:((trigger:HTMLButtonElement,section?:TeamMatchSection)=>void)|null=null
 let liveAction:HTMLButtonElement|null=null
 const action=()=>teamMatchBriefAction(schedule,replies,owner,Boolean(room?.manualFixture&&room.canScheduleMatch))
 const active=()=>!disposed&&current()
 const paint=()=>{
  if(!active()||!root?.isConnected)return
  const body=root.querySelector<HTMLElement>('[data-match-brief-body]')!
  const detail=root.querySelector<HTMLElement>('summary small')!
  const phase=briefDay(schedule,replies),next=action(),match=schedule?.nextMatch
  root.dataset.briefPhase=phase
  detail.textContent=match?['vs '+match.opponent,phase==='today'?'Today':'',nextMatchTime(match)].filter(Boolean).join(' · '):
   phase==='empty'?next.section==='add'?'No match scheduled · Add match':'No match scheduled':
   state==='error'?'Schedule unavailable':pinned||'Time, court & lineup'
  body.innerHTML=state==='loading'?'<p role="status">Checking your next match…</p>':state==='error'?`<p role="status">${html(notice)}</p>`:
   state==='ready'?schedule?.nextMatch?`<div class="chat-match-brief-logistics">${matchHtml(schedule.nextMatch)}</div>${teamMatchBriefLineupHtml(replies,owner,Boolean(room?.canScheduleMatch),schedule)}`:
    '<p role="status">No upcoming match is scheduled.</p>':'<p>Check your next match and court assignments.</p>'
  const opener=root.querySelector<HTMLButtonElement>('[data-match-brief-open]')!
  opener.hidden=state!=='ready'||(!match&&next.section!=='add')
  opener.disabled=locked||opener.hidden;opener.textContent=next.label
  if(liveAction&&phase==='today'){
   liveAction.disabled=locked
   // Keep the primary action first for keyboard and screen reader navigation.
   if(liveAction.nextElementSibling!==opener)opener.before(liveAction)
  }else liveAction?.remove()
  const recheck=root.querySelector<HTMLButtonElement>('[data-match-brief-recheck]')!
  recheck.disabled=state==='loading'||locked
  recheck.textContent=state==='loading'?'Checking…':state==='error'?'Retry match brief':'Recheck'
  root.querySelector<HTMLElement>('[data-match-brief-checked]')!.textContent=checkedAt?
   'Checked '+checkedAt.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):''
 }
 const reset=()=>{
  epoch++;key='';room=null;schedule=null;replies=null;checkedAt=null;state='idle';notice='';opened=false
  if(root)root.open=false
  paint()
 }
 const load=async()=>{
  if(!active()||!room||!root?.isConnected||state==='loading'||document.visibilityState!=='visible')return
  const version=++epoch,scope=key,selected={...room}
  const valid=()=>active()&&version===epoch&&key===scope&&document.visibilityState==='visible'
  state='loading';schedule=null;replies=null;checkedAt=null;notice='';paint()
  try{
   const latest=await teamNextMatchRequest(client,owner,valid,selected)
   if(!valid())return
   const response=selected.manualFixture&&latest.nextMatch&&latest.revision?
    await teamMatchRepliesRequest(client,owner,valid,selected,latest.revision):null
   if(!valid())return
   schedule=latest;replies=response;checkedAt=new Date();state='ready'
  }catch{
   if(!valid())return
   state='error';notice='Couldn’t check the match brief. Recheck to see the latest details.'
  }finally{if(valid())paint()}
 }
 const invalidate=(returnTo?:HTMLButtonElement)=>{
  const summary=returnTo&&root?.open&&root.contains(returnTo)?root.querySelector('summary'):null
  epoch++;schedule=null;replies=null;checkedAt=null;state='idle';notice='';paint()
  if(!opened)return
  // The match action is unavailable during refresh. Keep focus in the brief
  // unless the player has already moved on by the time the request finishes.
  summary?.focus({preventScroll:true})
  void load().then(()=>{
   if(!summary||!returnTo||!active()||!root?.open||!root.contains(returnTo)||document.activeElement!==summary)return
   const target=returnTo.hidden?root.querySelector<HTMLButtonElement>('[data-match-brief-recheck]'):returnTo
   target?.focus({preventScroll:true})
  })
 }
 const onVisibility=()=>{
  if(document.visibilityState==='visible')return
  opened=false
  if(root)root.open=false
  invalidate()
 }
 document.addEventListener('visibilitychange',onVisibility)
 return {
  mount(host:HTMLElement,selected:TeamMatchRoom,isLocked:boolean,onOpen:(trigger:HTMLButtonElement,section?:TeamMatchSection)=>void,summaryText="",onLive?:()=>void){
   const nextKey=JSON.stringify([selected.id,selected.teamName,selected.leagueName,selected.flight,Boolean(selected.manualFixture),Boolean(selected.canScheduleMatch)])
   if(nextKey!==key)reset()
   pinned=summaryText
   key=nextKey;room={...selected};locked=isLocked;openMatch=onOpen
   host.innerHTML=`<details class="chat-match-brief"><summary><span class="chat-match-brief-icon" aria-hidden="true">${websiteUi.icons.leagues}</span><span class="chat-match-brief-heading"><strong><span class="brief-prefix">Match </span><span class="brief-name">brief</span></strong><small>Time, court &amp; lineup</small></span><span class="chat-match-brief-chevron" aria-hidden="true">${websiteUi.actionIcons.down}</span></summary>
    <div class="chat-match-brief-content" role="region" aria-label="Team match brief"><div data-match-brief-body role="group" aria-label="Match details" tabindex="0"></div><div class="chat-match-brief-actions">
     <button type="button" class="secondary" data-match-brief-open aria-haspopup="dialog">Open match</button>
     ${onLive?'<button type="button" class="secondary" data-brief-live>Check-in &amp; live scores</button>':''}
     <div class="chat-match-brief-footer"><p class="chat-match-brief-checked" data-match-brief-checked></p><button type="button" class="secondary" data-match-brief-recheck>Recheck</button></div></div></div></details>`
   const details=host.querySelector<HTMLDetailsElement>('details')!
   liveAction=details.querySelector<HTMLButtonElement>('[data-brief-live]')
   root=details;details.open=opened;paint()
   const liveButton=(button:EventTarget|null)=>active()&&!locked&&root===details&&details.isConnected&&button instanceof HTMLButtonElement&&button.isConnected&&details.contains(button)&&!button.disabled
   const live=liveAction
   if(live)live.onclick=()=>{if(liveButton(live)&&briefDay(schedule,replies)==='today')onLive?.();else invalidate()}
   details.ontoggle=()=>{
    if(!active()||root!==details||!details.isConnected)return
    opened=details.open
    if(opened&&state==='idle')void load()
   }
   details.querySelector<HTMLButtonElement>('[data-match-brief-open]')!.onclick=event=>{
    if(liveButton(event.currentTarget))openMatch?.(event.currentTarget as HTMLButtonElement,action().section)
   }
   details.querySelector<HTMLButtonElement>('[data-match-brief-recheck]')!.onclick=event=>{if(liveButton(event.currentTarget))void load()}
  },
  reset,invalidate,
  revokeScheduling(teamId:string){
   if(room?.id===teamId){room.canScheduleMatch=false;paint()}
  },
  dispose(){disposed=true;epoch++;schedule=null;replies=null;room=null;root=null;openMatch=null;liveAction=null;document.removeEventListener('visibilitychange',onVisibility)},
 }
}
