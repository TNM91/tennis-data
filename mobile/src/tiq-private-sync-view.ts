import type {SupabaseClient} from '@supabase/supabase-js'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {scorecardFocusOptions} from '../../lib/level-up/scorecard-practice'
import type {ProgressCopy} from '../../lib/tiq-private-progress'
import {html} from './html'
import type {ReviewCard} from './tiq-match-review'
import {milestoneAwards} from './tiq-milestones'
import {accountProgress,confirmProgress,previewProgress,DeviceProgressError,ProgressChanged,
 type ProgressPreview,type ProgressPlan,type SyncChoice} from './tiq-private-sync'

const skill=(id:string)=>tiqSkills.find(s=>s.id===id)?.skill
function describe(key:string,value?:string){
 if(!value)return 'Clear this choice'
 if(key.startsWith('medal:'))return milestoneAwards.find(m=>'medal:'+m.id===key)?.title
 if(key.startsWith('focus:'))return skill(value)
 if(key.startsWith('warmup:'))return scorecardFocusOptions.find(s=>s.cardId===value)?.title
 const [best,work,mood]=value.split('|')
 return [best&&'Held up · '+skill(best),work&&'Needs work · '+skill(work),mood].filter(Boolean).join(' / ')
}
const saved=(copy:ProgressCopy)=>'Account saved '+new Date(copy.savedAt).toLocaleString('en-US',{
 month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'
})
const count=(n:number,singular:string)=>n+' '+singular+(n===1?'':'s')
function totals(label:string,row:ProgressPlan['device']){
 return `<div><span>${label}</span><strong>${count(row.updates,'update')}</strong>${row.clears?'<b>'+count(row.clears,'removal')+'</b>':''}</div>`
}
export function mountProgressSync(host:HTMLElement,client:SupabaseClient,owner:string,cards:readonly ReviewCard[],
 active:()=>boolean,refresh:()=>void){
 host.innerHTML=`<summary><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
  <path d="M10 13V9a6 6 0 1 1 12 0v4"/><rect x="5" y="13" width="22" height="16" rx="5"/>
  <path d="M16 19v5" stroke-linecap="round"/></svg><span>Private progress sync<small>Manual · Only you</small></span></summary>
  <p>Take your reviews, warm-ups, Match Day priorities and milestones to another device. Sync here first, then on that device.</p>
  <p class="sync-caption">Uses loaded scorecards. Your rating and coach sharing stay the same.</p>
  <div role="status" tabindex="-1"></div><div data-sync-content></div>`
 const status=host.querySelector<HTMLElement>('[role=status]')!
 const content=host.querySelector<HTMLElement>('[data-sync-content]')!
 const live=()=>active()&&host.isConnected
 function notice(text:string){
  status.textContent=text
  status.focus({preventScroll:true})
  if(!host.closest('[hidden],.show-dna')&&host.hasAttribute('open'))status.scrollIntoView({block:'nearest'})
 }
 function button(label:string,run:()=>void,style='secondary'){
  const b=document.createElement('button')
  b.type='button';b.className=style;b.textContent=label
  b.onclick=()=>{if(live()&&b.isConnected)run()}
  content.append(b)
  return b
 }
 function reset(){
  content.replaceChildren()
  button('Review sync',review)
 }
 function failed(error:unknown){
  if(!live())return
  reset()
  notice(error instanceof ProgressChanged?'Your progress changed. Review the latest copy before syncing.':
   error instanceof DeviceProgressError?'Couldn’t read or save progress on this device. Check storage and review again.':
   'Couldn’t confirm your progress. Check your connection and review again.')
 }
 async function review(){
  content.replaceChildren()
  notice('Comparing this device with your account…')
  try{
   const copy=await accountProgress(client,owner,live)
   const preview=await previewProgress(owner,cards,copy)
   if(live())show(preview)
  }catch(error){failed(error)}
 }
 async function confirm(preview:ProgressPreview,plan:ProgressPlan|'remove'){
  content.replaceChildren()
  notice(plan==='remove'?'Removing account copy…':'Syncing your progress…')
  try{
   await confirmProgress(client,live,preview,plan)
   if(!live())return
   reset()
   if(plan==='remove'){notice('Account copy removed. Progress on your devices stays in place.');return}
   if(plan.device.updates||plan.device.clears)refresh()
   notice('Progress synced. Your next changes stay here until you sync again.')
  }catch(error){failed(error)}
 }
 function remove(preview:ProgressPreview){
  content.replaceChildren()
  notice('Remove all synced progress from your account? This includes older reviews. Your devices keep their copies.')
  button('Keep account copy',()=>show(preview))
  button('Confirm removal',()=>confirm(preview,'remove'),'secondary sync-remove')
 }
 function show(preview:ProgressPreview){
  const {conflicts,copy,unloaded}=preview,choices=new Map<string,SyncChoice>()
  content.replaceChildren()
  const savedLabel=copy?saved(copy):'First sync · No account copy yet'
  notice(savedLabel)
  if(conflicts.length)content.insertAdjacentHTML('beforeend','<p>Choose which edits to keep.</p>')
  for(const conflict of conflicts){
   const row=document.createElement('fieldset')
   row.innerHTML=`<legend>${html(conflict.label)}</legend>`
   for(const option of ['device','account'] as const){
    const b=document.createElement('button')
    b.type='button';b.className='secondary';b.setAttribute('aria-pressed','false')
    b.innerHTML=`<strong>${option==='device'?'This device':'Account'}</strong>${html(describe(conflict.key,conflict[option]))}`
    b.onclick=()=>{
     if(!live()||!b.isConnected)return
     choices.set(conflict.key,option)
     for(const other of row.querySelectorAll('button'))other.setAttribute('aria-pressed',String(b===other))
     try{update()}catch(error){failed(error)}
    }
    row.append(b)
   }
   content.append(row)
  }
  const summary=document.createElement('div')
  summary.setAttribute('aria-live','polite')
  content.append(summary)
  let plan:ProgressPlan|null
  const sync=button('Sync now',()=>{if(plan)void confirm(preview,plan)},'primary')
  function update(){
   plan=preview.resolve(choices)
   sync.disabled=!plan
   sync.hidden=false
   if(!plan){summary.textContent=count(conflicts.length-choices.size,'choice')+' left';return}
   const {items,device,account,trimmed,edits}=plan
   const total=device.updates+account.updates+device.clears+account.clears
   const keys=Object.keys(items)
   const inventory=['review','warmup','focus','medal'].map((type,i)=>{
    const n=keys.filter(k=>k.startsWith(type+':')).length
    const names=['review','warm-up',n===1?'priority':'priorities','milestone']
    return n?(type==='focus'?n+' '+names[i]:count(n,names[i])):''
   }).filter(Boolean).join(' · ')
   summary.innerHTML=`${total?'<div class="sync-totals">'+totals('To account',account)+totals('To device',device)+'</div>':
    '<p>'+(keys.length>unloaded?'Your loaded progress matches.':'No progress to sync yet. Review a match or set a Match Day priority.')+'</p>'}
    ${inventory?'<p class="sync-caption">'+(total?'After sync':'Saved')+' · '+inventory+'</p>':''}
    ${total?`<details class="sync-changes" ${device.clears||account.clears?'open':''}><summary>See changes</summary>
     <ul>${edits.map(edit=>`<li><small>${html(edit.destination)} · ${html(edit.label)}</small>${html(describe(edit.key,edit.value))}</li>`).join('')}</ul></details>`:''}
    ${unloaded?'<p>'+count(unloaded,'saved choice')+' from other scorecards kept in your account.</p>':''}
    ${trimmed?'<p>Only the latest 14 priorities will be kept.</p>':''}`
   sync.hidden=!total
  }
  update()
  button('Cancel',()=>{status.textContent='';reset();host.querySelector('summary')!.focus()})
  if(copy)button('Remove account copy',()=>remove(preview),'secondary sync-remove')
 }
 reset()
}
