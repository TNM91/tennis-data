import type {SupabaseClient} from '@supabase/supabase-js'
import type {Format} from '../../lib/tiq-performance'
import {mountJourneyReview} from './tiq-journey-view'
import {tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import {html} from './match-details'
import {loadTrainingHistory} from './level-up-data'
import {matchInsights,signalsHtml,type ReviewCard} from './tiq-match-review'
import {countedPractices,drillComparison,fitsPractice,initialPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'
import {renderProgress} from './tiq-practice-view'
import {localCalendarDate} from './calendar-data'
import {developmentWeek,type DevelopmentWeek} from './tiq-development'
import {mountGamePlan} from './tiq-game-plan'
import {mountDna} from './tiq-dna-view'
import {mountWeekReport} from './tiq-week-view'
import {readTakeaway} from './daily-focus'
import type {starterResult} from './starter-tiq'

type Survey=ReturnType<typeof starterResult>
function practiceResult(practices:CountedPractice[],id:string){
 const {latest,prior}=drillComparison(practices,id)
 if(!latest)return ''
 return `<p>${html(latest.skill.drill.title)} · ${html(latest.result.label)}<br>${prior?'Previous '+prior.result.percent+'% → ':''}Latest ${latest.result.percent}% (${latest.result.clean}/${latest.result.attempts})</p>`
}
type OpenReview=(card:ReviewCard,trigger:HTMLButtonElement)=>boolean
export type WeeklyPlanAction={existing:()=>boolean;open:(trigger:HTMLElement,week?:DevelopmentWeek)=>void}
export function openPerformance(client:SupabaseClient,owner:string,current:()=>boolean,trigger:HTMLButtonElement,
 survey:Survey|null,cards:readonly ReviewCard[],openDrill:(id:string,trigger:HTMLButtonElement)=>void,review?:OpenReview,weekly?:WeeklyPlanAction,focusChanged?:()=>void,openLog?:()=>void,
 options?:{page:'dna'|'week'|'report';assignment?:(trigger:HTMLButtonElement,id:string)=>void;message?:(trigger:HTMLButtonElement,id:string,name:string,draft:string)=>void}){
 const dialog=document.createElement('dialog')
 dialog.className='tiq-report'
 dialog.setAttribute('aria-labelledby','tiq-heading')
 const active=()=>current()&&trigger.isConnected&&dialog.open
 const mixed=cards.some(c=>c.format==='singles')&&cards.some(c=>c.format==='doubles')
 dialog.innerHTML=`<header><div><small>TiQ 2.0 · Private preview</small><h2 id="tiq-heading">Your game</h2></div><button type="button" class="secondary" autofocus>Done</button></header>
  <div class="tiq-pages" role="group" aria-label="Your game views">
   <button type="button" class="secondary" data-page="report" aria-pressed="true">Performance</button>
   <button type="button" class="secondary" data-page="dna" aria-pressed="false">Tennis DNA</button>
   <button type="button" class="secondary" data-page="week" aria-pressed="false">Weekly</button>
  </div>
  <div class="tiq-body"><section class="tiq-panel journey-panel" aria-label="Your recent results"><small>Your recent results</small>
   <div data-report><div class="tiq-split" role="group" aria-label="Recent record"></div>
    <p data-record-scope></p><div data-journey-review></div></div>
  </section>
   <section class="tiq-panel tiq-insights" aria-label="Match insights">
    <small>Private match log</small><h3>Match insights</h3>
    ${mixed?`<div class="tiq-scope" role="group" aria-label="Scorecards to include">
     <button class="secondary" type="button" data-scope="all">All</button>
     <button class="secondary" type="button" data-scope="singles">Singles</button>
     <button class="secondary" type="button" data-scope="doubles">Doubles</button></div>`:''}
    <details class="tiq-match-day"><summary>Match Day game plan</summary><div class="tiq-game"></div></details>
    <div data-analysis aria-live="polite"></div>
   </section>
   <section class="tiq-panel tiq-progress" aria-label="Practice progress" hidden></section>
   <section class="tiq-panel"><small>Self-assessment</small>${survey?`<h3>${survey.score} / 10</h3>
    ${survey.skills.map(s=>`<div class="tiq-line"><strong>${s.skill}</strong>${tiqSkillLevels[s.value]}</div><progress max="3" value="${s.value}" aria-label="${s.skill}"></progress>`).join('')}`:
    '<p>Rate six skills in My Lab to see your starting point.</p>'}<p>Your self-ratings and recent practice guide your next drill.</p></section>
   <div class="tiq-dna" role="region" aria-label="Tennis DNA" hidden>
    <div class="dna-filter"><small>Last 90 days</small><span><select aria-label="Tennis DNA format" data-dna-format>
     <option value="singles">Singles</option><option value="doubles">Doubles</option></select></span></div>
    <div data-dna-content></div>
   </div>
   <div class="tiq-week" role="region" aria-label="Weekly report" hidden>
    <div class="dna-filter"><small>Last 7 days</small><span><select aria-label="Weekly report format" data-week-format>
     <option value="singles">Singles</option><option value="doubles">Doubles</option></select></span></div>
    <div data-week-content></div>
   </div></div>`
 ;(trigger.closest('.lab-starter-tiq')??trigger.parentElement!).append(dialog)
 dialog.onclose=()=>{dialog.remove();if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})}
 dialog.querySelector('button')!.onclick=()=>dialog.close()
 dialog.showModal()
 const report=dialog.querySelector<HTMLElement>('[data-report]')!
 function linkReviews(f:Format){
  const panel=report.querySelector<HTMLElement>('[data-journey-review]')!
  mountJourneyReview(panel,owner,cards,localCalendarDate(now),f,()=>{
   if(!active()||!panel.isConnected)return
   const button=dialog.querySelector<HTMLButtonElement>('[data-page=dna]')!
   button.click()
   dna.open(f,true)
   button.focus({preventScroll:true})
  })
 }
 function showRecord(format:Format){
  const split=report.querySelector<HTMLElement>('.tiq-split')!
  if(!split.childElementCount){
   for(const f of ['singles','doubles'] as const){
    const rows=matches.filter(row=>row.format===f).slice(0,10)
    const wins=rows.filter(row=>row.outcome==='Won').length
    const button=document.createElement('button')
    button.type='button';button.className='secondary';button.dataset.formatView=f
    button.innerHTML=`${f==='singles'?'Singles':'Doubles'}<strong>${rows.length?`${wins}W · ${rows.length-wins}L`:'—'}</strong>`
    button.onclick=()=>showRecord(f)
    split.append(button)
   }
  }
  for(const button of split.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.formatView===format))
  const total=matches.filter(row=>row.format===format).slice(0,10).length
  report.querySelector('[data-record-scope]')!.textContent=total?
   `Last ${total} ${format} ${total===1?'match':'matches'} in your private log.`:`Log a completed ${format} match to see your record.`
  report.querySelector('[data-journey-review]')!.replaceChildren()
  linkReviews(format)
 }
 let requested=false
 const analysis=dialog.querySelector<HTMLElement>('[data-analysis]')!
 const progress=dialog.querySelector<HTMLElement>('.tiq-progress')!
 const tabs=dialog.querySelectorAll<HTMLButtonElement>('[data-scope]')
 const now=new Date(),matches=progressMatches(cards,localCalendarDate(now))
 function leave(action:()=>void){
  if(!active())return
  dialog.onclose=null;dialog.close();dialog.remove();action()
 }
 const drillFromReport=(id:string)=>leave(()=>openDrill(id,trigger))
 const gamePlan=mountGamePlan(dialog.querySelector<HTMLElement>('.tiq-game')!,active,{focusChanged,openDrill:drillFromReport,
  coach:{client,assignment:options?.assignment?(_,id)=>leave(()=>options.assignment?.(trigger,id)):undefined,
   compose:options?.message?(_,id,name,draft)=>leave(()=>options.message?.(trigger,id,name,draft)):undefined}})
 let training:Promise<CountedPractice[]>|undefined
 let session:CountedPractice|undefined
 function openReview(card:ReviewCard,button:HTMLButtonElement){
  if(!active()||!button.isConnected||!review)return
  if(review(card,trigger)){
   dialog.onclose=null;dialog.close();dialog.remove()
  }else{
   button.disabled=true
   button.insertAdjacentHTML('afterend','<p>Finish any open scorecard edits and reopen Match performance to refresh.</p>')
  }
 }
 const body=dialog.querySelector<HTMLElement>('.tiq-body')!
 const profile=body.querySelector<HTMLElement>('.tiq-dna')!
 const actions={
  review:review?openReview:undefined,drill:drillFromReport,log:openLog?()=>leave(openLog):undefined
 }
 const dna=mountDna(profile,owner,cards,localCalendarDate(now),active,actions)
 const weekHost=body.querySelector<HTMLElement>('.tiq-week')!
 const summary=mountWeekReport(weekHost,client,owner,cards,localCalendarDate(now),active,{
  ...actions,existing:weekly?.existing,plan:weekly?proposal=>leave(()=>weekly.open(trigger,proposal)):undefined,
  compose:options?.message?(id,name,draft)=>leave(()=>options.message?.(trigger,id,name,draft)):undefined
 })
 function ensureTraining(){
  return training??=loadTrainingHistory(client,owner,active).then(rows=>{
   const practices=countedPractices(owner,rows,now)
   if(active()){dna.training(practices);summary.training(practices)}
   return practices
  },error=>{if(active())summary.training(null);throw error})
 }
 const pages=dialog.querySelectorAll<HTMLButtonElement>('.tiq-pages button')
 let reportScroll=0,scope:Format|undefined,scopeChanged=false
 const visitReport=()=>{if(!requested){requested=true;showRecord(matches[0]?.format??'singles');insights()}}
 for(const button of pages)button.onclick=()=>{
  if(!active()||button.getAttribute('aria-pressed')==='true')return
  body.querySelector<HTMLDetailsElement>('.tiq-match-day')!.open=false
  const show=button.dataset.page==='dna',showWeek=button.dataset.page==='week'
  if(profile.hidden&&weekHost.hidden)reportScroll=body.scrollTop
  const source=profile.hidden?weekHost:profile
  const previous=source.hidden?undefined:source.querySelector('select')!.value
  const format=previous==='singles'||previous==='doubles'?previous:scope??matches[0]?.format??'singles'
  for(const page of pages)page.setAttribute('aria-pressed',String(page===button))
  profile.hidden=!show
  weekHost.hidden=!showWeek
  body.classList.toggle('show-dna',show||showWeek)
  if(!showWeek)summary.hide()
  if(show){
   dna.open(format,scopeChanged||!!previous)
   scopeChanged=false
  }else if(showWeek)summary.open(format)
  else visitReport()
  if(show||showWeek)void ensureTraining().catch(()=>{})
  body.scrollTop=show||showWeek?0:reportScroll
 }
 function insights(format?:Format,focusImpact=false){
  if(!active())return
  if(scope!==format)scopeChanged=true
  scope=format
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.scope===(format??'all')))
  const data=matchInsights(owner,cards,format)
  const updatePlan=(practices:CountedPractice[])=>gamePlan({owner,cards,today:localCalendarDate(now),practices,
   takeaway:key=>readTakeaway(owner,key)},'report',format)
  updatePlan([])
  const {form,pick,latest}=data
  const focus=pick?.skill??survey?.focus
  const formats=(!mixed&&latest?latest.format:format)??''
  const sample=form.scored?`<div class="tiq-set-record">
   <div><b>${form.starts} / ${form.scored}</b><span>First sets won</span></div>
   <div><b>${form.deciders?form.closed+' / '+form.deciders:'—'}</b><span>${form.deciders?'Deciders won':'No deciders'}</span></div>
  </div>`:''
  const title=pick?.title??'From your self-assessment'
  analysis.innerHTML=`${latest?`<p>Last ${data.count} ${formats?formats+' ':''}${data.count===1?'match':'matches'} · ${data.reviewed} reviewed</p>
   ${sample}
   ${data.reviewed?signalsHtml(data):'<p>Review a match to track strengths, practice needs and big points.</p>'}
   ${review?`<button type="button" class="secondary" data-review-latest>Review latest ${latest.format} match</button>`:''}`:
   '<p>Save a scorecard in your match log to start tracking your game.</p>'}
   ${focus?`<div class="tiq-next"><small>Next practice</small>
    ${data.repeated?`<h3>${html(title)}</h3>`:`<h3>${html(focus.skill)}</h3><p>${html(title)}</p>`}
    <p>${html('target' in focus?focus.target:focus.prompt)}</p><div data-practice></div>
    <button type="button" data-next-drill>Open ${html(focus.drill.title)}</button></div>`:'<div data-practice></div>'}`
  const latestButton=analysis.querySelector<HTMLButtonElement>('[data-review-latest]')
  if(latestButton&&review)latestButton.onclick=()=>openReview(latest,latestButton)
  function planLink(practices:CountedPractice[]){
   if(!weekly||!area.isConnected||!active())return
   const week=focus&&!weekly.existing()?developmentWeek(focus.drill.id,title,practices,localCalendarDate(now)):undefined
   if(!week&&!weekly.existing())return
   const plan=document.createElement('button')
   plan.type='button';plan.className='secondary';plan.dataset.tiqWeek=''
   plan.textContent=week?'Plan my week':'Open my practice plan'
   plan.onclick=()=>{
    if(!active()||!plan.isConnected)return
    dialog.onclose=null;dialog.close();dialog.remove()
    weekly.open(trigger,week)
   }
   ;(drill??area).after(plan)
  }
  const drill=analysis.querySelector<HTMLButtonElement>('[data-next-drill]')
  if(drill&&focus)drill.onclick=()=>{
   if(!active()||!drill.isConnected)return
   dialog.onclose=null;dialog.close();dialog.remove();openDrill(focus.drill.id,trigger)
  }
  const area=analysis.querySelector<HTMLElement>('[data-practice]')!
  if(!focus&&!latest){planLink([]);return}
  ensureTraining().then(practices=>{
   if(!active()||!area.isConnected)return
   updatePlan(practices)
   planLink(practices)
   if(focus)area.innerHTML=practiceResult(practices,focus.drill.id)
   if(!practices.length){
    if(focus&&latest)area.innerHTML='<p>Save all rounds of this drill to compare matches before and after practice.</p>'
    return
   }
   const filter=format??(!mixed?latest?.format:undefined)
   const eligible=filter?practices.filter(p=>fitsPractice(p,filter)):practices
   const retained=session?eligible.indexOf(session):-1
   const initial=retained<0?initialPractice(eligible,filter?matches.filter(m=>m.format===filter):matches):retained
   if(eligible.length)session=eligible[initial]
   renderProgress(progress,owner,eligible,matches,filter,initial,i=>{session=eligible[i]},localCalendarDate(now),actions,f=>insights(f,true))
   if(focusImpact){
    const title=progress.querySelector('h3')
    if(title){
     title.tabIndex=-1
     title.focus({preventScroll:true})
     progress.scrollIntoView({block:'start'})
    }
   }
  },()=>{if(active()&&area.isConnected){area.textContent='Practice history unavailable.';planLink([])}})
 }
 for(const tab of tabs)tab.onclick=()=>insights(tab.dataset.scope==='all'?undefined:tab.dataset.scope as Format)
 if(options&&options.page!=='report')dialog.querySelector<HTMLButtonElement>(`[data-page="${options.page}"]`)!.click()
 else visitReport()
}
