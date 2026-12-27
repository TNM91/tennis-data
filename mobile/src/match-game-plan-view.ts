import type {SupabaseClient} from '@supabase/supabase-js'
import type {ReviewedNextMatch} from '../../lib/team-fixtures-contract'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import type {TeamResults} from '../../lib/team-results-contract'
import {openCaptainShare} from './captain-match-share'
import {gamePlanHtml,matchGamePlan,type MatchGamePlan} from './match-game-plan'
import {teamMatchRepliesRequest} from './team-match-replies-data'
import type {TeamMatchRoom} from './team-room-data'

type Options={
 client:SupabaseClient;owner:string;room:TeamMatchRoom;current:()=>boolean
 revision:string;match:ReviewedNextMatch;initial:MatchLineupCourt[];version?:string
 loadHistory:(active:()=>boolean)=>Promise<TeamResults>
 finish:(setup:boolean,update?:{courts:MatchLineupCourt[];replies:TeamMatchReplies;history:TeamResults})=>void
}

export function openMatchGamePlan(options:Options){
 const {client,owner,room,match,revision,loadHistory,finish}=options
 const initial=structuredClone(options.initial)
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog captain-courtside opponent-plan'
 dialog.setAttribute('aria-label','Opponent game plan')
 dialog.innerHTML=`<div class="gp-head"><div><small>Captain · Private</small><h2 tabindex="-1">Opponent game plan</h2></div>
  <button type="button" class="secondary" data-plan-back aria-label="Back to lineup">×</button></div>
  <p data-plan-status role="status" tabindex="-1"></p><div data-plan-body></div>`
 const status=dialog.querySelector<HTMLElement>('[data-plan-status]')!
 const body=dialog.querySelector<HTMLElement>('[data-plan-body]')!
 let share:ReturnType<typeof openCaptainShare>|undefined
 let checking=false
 let expired=false
 const active=()=>dialog.open&&!expired&&options.current()
 const dispose=()=>{share?.dispose();dialog.close();dialog.remove()}
 const close=()=>{
  if(share){share.close();return}
  dispose();finish(false)
 }
 dialog.oncancel=event=>{event.preventDefault();close()}
 dialog.querySelector<HTMLButtonElement>('[data-plan-back]')!.onclick=close
 document.body.append(dialog)
 dialog.showModal()
 dialog.querySelector('h2')!.focus()
 function report(text:string){
  status.textContent=text
  if(text){status.focus({preventScroll:true});dialog.scrollTop=0}
 }
 // Each action checks the server-bound match revision, editor access and saved
 // lineup version. Only the exact assignments and evidence reviewed may leave.
 async function read(){
  if(!active())return
  const [replies,history]=await Promise.all([teamMatchRepliesRequest(client,owner,active,room,revision),loadHistory(active)])
  if(!active()||!replies.lineupRoster||replies.savedLineup?.version!==options.version)return
  return {replies,history,plan:matchGamePlan(room.teamName,match,revision,initial,replies,history)}
 }
 const changed='The match, replies or results changed. Review the game plan again.'
 const unavailable='Couldn’t verify the current lineup. Return to Next match and check the latest details.'
 function paint(plan:MatchGamePlan){
  body.innerHTML=gamePlanHtml(plan)
  const setup=body.querySelector<HTMLButtonElement>('[data-plan-setup]')
  if(setup)setup.onclick=()=>{if(active()){dispose();finish(true)}}
  const apply=body.querySelector<HTMLButtonElement>('[data-plan-apply]')
  const send=body.querySelector<HTMLButtonElement>('[data-plan-share]')
  if(apply)apply.onclick=async()=>{
   if(checking||!apply.isConnected||share)return
   checking=apply.disabled=true
   if(send)send.disabled=true
   status.textContent='Rechecking court assignments…'
   try{
    const fresh=await read()
    if(!dialog.open||expired)return
    if(!fresh){failure(unavailable);return}
    if(JSON.stringify(fresh.plan)!==JSON.stringify(plan)){paint(fresh.plan);report(changed);return}
    dispose()
    finish(false,{courts:fresh.plan.courts,replies:fresh.replies,history:fresh.history})
   }catch{if(dialog.open)failure(unavailable)}
   finally{checking=false}
  }
  if(send)send.onclick=()=>{
   if(!active()||share||checking||!send.isConnected)return
   const preview:ReturnType<typeof openCaptainShare>=openCaptainShare(client,owner,active,'lineup',plan.message,()=>{
    share=undefined
    if(expired)report(unavailable)
    else if(send.isConnected)send.focus()
    else report(changed)
   },async()=>{
    if(!send.isConnected)return changed
    const fresh=await read()
    if(share!==preview||!dialog.open||!send.isConnected)return changed
    if(!fresh){failure(unavailable);return unavailable}
    if(JSON.stringify(fresh.plan)!==JSON.stringify(plan)){paint(fresh.plan);return changed}
    return ''
   })
   share=preview
  }
 }
 function failure(reason:string){
  if(expired)return
  report(reason)
  body.innerHTML='<button type="button" class="secondary" data-plan-retry>Check again</button>'
  body.querySelector<HTMLButtonElement>('[data-plan-retry]')!.onclick=load
 }
 async function load(){
  if(checking)return
  checking=true
  status.textContent='Checking previous meetings and replies…'
  body.replaceChildren()
  try{
   const fresh=await read()
   if(!dialog.open||expired)return
   if(!fresh){failure(unavailable);return}
   status.textContent=''
   paint(fresh.plan)
  }catch{if(dialog.open)failure('Couldn’t load the game plan. Your lineup is unchanged.')}
  finally{checking=false}
 }
 void load()
 function invalidate(){
  expired=true
  body.replaceChildren()
  report('You’ve returned to the app. Reload Next match to check the latest lineup and replies.')
  share?.invalidate()
 }
 return {close,dispose,invalidate}
}
