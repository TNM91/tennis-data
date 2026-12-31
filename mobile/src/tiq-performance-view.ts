import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {Format,FormatRating,Performance} from '../../lib/tiq-performance'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {consistentJourney} from './tiq-journey'
import {mountJourney,mountJourneyReview} from './tiq-journey-view'
import {mountProgressSync} from './tiq-private-sync-view'
import {tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import {html} from './match-details'
import {loadTrainingHistory} from './level-up-data'
import {scenarioOwner} from './captain-scenarios-data'
import {matchInsights,signalsHtml,type ReviewCard} from './tiq-match-review'
import {countedPractices,drillComparison,fitsPractice,initialPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'
import {renderProgress} from './tiq-practice-view'
import {localCalendarDate} from './calendar-data'
import {developmentWeek,type DevelopmentWeek} from './tiq-development'
import {mountPlayerProfile} from './player-intelligence-view'
import {competitionWindow} from './player-intelligence'
import type {CalendarOccurrence} from './calendar-data'
import type {MatchWarmup} from './match-warmup'
import {mountMatchIQ} from './match-iq-view'
import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {mountGamePlan} from './tiq-game-plan'
import {mountDna} from './tiq-dna-view'
import {mountWeekReport} from './tiq-week-view'
import {readTakeaway} from './daily-focus'
import type {starterResult} from './starter-tiq'

const score=(n:number)=>Number.isFinite(n)&&n>=1&&n<=10
const count=(n:number)=>Number.isInteger(n)&&n>=0&&n<=1001
function valid(r:FormatRating){
 return !!r&&[r.count,r.recent,r.opponents,r.partners].every(count)&&r.recent<=r.count&&
  (r.count?score(r.value!):r.value===null)&&['Provisional','Developing','Established','High confidence'].includes(r.confidence)&&
  Array.isArray(r.history)&&r.history.length===Math.min(12,r.count)&&r.history.every(h=>h&&typeof h.day==='string'&&
   isValidCalendarDate(h.day)&&score(h.after)&&Number.isFinite(h.change)&&Math.abs(h.change)<=1&&count(h.court)&&
   ['stronger','similar','lower'].includes(h.opposition)&&[h.repeat,h.close,h.won].every(b=>typeof b==='boolean'))
}
export function checkedReport(data:{ok:boolean;owner:string;report:Performance},owner:string){
 const p=data?.report
 if(data?.ok!==true||data.owner!==owner||p?.version!==2||typeof p.asOf!=='string'||!isValidCalendarDate(p.asOf)||
   typeof p.limited!=='boolean'||!valid(p.singles)||!valid(p.doubles)||
   !consistentJourney(p.singles,p.asOf)||!consistentJourney(p.doubles,p.asOf)||
   (p.singles.count+p.doubles.count?!score(p.overall!):p.overall!==null))throw Error('Invalid performance report')
 return p
}
async function load(client:SupabaseClient,owner:string,active:()=>boolean){
 const session=await scenarioOwner(client,owner,active)
 const response=await CapacitorHttp.get({url:'https://www.tenaceiq.com/api/mobile/first-party/tiq-performance',
  headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store'},webFetchExtra:{cache:'no-store'},
  disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:20000})
 await scenarioOwner(client,owner,active)
 if(response.status!==200)throw Error('Unavailable')
 return checkedReport(response.data,owner)
}
function breakdown(p:Performance,f:Format){
 const r=p[f],last=r.history[0]
 const coverage={Provisional:'Limited',Developing:'Developing',Established:'Established','High confidence':'Extensive'}[r.confidence]
 const next=!r.recent?'Play a recent match':r.opponents<2?'Face a different opponent':
  f==='doubles'&&r.partners<2?'Play with a second partner':'Play on different days against a mix of opponents'
 return `<div class="tiq-split">${(['singles','doubles'] as const).map(k=>`<button type="button" class="secondary" data-format-view="${k}" aria-pressed="${f===k}">
  ${k==='singles'?'Singles':'Doubles'}<strong>${p[k].value?.toFixed(2)??'—'}</strong></button>`).join('')}</div>
  <div>${last?`<div class="tiq-journey" data-journey></div>
   <details class="journey-evidence"><summary>${coverage} match history</summary>
   <p>${r.count} ${r.count===1?'match':'matches'} · ${r.recent} in the last 90 days</p>
   <p>${r.opponents} ${r.opponents===1?'opponent':'different opponents'}${f==='doubles'?' · '+r.partners+(r.partners===1?' partner':' partners'):''}. ${r.confidence!=='High confidence'&&!p.limited?next+' to broaden your match history.':''}</p></details>`:
  `<h3>No rated ${f} yet</h3><p>Your first eligible league score appears after coordinator approval. Your own match log stays private.</p>`}</div>
  <div data-journey-review></div>`
}
type Survey=ReturnType<typeof starterResult>
function practiceResult(practices:CountedPractice[],id:string){
 const {latest,prior}=drillComparison(practices,id)
 if(!latest)return ''
 return `<p>${html(latest.skill.drill.title)} · ${html(latest.result.label)}<br>${prior?'Previous '+prior.result.percent+'% → ':''}Latest ${latest.result.percent}% (${latest.result.clean}/${latest.result.attempts})</p>`
}
type OpenReview=(card:ReviewCard,trigger:HTMLButtonElement,sessionId?:string)=>boolean
export type WeeklyPlanAction={
 existing:()=>boolean
 open:(trigger:HTMLElement,week?:DevelopmentWeek)=>void
 schedule:(panel:HTMLElement,week:DevelopmentWeek)=>void
}
export function openPerformance(client:SupabaseClient,owner:string,current:()=>boolean,trigger:HTMLButtonElement,
 survey:Survey|null,cards:readonly ReviewCard[],openDrill:(id:string,trigger:HTMLButtonElement,pressure?:boolean,practiceCue?:string)=>void,review?:OpenReview,weekly?:WeeklyPlanAction,focusChanged?:()=>void,openLog?:()=>void,
 options?:{prep?:boolean;practiceForMatch?:import('./tiq-coach-loop').PracticeForMatch;upcoming?:()=>CalendarOccurrence[];page:'dna'|'week'|'report'|'iq';assignment?:(trigger:HTMLButtonElement,id:string)=>void;message?:(trigger:HTMLButtonElement,id:string,name:string,draft:string)=>void}){
 const dialog=document.createElement('dialog')
 dialog.className='tiq-report'
 dialog.setAttribute('aria-labelledby','tiq-heading')
 const active=()=>current()&&trigger.isConnected&&dialog.open
 const mixed=cards.some(c=>c.format==='singles')&&cards.some(c=>c.format==='doubles')
 dialog.innerHTML=`<header><div><small>TiQ 2.0 · Private preview</small><h2 id="tiq-heading">Your game</h2></div><button type="button" class="secondary" autofocus>Done</button></header>
  <div class="tiq-pages" role="group" aria-label="Your game views">
   <button type="button" class="secondary" data-page="report" aria-pressed="true">Performance</button>
   <button type="button" class="secondary" data-page="iq" aria-pressed="false">Match IQ</button>
   <button type="button" class="secondary" data-page="dna" aria-pressed="false">Tennis DNA</button>
   <button type="button" class="secondary" data-page="week" aria-pressed="false">Weekly</button>
  </div>
  <div class="tiq-body"><section class="tiq-panel pi-profile" aria-label="Player profile"></section>
   <section class="tiq-panel journey-panel" aria-label="TiQ Progress Journey"><small>TiQ Progress Journey</small>
   <div data-report aria-busy="true"><p role="status">Checking approved results…</p></div>
   <details><summary>What counts?</summary><p>Completed singles and doubles in eligible public TenAceIQ leagues over the last year. Everyone on court must have an adult account. Team courts need linked players at approval. Walkovers, retirements and private logs stay out.</p>
   <p>Each format starts at 5.50. Opponent strength, games won, recency and repeat matchups affect each step. Doubles uses both partners’ ratings. Overall weights each format by matches played. Results can change as matches age or are corrected.</p>
   <p>The line shows your score after each of your latest 12 rated matches in the chosen format. Change starts just before the first match shown. The next mark is the next half point on the scale.</p>
   <p>Your history reflects how often, how recently and with whom you’ve played. Even an extensive history can’t predict your next match. This estimate is experimental and never sets official standings.</p></details></section>
   <details class="tiq-panel tiq-sync" data-private-sync></details>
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
    '<p>Rate six skills in My Lab to see your starting point.</p>'}<p>Practice and self-ratings guide your next drill. They never change your match estimate.</p></section>
   <div class="match-iq" role="region" aria-label="Match IQ" hidden></div>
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
 // Carry an explicit choice across screens. "All" still applies only to
 // the private log, where combining formats is meaningful.
 let selectedSide:Format|undefined
 let setJourney:((next:Format,focus?:boolean)=>void)|undefined
 function setSide(side:Format,from:'profile'|'journey'|'log'|'tab'){
  if(!active())return
  selectedSide=side
  if(intelligence.side()!==side)intelligence.open(side)
  if(from==='journey'||report.querySelector('[data-format-view][aria-pressed=true]')?.getAttribute('data-format-view')!==side)setJourney?.(side,from==='journey')
  if(from!=='log'&&mixed&&scope!==side)insights(side)
 }
 function refresh(){
  setJourney=undefined
  report.setAttribute('aria-busy','true')
  report.innerHTML='<p role="status">Checking approved results…</p>'
  load(client,owner,active).then(p=>{
   if(!active())return
   intelligence.rating(p)
   report.innerHTML=`${p.overall===null?'':`<div class="tiq-total"><strong>${p.overall.toFixed(2)}</strong> Overall / 10</div>`}
    ${p.limited?'<p>Partial match history · Provisional</p>':''}<div data-split></div>`
   const area=report.querySelector<HTMLElement>('[data-split]')!
   function format(f:Format,focus=false){
    area.innerHTML=breakdown(p,f)
    const journey=area.querySelector<HTMLElement>('[data-journey]')
    if(journey)mountJourney(journey,p[f],f)
    linkReviews(f)
    for(const btn of area.querySelectorAll<HTMLButtonElement>('[data-format-view]')){
     btn.onclick=()=>setSide(btn.dataset.formatView==='singles'?'singles':'doubles','journey')
     if(focus&&btn.getAttribute('aria-pressed')==='true')btn.focus({preventScroll:true})
    }
   }
   setJourney=format
   const mostPlayed=p.singles.count===p.doubles.count?matches[0]?.format??'singles':p.singles.count>p.doubles.count?'singles':'doubles'
   format(selectedSide??mostPlayed)
  }).catch(()=>{
   if(!active())return
   intelligence.rating(null)
   report.innerHTML='<div data-journey-review></div><p role="status">Match estimate unavailable. Your assessment is unchanged.</p><button type="button" class="secondary">Try again</button>'
   report.querySelector('button')!.onclick=refresh
   if(matches[0])linkReviews(matches[0].format)
  }).finally(()=>report.setAttribute('aria-busy','false'))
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
 const gamePlan=mountGamePlan(dialog.querySelector<HTMLElement>('.tiq-game')!,active,{review:review?openReview:undefined,focusChanged:()=>{intelligence.update();focusChanged?.()},openDrill:drillFromReport,
  coach:{client,assignment:options?.assignment?(_,id)=>leave(()=>options.assignment?.(trigger,id)):undefined,
   compose:options?.message?(_,id,name,draft)=>leave(()=>options.message?.(trigger,id,name,draft)):undefined}})
 let training:Promise<CountedPractice[]>|undefined
 let session:CountedPractice|undefined
 function openReview(card:ReviewCard,button:HTMLButtonElement,sessionId?:string){
  if(!active()||!button.isConnected||!review)return
  if(review(card,trigger,sessionId)){
   dialog.onclose=null;dialog.close();dialog.remove()
  }else{
   button.disabled=true
   button.insertAdjacentHTML('afterend',sessionId?'<p role="status">Reopen Match performance to check the latest match and drill.</p>':
    '<p>Finish any open scorecard edits and reopen Match performance to refresh.</p>')
  }
 }
 const body=dialog.querySelector<HTMLElement>('.tiq-body')!
 const profile=body.querySelector<HTMLElement>('.tiq-dna')!
 const actions={
  review:review?openReview:undefined,drill:drillFromReport,scout:openScout,log:openLog?()=>leave(openLog):undefined
 }
 const dna=mountDna(profile,owner,cards,localCalendarDate(now),active,actions)
 const weekHost=body.querySelector<HTMLElement>('.tiq-week')!
 const summary=mountWeekReport(weekHost,client,owner,cards,localCalendarDate(now),active,{
  ...actions,drill:(id,pressure,cue)=>leave(()=>openDrill(id,trigger,pressure,cue)),
  upcoming:options?.upcoming,practiceForMatch:options?.practiceForMatch,
  focusChanged:()=>{intelligence.update();if(requested)insights(scope);focusChanged?.()},
  existing:weekly?.existing,schedule:weekly?.schedule,plan:weekly?proposal=>leave(()=>weekly.open(trigger,proposal)):undefined,
  compose:options?.message?(id,name,draft)=>leave(()=>options.message?.(trigger,id,name,draft)):undefined
 })
 const iqHost=body.querySelector<HTMLElement>('.match-iq')!
 function preview(format:Format,skill:TiqSkillId){
   dialog.querySelector<HTMLButtonElement>('[data-page="report"]')!.click()
   insights(format,false,skill)
   const plan=body.querySelector<HTMLDetailsElement>('.tiq-match-day')!
   plan.open=true
   plan.querySelector('summary')!.focus({preventScroll:true})
   plan.scrollIntoView({block:'start'})
 }
 function openScout(format:Format,label:string,routine:MatchWarmup){
  if(!active())return
  const weekly=!weekHost.hidden
  dialog.querySelector<HTMLButtonElement>('[data-page=iq]')!.click()
  iq.scout(format,label,routine,()=>{
   dialog.querySelector<HTMLButtonElement>(weekly?'[data-page=week]':'[data-page=report]')!.click()
   const detail=body.querySelector<HTMLDetailsElement>(weekly?'.week-court':'.pi-brief')
   if(!detail)return
   detail.open=true
   detail.querySelector('summary')!.focus({preventScroll:true})
   detail.scrollIntoView({block:'start'})
  })
 }
 const iq=mountMatchIQ(iqHost,owner,cards,localCalendarDate(now),active,{...actions,plan:preview,
  drill:(id,cue,pressure=false)=>leave(()=>openDrill(id,trigger,pressure,cue))})
 const intelligence=mountPlayerProfile(body.querySelector<HTMLElement>('.pi-profile')!,client,owner,localCalendarDate(now),cards,
  survey,options?.upcoming??(()=>[]),active,{
   ...actions,focusChanged:()=>{focusChanged?.();insights(scope)},practiceForMatch:options?.practiceForMatch,plan:preview,select:side=>setSide(side,'profile'),iq:partners=>{
    dialog.querySelector<HTMLButtonElement>('[data-page=iq]')!.click()
    const pair=partners?iqHost.querySelector<HTMLDetailsElement>('[data-iq-panel=pair]'):null
    if(pair)pair.open=true
    const control=pair?.querySelector('summary')??iqHost.querySelector('select')
    control?.focus({preventScroll:true})
   },
   assignment:options?.assignment?id=>leave(()=>options.assignment?.(trigger,id)):undefined,
   compose:options?.message?(id,name,draft)=>leave(()=>options.message?.(trigger,id,name,draft)):undefined
  })
 function ensureTraining(){
  return training??=loadTrainingHistory(client,owner,active).then(rows=>{
   const practices=countedPractices(owner,rows,now)
   if(active()){dna.training(practices);summary.training(practices);iq.training(practices);intelligence.training(practices)}
   return practices
  },error=>{if(active()){summary.training(null);iq.training(null);intelligence.training(null)}throw error})
 }
 const pages=dialog.querySelectorAll<HTMLButtonElement>('.tiq-pages button')
 let reportScroll=0,scope:Format|undefined,scopeChanged=false
 const visitReport=(side?:Format)=>{
  const next=side??selectedSide??competitionWindow(options?.upcoming?.()??[],localCalendarDate(now))[0]?.scorecardFormat??matches[0]?.format??'singles'
  if(!requested){
   requested=true
   if(side||options?.prep)selectedSide=next
   intelligence.open(next)
   refresh();insights(mixed?selectedSide:undefined);void ensureTraining().catch(()=>{})
  }else setSide(next,'tab')
 }
 for(const button of pages)button.onclick=()=>{
  if(!active()||button.getAttribute('aria-pressed')==='true')return
  body.querySelector<HTMLDetailsElement>('.tiq-match-day')!.open=false
  const show=button.dataset.page==='dna',showWeek=button.dataset.page==='week'
  const showIQ=button.dataset.page==='iq'
  const source=[profile,weekHost,iqHost].find(el=>!el.hidden)
  if(!source)reportScroll=body.scrollTop
  const previous=source?.querySelector<HTMLSelectElement>('[data-dna-format],[data-week-format],[data-iq-format]')?.value
  const format=previous==='singles'||previous==='doubles'?previous:scope??intelligence.side()??matches[0]?.format??'singles'
  for(const page of pages)page.setAttribute('aria-pressed',String(page===button))
  profile.hidden=!show
  weekHost.hidden=!showWeek
  iqHost.hidden=!showIQ
  body.classList.toggle('show-dna',show||showWeek||showIQ)
  if(!showWeek)summary.hide()
  if(show){
   dna.open(format,scopeChanged||!!previous||profile.querySelector<HTMLSelectElement>('[data-dna-format]')?.value!==format)
   scopeChanged=false
  }else if(showWeek)summary.open(format)
  else if(showIQ)iq.open(format)
  else visitReport(format)
  if(show||showWeek||showIQ){intelligence.hide();void ensureTraining().catch(()=>{})}
  body.scrollTop=show||showWeek||showIQ?0:reportScroll
 }
 function insights(format?:Format,focusImpact=false,previewSkill?:TiqSkillId){
  if(!active())return
  if(format&&format!==selectedSide)setSide(format,'log')
  if(scope!==format)scopeChanged=true
  scope=format
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.scope===(format??'all')))
  const data=matchInsights(owner,cards,format)
  const updatePlan=(practices:CountedPractice[],preview?:TiqSkillId)=>gamePlan({owner,cards,today:localCalendarDate(now),practices,
   takeaway:key=>readTakeaway(owner,key)},'report',format,preview)
  updatePlan([],previewSkill)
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
 mountProgressSync(body.querySelector<HTMLElement>('[data-private-sync]')!,client,owner,cards,active,()=>{
  scopeChanged=true
  summary.invalidate()
  intelligence.update()
  insights(scope)
  const format=report.querySelector<HTMLElement>('[data-format-view][aria-pressed=true]')?.dataset.formatView??matches[0]?.format
  if((format==='singles'||format==='doubles')&&report.querySelector('[data-journey-review]'))linkReviews(format)
  focusChanged?.()
 })
 if(options&&options.page!=='report')dialog.querySelector<HTMLButtonElement>(`[data-page="${options.page}"]`)!.click()
 else {
  visitReport()
  if(options?.prep)intelligence.showPrep()
 }
}
