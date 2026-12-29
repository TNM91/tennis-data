import {firstWeek,isWeekRole,nextWeekStep,weekDuration,type WeekRole,type WeekStep} from './first-week'
import {nativeActionIcon} from './native-action-icons'
import websiteUi from '../generated/website-ui.json'
import {workspaceState} from './workspaces'

export function mountFirstWeek(starter:HTMLElement,owner:string,active:()=>boolean,canOpen:()=>boolean,drillTitle:()=>string|undefined,
 open:(action:WeekStep['action']|'studio',button:HTMLButtonElement)=>void){
 const guide=document.createElement('section')
 guide.className='lab-first-week'
 guide.hidden=true
 guide.setAttribute('aria-label','Your first week')
 guide.innerHTML=`<header><span class="week-icon" aria-hidden="true"></span><small></small><button class="secondary" type="button" data-dismiss-week>Hide guide</button></header>
  <div aria-live="polite" aria-atomic="true"><h2></h2><p></p><div class="week-steps"></div></div>
  <button type="button" class="secondary" data-week-next><span></span><span aria-hidden="true">›</span></button>`
 const hide=guide.querySelector<HTMLButtonElement>('[data-dismiss-week]')!
 const next=guide.querySelector<HTMLButtonElement>('[data-week-next]')!
 const progress=guide.querySelector<HTMLElement>('.week-steps')!
 const choices=document.createElement('details')
 choices.className='lab-start'
 const row=(role:WeekRole,title:string,detail:string,icon:string)=>
  `<button type="button" class="secondary" data-role="${role}"${role==='guardian'?' hidden':''}>
   <span class="role-icon" aria-hidden="true">${icon}</span><span><strong>${title}</strong><span data-role-detail>${detail}</span></span><span aria-hidden="true">›</span></button>`
 choices.innerHTML=`<summary><span data-week-label>Get started by role</span><span aria-hidden="true">${nativeActionIcon('down')}</span></summary>
  <p>Choose a role for a week of tips. Switch or hide the guide anytime.</p>
  ${row('player','Player','Find my TiQ in 6 questions',websiteUi.icons.progress)}
  ${row('teams','Captain','Create a team or open team chats',websiteUi.icons.teams)}
  ${row('coach','Coach','Open Coach studio',websiteUi.icons.coach)}
  ${row('guardian','Guardian','Review family links and permissions',nativeActionIcon('members'))}
  ${row('compete','Organizer','Set up a league or tournament',websiteUi.icons.tournaments)}`
 starter.before(guide,choices)
 const guardian=choices.querySelector<HTMLButtonElement>('[data-role=guardian]')!
 const player=choices.querySelector<HTMLElement>('[data-role=player] [data-role-detail]')!
 const summary=choices.querySelector('summary')!
 const label=summary.querySelector<HTMLElement>('[data-week-label]')!
 let previous='',expiry:ReturnType<typeof setTimeout>|undefined
 const current=()=>active()&&choices.isConnected
 function resolve(){
  const {visible,pending,band}=workspaceState(owner)
  const access=band!=='adult'?'none':pending?'pending':visible.some(space=>space.role==='guardian')?'linked':'none'
  guardian.hidden=access==='none'
  const week=firstWeek.current(owner)
  const rated=!!starter.querySelector('.starter-tiq-level')
  player.textContent=rated?'Continue my training':'Find my TiQ in 6 questions'
  if(!week||starter.querySelector('form')||week.role==='player'&&!starter.querySelector('[data-starter-edit]'))return null
  return nextWeekStep(week,{rated,drill:drillTitle(),guardian:access})
 }
 function paint(){
  if(!current())return
  const step=resolve()
  const signature=JSON.stringify(step)
  if(previous===signature)return
  previous=signature
  clearTimeout(expiry)
  guide.hidden=!step
  choices.toggleAttribute('data-guided',!!step)
  label.textContent=step?'Change role':'Get started by role'
  if(!step)return
  const week=firstWeek.current(owner)
  if(!week)return
  expiry=setTimeout(paint,Math.max(0,week.started+weekDuration-Date.now()))
  const count=step.steps.filter(Boolean).length
  const complete=count>0&&count===step.steps.length
  guide.toggleAttribute('data-complete',complete)
  const icon=choices.querySelector(`[data-role="${week.role}"] .role-icon`)!
  guide.querySelector('.week-icon')!.replaceChildren(icon.cloneNode(true))
  guide.querySelector('small')!.textContent='First week · '+step.role
  guide.querySelector('h2')!.textContent=step.title
  guide.querySelector('p')!.textContent=step.hint
  progress.hidden=!step.steps.length
  progress.replaceChildren()
  if(step.steps.length){
   const line=document.createElement('progress')
   line.setAttribute('aria-label',step.role+' milestones')
   line.max=step.steps.length
   line.value=count
   progress.append(line,complete?'Complete':count+' of '+step.steps.length)
  }
  next.querySelector('span')!.textContent=step.label
 }
 const ready=()=>current()&&canOpen()&&!document.querySelector('dialog[open]')
 next.onclick=()=>{
  if(!ready())return
  const step=resolve()
  if(!step||JSON.stringify(step)!==previous){paint();return}
  open(step.action,next)
 }
 hide.onclick=()=>{
  if(!ready())return
  void firstWeek.clear(owner)
  if(summary.getClientRects().length)summary.focus()
  else starter.querySelector<HTMLElement>('#starter-tiq-title')?.focus()
 }
 choices.ontoggle=()=>{if(choices.open&&current())choices.scrollIntoView({block:'start'})}
 choices.querySelectorAll<HTMLButtonElement>('[data-role]').forEach(button=>button.onclick=()=>{
  const role=button.dataset.role
  if(!ready()||!isWeekRole(role))return
  paint()
  if(role==='guardian'&&guardian.hidden)return
  firstWeek.choose(owner,role)
  const step=resolve()
  if(!step)return
  choices.open=false
  // Return modal users to the visible action instead of the collapsed picker.
  if(role==='player'||role==='guardian'){
   next.focus({preventScroll:true})
   open(role==='guardian'?'links':step.action,next)
  }else open(({teams:'captain',coach:'studio',compete:'events'} as const)[role],button)
 })
 firstWeek.watch(paint)
 void firstWeek.load(owner).then(paint)
 paint()
 return ()=>{clearTimeout(expiry);firstWeek.watch()}
}
