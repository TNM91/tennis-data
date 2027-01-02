import {Haptics,NotificationType} from '@capacitor/haptics'
import type {CoverDetails,LoadCover} from './captain-cover'
import {coverOptions,coverRecord} from './team-day-insights'
import {dayBench,recoveryPlan,recoveryHtml} from './lineup-recovery'
import {backupStore,canReviewWithdrawal,type Backups} from './match-backups'
import {captainBackupsRequest} from './team-match-replies-data'
import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {CourtCheckInSnapshot} from '../../lib/native-team-court-check-in'
import {boardHeader,clinchingCourt,dayTotals,disruptions,isScoreCorrection,phases,type DayAction,type MatchDay} from '../../lib/team-match-day'
import {boardControls,boardOverview,boardUpdate,courtActivity,courtTools,dayReceipt,finalTeamScore,scoreDayStarted,scoreEntry,ticketScore} from './team-day-center'
import {mountScorePads} from './match-score-pad'
import {mountDraftRecovery} from './match-day-recovery'
import type {TeamScoreDraftSession} from './team-score-drafts'
import {readTeamCourtScore,readTeamCourtTally,teamCourtDefaults,teamResultScorecardKey} from '../../lib/team-results-contract'
import {courtLabels} from './team-match-lineup'
import {firstPartyTeamRooms,matchesTeamReleaseScope} from './first-party-team-transport'
import type {TeamMatchRoom} from './team-room-data'
import {html} from './html'
import {formatCalendarDay} from '../../lib/calendar-date'
import {nextMatchTime} from './team-match-time'
import './team-match-day.css'

export async function requestMatchDay(client:SupabaseClient,owner:string,room:TeamMatchRoom,snapshot:{revision:string;lineup:{version:string}},change:DayAction,active:()=>boolean){
 const {data,error}=await client.auth.getSession()
 if(error||data.session?.user.id!==owner||!active())throw Error()
 const {teamName,leagueName,flight}=room
 const revision=snapshot.revision,lineupVersion=snapshot.lineup.version
 const response=await CapacitorHttp.post({url:firstPartyTeamRooms,responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:15000,
  headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json',[boardHeader]:'1'},
  data:{action:'match_day',teamName,leagueName,flight,roomId:room.id,revision,lineupVersion,change}})
 if(response.status===409)return {conflict:true} as const
 const row=response.data
 if(response.status!==200||!row?.ok||!matchesTeamReleaseScope(row,owner)||row.roomId!==room.id||row.revision!==revision||
    row.lineupVersion!==lineupVersion||!active())throw Error()
 if(change.kind==='accept'&&row.accepted===true)return {accepted:true} as const
 if((change.kind==='post'||change.kind==='read')&&row.posted===true)return {posted:true} as const
 const day:MatchDay=row.day
 if(!day||!Array.isArray(day.progress)||!Array.isArray(day.requests)||!Array.isArray(day.reserves)||typeof day.captain!=='boolean')throw Error()
 return {day} as const
}

