import type {SupabaseClient} from '@supabase/supabase-js'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import {teamReplyLabels,isTeamMatchChoice,type TeamMatchReplies,type TeamMatchReplyChange} from '../../lib/team-match-replies-contract'
import {lineupReplyLabels} from '../../lib/team-match-lineup-contract'
import {html} from './html'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {formatCalendarDay} from '../../lib/calendar-date'
import {nextMatchTime} from './team-match-time'
import {lineupConfirmationSummary} from './team-lineup-publication'
import {captainMatchStatus} from './captain-match-status'
import {captainPrepSummary,type TeamMatchSection} from './team-match-readiness'
import {teamMatchRepliesRequest} from './team-match-replies-data'
import {TeamNextMatchError,teamNextMatchRequest,type TeamMatchRoom,type TeamNextMatchSchedule} from './team-room-data'
import {playerAssignmentSnapshot,type PlayerAssignmentSnapshot} from './player-assignment-review'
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
  const prep=readiness&&readiness.state!=='unchecked'?captainPrepSummary(replies,readiness.label):''
  if(!shared){
   const players=replies.lineupRoster
   const available=replies.rosterComplete&&players.length?`<div class="brief-availability">${(['in','maybe','out',null] as const).map(choice=>
    `<span><b>${players.filter(p=>p.choice===choice).length}</b>${choice?teamReplyLabels[choice]:'Awaiting'}</span>`).join('')}</div>`:''
   if(available&&readiness?.state==='unpublished'&&!replies.savedLineup)return available
   return state?state+available+prep:`<p>${replies.savedLineup?'Your private lineup is saved. Publish it when ready for your teammates.':'No court assignments published yet.'}</p>`
  }
  if(readiness?.state==='unchecked')return state+privateEdits
  const summary=lineupConfirmationSummary(replies)
  const counts=summary.awaiting||summary.review?`<dl class="chat-match-brief-counts"><div><dt>To confirm</dt><dd>${summary.awaiting}</dd></div><div><dt>Needs review</dt><dd>${summary.review}</dd></div></dl>`:''
  return `${state}${summary.checked?`<p>${summary.confirmed} of ${summary.rows.length} assignments confirmed.</p>${counts}`:
   '<p>Assignment confirmations could not be checked.</p>'}
   ${summary.unknown?`<p>${summary.unknown} ${summary.unknown===1?'assignment needs':'assignments need'} rechecking.</p>`:''}
   ${privateEdits}${prep}`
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

