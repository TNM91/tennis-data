import {coachMedalHtml} from './coach-medals'
import {distinctFocusOffers,focusOffers,planCheckIn,planConnection,type PlanCheckIn} from './development-coach'
import type {TrainingCoachWork} from './training-inbox-data'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {localCalendarDate} from './calendar-data'
import {type DevelopmentPlan,developmentProgress,developmentStore,planRhythm} from './development-plan'
import {impactProof,type MonthImpact} from './month-impact'
import {html} from './html'
import type {TrainingSession} from './level-up-data'
import {weeklyGoalChoice} from './weekly-drill-goal'
import {skillMonth} from './skill-month'

type Skill=typeof tiqSkills[number]
type Progress=ReturnType<typeof developmentProgress>
type Host={
 work:TrainingCoachWork|null
 impact:MonthImpact
 checkIn:(preview:PlanCheckIn,button:HTMLButtonElement)=>void
 current:()=>boolean
 bindCards:(root:HTMLElement)=>void
 schedule:(root:HTMLElement,id:string,title:string,target:string,through:string)=>void
 open:()=>void
 changed:(next:Progress['next'])=>void
}
const label=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const phaseTips:Record<Skill['id'],[string,string,string]>={
 serve:['Repeat the same toss and target.','Alternate body and wide serves.','Call your second serve at 30–40.'],
 return:['Recover to the middle after each return.','Switch between the deuce and ad courts.','Pick one deep lane at break point.'],
 rally:['Leave space between you and the wall.','Alternate forehands and backhands.','Restart your count after each miss.'],
 movement:['Land balanced before your first step.','Mix short and wide feeds.','Split as your partner hits, then recover.'],
 net:['Keep your first volley compact.','Alternate high and low feeds.','Call your first volley target before the point.'],
 points:['Repeat the same opening pattern.','Switch between serving and returning.','Call your pattern before every 30–30 point.']
}
function roadmap(start:string,skill:Skill,pace:number,progress?:Progress){
 const tips=['Save your first complete run.',...phaseTips[skill.id],'Match your first drill mode and setup.']
 const rhythm=progress?.rhythm??planRhythm(start,pace)
 return '<p class="path-rhythm">Suggested days for '+html(skill.drill.title)+'. Leave the days between for recovery. Schedule each practice when you’re ready.</p><ol class="path-stages">'+rhythm.map(({title,from,to,dates},i)=>{
  const week=progress?.weeks[i]
  const count=week&&progress&&progress.day>i*7?week.days+' day'+(week.days===1?'':'s')+(week.met?' · Goal met':''):''
  return `<li${progress?.stage===i?' aria-current="step"':''}><small>${i===4?'Days 29–30':'Week '+(i+1)} · ${label(from)} – ${label(to)}</small>
   <b>${title}</b><span>${tips[i]}</span>${count?'<strong>'+count+'</strong>':''}
   ${dates.length?'<span class="path-dates">'+dates.map(label).join(' · ')+'</span>':''}</li>`
 }).join('')+'</ol>'
}
function coachProgress(plan:DevelopmentPlan,progress:Progress,work:TrainingCoachWork|null,impact:MonthImpact){
 if(!plan.source)return ''
 const connection=planConnection(work,plan)
 if(!connection)return '<p class="path-coach">Coach assignment unavailable. Your plan stays private. Reopen My Week to check again.</p>'
 const {assignment,block,review,sent}=connection
 const draft=planCheckIn(plan,progress,work)
 const choices=impact.filter(r=>impactProof(impact,plan.skill,r.format))
 const check=sent?review?`<div class="path-feedback" role="group" aria-label="Coach feedback">
  <b>Coach feedback</b>${coachMedalHtml(review.medal)}
  ${review.note?`<span class="path-note">${html(review.note)}</span>`:''}
  ${review.nextFocus?`<small>Next focus</small><b>${html(review.nextFocus)}</b>`:''}
  ${!progress.next?`<button type="button" data-card="${html(progress.skill.drill.id)}" data-progress-control="week-pick-development">Practice ${html(progress.skill.drill.title)}</button>`:''}
  </div>`:
  '<span>Check-in sent. Your next practices stay private.</span>':
  draft?`<span>One check-in completes this assignment. Only the recap and proof you confirm will be sent.</span>
   ${choices.length?`<label>Match reviews<select data-impact-share><option value="">Keep private</option>
    ${choices.map(r=>`<option value="${r.format}">${r.format==='singles'?'Singles':'Doubles'} totals</option>`).join('')}</select></label>
    <span data-impact-proof aria-live="polite"></span>`:''}
   <label class="path-request"><input type="checkbox" data-plan-request>Ask my coach to adjust the drill or pace</label>
   <button type="button" data-development-check aria-haspopup="dialog">Review check-in</button>
   <div data-plan-status role="status"></div>`:
  '<span>Open your assignment to check in, or save a full drill to review progress here.</span>'
 return `<div class="path-coach"><small>Coach assignment · Review ${label(block.reviewDate)}</small>
  <b>${html(assignment.title)}</b><span>${html(block.target)}</span>${check}</div>`
}

