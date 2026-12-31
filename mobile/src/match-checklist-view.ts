import type {SupabaseClient} from '@supabase/supabase-js'
import {formatCalendarDay} from '../../lib/calendar-date'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {CaptainBackups} from '../../lib/match-lineup-backups'
import type {MatchDay} from '../../lib/team-match-day'
import {html} from './html'
import {openCaptainPlanReview} from './captain-plan-review'
import {openMatchBackups} from './match-backups-view'
import {matchChecklist,type MatchCheck} from './match-checklist'
import {requestMatchDay} from './team-live-day'
import {captainBackupsRequest,matchDeskRequest} from './team-match-replies-data'
import {nextMatchTime} from './team-match-time'
import {TeamNextMatchError,type TeamMatchRoom} from './team-room-data'

type Snapshot=Awaited<ReturnType<typeof matchDeskRequest>>
type Exit='close'|'reload'|'lineup'|'publish'|'published'|'players'|'availability'|'courts'|'time'|'venue'
const checkStatus={done:'Complete',action:'Needs attention',later:'Waiting',unknown:'Unavailable'}
type Options={
 client:SupabaseClient;owner:string;room:TeamMatchRoom;revision:string;match:ReviewedNextMatch
 current:()=>boolean
 finish:(target:Exit,snapshot?:Snapshot,draft?:{courts:MatchLineupCourt[];count:number})=>void
}

function checklistHtml(match:ReviewedNextMatch,team:string,title:string,checks:MatchCheck[],done:number){
 const time=nextMatchTime(match)
 const when=[time,match.facility].filter(Boolean).join(' · ')
 // A player without a confirmed court takes precedence over optional reviews.
 const next=checks.find(row=>row.state==='action'&&row.target==='players')
  ??checks.find(row=>row.state==='action')
 const missing=!match.time?'time':!match.facility?'venue':''
 return `<div class="gp-meetings">
   <div class="gp-art"><img src="./brand/tennis/lineup-v2.webp" width="1200" height="400" alt="">
    <div><small>Final checks</small><strong>${done} / ${checks.length}</strong>
     <span class="checklist-meter" aria-hidden="true">${checks.map((_,index)=>`<i data-lit="${index<done}"></i>`).join('')}</span>
    </div>
   </div>
   <div class="gp-event"><h3>${html(title)}</h3>${when?`<p>${html(when)}</p>`:''}</div>
  </div>
  ${missing?`<button type="button" class="secondary" data-check-go="${missing}">${missing==='time'?'Set the start time':'Add the venue'} ›</button>`:
   next?`<button type="button" class="checklist-next" data-check-go="${next.target}">Next up · ${html(next.label)} ›</button>`:''}
  <div class="checklist-team"><strong>${html(team)}</strong>
   <button type="button" class="secondary" data-check-go="refresh">Refresh</button></div>
  <ol role="list" aria-label="Match readiness checks">${checks.map(({label,detail,state,target},index)=>
   `<li data-state="${state}"><button type="button" class="secondary" data-check-go="${target}"
     aria-label="${html(label)}. ${checkStatus[state]}. ${html(detail)}">
    <span class="checklist-mark" aria-hidden="true">${state==='done'?'✓':state==='unknown'?'?':index+1}</span>
    <span><strong>${html(label)}</strong><span>${html(detail)}</span></span>
    <span aria-hidden="true">›</span></button></li>`).join('')}</ol>
  <p class="gp-foot">${done===4&&!missing?'All four checks complete.': 'Captain reviews and backups are optional. Only shared backups count here.'}</p>`
}