type OpenMatch=(trigger:HTMLButtonElement,section?:TeamMatchSection,assignment?:PlayerAssignmentSnapshot)=>void
export function createTeamMatchBrief(client:SupabaseClient,owner:string,current:()=>boolean,matchHtml:(match:ReviewedNextMatch)=>string,onReply?:()=>void){
 let epoch=0,key='',room:TeamMatchRoom|null=null,root:HTMLDetailsElement|null=null
 let schedule:TeamNextMatchSchedule|null=null,replies:TeamMatchReplies|null=null,checkedAt:Date|null=null
 let state:'idle'|'loading'|'ready'|'error'='idle',notice='',opened=false,locked=false,disposed=false
 let pinned=''
 let openMatch:OpenMatch|null=null
 let saving=false,pending:TeamMatchReplyChange|null=null,replyNotice=''
 const clearQuick=()=>{saving=false;pending=null;replyNotice=''}
 const canReply=()=>state==='ready'&&room?.manualFixture&&!room.canScheduleMatch&&schedule?.revision&&
  schedule.nextMatch&&replies&&!replies.lineupRoster&&!replies.sharedLineup
 let liveAction:HTMLButtonElement|null=null
 const action=()=>teamMatchBriefAction(schedule,replies,owner,Boolean(room?.manualFixture&&room.canScheduleMatch))
 const active=()=>!disposed&&current()
 const updateSummary=()=>{
  if(!active()||!root?.isConnected)return
  const detail=root.querySelector<HTMLElement>('summary small')!
  const match=schedule?.nextMatch,phase=root.dataset.briefPhase
  detail.textContent=match?[match.side==='home'?'Home':match.side==='away'?'Away':'','vs '+match.opponent,
   root.open?'':phase==='today'?'Today':formatCalendarDay(match.date,false),root.open?'':nextMatchTime(match)].filter(Boolean).join(' · '):
   phase==='empty'?'No match scheduled':
   state==='error'?'Schedule unavailable':pinned||'Time, court & lineup'
 }
 const paint=()=>{
  if(!active()||!root?.isConnected)return
  const body=root.querySelector<HTMLElement>('[data-match-brief-body]')!
  const phase=briefDay(schedule,replies),next=action(),match=schedule?.nextMatch
  root.dataset.briefPhase=phase
  updateSummary()
  const inline=Boolean(canReply())
  const content=state==='loading'?'<p role="status">Checking your next match…</p>':state==='error'?`<p role="status">${html(notice)}</p>`:
   state==='ready'?schedule?.nextMatch?`<div class="chat-match-brief-logistics">${matchHtml(schedule.nextMatch)}</div>${inline?'':teamMatchBriefLineupHtml(replies,owner,Boolean(room?.canScheduleMatch),schedule)}`:
    '<p role="status">No upcoming match is scheduled.</p>':'<p>Check your next match and court assignments.</p>'
  if(body.innerHTML!==content)body.innerHTML=content
  const opener=root.querySelector<HTMLButtonElement>('[data-match-brief-open]')!
  opener.hidden=state!=='ready'||(!match&&next.section!=='add')
  opener.disabled=locked||opener.hidden||saving||!!pending;opener.textContent=inline?'Match details':next.label
  const quick=root.querySelector<HTMLElement>('[data-quick-reply]')!
  quick.hidden=!inline
  if(inline&&!quick.childElementCount){
   quick.innerHTML=`<span role="status" aria-live="polite"></span>${Object.keys(teamReplyLabels).map(choice=>
    `<button type="button" class="secondary" data-choice="${choice}"></button>`).join('')}`
  }else if(!inline)quick.replaceChildren()
  const status=quick.querySelector<HTMLElement>('[role=status]')
  if(status)status.textContent=replyNotice||(replies?.own?'You’re marked '+teamReplyLabels[replies.own.choice]:'Can you play?')
  quick.querySelectorAll<HTMLButtonElement>('button').forEach(button=>{
   const choice=button.dataset.choice
   if(!isTeamMatchChoice(choice))return
   button.setAttribute('aria-pressed',String(choice===replies?.own?.choice))
   button.disabled=locked||saving||!!pending&&choice!==pending.choice
   const label=(pending?.choice===choice&&!saving?'Retry ':'')+teamReplyLabels[choice]
   button.textContent=label;button.setAttribute('aria-label',label)
  })
  if(liveAction&&phase==='today'){
   liveAction.disabled=locked
   // Keep the primary action first for keyboard and screen reader navigation.
   if(liveAction.nextElementSibling!==opener)opener.before(liveAction)
  }else liveAction?.remove()
  const recheck=root.querySelector<HTMLButtonElement>('[data-match-brief-recheck]')!
  recheck.disabled=state==='loading'||locked||saving
  recheck.textContent=state==='loading'?'Checking…':state==='error'?'Retry match brief':'Recheck'
  root.querySelector<HTMLElement>('[data-match-brief-checked]')!.textContent=checkedAt?
   'Checked '+checkedAt.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):''
 }
 const reset=()=>{
  clearQuick()
  epoch++;key='';room=null;schedule=null;replies=null;checkedAt=null;state='idle';notice='';opened=false
  if(root)root.open=false
  paint()
 }
 const reply=async(choice:unknown)=>{
  if(!active()||!root?.open||!room||!schedule?.revision||!replies||locked||saving||!canReply()||
     document.visibilityState!=='visible'||!isTeamMatchChoice(choice)||choice===replies.own?.choice||
     pending&&pending.choice!==choice)return
  const version=epoch,selected=room
  const origin=root
  const valid=()=>active()&&epoch===version&&document.visibilityState==='visible'
  // A lost receipt must replay the original write, including the previous answer and id.
  const change=pending??{id:crypto.randomUUID(),expected:replies.own?.id??null,revision:schedule.revision,choice}
  pending=change;saving=true;replyNotice='Saving '+teamReplyLabels[choice]+'…';paint()
  try{
   const result=await teamMatchRepliesRequest(client,owner,valid,selected,change.revision,change)
   if(!valid())return
   replies={...replies,own:result.own};pending=null;replyNotice='Saved · '+teamReplyLabels[choice]
  }catch(error){
   if(!valid())return
   if(error instanceof TeamNextMatchError&&!error.uncertain){
    clearQuick();schedule=null;replies=null;checkedAt=null;state='error';notice=error.message
   }else replyNotice='Save unconfirmed. Retry or recheck.'
   return
  }finally{
   if(valid()){
    saving=false;paint()
    if(root===origin&&root.open&&document.activeElement===document.body){
     root.querySelector<HTMLButtonElement>(state==='error'?'[data-match-brief-recheck]':`[data-choice="${choice}"]`)?.focus({preventScroll:true})
    }
   }
  }
  onReply?.()
  // Match the full reply flow. An In can reveal a court that was published
  // during the reply. Never hold up the receipt or overwrite a newer choice.
  if(choice!=='in')return
  const latest=()=>valid()&&!saving&&!pending&&replies?.own?.id===change.id
  try{
   const checked=await teamMatchRepliesRequest(client,owner,latest,selected,change.revision)
   if(!latest())return
   replies=checked;checkedAt=new Date()
   if(checked.own?.id!==change.id)replyNotice='Reply changed. Check your availability.'
  }catch(error){
   if(!latest())return
   if(error instanceof TeamNextMatchError&&(error.status===409||error.status===403)){
    schedule=null;replies=null;checkedAt=null;state='error';notice=error.message
   }else replyNotice='Saved · In. Recheck for court updates.'
  }
  paint()
 }
 const load=async()=>{
  if(!active()||!room||!root?.isConnected||state==='loading'||document.visibilityState!=='visible')return
  if(saving)return
  clearQuick()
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
  clearQuick()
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
  mount(host:HTMLElement,selected:TeamMatchRoom,isLocked:boolean,onOpen:OpenMatch,summaryText="",onLive?:()=>void){
   const nextKey=JSON.stringify([selected.id,selected.teamName,selected.leagueName,selected.flight,Boolean(selected.manualFixture),Boolean(selected.canScheduleMatch)])
   if(nextKey!==key)reset()
   pinned=summaryText
   key=nextKey;room={...selected};locked=isLocked;openMatch=onOpen
   host.innerHTML=`<details class="chat-match-brief"><summary><span class="chat-match-brief-icon" aria-hidden="true">${websiteUi.icons.leagues}</span><span class="chat-match-brief-heading"><strong><span class="brief-prefix">Match </span><span class="brief-name">brief</span></strong><small>Time, court &amp; lineup</small></span><span class="chat-match-brief-chevron" aria-hidden="true">${websiteUi.actionIcons.down}</span></summary>
    <div class="chat-match-brief-content" role="region" aria-label="Team match brief"><div data-match-brief-body role="group" aria-label="Match details" tabindex="0"></div><div class="chat-match-brief-actions">
     <div data-quick-reply hidden role="group" aria-label="Match availability"></div>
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
    else if(state==='ready')updateSummary()
   }
   details.querySelector<HTMLElement>('[data-quick-reply]')!.onclick=event=>{
    if(event.target instanceof HTMLButtonElement&&liveButton(event.target))void reply(event.target.dataset.choice)
   }
   details.querySelector<HTMLButtonElement>('[data-match-brief-open]')!.onclick=event=>{
    if(!liveButton(event.currentTarget)||saving||pending)return
    const section=action().section
    const assignment=section==='publication'&&!room?.canScheduleMatch&&!replies?.lineupReply?
     playerAssignmentSnapshot(schedule,replies,owner):undefined
    openMatch?.(event.currentTarget as HTMLButtonElement,section,assignment)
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