function planHtml(progress:Progress,pace:number,coach:string){
 const {stage,day,skill,stages,weeks,current,first,retest,latest,next,truncated,met,finalRun}=progress
 const stageTitle=stage<0?(day<1?'Starts '+label(stages[0].from):'Plan finished'):
  stage===4?(retest?'Retest complete':first?'Repeat your test':'Final practice'):stages[stage].title
 const status=current?'Week '+(stage+1)+' · '+current.days+' of '+pace+' practice day'+(pace===1?'':'s')+(current.met?' · Goal met':''):
  met+' of 4 weekly goals met'
 const comparison=first&&retest?retest.result.clean-first.result.clean:undefined
 const evidence=current?latest:first??finalRun
 const unmatched=finalRun&&!retest
 return `<div class="path-track" aria-hidden="true">${stages.map((_,i)=>'<i class="'+(weeks[i]?.met||i===4&&retest?'met':stage===i?'now':'')+'"></i>').join('')}</div>
  <span class="path-week">${status}</span>
  ${next?`<div class="path-pick">
   <small>${next.extra?'Optional drill':next.version==='pressure'?'Add pressure':stageTitle}</small>
   <b>${html(next.title)}</b>
   <button type="button" data-card="${next.id}" data-history-version="${next.version}" data-progress-control="week-pick-development">Open drill</button>
   <span>${html(next.reason)}</span>
   <span>${html(!next.extra&&stage>=1&&stage<4?phaseTips[skill.id][stage-1]:next.tip)}</span>
   ${progress.rhythm[stage]?.dates.length?`<span class="path-dates">Suggested · ${progress.rhythm[stage].dates.map(label).join(' · ')}</span>`:''}
   <button type="button" class="secondary" data-recap-book aria-haspopup="dialog">Schedule practice</button>
   <div data-week-receipt role="status"></div>
  </div>`:''}
  ${next?'':'<b>'+stageTitle+'</b>'}
  ${truncated?'<small>Only recent sessions are loaded. Earlier practice days may be missing.</small>':''}
  ${comparison!==undefined&&first&&retest?`<div class="path-result"><small>First run → Retest · ${html(first.result.label)}</small>
   <span>${label(first.date)} → ${label(retest.date)}</span>
   <b class="path-delta">${first.result.clean}/${first.result.attempts} → ${retest.result.clean}/${retest.result.attempts}</b>
   <span>${comparison===0?'Same score':Math.abs(comparison)+(comparison>0?' more':' fewer')+' clean rep'+(Math.abs(comparison)===1?'':'s')} · ${html(trainingContextLabel(first.row.context))}</span></div>`:
   evidence?`<small>${evidence===first?'Baseline':'Last run'} · ${evidence.result.clean}/${evidence.result.attempts} · ${html(evidence.result.label)} · ${html(trainingContextLabel(evidence.row.context))}</small>`:''}
  ${unmatched?`<span>${first?'Your final run used a different mode or setup. The scores can’t be compared.':'No earlier baseline was available for comparison.'}</span>`:''}
  ${coach}
  <details><summary>View all 30 days</summary>
   <span>Save every round of ${html(skill.drill.title)}. Each date counts once. The last two days are for a retest.</span>
   ${roadmap(stages[0].from,skill,pace,progress)}
  </details>
  <details class="path-settings"${day>30?' open':''}><summary>Plan settings</summary>
  <button type="button" class="secondary" data-end-plan>${day>30?'Start another plan':'End plan'}</button>
  <div data-confirm-end hidden>
   <span>Clear this plan on this device? Saved drills and calendar events stay in place.</span>
   <button type="button" class="secondary" data-keep-plan>Keep plan</button>
   <button type="button" class="secondary" data-clear-plan>Clear plan</button>
  </div></details>`
}