export function openMatchChecklist(options:Options){
 const {client,owner,room,revision,match}=options
 const title=match.opponent+' · '+formatCalendarDay(match.date)
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog captain-courtside opponent-plan match-checklist'
 dialog.setAttribute('aria-label','Match checklist')
 dialog.innerHTML=`<div class="gp-head"><div><small>Captains only</small><h2 tabindex="-1">Match checklist</h2></div>
  <button type="button" class="secondary" data-plan-back aria-label="Back to match">×</button></div>
  <p role="status" tabindex="-1" data-plan-status></p><div data-plan-body></div>`
 const status=dialog.querySelector<HTMLElement>('[data-plan-status]')!
 const body=dialog.querySelector<HTMLElement>('[data-plan-body]')!
 const heading=dialog.querySelector('h2')!
 let child:ReturnType<typeof openMatchBackups>|ReturnType<typeof openCaptainPlanReview>|undefined
 let snapshot:Snapshot|undefined
 let busy=false,expired=false
 const active=()=>dialog.open&&!expired&&options.current()
 const dispose=()=>{child?.dispose();dialog.close();dialog.remove()}
 function exit(target:Exit,draft?:{courts:MatchLineupCourt[];count:number}){
  if(!dialog.open)return
  dispose()
  options.finish(expired?'reload':target,snapshot,draft)
 }
 function close(){if(child)child.close();else exit('close')}
 function announce(message:string){
  status.textContent=message
  dialog.scrollTop=0
  const target=message?status:heading
  target.focus({preventScroll:true})
 }
 function invalidate(){
  expired=true
  snapshot=undefined
  child?.invalidate()
  body.innerHTML='<button type="button" data-check-go="reload">Reload match</button>'
  announce('Reload the match to check your access and the latest plan.')
 }
 // Only fetch captain data on demand. Recheck both versions after a child
 // closes, without polling or reading another captain’s private device picks.
 async function load(restore?:string){
  if(!active()||busy)return
  busy=true
  snapshot=undefined
  body.replaceChildren()
  announce('Checking the latest lineup…')
  try{
   const latest=await matchDeskRequest(client,owner,active,room,revision)
   if(!active())return
   const {replies}=latest
   if(!replies.lineupRoster){invalidate();return}
   const {savedLineup:saved,sharedLineup:shared}=replies
   let plan:CaptainBackups|undefined,day:MatchDay|undefined
   if(saved){
    const [result,live]=await Promise.allSettled([
     captainBackupsRequest(client,owner,active,room,revision,{kind:'status',lineup:saved.version}),
     shared?requestMatchDay(client,owner,room,{revision,lineup:shared},{kind:'read'},active):undefined,
    ])
    if(!active())return
    if(result.status==='rejected'&&result.reason instanceof TeamNextMatchError&&[403,409].includes(result.reason.status)){
     invalidate();return
    }
    plan=result.status==='fulfilled'?result.value:undefined
    if(shared&&live.status==='fulfilled'){
     // A co-captain may have saved edits between the roster and Match Day reads.
     if(!live.value?.day?.captain||live.value.day.draft&&saved.version===shared.version){invalidate();return}
     day=live.value.day
    }
   }
   const {checks,done}=matchChecklist(replies,plan,day)
   snapshot=latest
   body.innerHTML=checklistHtml(match,room.teamName,title,checks,done)
   announce(checks.some(row=>row.state==='unknown')?'Some checks are unavailable. Refresh to try again.':'')
   if(restore)body.querySelector<HTMLElement>('[data-check-go="'+restore+'"]:not(.checklist-next)')?.focus()
  }catch(error){
   if(!active())return
   if(error instanceof TeamNextMatchError&&[403,409].includes(error.status)){invalidate();return}
   body.innerHTML='<button type="button" class="secondary" data-check-go="refresh">Try again</button>'
   announce('Couldn’t check the lineup. Your match is unchanged.')
  }finally{busy=false}
 }
 body.onclick=e=>{
  const button=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-check-go]')
  if(busy||child||!button||!body.contains(button))return
  const action=button.dataset.checkGo
  if(action==='reload'){exit('reload');return}
  if(!active())return
  if(action==='refresh'){void load('refresh');return}
  if(!snapshot)return
  const saved=snapshot.replies.savedLineup
  if(saved&&action==='captains'){
   child=openCaptainPlanReview({client,owner,room,revision,lineup:saved.version,title,current:active,
    finish:()=>{child=undefined;void load('captains')}})
  }else if(saved&&action==='backups'){
   child=openMatchBackups({client,owner,room,revision,title,current:active,initial:saved.courts,saved:saved.version,
    shared:snapshot.replies.sharedLineup?.version,finish:update=>{
     child=undefined
     if(!update||!snapshot||!active()){void load('backups');return}
     snapshot.replies=update.replies
     exit('lineup',{courts:update.courts,count:update.count})
    }})
  }else if(action==='lineup'||action==='publish'||action==='published'||action==='players'||action==='availability'||action==='courts'||action==='time'||action==='venue')exit(action)
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.querySelector<HTMLButtonElement>('[data-plan-back]')!.onclick=close
 document.body.append(dialog)
 dialog.showModal()
 void load()
 return {close,dispose,invalidate}
}
