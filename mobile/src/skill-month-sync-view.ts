import type {SupabaseClient} from '@supabase/supabase-js'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {SkillGoal} from '../../lib/tiq-skill-goals'
import {html} from './html'
import {medalHtml} from './practice-awards'
import {skillMonthLabel,skillTier} from './skill-month'
import {accountSkillGoals,ProgressChanged} from './tiq-private-sync'
import {confirmSkillGoals,previewSkillGoals,SkillCalendarChanged,type GoalSource,type SkillPreview} from './skill-month-sync'
import type {CountedPractice} from './tiq-practice-progress'

function result(goal:SkillGoal){
 const skill=tiqSkills.find(s=>s.id===goal.skill)!
 const tier=skillTier(goal.days.length,goal.target)
 return html(skill.skill)+' · '+goal.days.length+' / '+goal.target+(goal.target===1?' day':' days')+(tier?' · '+tier:'')
}

export function mountSkillSync(host:HTMLElement,client:SupabaseClient,owner:string,practices:readonly CountedPractice[],
 active:()=>boolean,finish:(message:string)=>void){
 host.innerHTML=`<details class="skill-sync"><summary>Sync goals &amp; medals</summary>
  <p>Save monthly goals and practice dates privately. Sync here first, then on your other device. Only you can see this copy.</p>
  <div role="status" tabindex="-1"></div><div data-sync-steps></div></details>`
 const status=host.querySelector<HTMLElement>('[role="status"]')!
 const steps=host.querySelector<HTMLElement>('[data-sync-steps]')!
 const live=()=>active()&&host.isConnected
 function notice(message:string){
  status.textContent=message
  if(host.querySelector('details')!.open)status.focus()
 }
 function button(label:string,action:()=>void,primary=false){
  const el=document.createElement('button')
  el.type='button'
  el.textContent=label
  if(!primary)el.className='secondary'
  el.onclick=()=>{if(live()&&el.isConnected&&!el.disabled)action()}
  steps.append(el)
  return el
 }
 function retry(error?:unknown){
  steps.replaceChildren()
  button('Review sync',()=>void review())
  if(error)notice(error instanceof ProgressChanged?'Goals changed. Review the latest copy before syncing.':
   error instanceof SkillCalendarChanged?'A practice date is ahead of this device. Check your date and time zone.':
   'Couldn’t verify sync. Your goals are still on this device. Review again before retrying.')
 }
 async function review(){
  steps.replaceChildren()
  notice('Checking your account…')
  try{
   const copy=await accountSkillGoals(client,owner,live)
   if(live())show(previewSkillGoals(owner,copy,undefined,practices))
  }catch(error){if(live())retry(error)}
 }
 function show(preview:SkillPreview){
  const {months,changes,conflicts,copy}=preview
  const choices=new Map<string,GoalSource>()
  const labels={device:'From this device',account:'From your account',both:'Combined days'}
  const field=(month:string,goal:SkillGoal,source:GoalSource)=>
   `<label><input type="radio" name="goal-${month}" value="${source}"><span>${labels[source]}<b>${result(goal)}</b></span></label>`
  const total=conflicts.length+changes.length
  steps.innerHTML=changes.map(({month,result:goal,source})=>
   `<div class="skill-sync-row">${medalHtml({id:'improvement',tier:skillTier(goal.days.length,goal.target)})}
     <div><small>${skillMonthLabel(month)} · ${labels[source]}</small><b>${result(goal)}</b></div></div>`).join('')+
   conflicts.map(row=>`<fieldset data-choice="${row.month}"><legend>${skillMonthLabel(row.month)}</legend>
     <small>${row.device.skill===row.account.skill?'Practice days combined. Each date counts once.':'Only the selected drill and medal will stay.'}</small>
     ${field(row.month,row.device,'device')}${field(row.month,row.account,'account')}</fieldset>`).join('')
  notice(!months.length?'No goals yet. Save a goal to sync it here.':!total?'Your goals and medals match on both.':
   conflicts.length?'Choose the goal to keep on both devices.':
   'Review what you’ll keep on both. Each practice day counts once.')
  async function apply(remove=false){
   steps.replaceChildren()
   notice(remove?'Removing the account copy…':'Syncing goals and medals…')
   try{
    await confirmSkillGoals(client,live,preview,remove?'remove':choices)
    if(live())finish(remove?'Account copy removed. Goals on this device are unchanged.':'Goals and medals synced with your account.')
   }catch(error){if(live())retry(error)}
  }
  if(total){
   const save=button('Sync goals & medals',()=>void apply(),true)
   save.disabled=conflicts.length>0
   for(const group of steps.querySelectorAll<HTMLElement>('[data-choice]')){
    group.onchange=event=>{
     const input=event.target as HTMLInputElement
     if(input.checked&&(input.value==='device'||input.value==='account'))choices.set(group.dataset.choice!,input.value)
     save.disabled=choices.size!==conflicts.length
    }
   }
  }
  if(copy)button('Remove account copy',()=>{
   steps.replaceChildren()
   notice('Remove all monthly goals and medals from your account? Copies on your devices will stay.')
   button('Confirm removal',()=>void apply(true))
   button('Cancel',()=>show(preview))
  })
  button(total?'Cancel sync':'Done',()=>finish(''))
 }
 retry()
}
