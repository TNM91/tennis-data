import type {SupabaseClient} from '@supabase/supabase-js'
import type {Format,Performance} from '../../lib/tiq-performance'
import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {formatCalendarDay} from '../../lib/calendar-date'
import {readMatchFocus,saveMatchFocus} from './tiq-match-focus'
import {localCalendarDate,type CalendarOccurrence} from './calendar-data'
import {type ReviewCard} from './tiq-match-review'
import {practiceProofHtml,matchCueHtml} from './match-practice-proof'
import type {CountedPractice} from './tiq-practice-progress'
import {html} from './html'
import {loadCoachAssessments} from './coach-assessments-data'
import {loadTrainingCoachWork} from './training-inbox-data'
import {loadTiqAccount} from './tiq-account-data'
import {mountCoachSelection,type CoachDraftAction} from './tiq-coach-draft'
import {linkedDrills} from './tiq-coach-loop'
import {playerProfile,profileDraft,profileHighlights,competitionWindow,canSaveOpener,eventBrief,type PlayerProfile} from './player-intelligence'
import './player-intelligence.css'
import {bindMatchTools,matchToolsHtml} from './match-warmup-view'
import type {MatchWarmup} from './match-warmup'

type Actions={
 scout?:(format:Format,label:string,routine:MatchWarmup)=>void
 focusChanged?:()=>void
 practiceForMatch?:import('./tiq-coach-loop').PracticeForMatch
 iq:(partners:boolean)=>void
 select:(side:Format)=>void
 drill:(id:string)=>void
 plan:(format:Format,skill:TiqSkillId)=>void
 log?:()=>void
 review?:(card:ReviewCard,button:HTMLButtonElement,sessionId?:string)=>void
 assignment?:(id:string)=>void
 compose?:CoachDraftAction
}
type Survey={score:number;focus:{drill:{id:string}}}
const metric=(heading:string,value:string,hint:string)=>`<div><small>${heading}</small><strong>${html(value)}</strong><span>${html(hint)}</span></div>`
function scores(p:PlayerProfile,rating:Performance|null|undefined,survey:Survey|null){
 const rated=rating?.[p.format]
 const confidence=rated?.count?(rating?.limited?'Partial results':rated.confidence==='High confidence'?'Extensive history':rated.confidence):rating===null?'Unavailable':rating?'No rated matches':'Checking…'
 return metric('Match TiQ',rated?.value?.toFixed(2)??'—',confidence)+
  metric('Self-rated',survey?String(survey.score):'—',survey?'Out of 10':'Not assessed')+
  metric('Recent form',p.recent?p.wins+'W · '+p.losses+'L':'—',p.recent?'Last '+p.recent+' logged':'No results')
}
const action=(id:string,text:string)=>`<button type="button" class="secondary" data-profile-${id}>${html(text)}</button>`
function profileCard(p:PlayerProfile,practices:CountedPractice[]|null|undefined,actions:Actions){
 const {style,priority,mixed}=p.dna
 const next=p.skill
 const pending=actions.review&&p.proof?.reviewCard?p.proof:undefined
 return `<div class="pi-traits">
 ${style||priority?`<div><small>Tennis DNA · 90 days</small><b>${mixed?'Mixed reviews':style?'Strength · '+style.skill:'Developing · '+priority?.skill}</b>
 ${style&&priority?`<span>Work on ${priority.skill.toLowerCase()}</span>`:''}</div>`:
 `<div><small>Tennis DNA</small><b>${p.dna.reviewed?'Building your profile':'Review a match'}</b><span>Look for patterns across match days.</span></div>`}
 <div><small>Last 7 days</small><b>${p.week} ${p.week===1?'match':'matches'}</b><span>${practices?p.practice+' counted drill'+(p.practice===1?'':'s'):practices===null?'Drills unavailable':'Checking drills…'}</span></div></div>
 ${pending?`<div class="pi-action"><small>Private practice check</small>
  <h4>Did your ${html(pending.practice.skill.skill.toLowerCase())} hold up?</h4>
  ${practiceProofHtml(pending,true)}</div>`:next?`<div class="pi-action"><small>${p.source}</small><h4>${p.transfer?'Take it to court':'Your focus'} · ${next.skill}</h4>
 <p>${p.transfer?'You practiced this after your review. Try the opening play and check how it holds up.':next.target}</p>
 ${p.transfer||p.saved?action('plan','Preview opening play'):action('drill','Open '+next.drill.title)}</div>`:
 p.next&&actions.review?action('review','Review your match'):actions.log&&!p.recent?action('log','Log a match'):''}
 ${!pending&&next&&p.next&&actions.review?action('review','Review your match'):''}
 ${p.recent? action('iq',p.partners?'Doubles chemistry · '+p.partners+' partner'+(p.partners===1?'':'s'):'See match patterns'):''}`
}
export function mountPlayerProfile(host:HTMLElement,client:SupabaseClient,owner:string,today:string,cards:readonly ReviewCard[],
 survey:Survey|null,upcoming:()=>CalendarOccurrence[],active:()=>boolean,actions:Actions){
 let practices:CountedPractice[]|null|undefined,rating:Performance|null|undefined
 let format:Format,model:PlayerProfile
 const visible=()=>active()&&host.isConnected&&!host.closest('.show-dna')
 host.innerHTML=`<div class="pi-head"><div><small>Player profile</small><h3>Your next move</h3></div>
  <div role="group" aria-label="Player profile format">${['singles','doubles'].map(f=>`<button type="button" class="secondary" data-profile-side="${f}">${f==='singles'?'Singles':'Doubles'}</button>`).join('')}</div></div>
  <div class="pi-stats"></div><div data-profile-path></div><div data-competition-brief></div>
  <details class="pi-coach"><summary>Coach feedback &amp; drills</summary><div data-coach-panel></div></details>`
 const coach=host.querySelector<HTMLDetailsElement>('.pi-coach')!
 const panel=host.querySelector<HTMLElement>('[data-coach-panel]')!
 const stats=host.querySelector<HTMLElement>('.pi-stats')!
 const path=host.querySelector<HTMLElement>('[data-profile-path]')!
 const competition=host.querySelector<HTMLElement>('[data-competition-brief]')!
 let generation=0
 async function connect(){
  const turn=++generation
  const current=()=>visible()&&turn===generation&&coach.open
  if(!current())return
  const snapshot=model,loaded=!!practices
  panel.innerHTML='<div role="status">Checking coaching activity…</div><div data-update></div>'
  const share=panel.querySelector<HTMLElement>('[data-update]')!
  const [assessments,links,training]=await Promise.allSettled([
   loadCoachAssessments(client,owner,current,null),loadTiqAccount(client,owner,current),loadTrainingCoachWork(client,owner,current)])
  if(!current())return
  if(actions.compose&&links.status==='fulfilled'&&links.value.coaches.length){
   mountCoachSelection(share,client,owner,current,profileHighlights(snapshot,loaded),
    checked=>profileDraft(snapshot,loaded,checked),actions.compose,undefined,links.value)
  }
  const seen=assessments.status==='fulfilled'?assessments.value.filter(r=>Date.parse(r.createdAt)<=Date.now())
   .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0]:undefined
  const skill=tiqSkills.find(s=>s.id===seen?.observation.focus)
  const work=links.status==='fulfilled'&&training.status==='fulfilled'?linkedDrills(training.value,links.value.coaches,today):undefined
  const next=work?.find(d=>!d.day&&d.skill===snapshot.skill)??work?.[0]
  const status=panel.querySelector<HTMLElement>('[role=status]')!
  const observation=seen?new Date(seen.createdAt).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):''
  status.innerHTML=`${seen?`<div class="pi-assessment">
    <small>Coach assessment · ${html(observation)}</small>
    <strong>${skill?skill.skill:'Observation recorded'}${skill&&skill===snapshot.skill?' · Current focus':''}</strong></div>
    ${skill&&(!next||next.skill!==skill||!!next.day||!actions.assignment)?action('coach-drill','Open '+skill.drill.title):''}`:
    assessments.status==='rejected'?'<p>Coach observations unavailable.</p>':''}
    ${next?`<small>${next.day?'Checked in':'Assigned'} · ${html(next.coach.name)}</small>
     <strong>${next.skill.drill.title}</strong>${actions.assignment?action('assignment','View assignment'):''}`:
     !work?'<p>Couldn’t check assignments.</p>':!seen&&assessments.status==='fulfilled'?
      links.status==='fulfilled'&&!links.value.coaches.length?'<p>Connect with a coach in Coach &amp; training to get feedback here.</p>':
      '<p>Your coach’s feedback and drills will appear here.</p>':''}
    ${!work||assessments.status==='rejected'?action('retry','Check again'):''}`
  status.onclick=e=>{
   const button=e.target instanceof Element?e.target.closest('button'):null
   if(!button||!current()||!button.isConnected)return
   if(button.hasAttribute('data-profile-coach-drill')&&skill)actions.drill(skill.drill.id)
   if(button.hasAttribute('data-profile-assignment')&&next)actions.assignment?.(next.row.id)
   if(button.hasAttribute('data-profile-retry'))void connect()
  }
 }
 coach.ontoggle=()=>{if(coach.open)void connect();else{generation++;panel.replaceChildren()}}
 function events(){
  const items=competitionWindow(upcoming(),today).filter(e=>!e.scorecardFormat||e.scorecardFormat===format)
  const opened=competition.querySelector('details')?.open
  const previous=competition.querySelector<HTMLElement>('.pi-opponent')?.dataset.event
  if(!items.length){competition.replaceChildren();return}
  competition.innerHTML=`<details class="pi-brief" ${opened?'open':''}><summary>${items.length>1?'Competition prep · '+items.length:'Match prep · '+html(items[0].title)}</summary>
   ${items.length>1?`<label>Match<select>${items.map((e,i)=>`<option value="${i}">${html(formatCalendarDay(e.date,false)+' · '+e.title)}</option>`).join('')}</select></label>`:''}
   <div class="pi-opponent"></div></details>`
  const select=competition.querySelector('select')
  const area=competition.querySelector<HTMLElement>('.pi-opponent')!
  if(select&&previous)select.selectedIndex=Math.max(0,items.findIndex(e=>e.key===previous))
  function choose(){
   const event=items[Number(select?.value??0)]
   const prep=eventBrief(owner,cards,today,event,format,practices??[],actions.practiceForMatch)
   if(!prep){area.replaceChildren();return}
   area.dataset.event=event.key
   const start=formatCaptainPracticeTime(event.time.slice(0,5))
   const saveable=canSaveOpener(upcoming(),event,today)
   const saved=readMatchFocus(owner,event.date,format)
   const when=(today===event.date?'Today':formatCalendarDay(event.date,false))+' · '+format
   area.innerHTML=`<div class="pi-fixture"><small>${event.kind==='league'?'League':'Tournament'} · ${event.scorecardFormat==='doubles'?'Doubles':event.scorecardFormat==='singles'?'Singles':'Match'}</small>
    <strong>${html(formatCalendarDay(event.date,false))}${start?' · '+html(start):''}</strong>
    ${event.location?`<span>${html(event.location)}</span>`:''}</div>${!event.scorecardFormat?`<p>Previewing ${format}. Confirm your format with the organizer.</p>`:''}
    ${prep.record?`<p class="pi-record"><b>${prep.record.wins}W · ${prep.record.losses}L</b> logged against “${html(prep.label)}”</p>`:''}
    ${prep.record&&event.scorecardFormat===format&&actions.scout?'<button type="button" class="secondary" data-profile-scout>View scouting report <span aria-hidden="true">→</span></button>':''}
    ${prep.carry?matchCueHtml(prep.carry):prep.proof?practiceProofHtml(prep.proof,false,!!prep.replay):''}
    <p><b>Warm up · ${prep.focus.skill}</b><br>${html(prep.warm)}</p>${event.scorecardFormat===format?matchToolsHtml:''}
    <ol class="pi-steps" role="list" aria-label="Three priorities">
     ${prep.priorities.map((step,i)=>`<li${!i&&prep.replay?' data-court-cue':''}><b>${html(step.label)}</b><p>${html(step.cue)}</p></li>`).join('')}
    </ol>
    ${saveable?`<div class="pi-keep-play">
     <button type="button" class="secondary" data-keep-play aria-pressed="${!!saved}">${saved?'Clear saved play':'Save first play'}</button>
     <span role="status">${saved?'Saved · '+html(when)+' · Review on your scorecard.':html(when)+' · Log your score for a private debrief.'}</span>
    </div>`:''}
    ${action('warm','Practice · '+prep.drill.title)}
    ${prep.carry&&!prep.record?'':`<small>${html(prep.basis)}${prep.record?' · Based on the opponent name in your log.':''}</small>`}`
   bindMatchTools(area,prep.routine,visible)
   const scout=area.querySelector<HTMLButtonElement>('[data-profile-scout]')
   if(scout)scout.onclick=()=>{if(visible()&&scout.isConnected)actions.scout?.(format,prep.label,prep.routine)}
   area.querySelector<HTMLButtonElement>('[data-profile-warm]')!.onclick=()=>{if(visible()&&area.isConnected)actions.drill(prep.drill.id)}
   const keep=area.querySelector<HTMLButtonElement>('[data-keep-play]')
   if(keep)keep.onclick=()=>{
    if(!visible()||!keep.isConnected)return
    const status=area.querySelector<HTMLElement>('.pi-keep-play [role=status]')!
    if(today!==localCalendarDate()||!canSaveOpener(upcoming(),event,today)||readMatchFocus(owner,event.date,format)!==saved){
     status.textContent='Match or focus changed. Reopen match prep to refresh.'
     return
    }
    if(!saveMatchFocus(owner,event.date,format,saved?null:prep.focus.id)){
     status.textContent='Couldn’t save on this device. Try again.'
     return
    }
    draw(format)
    actions.focusChanged?.()
    competition.querySelector<HTMLButtonElement>('[data-keep-play]')?.focus({preventScroll:true})
   }
  }
  if(select)select.onchange=choose
  choose()
 }
 function draw(side:Format){
  if(!active())return
  if(format&&format!==side){hide();competition.replaceChildren()}
  format=side
  model=playerProfile(owner,cards,today,format,practices??[],survey?.focus.drill.id)
  stats.innerHTML=scores(model,rating,survey)
  path.innerHTML=profileCard(model,practices,actions)
  events()
  for(const b of host.querySelectorAll<HTMLButtonElement>('[data-profile-side]'))b.setAttribute('aria-pressed',String(b.dataset.profileSide===side))
 }
 function hide(){generation++;coach.open=false;panel.replaceChildren()}
 host.addEventListener('click',e=>{
  const el=e.target instanceof Element?e.target.closest('button'):null
  if(!el||!visible()||!el.isConnected)return
  const side=el.dataset.profileSide
  if(side==='singles'||side==='doubles')actions.select(side)
  if(el.hasAttribute('data-profile-plan')&&model.skill)actions.plan(format,model.skill.id)
  if(el.hasAttribute('data-profile-drill')&&model.skill)actions.drill(model.skill.drill.id)
  if(el.hasAttribute('data-practice-review')&&model.proof?.reviewCard)actions.review?.(model.proof.reviewCard,el,model.proof.practice.sessionId)
  if(el.hasAttribute('data-profile-review')&&model.next)actions.review?.(model.next,el)
  if(el.hasAttribute('data-profile-log'))actions.log?.()
  if(el.hasAttribute('data-profile-iq')){
   actions.iq(!!model.partners)
  }
 })
 function showPrep(){
  const detail=competition.querySelector('details')
  if(!detail)return
  detail.open=true
  detail.querySelector('summary')?.focus({preventScroll:true})
  requestAnimationFrame(()=>{if(visible()&&competition.querySelector('details')?.open)competition.scrollIntoView({block:'start'})})
 }
 return {open:draw,side:()=>format,hide,showPrep,update:()=>{if(format){hide();draw(format)}},
  training:(rows:CountedPractice[]|null)=>{practices=rows;if(format)draw(format)},
  rating:(result:Performance|null)=>{rating=result;if(format)stats.innerHTML=scores(model,rating,survey)}}
}
