import {calendarMatchExport} from './calendar-data'
import {openPlayerChats} from './player-chats-view'
import {exportCoachFile} from './native-coach-files'
import {openSharedTactics} from './shared-tactics-view'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Browser} from './native-browser'
import {Haptics,NotificationType} from '@capacitor/haptics'
import {kickoff,matchPass,readiness} from './team-day-insights'
import {bindCourtFocus} from './court-focus'
import {firstPartyBuild} from './build-scope'
import {courtLabels} from './team-match-lineup'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {courtArrivalLabels,isCourtArrival,type CourtCheckInChange,type CourtCheckInSnapshot,type CourtCheckInTarget} from '../../lib/native-team-court-check-in'
import {openTeamNextMatch,type PublishedDayEntry} from './team-next-match-view'
import {mountMatchDay,requestMatchDay} from './team-live-day'
import type {TeamScoreDraftSession} from './team-score-drafts'
import {effectiveFixture,passState,ticketScore} from './team-day-center'
import {phases,type MatchDay} from '../../lib/team-match-day'
import {captainHistoryLoader,mountFinalCourtRecap} from './team-results-view'
import type {CalendarScorecardSeed} from './personal-match-data'
import {captainCoverLoader} from './captain-cover'
import {html} from './html'
import {bindCourtOverview,showCourtBackups,courtCheckInBoardHtml,courtCheckInChange,courtCheckInControlsHtml,focusCourtCheckIn} from './team-court-check-in'
import {courtCheckInRequest,teamMatchRepliesRequest} from './team-match-replies-data'
import {ownSharedCourtHtml} from './team-match-readiness'
import {TeamNextMatchError,type TeamMatchRoom} from './team-room-data'

