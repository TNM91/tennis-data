import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {Format,FormatRating,Performance} from '../../lib/tiq-performance'
import {isValidCalendarDate,formatCalendarDay} from '../../lib/calendar-date'
import {tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import {html} from './match-details'
import {loadTrainingHistory} from './level-up-data'
import {scenarioOwner} from './captain-scenarios-data'
import {matchInsights,signalsHtml,type ReviewCard} from './tiq-match-review'
import {countedPractices,drillComparison,initialPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'
import {renderProgress} from './tiq-practice-view'
import {localCalendarDate} from './calendar-data'
import {developmentWeek,type DevelopmentWeek} from './tiq-development'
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
function chart(r:FormatRating){
 if(r.history.length<2)return ''
 const values=r.history.map(h=>h.after)
 const lo=Math.max(1,Math.min(...values)-.25),hi=Math.min(10,Math.max(...values)+.25)
 const span=Math.max(1,hi-lo)
 const floor=Math.min(10-span,Math.max(1,(hi+lo-span)/2))
 const points=values.reverse().map((after,i)=>({x:38+253*i/(r.history.length-1),y:10+(floor+span-after)*86/span}))
 const path=points.map(p=>p.x+','+p.y).join(' ')
 return `<svg class="tiq-trend" viewBox="0 0 300 106" aria-hidden="true">
  <defs><linearGradient id="tiq-light" x2="0" y2="1"><stop stop-color="#5fcaff" stop-opacity=".55"/><stop offset="1" stop-color="#327aff" stop-opacity="0"/></linearGradient></defs>
  <path d="M38 10H292M38 53H292M38 96H292" stroke="#4f6892" stroke-dasharray="4 5"/>
  <g fill="#bdd3ee" font-size="12"><text x="0" y="14">${(floor+span).toFixed(1)}</text><text x="0" y="100">${floor.toFixed(1)}</text></g>
  <polygon points="38,103 ${path} 291,103" fill="url(#tiq-light)"/>
  <polyline points="${path}" fill="none" stroke="#81dcff" stroke-linejoin="round" stroke-width="3"/>
  ${points.map(({x,y},i)=>`<circle cx="${x}" cy="${y}" r="${i===points.length-1?6:3}" fill="${i===points.length-1?'#bcf449':'#edfbff'}"/>`).join('')}</svg>
  <small>Last ${points.length} matches · Oldest to latest</small>`
}
const change=(v:number)=>(v>0?'+':'')+v.toFixed(2)
function breakdown(p:Performance,f:Format){
 const r=p[f],last=r.history[0]
 const coverage={Provisional:'Limited',Developing:'Developing',Established:'Established','High confidence':'Extensive'}[r.confidence]
 const next=!r.recent?'Play a recent match':r.opponents<2?'Face a different opponent':
  f==='doubles'&&r.partners<2?'Play with a second partner':'Play on different days against a mix of opponents'
 return `<div class="tiq-split">${(['singles','doubles'] as const).map(k=>`<button type="button" class="secondary" data-format-view="${k}" aria-pressed="${f===k}">
  ${k==='singles'?'Singles':'Doubles'}<strong>${p[k].value?.toFixed(2)??'—'}</strong></button>`).join('')}</div>
  <div aria-live="polite">${last?`<p><b>${coverage} match history</b><br>${r.count} ${r.count===1?'match':'matches'} · ${r.recent} in the last 90 days</p>
  ${chart(r)}
  <h3>${last.won?'Win':'Loss'} · ${change(last.change)}</h3>
  <p>${formatCalendarDay(last.day)} · Court ${last.court}. ${last.opposition==='similar'?'Both sides were rated similarly.':last.opposition==='stronger'?'You faced a higher-rated side.':'You faced a lower-rated side.'} ${last.close?'A tight game margin softened the change.':''} ${last.repeat?'Repeat opponents carry less weight.':''}</p>
  <details><summary>How your score moved</summary>
  ${r.history.map(h=>`<div class="tiq-line"><span>${formatCalendarDay(h.day)} · ${h.won?'Win':'Loss'}</span><b>${change(h.change)} → ${h.after.toFixed(2)}</b></div>`).join('')}</details>
  <p>${r.opponents} ${r.opponents===1?'opponent':'different opponents'}${f==='doubles'?' · '+r.partners+(r.partners===1?' partner':' partners'):''}. ${r.confidence!=='High confidence'&&!p.limited?next+' to broaden your match history.':''}</p>`:
  `<h3>No rated ${f} yet</h3><p>Your first eligible league score appears after coordinator approval. Your own match log stays private.</p>`}</div>`
}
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
 options?:{page:'dna'|'week'|'report';message?:(trigger:HTMLButtonElement,id:string,name:string,draft:string)=>void}){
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
  <div class="tiq-body"><section class="tiq-panel"><small>Match performance</small>
   <div data-report aria-busy="true"><p role="status">Checking approved results…</p></div>
   <details><summary>What counts?</summary><p>Completed singles and doubles in eligible public TenAceIQ leagues over the last year. Everyone on court must have an adult account. Team courts need linked players at approval. Walkovers, retirements and private logs stay out.</p>
   <p>Each format starts at 5.50. Opponent strength, games won, recency and repeat matchups affect each step. Doubles uses both partners’ ratings. Overall weights each format by matches played. Results can change as matches age or are corrected.</p>
   <p>Your history reflects how often, how recently and with whom you’ve played. Even an extensive history can’t predict your next match. This estimate is experimental and never sets official standings.</p></details></section>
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
 function refresh(){
  report.setAttribute('aria-busy','true')
  report.innerHTML='<p role="status">Checking approved results…</p>'
  load(client,owner,active).then(p=>{
   if(!active())return
   report.innerHTML=`<div class="tiq-total"><strong>${p.overall?.toFixed(2)??'—'}</strong> Overall / 10</div>
    ${p.limited?'<p>Partial match history · Provisional</p>':''}<div data-split></div>`
   const area=report.querySelector<HTMLElement>('[data-split]')!
   function format(f:Format,focus=false){
    area.innerHTML=breakdown(p,f)
    for(const btn of area.querySelectorAll<HTMLButtonElement>('[data-format-view]')){
     btn.onclick=()=>format(btn.dataset.formatView==='singles'?'singles':'doubles',true)
     if(focus&&btn.getAttribute('aria-pressed')==='true')btn.focus({preventScroll:true})
    }
   }
   format(p.singles.count>=p.doubles.count?'singles':'doubles')
  }).catch(()=>{
   if(!active())return
   report.innerHTML='<p role="status">Match estimate unavailable. Your assessment is unchanged.</p><button type="button" class="secondary">Try again</button>'
   report.querySelector('button')!.onclick=refresh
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
 const gamePlan=mountGamePlan(dialog.querySelector<HTMLElement>('.tiq-game')!,active,{focusChanged,openDrill:drillFromReport})
 let training:Promise<CountedPractice[]>|undefined
 let sessionIndex:number|undefined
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
 const visitReport=()=>{if(!requested){requested=true;refresh();insights()}}
 for(const button of pages)button.onclick=()=>{
  if(!active()||button.getAttribute('aria-pressed')==='true')return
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
 function insights(format?:Format){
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
   sessionIndex??=initialPractice(practices,matches)
   renderProgress(progress,owner,practices,matches,format??(!mixed?latest?.format:undefined),
    sessionIndex,i=>{sessionIndex=i},review?openReview:undefined)
  },()=>{if(active()&&area.isConnected){area.textContent='Practice history unavailable.';planLink([])}})
 }
 for(const tab of tabs)tab.onclick=()=>insights(tab.dataset.scope==='all'?undefined:tab.dataset.scope as Format)
 if(options&&options.page!=='report')dialog.querySelector<HTMLButtonElement>(`[data-page="${options.page}"]`)!.click()
 else visitReport()
}