export function mountDevelopmentPlan(body:HTMLElement,owner:string,history:TrainingSession[],now:Date,focus:Skill|undefined,pace:number,host:Host){
 const store=developmentStore(owner)
 const suggestions=focusOffers(host.work,now)
 const offers=distinctFocusOffers(suggestions)
 const panel=body.querySelector<HTMLDetailsElement>('[data-development]')!
 const shortcut=body.querySelector<HTMLButtonElement>('[data-development-link]')!
 const today=localCalendarDate(now)
 const report=body.querySelector<HTMLElement>('.month-performance')
 const matchFocus=host.impact.flatMap(r=>r.skills).find(row=>row.priority)?.skill
 const summary=()=>panel.querySelector('summary')!
 function reveal(returning=false){
  panel.open=true
  const target=returning?panel.querySelector<HTMLButtonElement>('[data-card]')??summary():summary()
  target.focus({preventScroll:true})
  panel.scrollIntoView({block:'start'})
  if(returning)target.scrollIntoView({block:'nearest'})
 }
 shortcut.onclick=()=>{if(host.current()){host.open();reveal()}}
 function paint(){
  const plan=store.plan
  const progress=plan&&developmentProgress(plan,owner,history,new Date())
  const skillGoal=skillMonth(owner,[],today)?.goal
  const chosenId=skillGoal?.skill.id??matchFocus?.id??focus?.id??'rally'
  const recommended=skillGoal?'Your monthly goal':matchFocus?'From your match reviews':focus?'From your self-rating':'Suggested starting point'
  const selected=weeklyGoalChoice(owner)
  const days=Math.min(3,selected==='auto'?pace:Number(selected))
  // Without a report, leave the plan in its original position after the month snapshot.
  if(report)report.after(panel)
  const priority=report?.querySelector<HTMLElement>('.month-priority')
  const impactButton=body.querySelector<HTMLButtonElement>('[data-impact-plan]')
  if(impactButton)impactButton.textContent=plan?'Open my 30-day plan':'Preview 30-day plan'
  const more=report?.querySelector<HTMLButtonElement>('[data-show-priorities]')
  if(priority&&more){
   const active=!!progress?.next
   more.hidden=!active
   const toggle=(show:boolean)=>{
    priority.hidden=!show
    more.setAttribute('aria-expanded',String(show))
    const request=priority.querySelector('details')
    if(request&&!show)request.open=false
   }
   toggle(!active)
   more.onclick=()=>{if(host.current()&&more.isConnected)toggle(priority.hidden)}
  }
  const title=progress?progress.skill.skill+' · '+(progress.day>30?'Final review':progress.day<1?'Upcoming':'Day '+progress.day+' of 30'):'Build a 30-day plan'
  shortcut.hidden=!progress&&!suggestions.length
  shortcut.textContent=progress||!suggestions.length?title:suggestions.length===1?'Coach suggestion · '+offers[0].skill.skill:'Coach suggestions · '+suggestions.length
  shortcut.setAttribute('aria-label','Open 30-day plan · '+shortcut.textContent)
  panel.open=!!progress
  panel.innerHTML=`<summary><span><small>${progress?'Your 30-day plan':'Practice goals'}</small><b>${title}</b></span></summary>
   <div class="path-body">${progress&&plan?planHtml(progress,plan.pace,coachProgress(plan,progress,host.work,host.impact)):`
   <span>Focus on one skill for four weeks, then repeat your first drill to measure progress.</span>
   ${suggestions.length>offers.length?'<p class="path-coach">Two coaches suggested the same focus with the same title and review date. Ask one to rename it before linking. You can still practice privately.</p>':''}
   ${offers.length?`<label>Coach suggestion<select data-plan-offer><option value="">My own plan</option>
    ${offers.map(({skill},index)=>`<option value="${index}">${offers.length>1?index+1+' · ':''}${html(skill.skill)}</option>`).join('')}</select></label>
    <div class="path-coach" data-coach-target hidden></div>`:''}
   <label>Focus<select aria-label="Plan focus">${tiqSkills.map(s=>'<option value="'+s.id+'"'+(chosenId===s.id?' selected':'')+'>'+html(s.skill)+'</option>').join('')}</select></label>
   <label>Days per week<select aria-label="Focus days per week">${[1,2,3].map(n=>'<option value="'+n+'"'+(days===n?' selected':'')+'>'+n+(n===1?' day':' days')+'</option>').join('')}</select></label>
   <div data-plan-preview></div>
   <small>Save every round to count a day. Your plan stays on this device. Schedule practices separately.</small>
   <button type="button" data-start-plan>Start my plan</button>`}
   <div role="status" data-plan-message></div></div>`
  const message=panel.querySelector<HTMLElement>('[data-plan-message]')!
  const commit=(next:typeof plan)=>{
   if(!host.current()||!panel.isConnected)return
   if(localCalendarDate()!==today||!store.update(next)){
    message.textContent='Plan not saved. Reopen My Week and check device storage.'
    return
   }
   paint()
   reveal()
  }
  if(!progress){
   const [focusSelect,paceSelect]=panel.querySelectorAll<HTMLSelectElement>('select:not([data-plan-offer])')
   const source=panel.querySelector<HTMLSelectElement>('[data-plan-offer]')
   const selectedOffer=()=>source?.value?offers[Number(source.value)]:undefined
   const getSkill=()=>tiqSkills.find(s=>s.id===focusSelect.value)!
   const preview=()=>{
    const s=getSkill()
    const offer=selectedOffer()
    const target=panel.querySelector<HTMLElement>('[data-coach-target]')
    if(target){
     target.hidden=!offer
     target.innerHTML=offer?`<b>${html(offer.assignment.title)}</b><small>Review ${label(offer.block.reviewDate)} · ${offer.block.sessions} practices</small>
      <span>${html(offer.block.target)}</span><span>Starting is private. You choose what to share at check-in.</span>`:''
    }
    panel.querySelector('[data-plan-preview]')!.innerHTML=`<small>${offer?'Coach focus':s.id===chosenId?recommended:'Your pick'}</small>
     <b>${html(s.drill.title)}</b><details><summary>Preview all 30 days</summary>${roadmap(today,s,Number(paceSelect.value))}</details>`
   }
   if(source)source.onchange=()=>{
    const offer=selectedOffer()
    focusSelect.value=offer?.skill.id??chosenId
    paceSelect.value=String(offer?.pace??days)
    preview()
   }
   focusSelect.onchange=()=>{if(source)source.value='';preview()}
   paceSelect.onchange=preview
   preview()
   panel.querySelector<HTMLButtonElement>('[data-start-plan]')!.onclick=()=>{
    const offer=selectedOffer()
    commit({skill:getSkill().id,pace:Number(paceSelect.value),startedAt:Date.now(),start:today,
     ...(offer&&getSkill().id===offer.skill.id?{source:offer.assignment.id,sourceLink:offer.assignment.studentLinkId}:{})})
   }
  }else{
   const end=panel.querySelector<HTMLButtonElement>('[data-end-plan]')!
   const confirm=panel.querySelector<HTMLElement>('[data-confirm-end]')!
   const keep=panel.querySelector<HTMLButtonElement>('[data-keep-plan]')!
   end.onclick=()=>{end.hidden=true;confirm.hidden=false;keep.focus()}
   keep.onclick=()=>{end.hidden=false;confirm.hidden=true;end.focus()}
   panel.querySelector<HTMLButtonElement>('[data-clear-plan]')!.onclick=()=>commit(null)
   const check=panel.querySelector<HTMLButtonElement>('[data-development-check]')
   const share=panel.querySelector<HTMLSelectElement>('[data-impact-share]')
   const proof=()=>plan&&(share?.value==='singles'||share?.value==='doubles')?impactProof(host.impact,plan.skill,share.value):undefined
   if(share)share.onchange=()=>{panel.querySelector('[data-impact-proof]')!.textContent=proof()??''}
   if(check&&plan)check.onclick=()=>{
    if(!host.current()||!check.isConnected)return
    const preview=planCheckIn(plan,progress,host.work,{impact:proof(),request:panel.querySelector<HTMLInputElement>('[data-plan-request]')?.checked})
    if(preview)host.checkIn(preview,check)
   }
   const next=progress.next
   if(panel.querySelector('[data-card]'))host.bindCards(panel)
   if(next){
    host.schedule(panel.querySelector('.path-pick')!,next.id,next.title,next.target,progress.end)
   }
  }
  host.changed(progress?.next??null)
 }
 paint()
 return {reveal,active:()=>!!store.plan,preview:(skill:Skill)=>{
  const focusSelect=panel.querySelector<HTMLSelectElement>('[aria-label="Plan focus"]')
  if(!store.plan&&focusSelect&&!panel.querySelector<HTMLSelectElement>('[data-plan-offer]')?.value){
   focusSelect.value=skill.id
   focusSelect.dispatchEvent(new Event('change'))
  }
  reveal()
 }}
}
