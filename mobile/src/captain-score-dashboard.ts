import type {SupabaseClient} from '@supabase/supabase-js'
import {readCaptainChecks,type CaptainCheck} from '../../lib/captain-score-check'
import {TeamNextMatchError,type TeamMatchRoom} from './team-room-data'
import {html} from './match-details'
import {openPlayerChats} from './player-chats-view'
import {requestTeamResultResponse} from './team-results-view'

const status={correction:'Correction requested',review:'Needs your review',waiting:'Awaiting reply'}
const action={correction:'View correction',review:'Review score',waiting:'Open private chat'}
const matchDate=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})

function card(item:CaptainCheck,i:number){
 const {kind,opponent,date,name,won,lost}=item
 return `<article data-check-kind="${kind}" aria-label="${html(opponent)} · ${date}">
  <strong class="check-state">${status[kind]}</strong>
  <div class="check-pair">
   <div><strong>${html(opponent)}</strong><span>${matchDate.format(new Date(date+'T12:00:00Z'))}</span></div>
   <div class="check-tally"><strong aria-label="${won} courts won, ${lost} lost">${won}–${lost}</strong><span>Our tally</span></div>
  </div>
  <span class="check-captain">Private · ${html(name)}</span>
  <div class="check-actions">
   <button type="button" data-check-chat="${i}" class="secondary">${action[kind]}</button>
   ${kind==='correction'?'<button type="button" class="secondary" data-check-correct="'+i+'">Edit score</button>':''}
  </div>
 </article>`
}

// A read belongs to one captain, team and visit. Remounting Match Day for a local
// UI change can reuse it. Returning from a conversation always needs a fresh read.
export function createScoreDashboard(client:SupabaseClient,owner:string,room:TeamMatchRoom,dialog:HTMLDialogElement,
 current:()=>boolean,edit:(fixture:string,revision:string)=>void){
 let version=0,loading=false,expanded=false,returnId=''
 let rows:CaptainCheck[]|null|undefined
 let chat:ReturnType<typeof openPlayerChats>|undefined
 const host=()=>dialog.querySelector<HTMLElement>('[data-score-dashboard]')
 function invalidate(){
  version++
  rows=undefined
  loading=false
  const target=host()
  if(target){target.hidden=true;target.replaceChildren()}
 }
 async function fetchRows(){
  const ticket=version
  loading=true
  let result:CaptainCheck[]|null
  try{
   const reply=await requestTeamResultResponse(client,owner,room,current,'score-checks')
   result=readCaptainChecks(reply.checks)
  }catch(error){
   result=error instanceof TeamNextMatchError&&error.status===403?[]:null
  }
  if(!current()||ticket!==version)return
  rows=result
  loading=false
  mount()
 }
 function mount(){
  const target=host()
  if(!target||!current())return
  if(rows===undefined){if(!loading)void fetchRows();return}
  const items=rows?.slice(0,20)??[]
  const more=rows&&rows.length>20
  const valid=()=>current()&&target.isConnected&&!target.hidden&&!chat?.isOpen()
  target.hidden=rows?.length===0
  if(!target.hidden){
   target.innerHTML=`<section class="md-score-checks" aria-label="Score checks">
    <h3 tabindex="-1">Score checks${items.length?' · '+items.length+(more?'+':''):''}</h3>
    ${rows?card(items[0],0):'<span role="status">Couldn’t load score checks.</span><button type="button" class="secondary" data-check-retry>Retry score checks</button>'}
    ${items.length>1?`<details ${expanded?'open':''}><summary>${items.length-1}${more?'+':''} more ${items.length===2?'check':'checks'}</summary>
     ${items.slice(1).map((item,i)=>card(item,i+1)).join('')}
     ${more?'<span>Showing the first 20. Resolve a check to see more.</span>':''}</details>`:''}
   </section>`
   const extra=target.querySelector('details')
   if(extra)extra.ontoggle=()=>{if(valid())expanded=extra.open}
   target.querySelector('[data-check-retry]')?.addEventListener('click',()=>{
    if(!valid())return
    returnId='retry';invalidate();mount()
   })
   target.querySelectorAll<HTMLButtonElement>('[data-check-correct]').forEach(button=>{button.onclick=()=>{
    const item=items[Number(button.dataset.checkCorrect)]
    if(valid()&&item?.kind==='correction')edit(item.fixtureId,item.revision)
   }})
   target.querySelectorAll<HTMLButtonElement>('[data-check-chat]').forEach(button=>{button.onclick=()=>{
    if(!valid())return
    const {chatId,messageId,before,kind}=items[Number(button.dataset.checkChat)]
    chat=openPlayerChats(client,owner,current,()=>{
     chat=undefined
     if(!current())return
     returnId=messageId
     invalidate();mount()
    },{room:chatId,closeToSource:true,scoreCheck:{messageId,before,review:kind==='review'}})
   }})
  }
  if(returnId){
   const i=items.findIndex(item=>item.messageId===returnId)
   returnId=''
   const focus=target.querySelector<HTMLElement>('[data-check-chat="'+i+'"]')??target.querySelector<HTMLElement>('h3')??dialog.querySelector<HTMLElement>('h2')
   if(dialog.matches(':modal')&&(!dialog.contains(document.activeElement)||document.activeElement===dialog))focus?.focus()
  }
 }
 return {mount,invalidate,
  back(){if(!chat?.isOpen())return false;chat.back();return true},
  dispose(){invalidate();chat?.dispose();chat=undefined},
 }
}