export function mountMatchDay(host:HTMLElement,client:SupabaseClient,owner:string,room:TeamMatchRoom,snap:CourtCheckInSnapshot,
 current:()=>boolean,back:()=>void,results:(()=>void)|undefined,loadCover:LoadCover,drafts?:TeamScoreDraftSession,target?:string,courtPlayer=target,review?:(player:string,reserve:string,stamp:string,withdrawal?:{sharedStamp:string|null})=>void,
 scoreAlert?:import('../../lib/match-score-alerts').ScoreAlertKind,onPosted?:()=>void,
 ticket?:{initial?:{day:MatchDay;checkedAt:number};action?:ReturnType<typeof ticketScore>}){
 const {lineup,match}=snap,labels=courtLabels(lineup.courts)
 const session=drafts?.owner===owner?drafts:undefined
 const key=teamResultScorecardKey(room.id,snap.revision)
 let details:CoverDetails|undefined
 let backups:Backups|undefined
 let sharedStamp:string|null=null
 let day:MatchDay|undefined,busy=false,closed=false,notice='',timer=0,budget=10
 let generation=0,writing=false,checkedAt=0
 const active=()=>!closed&&current()&&host.isConnected
 const sheet=host.closest('dialog')
 sheet?.classList.add('day-expanded')
 const dispose=()=>{closed=true;stopTimer();document.removeEventListener('visibilitychange',resume);sheet?.classList.remove('day-expanded');void session?.flush()}
 const focus=()=>host.querySelector<HTMLElement>('[role=status]:not(:empty),.day-notice:not([data-seen]),.md-tally h3')?.focus({preventScroll:true})
 const btn=(action:string,label:string,primary=false)=>`<button type="button" class="${primary?'':'secondary'}" data-day="${html(action)}">${html(label)}</button>`
 let reviewing:HTMLFormElement|undefined
 function onToggle(){
  if(reviewing&&!reviewing.closest('details')?.open){
   dismiss()
   schedule()
  }
 }
 function dismiss(){
  const box=host.querySelector<HTMLElement>('[data-confirm]')!
  box.replaceChildren()
  box.removeAttribute('tabindex')
  if(reviewing){
   reviewing.closest('details')?.removeEventListener('toggle',onToggle)
   reviewing.hidden=false
   host.querySelector('[role=status]')!.after(box)
   reviewing=undefined
  }
 }
 const ask=(label:string,detail:string,change:DayAction,form?:HTMLFormElement)=>{
  stopTimer()
  dismiss()
  const box=host.querySelector<HTMLElement>('[data-confirm]')!
  if(form){
   reviewing=form
   form.closest('details')?.addEventListener('toggle',onToggle)
   form.hidden=true
   form.after(box)
  }
  const lines=change.kind==='post'?`<ul class="day-post-lines" aria-label="Court results">${change.scores.map((score,index)=>{
   const result=readTeamCourtScore(score)!
   return `<li><button type="button" class="secondary" data-day="edit/${index+1}"><span>${html(labels[index])}</span><b data-won="${result.won}">${result.won?'Won':'Lost'}</b>
    <strong>${result.defaulted?teamCourtDefaults[result.score]:html(score)}</strong><span>Edit</span></button></li>`
  }).join('')}</ul>`:''
  box.innerHTML=`<p>${html(detail)}</p>${lines}${btn('confirm',label,true)}${btn('dismiss','Go back')}`
  // Only the explicit confirmation can write. Court rows are edit links.
  const confirm=box.querySelector<HTMLButtonElement>('[data-day="confirm"]')!
  confirm.onclick=()=>{if(active()&&confirm.isConnected)void sync(change)}
  if(change.kind==='post'){
   box.tabIndex=-1;box.focus({preventScroll:true});box.scrollIntoView({block:'start'})
  }else{confirm.focus();box.scrollIntoView({block:'center'})}
 }
 // Retain the original due time while backgrounded. One overdue read uses
 // the existing budget, even if the OS suspended several timer intervals.
 let due=0
 function stopTimer(){clearTimeout(timer);due=0}
 const editing=()=>Boolean(host.querySelector('details[open], [data-confirm] button'))
 function refreshIfDue(){
  if(!active()||!due||busy||document.hidden)return
  if(editing()){schedule();return}
  budget--;void sync({kind:'read'},true)
 }
 function resume(){
  clearTimeout(timer)
  if(!active()||document.hidden||!due||busy)return
  if(Date.now()>=due)refreshIfDue()
  else timer=window.setTimeout(refreshIfDue,due-Date.now())
 }
 function schedule(delay=60000){
  stopTimer()
  if(budget<=0||!active())return
  due=Date.now()+delay
  if(!document.hidden)timer=window.setTimeout(refreshIfDue,delay)
 }
 const updateTime=()=>new Date(checkedAt).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
 // Courts reorder when another score comes in. Stay on the court being
 // read without moving focus onto a different player's controls.
 function refreshInPlace(){
  const control=document.activeElement instanceof HTMLElement&&host.contains(document.activeElement)?document.activeElement:null
  const focused=control?.closest<HTMLElement>('article[data-line]')
  const visible=[...host.querySelectorAll<HTMLElement>('article[data-line]')].filter(row=>{
   const rect=row.getBoundingClientRect()
   return rect.bottom>0&&rect.top<window.innerHeight
  })
  const anchor=focused&&visible.includes(focused)?focused:visible[0]
  const top=anchor?.getBoundingClientRect().top
  const action=control?.dataset.day
  const keepPosition=!!sheet?.scrollTop
  render()
  const court=(row:HTMLElement)=>host.querySelector<HTMLElement>('article[data-line="'+row.dataset.line+'"]')
  const restore=action?host.querySelector<HTMLElement>('[data-day="'+CSS.escape(action)+'"]'):null
  const target=restore??(focused?court(focused):null)
  target?.focus({preventScroll:true})
  if(sheet&&anchor&&top!==undefined&&keepPosition){
   const after=court(anchor)
   if(after)sheet.scrollTop+=after.getBoundingClientRect().top-top
  }
 }
 async function sync(change:DayAction,quiet=false,entry?:typeof ticket){
  if(!active()||busy)return
  // A background read must never swallow a tap or replace a newer write.
  const attempt=++generation
  const currentRead=()=>active()&&attempt===generation
  if(!quiet){busy=true;writing=change.kind!=='read'}
  stopTimer()
  const state=host.querySelector<HTMLElement>('[role=status]')
  if(!quiet&&state)state.textContent=change.kind==='read'?'Loading Match Day…':'Saving…'
  if(!quiet)host.querySelectorAll<HTMLButtonElement|HTMLInputElement>('button,input').forEach(b=>b.disabled=true)
  const scoreKind=change.kind==='games'||change.kind==='report'?change.kind:
   change.kind==='stage'&&change.phase==='finished'&&reviewing?'final':undefined
  if(scoreKind)void session?.flush()
  try{
   const request:ReturnType<typeof requestMatchDay>=entry?.initial?Promise.resolve({day:entry.initial.day}):
    requestMatchDay(client,owner,room,snap,change,currentRead)
   const [result]=await Promise.all([request,session?.load()])
   if(!currentRead())return
   if(quiet&&editing()){schedule();return}
   if(change.kind!=='read'&&!result.conflict)void Haptics.notification({type:NotificationType.Success}).catch(()=>{})
   if(result.accepted){back();return}
   if(result.posted){
    session?.matchDay.reconcile(key,[])
    void session?.flush()
    if(onPosted){onPosted();return}
    // A passive read can be someone else's post. Only show our tally on a confirmed write.
    const tally=change.kind==='post'?readTeamCourtTally(change.scores):null
    host.innerHTML=`<div class="day-post-receipt"><h3 tabindex="-1">Result posted</h3>
     ${tally?finalTeamScore(room.teamName,match,tally):`<p>${html(room.teamName)} vs ${html(match.opponent)} · ${html(formatCalendarDay(match.date))}</p>`}</div>
     ${results?btn('results',day?.captain?'Review & share recap':'Review team result',true):''}
     <p>Players can review their courts in My Lab.</p>${btn('back','Back to check-in')}`
    day=undefined;host.querySelector('h3')?.focus();return
   }
   if(result.conflict){
    day=undefined;notice=change.kind==='report'?'This court changed, another score was submitted or the match date hasn’t arrived. Refresh before trying again.':'Details changed or this action is no longer available. Reload the lineup before continuing.'
   }else{
    const received=entry?.initial?.checkedAt??Date.now()
    const unchanged=quiet&&JSON.stringify(day)===JSON.stringify(result.day)
    const gaps=result.day.captain&&!result.day.draft&&result.day.requests.some(r=>!r.pending&&!r.offered)
    if(gaps&&!unchanged){
     // Read on first withdrawal or explicit refresh, not every score change.
     const loadPlan=async()=>{
      try{
       const plan=await captainBackupsRequest(client,owner,active,room,snap.revision)
       if(plan.pairs.length)return {stamp:plan.stamp,picks:new Map(plan.pairs)}
       return {stamp:null,picks:await backupStore(owner,room.id,snap.revision).load()}
      }catch{return undefined}
     }
     const [saved,records]=await Promise.all([!quiet||!backups?loadPlan():{stamp:sharedStamp,picks:backups},
      !details&&dayBench(result.day,lineup.courts).length?loadCover():details])
     if(!currentRead())return
     if(quiet&&editing()){schedule();return}
     backups=saved?.picks;sharedStamp=saved?.stamp??null;details=records
    }else if(!gaps){backups=undefined;sharedStamp=null}
    day=result.day
    checkedAt=received
    if(unchanged){
     const time=host.querySelector('.md-tools time')
     if(time){
      const value=updateTime()
      if(time.textContent!==value)time.textContent=value
      if(!budget)time.previousElementSibling!.textContent='Tap Refresh'
     }
     schedule();return
    }
    notice=dayReceipt(change.kind)||(change.kind==='withdraw'?'Marked Out · Your captain can find cover.':change.kind==='return'?'You’re back in the lineup.':change.kind==='offer'?'Private request sent.':
     change.kind==='decline'?'Request declined.':change.kind==='cancel'?'Request cancelled.':change.kind==='stage'?'Court updated.':
     change.kind==='available'?'Your captain has your reply. Wait for the published lineup.':
     change.kind==='unavailable'?'You declined privately.':change.kind==='retract'?'Invitation closed.':
     target&&!day.requests.some(r=>r.player===target)&&!day.invitations?.some(r=>r.player===target)?'This request is no longer active.':'')
    schedule(entry?.initial?Math.max(0,60000-(Date.now()-checkedAt)):60000)
   }
  }catch{
   if(!currentRead())return
   if(quiet&&editing()){schedule();return}
   day=undefined
   notice='Couldn’t confirm the latest match. Refresh to try again.'
   if(scoreKind&&'court' in change){
    const saved=session?.matchDay.entries().some(d=>d.key===key&&d.version===lineup.version&&d.court===change.court&&d.kind===scoreKind)
    if(saved)await session?.flush()
    const where=!saved?'':session?.canPersist()?' Your draft is on this device.':' Keep the app open to keep your draft.'
    notice='Couldn’t confirm your score.'+where+' Refresh to check the court before sending again.'
   }
  }finally{
   if(!quiet)busy=writing=false
  }
  if(!currentRead())return
  if(!day)void session?.flush()
  if(quiet&&day){refreshInPlace();return}
  render()
  if(!quiet){
   if(entry?.action&&day){
    const action=ticketScore(day,snap,owner)
    const row=host.querySelector<HTMLElement>('article[data-line="'+entry.action.court+'"]')
    if(action&&row&&action.court===entry.action.court&&action.label===entry.action.label){
     const section=action.edit?row.querySelector('[data-board="report"]')?.closest('details'):null
     if(section)section.open=true
     const destination=section?.querySelector('summary')??row
     destination.focus({preventScroll:true});row.scrollIntoView({block:day.captain?'center':'start'});return
    }
    host.querySelector<HTMLElement>('[role=status]')!.textContent='Court updated. Check the latest scores.'
    focus();return
   }
   if(change.kind==='read'&&scoreAlert&&day){
    const row=host.querySelector<HTMLElement>('article[data-focus-court]')
    const form=row?.querySelector<HTMLFormElement>('[data-board="report"]')
    if(scoreAlert==='returnScore'&&form&&row?.querySelector('.day-report'))form.closest('details')!.open=true
    scoreAlert=undefined
    if(row){row.focus({preventScroll:true});row.scrollIntoView({block:'start'});return}
   }
   if(change.kind==='read'&&!target&&(!courtPlayer||courtPlayer===owner)){
    const draft=host.querySelector<HTMLButtonElement>('.day-resume')
    if(draft){draft.focus({preventScroll:true});if(sheet)sheet.scrollTop=0;draft.scrollIntoView({block:'nearest'});return}
   }
   // Advance only after the server confirms a captain decision. Focus the
   // next court, never its approval button or the final publish action.
   if(day?.captain&&(change.kind==='approve'||change.kind==='returnScore'||change.kind==='stage'&&change.phase==='finished')){
    const next=host.querySelector<HTMLElement>('article:has(>.md-lead),[data-day="post"]')??
     (change.kind!=='returnScore'&&dayTotals(day,labels.length).remaining&&host.querySelector<HTMLElement>('.md-jump button'))
    if(next){next.focus({preventScroll:true});next.scrollIntoView({block:'center'});return}
   }
   const row='court' in change&&change.court?host.querySelector<HTMLElement>('[data-line="'+change.court+'"]'):
    courtPlayer?host.querySelector<HTMLElement>('[data-focus-recovery],[data-focus-court]'):null
   if(row){row.focus();row.scrollIntoView({block:'nearest'})}else {focus();if(sheet)sheet.scrollTop=0}
  }
 }
 function render(){
  reviewing=undefined
  const summary=`<div class="md-tools">
   ${day?`<small><span>${budget?'Updated':'Tap Refresh'}</span><time>${html(updateTime())}</time></small>`:''}
   ${btn('back','Check-in')}${btn('reload','Refresh')}</div>
   <p role="status" tabindex="-1">${html(notice||(!backups&&day?.captain&&!day.draft&&day.requests.some(r=>!r.pending&&!r.offered)?
    'Couldn’t check saved backups. Refresh to try again.':''))}</p><div data-confirm></div>`
  if(!day){host.innerHTML=summary;return}
  const {won,lost,remaining}=dayTotals(day,labels.length)
  const cap=day.captain
  const bench=dayBench(day,lineup.courts)
  const gaps=recoveryPlan(day,lineup.courts,details?.history,snap.revision,details?.positions,backups)
  const alert=target&&gaps.some(g=>g.player===target)?{
   team:room.teamName,opponent:match.opponent,date:formatCalendarDay(match.date,false),time:nextMatchTime(match)||'Time to be confirmed'
  }:undefined
  const recovery=recoveryHtml(gaps,labels,lineup.names,courtPlayer,alert,!!sharedStamp)
  const clinch=won>lost+remaining?'Match clinched':lost>won+remaining?'Opponent clinched':''
  const canReport=scoreDayStarted(match)
  const board=day.board,decision=clinchingCourt(day,labels.length)
  const overview=boardOverview(day,snap,owner,labels)
  const {single,ownSingle}=overview
  const captainReview=cap&&!!overview.lead
  const rows=lineup.courts.map(({players},i)=>{
   const n=i+1,record=day!.progress.find(p=>p.court===n),phase=record?.phase
   const requests=day!.requests.filter(r=>players.includes(r.player))
   const invitations=day!.invitations?.filter(r=>players.includes(r.player))??[]
   const relevant=players.includes(owner)||requests.some(r=>r.offered)||invitations.length>0
   const checks=invitations.map(r=>{
    const state=r.state==='waiting'?'Awaiting reply':r.state==='available'?'Available':'Declined'
    const action='/'+n+'/'+r.player
    return `<div class="md-cover md-sub-check"><strong>${r.mine?'Can you substitute?':html(r.name??'Teammate')+' · '+state}</strong>
     ${r.mine?`<p>${html(formatCalendarDay(match.date,false))} · ${html(nextMatchTime(match)||'Time to be confirmed')}<br>${html(match.facility||'Venue to be confirmed')}</p>`:''}
     <p>${r.mine?(r.state==='waiting'?'Your reply is private. The captain still needs to publish the change.':state+' · Reply sent to your captain.'):
      'For '+html(lineup.names[r.player])+'. '+(r.state==='available'?'Review the change before publishing.':'The lineup hasn’t changed.')}</p>
     ${r.mine&&r.state==='waiting'?btn('available'+action,'I’m available',true)+btn('unavailable'+action,'Decline'):''}
     ${cap&&!r.mine&&review&&r.state==='available'&&r.reserve?btn('review'+action,'Review replacement',true):''}
     ${cap&&!r.mine?btn('retract'+action,r.state==='waiting'?'Cancel invitation':'Close invitation'):''}</div>`
   }).join('')
   const problem=!!requests.length
   const controls=players.map(player=>{
    const r=requests.find(row=>row.player===player)
    if(!r)return owner===player&&phase!=='playing'&&phase!=='finished'?btn('withdraw/'+n,'I can’t play'):''
    const name=html(lineup.names[player])
    return `<div class="md-cover"><strong>${r.offered?'Can you cover this court?':name+' · Out'}</strong>
     ${r.offered?btn('accept/'+n+'/'+player,'Accept & join lineup',true)+btn('decline/'+n+'/'+player,'Decline'):''}
     ${cap?(r.pending?`<p>Waiting for ${html(r.name??'a teammate')}</p>${btn('cancel/'+n+'/'+player,'Cancel request')}`:
       day!.draft?'<p>Resolve the private lineup draft before requesting cover.</p>':
       bench.length?`<details><summary>Find a substitute</summary><p>Available · Not assigned. Check level and league eligibility before sending.</p>${coverOptions(details?.history,players,bench,requests.map(x=>x.player),snap.revision,details?.positions).map(m=>btn('offer/'+n+'/'+player+'/'+m.id,'Ask '+m.name)+coverRecord(m,lineup.names,players.length===2)).join('')}</details>`:
       '<p>No unassigned teammates marked In can receive requests.</p>'):''}
     ${player===owner?btn('return/'+n+'/'+player,'I can play again'):''}</div>`
   }).join('')
   const number=board?.locations.find(loc=>loc.court===n)?.number
   const late=phase!=='finished'&&phase!=='playing'?players.filter(p=>board?.late?.includes(p)):[]
   const report=board?.reports.find(r=>r.court===n)
   const quickStart=cap&&canReport&&!problem&&!report&&!late.length&&!day!.draft&&!board?.notice?.paused&&
    phase!=='playing'&&phase!=='finished'&&(single||players.includes(owner))
   const status=problem?'Cover needed':report?report.returned?'Correction requested':'In review':phase?phases[phase]:'Not started'
   const shortcut=problem?'Cover needed':report?report.returned?'Correction':'In review':late.length?'Late':
    record?.won===true?'Won':record?.won===false?'Lost':phase?phases[phase]:'Waiting'
   const order=problem?0:report&&!report.returned?1:late.length?2:relevant&&(!cap||phase!=='finished')?3:phase==='finished'?5:4
   return {n,shortcut,order,markup:`<article data-line="${n}" data-phase="${phase??'waiting'}" tabindex="-1" ${courtPlayer&&players.includes(courtPlayer)?'data-focus-court':''}>
    ${n===overview.lead||ownSingle?`<small class="md-lead${captainReview?'':' md-own'}">${captainReview?'Captain review':'Your court'}</small>`:''}
    <header><strong>${labels[i]}${number?' · Court '+number:''}</strong><span>${status}</span></header>
    <p>${players.filter(id=>!requests.some(r=>r.player===id&&!r.offered)).map(id=>html(id===owner?'You':lineup.names[id])).join(' &amp; ')}</p>
    ${late.length?'<strong class="day-warning">Running late · '+late.map(p=>html(lineup.names[p])).join(' &amp; ')+'</strong>':''}
    ${decision?.court===n?'<small class="day-clinch">'+(decision.ours?'Match winner':'Opponent clinched')+'</small>':''}
    ${board?courtTools(day!,n,owner,lineup.names,canReport&&players.includes(owner),problem):''}
    ${record?.score?`<div class="day-final" data-mine="${players.includes(owner)}"><small>${players.includes(owner)?'Your result':'Court result'}</small><strong>${record.won?'Won':'Lost'} · ${html(record.score)}</strong></div>`:''}${checks}
    ${quickStart?`<button type="button" class="day-start" data-day="playing/${n}" aria-label="Start play · ${html(labels[i])}">Start play <span aria-hidden="true">›</span></button>`:''}${controls}
    ${cap&&problem?btn('defaultLoss/'+n,'Default this court'):''}
    ${cap&&!problem&&(!report||report.returned)?`<details><summary>${record?.score?'Correct court':'Update court'}</summary>
      <div class="md-actions">${(['ready','warming','playing'] as const).filter(s=>s!==phase&&!(quickStart&&s==='playing')).map(s=>btn(s+'/'+n,phases[s])).join('')}</div>
      <form data-final="${n}"><label>Final score · our team first<input required maxlength="64" value="${html(record?.score??'')}" placeholder="6-4, 7-5"></label>
      <button type="submit">Finish court</button></form><details><summary>Record a default</summary>${btn('defaultWin/'+n,'Won by default')}${btn('defaultLoss/'+n,'Lost by default')}</details></details>`:''}
    </article>`}
  })
  // Keep published court numbers when a captain's unfinished courts move up.
  const lead=overview.lead?rows[overview.lead-1]:undefined
  const compact=!!lead||cap||single
  const sorted=[...rows].sort((a,b)=>a.order-b.order)
  const jumps=single||lead&&rows.length===1?'':`<nav class="md-jump" aria-label="Jump to a court">${(cap?sorted:rows).map(({n,shortcut:state})=>{
   const court=lineup.courts[n-1],label=labels[n-1]
   const own=cap&&court.players.includes(owner)?' · You':''
   return `<button type="button" class="secondary" data-day="jump/${n}" data-state="${state}" aria-label="Go to ${html(label)}${own} · ${state}">
    <b>${court.format==='singles'?'S':'D'}${label.split(' ').at(-1)}${own}</b><span>${state}</span></button>`
  }).join('')}</nav>`
  const coverage=rows.filter(row=>row.shortcut==='Cover needed').length
  const activity=courtActivity(day,coverage)
  const count=labels.length===1?(remaining?'1 court remaining':'Court complete'):
   remaining?remaining+' of '+labels.length+' courts remaining':labels.length+' courts complete'
  const postButton=cap&&!remaining&&!day.draft&&!coverage&&!board?.reports.length?btn('post','Review team result',true):''
  host.innerHTML=summary+`${alert?recovery:''}${boardUpdate(day,snap,owner)}<section class="md-tally${compact?' md-compact':''}" data-winning="${won>lost+remaining}"><small>${remaining?(compact?'TEAM SCORE':'MATCH DAY'):won>lost?'TEAM VICTORY':won===lost?'MATCH TIED':'ALL COURTS IN'}</small>
   <img src="./brand/tennis/match-v1.webp" alt="" decoding="async"><h3 tabindex="-1">${html(room.teamName)} <span>vs ${html(match.opponent)}</span></h3>
   <strong role="img" aria-label="${html(room.teamName)} ${won}, ${html(match.opponent)} ${lost}">${won} <span>–</span> ${lost}</strong><p>${count}</p>
   <p class="md-momentum">${remaining?activity+(clinch?' · '+clinch:''):won===labels.length?'Clean sweep':won>lost?'Victory by '+(won-lost)+(won-lost===1?' court':' courts'):'Final tally'}</p>
   ${compact?'':jumps}
   </section>
   ${lead?.markup??''}${postButton}${compact?jumps:''}
   ${overview.controls}
   ${cap&&board?boardControls(board):''}
   ${cap&&day.draft?'<p>Resolve your private lineup draft before posting.</p>':''}
   ${alert?'':recovery}
   ${sorted.filter(r=>r!==lead).map(r=>r.markup).join('')}`
  if(session)mountDraftRecovery(host,session,key,lineup.version,day,labels,active)
  mountScorePads(host)
 }
 host.onsubmit=e=>{
  e.preventDefault()
  if(!active()||!day||busy)return
  const form=e.target as HTMLFormElement,court=Number(form.dataset.final),input=form.querySelector('input')!
  if(form.hidden||form.querySelector('button[type=submit]:disabled'))return
  if(form.hasAttribute('data-board')){
   const command=scoreEntry(form,day,labels)
   if(command)ask(command.label,command.detail,command.change,form)
   return
  }
  const result=readTeamCourtScore(input.value)
  input.setCustomValidity(result?'':'Enter a complete score, like 6-4, 7-5.')
  input.oninput=()=>input.setCustomValidity('')
  if(!result){input.reportValidity();return}
  const expected=day.progress.find(p=>p.court===court)?.stamp??null
  ask('Save final score',labels[court-1]+' · '+(result.won?'Won':'Lost')+' · '+result.score,{kind:'stage',court,expected,phase:'finished',score:result.score},form)
 }
 host.onclick=e=>{
  const button=(e.target as Element).closest<HTMLButtonElement>('[data-day]')
  if(!active()||!button||busy||!host.contains(button)||button.disabled)return
  const [kind,num,player,reserve]=button.dataset.day!.split('/'),court=Number(num)
  if(kind==='back'){back();return}
  if(kind==='results'){results?.();return}
  if(kind==='reload'){budget=10;void sync({kind:'read'});return}
  if(!day)return
  if(kind==='dismiss'){
   const form=reviewing
   const returning=button.closest('[data-confirm]')?.querySelector('.day-post-lines')?host.querySelector<HTMLElement>('[data-day="post"]'):null
   dismiss()
   if(form){
    form.querySelector<HTMLButtonElement>('button[type=submit]')?.focus({preventScroll:true})
    form.scrollIntoView({block:'nearest'})
   }else if(returning)returning.focus()
   else focus()
   schedule();return
  }
  if(kind==='jump'||kind==='edit'){
   const row=host.querySelector<HTMLElement>('article[data-line="'+court+'"]')
   if(kind==='edit'){
    const editor=row?.querySelector('[data-final]')?.closest('details')
    if(!editor||!day.captain||!button.closest('.day-post-lines'))return
    dismiss()
    editor.open=true
    editor.querySelector('summary')?.focus({preventScroll:true})
    editor.scrollIntoView({block:'start'})
    schedule();return
   }
   row?.focus({preventScroll:true});row?.scrollIntoView({block:'start'});return
  }
  if(kind==='approve'||kind==='returnScore'){
   const report=day.board?.reports.find(r=>r.court===court)
   if(!report||!day.captain||report.returned)return
   if(kind==='approve')void sync({kind,court,expected:report.stamp})
   else{
    const reason=button.dataset.reason
    if(isScoreCorrection(reason))void sync({kind,court,expected:report.stamp,reason})
   }
   return
  }
  if(kind==='ack'&&day.board?.notice){void sync({kind,court:0,expected:day.board.notice.stamp});return}
  if(kind==='weather'||kind==='postponed'||kind==='resume'){
   ask('Send update',disruptions[kind]+' · Notify the published lineup and request acknowledgments.',{kind:'announce',court:0,expected:day.board?.notice?.stamp??null,update:{reason:kind}})
   return
  }
  const label=labels[court-1],expected=day.progress.find(p=>p.court===court)?.stamp??null
  if(kind==='post'){
   const {won,lost,scores}=dayTotals(day,labels.length)
   const tally=readTeamCourtTally(scores)
   if(!tally||won!==tally.won||lost!==tally.lost){
    host.querySelector<HTMLElement>('[role=status]')!.textContent='Refresh Match Day and check the final scores before posting.'
    focus();return
   }
   const warning=session?.matchDay.entries().some(d=>d.key===key)?' Your private drafts won’t be posted and will be discarded.':''
   ask('Post team result',`${won}–${lost} vs ${match.opponent}. Posting closes the live match.`+warning,{kind,scores});return
  }
  if(kind==='defaultWin'||kind==='defaultLoss'){
   const won=kind==='defaultWin'
   ask('Confirm default',label+' · '+(won?'Won':'Lost')+' by default. Pending requests will close. No player scores will be recorded.',
    {kind:'stage',court,expected,phase:'finished',score:won?'W-DEFAULT':'L-DEFAULT'});return
  }
  if(kind==='withdraw'){ask('Mark me out',label+' · Your captain will see that you need a substitute.',{kind,court,player:owner,expected:null});return}
  if(kind==='warming'||kind==='playing'||kind==='ready'){
   const change:DayAction={kind:'stage' as const,court,expected,phase:kind}
   if(day.progress.find(p=>p.court===court)?.score)ask('Reopen court','This removes the final score for '+label+'.',change)
   else void sync(change)
   return
  }
  const invitation=day.invitations?.find(m=>m.player===player)
  if(kind==='review'&&day.captain&&invitation?.state==='available'&&invitation.reserve&&!invitation.mine){
   review?.(player,invitation.reserve,invitation.stamp);return
  }
  if(invitation&&(kind==='available'||kind==='unavailable'||kind==='retract')){
   ask(kind==='retract'?'Close request':'Send reply',label+' · '+(kind==='available'?'You’re available. Your captain makes the final change.':kind==='unavailable'?'Decline privately.':'Remove this invitation without changing the lineup.'),
    {kind,court,player,expected:invitation.stamp})
   return
  }
  const r=day.requests.find(m=>m.player===player)
  if(kind==='swap'&&r&&!r.pending&&!r.offered&&canReviewWithdrawal(day)&&backups?.get(player)===reserve&&
   lineup.courts[court-1]?.players.includes(player)&&dayBench(day,lineup.courts).some(p=>p.id===reserve)){
   review?.(player,reserve,r.stamp,{sharedStamp})
   return
  }
  if(r&&kind==='return'){ask('Mark me in','Keep your place on '+label+' and cancel any pending request.',{kind,player,court,expected:r.stamp});return}
  if(r&&(kind==='offer'||kind==='cancel'||kind==='accept'||kind==='decline')){
   const action:DayAction={kind,court,expected:r.stamp,player,reserve}
   if(kind==='offer'){
    const candidate=dayBench(day,lineup.courts).find(x=>x.id===reserve)
    if(!day.captain||day.draft||r.pending||!candidate||!lineup.courts[court-1]?.players.includes(player))return
    ask('Send private request',label+' · '+candidate.name+' for '+lineup.names[player]+'. Check eligibility first. If '+candidate.name+' accepts, the lineup updates automatically.',action)
   }
   else void sync(action)
  }
 }
 document.addEventListener('visibilitychange',resume)
 render();void sync({kind:'read'},false,ticket)
 return {dispose,busy:()=>writing}
}