type LabEntry={fromLab:'check-in'|'scores';revision:string;openLineup?:()=>void}
export function openTeamCourtCheckIn(client:SupabaseClient,owner:string,room:TeamMatchRoom,current:()=>boolean,
 onClose:(checkedRevision?:string)=>void,drafts?:TeamScoreDraftSession,entry?:CourtCheckInTarget|LabEntry|PublishedDayEntry,
 destination?:((fixture:string)=>void)|{openScorecard:(seed:CalendarScorecardSeed)=>void},compose?:(text:string,ids:string[])=>boolean){
 const results=typeof destination==='function'?destination:undefined
 const scorecard=typeof destination==='object'?destination.openScorecard:undefined
 let refreshRecap:(()=>void)|undefined
 let target=entry&&'player' in entry?entry:undefined
 const lab=entry&&'fromLab' in entry?entry:undefined
 const published=entry&&'fromMatch' in entry?entry:undefined
 let openScores=lab?.fromLab==='scores'||published?.fromMatch==='scores',recheck=false
 const direct=()=>openScores||!!(target?.cover||target?.live)
 let interrupted=false
 let awaitingLineup=false,stale=false
 let replies:TeamMatchReplies|undefined,changed=false
 const tick=window.setInterval(()=>{
  const label=dialog.querySelector('[data-kickoff]')
  if(label&&snapshot&&active()&&!pass?.board?.notice?.paused)label.textContent=kickoff(effectiveFixture(snapshot.match,pass?.board))
 },30000)
 let tactics:ReturnType<typeof openSharedTactics>|undefined
 let editor:ReturnType<typeof openTeamNextMatch>|undefined
 let live:ReturnType<typeof mountMatchDay>|undefined
 let pass:MatchDay|undefined
 let checkedAt=0,loading=false
 let postedRevision:string|undefined
 let conversation:ReturnType<typeof openPlayerChats>|undefined
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog team-next-match-dialog team-match-planning-sheet'
 dialog.setAttribute('aria-label','Court check-in')
 document.body.append(dialog)
 let snapshot:CourtCheckInSnapshot|null=null,pending:CourtCheckInChange|null=null
 let closed=false,busy=false,hidden=false,notice=''
 const active=()=>!closed&&current()
 const coverLoader=()=>captainCoverLoader(client,owner,room,active,captainHistoryLoader(client,owner,room,active))
 let loadCover=coverLoader()
 const dispose=()=>{clearInterval(tick);conversation?.dispose();editor?.dispose();tactics?.dispose();live?.dispose();closed=true;document.removeEventListener('visibilitychange',visibility);dialog.remove()}
 const close=()=>{
  if(conversation?.isOpen()){conversation.back();return}
  if(editor?.isOpen()){editor.close();return}
  if(tactics?.isOpen()){tactics.dispose();return}
  if(busy&&!loading||live?.busy())return
  const verified=lab&&!recheck&&!live&&pass&&snapshot?snapshot.revision:undefined
  dispose();onClose(verified)
 }
 const focus=(selector:string)=>dialog.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
 const focusResult=()=>{
  if(target&&snapshot?.arrivals.team&&focusCourtCheckIn(dialog,target.player))return
  focus(snapshot?'.team-own-court h3, .team-court-check-ins h3':'[role="status"]')
 }
 async function load(){
  if(!active()||busy)return
  awaitingLineup=false;stale=false;interrupted=false
  snapshot=null;pending=null;pass=undefined;checkedAt=0;postedRevision=undefined;loading=busy=true;notice=direct()?'Checking the lineup…':'Loading court check-in…';render()
  // Read only this account's local drafts alongside the lineup check. The
  // live board still waits for the server to authorize this exact fixture.
  if(direct()&&drafts?.owner===owner)void drafts.load()
  loadCover=coverLoader()
  try{
   const result=await courtCheckInRequest(client,owner,active,room,target??published)
   if(!active())return
   if(lab&&result&&lab.revision!==result.revision){
    notice='The match changed. Close to refresh My Lab before opening the new fixture.'
    return
   }
   if(target&&(!result||!target.live&&!target.cover&&!result.arrivals.team||!Object.hasOwn(result.lineup.names,target.player))){
    notice='This court alert is no longer available.';return
   }
   snapshot=result;replies=undefined;changed=false
   // The live board checks its own permissions and reads its own scores.
   // Skip the intermediate check-in panel and its duplicate board request.
   if(direct()&&result)return
   if(result){
    const key='match-lineup:'+owner+':'+room.id+':'+result.revision
    try{
     const previous=sessionStorage.getItem(key)
     changed=!!previous&&previous!==result.lineup.version
     sessionStorage.setItem(key,result.lineup.version)
    }catch{/* Optional change indicator */}
    if(result.arrivals.team&&!target?.cover&&!target?.live){
     void teamMatchRepliesRequest(client,owner,active,room,result.revision).then(data=>{
      if(!active()||snapshot?.revision!==result.revision||snapshot.lineup.version!==result.lineup.version)return
      replies=data
      const box=dialog.querySelector('[data-readiness-summary]')
      if(box)box.innerHTML=readiness(snapshot,data)
      showCourtBackups(dialog,snapshot.lineup,data,id=>openDay(id),loadCover,snapshot.revision,true)
     }).catch(()=>{/* Keep check-in available without lineup replies. */})
    }
   }
   awaitingLineup=!result&&!!lab?.openLineup
   notice=result?'':openScores?'Live scores open when your captain publishes a lineup.':'Court check-in opens when your captain publishes a lineup.'
   if(result&&!target?.cover&&!target?.live){
    try{
     const response=await requestMatchDay(client,owner,room,result,{kind:'read'},active)
     if(!active())return
     if(response.posted){
      postedRevision=result.revision;snapshot=null;notice='Result posted. Check-in is closed.'
      return
     }
     if(response.conflict){snapshot=null;notice='The match changed. Reload check-ins.';return}
     pass=response.day
     if(!hidden&&!document.hidden)checkedAt=Date.now()
    }catch{notice='Live updates unavailable. Check with your captain before traveling.'}
   }
  }catch(cause){
   stale=!!published&&cause instanceof TeamNextMatchError&&cause.status===409
   if(active())notice=stale?
    'The match or lineup changed. Reopen Next match to review the latest assignments.':
    cause instanceof Error?cause.message:'Couldn’t load court check-in.'
  }
  finally{if(active()){
   loading=busy=false
   if(direct()&&snapshot){
    // If the app slept during authorization, recheck once on return.
    // Never consume the destination while openDay cannot present it.
    if(interrupted||document.hidden){
     snapshot=null
     if(!document.hidden&&document.visibilityState==='visible')void load()
     else hidden=true
    }else{openScores=false;openDay()}
   }else if(postedRevision&&scorecard)showRecap(postedRevision,scorecard)
   else{render();focusResult()}
  }}
 }
 async function save(change:CourtCheckInChange){
  if(!active()||busy||!snapshot)return
  checkedAt=0;recheck=true;pending=change;busy=true;notice='Saving check-in…';render()
  try{
   const result=await courtCheckInRequest(client,owner,active,room,undefined,change)
   if(!active())return
   snapshot=result;pending=null;void Haptics.notification({type:NotificationType.Success}).catch(()=>{});notice=`Check-in saved · ${courtArrivalLabels[change.status]}`
  }catch(cause){
   if(!active())return
   if(cause instanceof TeamNextMatchError&&!cause.uncertain){pending=null;snapshot=null}
   notice=cause instanceof Error?cause.message:'Couldn’t confirm your check-in.'
  }finally{if(active()){busy=false;render();focus(pending?'[data-retry-court-arrival]':'[role="status"]')}}
 }
 function showRecap(fixture:string,openScorecard:(seed:CalendarScorecardSeed)=>void){
  if(!active())return
  clearInterval(tick)
  live?.dispose();live=undefined;snapshot=null;pass=undefined;recheck=true
  dialog.setAttribute('aria-label','Match recap')
  const heading=dialog.querySelector('h2')!
  heading.textContent='Match recap'
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.disabled=false
  dialog.scrollTop=0
  heading.focus({preventScroll:true})
  const host=document.createElement('div')
  dialog.querySelector('[data-day-host]')!.replaceWith(host)
  refreshRecap=mountFinalCourtRecap(host,client,owner,room,fixture,active,openScorecard)
 }
 function openDay(courtPlayer?:string,action?:ReturnType<typeof ticketScore>){
  if(!snapshot||busy||pending||live||!active()||document.hidden)return
  recheck=true
  const saved=snapshot
  // One foreground handoff, scoped to this exact check-in and lineup.
  // Alerts, edits, leaving the app and explicit refresh always read again.
  const age=Date.now()-checkedAt
  const initial=pass&&!target&&checkedAt&&age>=0&&age<10000?{day:pass,checkedAt}:undefined
  checkedAt=0
  dialog.querySelector('h2')!.textContent='Match Day'
  if(lab||published)dialog.setAttribute('aria-label','Match Day')
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.disabled=false
  const host=dialog.querySelector<HTMLElement>('[data-day-host]')!
  host.replaceChildren()
  host.className='team-day'
  dialog.scrollTop=0
  live=mountMatchDay(host,client,owner,room,saved,active,()=>{
   live?.dispose();live=undefined;target=undefined;void load()
  },results?()=>{dispose();onClose();results(saved.revision)}:undefined,loadCover,drafts,target?.cover?target.player:undefined,
   courtPlayer??(target?.live&&!target.scoreAlert&&target.player===owner?undefined:target?.player),(player,reserve,stamp,withdrawal)=>{
   if(editor||!active())return
   live?.dispose();live=undefined
   editor=openTeamNextMatch(client,owner,{...room,canScheduleMatch:true},active,()=>{
    editor=undefined;target=undefined;void load()
   },()=>false,{subReview:{revision:saved.revision,version:saved.lineup.version,player,reserve,stamp,withdrawal}})
  },target?.scoreAlert,scorecard?()=>showRecap(saved.revision,scorecard):undefined,{initial,action})
 }
 function visibility(){
  if(!active())return
  if(live&&document.hidden&&drafts?.owner===owner)void drafts.flush()
  if(document.visibilityState!=='visible'){hidden=true;checkedAt=0;if(loading&&direct())interrupted=true;return}
  if(editor||live||conversation||tactics?.isOpen())return
  if(hidden){hidden=false;if(refreshRecap)refreshRecap();else if(!busy)void load()}
 }
 function render(){
  dialog.setAttribute('aria-label','Court check-in')
  const match=snapshot?effectiveFixture(snapshot.match,pass?.board):undefined
  const mine=snapshot?.lineup.courts.findIndex(c=>c.players.includes(owner))??-1
  const myScore=pass?.progress.find(p=>p.court===mine+1)
  const action=snapshot&&ticketScore(pass,snapshot,owner)
  const shortcuts=snapshot&&!pending?`<div class="day-ticket-links">
   ${action?`<button type="button" data-ticket-score>${html(action.label)}</button>`:''}
   <button type="button" class="secondary md-open" data-open-day>${action?'Live scores':'Live scores &amp; substitutes'} <span aria-hidden="true">›</span></button>
  </div>`:''
  dialog.innerHTML=`<div class="team-invite-heading court-check-heading"><h2 tabindex="-1">Court check-in</h2>
   <button type="button" class="secondary" data-close ${busy&&!loading?'disabled':''} ${target?'aria-label="Back to updates"':''}>${target?'Back<span> to updates</span>':'Close'}</button></div>
   <div data-day-host>
   ${snapshot&&match?matchPass({...snapshot,match},owner,changed,passState(pass,snapshot,owner)+shortcuts,
    pass?.board?.notice?.paused?'On hold':myScore?phases[myScore.phase]:''):''}
   ${snapshot?.arrivals.team?`<div data-readiness-summary>${readiness(snapshot,replies)}</div>${compose?'<button type="button" class="secondary" data-team-note>Draft team update</button>':''}`:''}
   ${snapshot?courtCheckInBoardHtml(snapshot.lineup,snapshot.arrivals,owner,!!compose):''}
   ${snapshot?ownSharedCourtHtml(snapshot.lineup,owner,courtCheckInControlsHtml(snapshot.arrivals.own,busy,Boolean(pending))):''}
   ${compose&&snapshot?.arrivals.own?.status==='running_late'?'<details class="md-eta"><summary>Share ETA in team chat</summary><div class="md-pair"><button type="button" class="secondary" data-eta="5">5 min</button><button type="button" class="secondary" data-eta="10">10 min</button><button type="button" class="secondary" data-eta="15">15 min</button><button type="button" class="secondary" data-eta="30">30 min</button></div></details>':''}
   <p role="status" tabindex="-1">${html(notice)}</p>
   ${postedRevision&&results?'<button type="button" data-posted-result>View result &amp; recap</button>':''}
   ${awaitingLineup?'<button type="button" data-review-lineup>Review RSVP &amp; lineup</button>':''}
   ${stale?'':`<button type="button" class="secondary" data-reload ${busy?'disabled':''}>Reload check-ins</button>`}</div>`
  dialog.querySelector('[data-review-lineup]')?.addEventListener('click',()=>{
   if(!active()||busy||document.hidden||!awaitingLineup||!lab?.openLineup)return
   dispose()
   lab.openLineup()
  })
  if(firstPartyBuild&&snapshot&&match&&mine>=0&&!busy&&!pending&&myScore?.phase!=='finished'){
   bindCourtFocus(dialog,client,owner,active,match,snapshot.lineup)
  }
  dialog.querySelector('[data-posted-result]')?.addEventListener('click',()=>{
   if(!active()||busy||!postedRevision||!results)return
   const revision=postedRevision
   dispose();onClose();results(revision)
  })
  const jump=(selector:string)=>{
   const heading=dialog.querySelector<HTMLElement>(selector)
   if(!heading)return
   heading.focus({preventScroll:true})
   heading.scrollIntoView({block:'start'})
  }
  const arrival=dialog.querySelector<HTMLButtonElement>('[data-my-arrival]')
  dialog.querySelector('[data-pass-assignment]')?.addEventListener('click',()=>{
   if(!active()||!snapshot||busy||pending||editor)return
   recheck=true
   editor=openTeamNextMatch(client,owner,room,active,()=>{editor=undefined;target=undefined;void load()},()=>false,
    {focusSection:'publication',remindedRevision:snapshot.revision,remindedLineupVersion:snapshot.lineup.version})
  })
  dialog.querySelector('[data-day="ack"]')?.addEventListener('click',async()=>{
   if(!active()||!snapshot||busy||pending||!pass?.board?.notice)return
   busy=true;checkedAt=0
   try{
    const response=await requestMatchDay(client,owner,room,snapshot,{kind:'ack',court:0,expected:pass.board.notice.stamp},active)
    if(!active())return
    if(!response.day){busy=false;void load();return}
    pass=response.day;notice='Update acknowledged.'
   }catch{notice='Couldn’t confirm. Reload check-ins and try again.'}
   finally{if(active()&&snapshot){busy=false;render()}}
  })
  if(arrival)arrival.onclick=()=>jump('.team-own-court h3')
  const message=dialog.querySelector<HTMLButtonElement>('[data-partner-chat]')
  if(message){
   message.disabled=busy||!!pending
   message.onclick=async()=>{
    if(!active()||busy||pending||conversation||!snapshot||!message.isConnected)return
    const saved=snapshot
    const partnerId=saved.lineup.courts.find(c=>c.players.includes(owner))?.players.find(id=>id!==owner)
    if(!partnerId)return
    busy=true
    message.disabled=true
    message.textContent='Checking partner…'
    try{
     const latest=await courtCheckInRequest(client,owner,active,room)
     if(!active()||!message.isConnected)return
     if(latest?.revision!==saved.revision||latest.lineup.version!==saved.lineup.version||
      !latest.lineup.courts.some(c=>c.players.includes(owner)&&c.players.includes(partnerId))){
      busy=false
      await load()
      return
     }
     conversation=openPlayerChats(client,owner,active,()=>{
      conversation=undefined
      if(active()){if(hidden){hidden=false;void load()}else message.focus()}
     },{compose:true,closeToSource:true,partnerId})
    }catch{if(active())warn('Couldn’t verify your partner. Reload check-ins and try again.')}
    finally{busy=false;message.disabled=false;message.textContent='Message partner'}
   }
  }
  bindCourtOverview(dialog)
  if(snapshot&&!pending&&!busy)showCourtBackups(dialog,snapshot.lineup,replies,id=>openDay(id),loadCover,snapshot.revision,true)
  const courts=dialog.querySelector<HTMLButtonElement>('[data-find-court]')
  if(courts)courts.onclick=()=>{
   const list=dialog.querySelector('.team-court-check-ins')
   const issue=list?.querySelector('[data-arrival="running_late"]')??list?.querySelector('[data-arrival="waiting"]')
   const player=issue?.closest<HTMLElement>('[data-check-in-player]')?.dataset.checkInPlayer
   if(!player||!focusCourtCheckIn(dialog,player))jump('.team-court-check-ins h3')
   else issue?.closest('.team-court-check-in-row')?.scrollIntoView({block:'start'})
  }
  const board=snapshot?.lineup.tactics?.board,plan=dialog.querySelector<HTMLButtonElement>('[data-game-plan]')
  if(plan&&board)plan.onclick=()=>{if(!busy&&active()&&!tactics?.isOpen())tactics=openSharedTactics(plan,active,async()=>board)}
  const warn=(text:string)=>{const out=dialog.querySelector('[role=status]');if(out)out.textContent=text}
  const calendar=dialog.querySelector<HTMLButtonElement>('[data-ticket-calendar]')
  if(calendar){
   calendar.disabled=busy||!!pending||!!pass?.board?.notice?.paused||!pass
   calendar.onclick=async()=>{
    if(!active()||busy||pending||!snapshot||!calendar.isConnected)return
    const original=snapshot
    const valid=()=>active()&&!busy&&!pending&&calendar.isConnected&&snapshot===original
    calendar.disabled=true
    try{
     const latest=await courtCheckInRequest(client,owner,valid,room,target)
     if(!valid())return
     if(!latest||latest.revision!==original.revision||latest.lineup.version!==original.lineup.version){
      warn('The match changed. Reload check-ins before adding it.');return
     }
     const response=await requestMatchDay(client,owner,room,latest,{kind:'read'},valid)
     if(!response.day||response.day.board?.notice?.stamp!==pass?.board?.notice?.stamp){
      warn('Match Day changed. Reload check-ins before adding it.');return
     }
     const m=effectiveFixture(latest.match,response.day.board)
     const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([room.id,m.date,m.opponent])))
     const key='team-match-'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
     const ics=calendarMatchExport({key,title:room.teamName+' vs '+m.opponent,date:m.date,time:m.time,location:m.facility},m.timeZone,{allowDateOnly:true})
     if(!ics||!valid())throw Error()
     await exportCoachFile(owner,valid,new Blob([ics],{type:'text/calendar'}),'TenAceIQ-team-match.ics')
     if(valid())warn('Calendar file prepared. Add it again if the schedule changes.')
    }catch{if(valid())warn('Couldn’t prepare the calendar file. Reload check-ins and try again.')}
    finally{if(valid())calendar.disabled=false}
   }
  }
  dialog.querySelectorAll<HTMLButtonElement>('[data-map],[data-tag-court],[data-team-note],[data-eta]').forEach(button=>{
   button.disabled=busy||!!pending
   button.onclick=()=>{
    if(!active()||!snapshot||!match||busy||pending||!button.isConnected)return
    if(button.dataset.map){
     if(!pass||pass.board?.notice?.paused){warn('Confirm the venue with your captain before traveling.');return}
     const url=button.dataset.map==='apple'?'https://maps.apple.com/?daddr=':'https://www.google.com/maps/dir/?api=1&destination='
     void Browser.open({url:url+encodeURIComponent(match.facility.trim())}).catch(()=>warn('Couldn’t open directions.'))
     return
    }
    const i=Number(button.dataset.tagCourt),court=snapshot.lineup.courts[i]
    const text=button.dataset.eta?'I’m running late. I expect to arrive in about '+button.dataset.eta+' minutes.':
     court?courtLabels(snapshot.lineup.courts)[i]+' · Please update your arrival in Court check-in.':
     'Match vs '+match.opponent+' · Please check your court and update your arrival.'
    if(compose?.(text,court?.players.filter(p=>p!==owner)??[])){dispose();onClose()}
    else warn('Can’t draft this message. Check your existing draft and teammate tags.')
   }
  })
  dialog.querySelector('[data-open-day]')?.addEventListener('click',()=>openDay())
  if(action)dialog.querySelector('[data-ticket-score]')?.addEventListener('click',()=>openDay(undefined,action))
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=close
  dialog.querySelector('[data-reload]')?.addEventListener('click',()=>{void load()})
  dialog.querySelectorAll<HTMLButtonElement>('[data-court-arrival],[data-retry-court-arrival]').forEach(button=>button.onclick=()=>{
   if(!active()||busy||!snapshot||!button.isConnected||button.disabled)return
   if(pending){if(button.hasAttribute('data-retry-court-arrival'))void save(pending);return}
   const status=button.dataset.courtArrival
   if(isCourtArrival(status)&&snapshot.arrivals.own?.status!==status){
    void save(courtCheckInChange(snapshot.revision,snapshot.lineup.version,snapshot.arrivals.own,status))
   }
  })
 }
 dialog.oncancel=event=>{event.preventDefault();close()}
 document.addEventListener('visibilitychange',visibility)
 dialog.showModal();void load()
 // The live board owns its refresh and draft lifecycle. Team chat should
 // leave it mounted just as My Lab does when the phone is locked.
 return {dispose,close,back:close,isOpen:()=>dialog.open&&dialog.isConnected,
  get keepWhileHidden(){return Boolean(live)}}
}
