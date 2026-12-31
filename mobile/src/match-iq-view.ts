import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {html} from './html'
import {plays,practiceTarget} from './match-tactics'
import './opponent-report.css'
import {mountTimeline} from './match-timeline-view'
import {matchWarmup,type MatchWarmup} from './match-warmup'
import {openMatchTool,matchToolsHtml} from './match-warmup-view'
import {chemistry,matchIQ,recordFor,opponentReport,savePartner,type IqEntry,type MatchIQ} from './match-iq'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'

type Format=ReviewCard['format']
type Actions={
 review?:(card:ReviewCard,button:HTMLButtonElement,sessionId?:string)=>void
 drill:(id:string,practiceCue?:string,pressure?:boolean)=>void
 log?:()=>void
 plan:(format:Format,skill:TiqSkillId)=>void
}
const when=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
function record(rows:IqEntry[]){
 const {wins,losses}=recordFor(rows)
 return `${wins}W · ${losses}L`
}
const names=(n:number,label:string)=>n+' '+label+(n===1?'':label.endsWith('match')?'es':'s')
const cue=(id:TiqSkillId,label='Preview game plan')=>`<button type="button" class="secondary" data-iq-plan="${id}">${label}<span aria-hidden="true"> →</span></button>`
const drill=(id:string,title:string)=>`<button type="button" data-iq-drill="${id}">Open ${html(title)}</button>`
const icons={
 coach:'M4 17l5-5 4 3 7-9m-6 0h6v6M4 21h16',
 pair:'M13 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M3 20a7 6 0 0 1 14 0m-1-15a3 3 0 0 1 0 6m2 3q4 1 4 6',
 scout:'M2 6h20v12H2zM2 8h20M2 16h20M12 6v12M6 8v8m12-8v8M6 12h12',
 track:'M6 8v8M9 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M13 5h8m-8 5h5m-5 9h8'
}
function panel(key:keyof typeof icons,title:string,caption:string,inside:string){
 return `<details data-iq-panel="${key}"><summary><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>
  <span>${title}<small>${html(caption)}</small></span></summary><div class="iq-detail">${inside}</div></details>`
}
function findings(s:MatchIQ['best'],label:string){
 const first=s.tally.filter(v=>v.hits===s.tally[0]?.hits)
 return `<div class="iq-finding"><small>${label}</small><strong>${first.length?first.map(v=>html(v.value.skill)).join(' · '):'No picks yet'}</strong>
 ${s.total?`<div class="iq-meter"><progress max="${s.total}" value="${first[0].hits}" aria-label="${label}"></progress><span>${first[0].hits} of ${s.total}${first.length>1?' each':''}</span></div>`:''}</div>`
}
function overview(model:MatchIQ,actions:Actions){
 const {recent,format,best,work}=model
 const rate=recent.length?Math.round(recordFor(recent).wins/recent.length*100):0
 const latest=recent.find(r=>!r.work&&!r.best)
 const strength=best.pattern
 const next=work.pattern
 const suggestion=strength&&next&&strength===next?'You picked the same skill both ways. Check when it holds up.':
  strength?plays[strength.id][format]:next?plays[next.id].reset:
  best.total||work.total?'Early reads. Review matches on different days to spot a pattern.':
  'Pick a strength and a skill to work on after each match.'
 return `<section class="iq-hero" aria-label="Match IQ report">
 <div class="iq-score"><div><small>${recent.length?'Last '+names(recent.length,format+' match'):'Your '+format+' record'}</small>
 ${recent.length?`<h3>${record(recent)}</h3></div>
  <div class="iq-ring"><svg aria-hidden="true" viewBox="0 0 80 80" fill="none" stroke-width="6"><circle cx="40" cy="40" r="35" stroke="#4273aa"/>
  <circle cx="40" cy="40" r="35" stroke="#bcfa57" transform="rotate(-90 40 40)" pathLength="100" stroke-dasharray="${rate} 100"/></svg>
  <span>${rate}%<small>Wins</small></span></div></div>
  <div class="iq-form" role="list" aria-label="Results from oldest to newest">${[...recent].reverse().map(r=>`<span role="listitem" class="${r.card.outcome}" aria-label="${r.card.outcome} on ${when(r.card.match_date)}">${r.card.outcome[0]}</span>`).join('')}</div>
  <div class="iq-stats">${findings(best,'Held up')}${findings(work,'Needs work')}</div>
  <p>${suggestion}</p>
  ${strength?cue(strength.id,'Play to this strength'):''}
  ${latest&&actions.review?`<button type="button" data-iq-review="${model.history.indexOf(latest)}" class="secondary">Review ${when(latest.card.match_date)} match</button>`:''}
  <small class="iq-source">Results run oldest to newest. Skill counts use your review picks.</small>`:
  `</div></div><h3>Start with a score</h3><p>Log a completed ${format} match and review what worked. Your first result starts your record here.</p>
   ${actions.log?'<button type="button" data-iq-log>Log a match</button>':''}`}</section>`
}
function coaching(model:MatchIQ,loading:boolean,failed:boolean){
 const {week,practice,focus,basis,last,later,votes}=model.coaching
 const tally=names(week.length,'match')
 const note=loading?'Checking drills…':failed?'Drills unavailable':names(practice.length,'drill')
 const count=names(votes,'match')
 const reason=basis==='work'?`You flagged this after ${count} this week.`:basis==='best'?`You marked this as a strength after ${count} this week.`:
  basis==='practice'?'From your latest drill this week.':'From your earlier match reviews.'
 const advice=focus?`<h4>${later?'Test it in a match':'This week’s focus'} · ${focus.skill}</h4><p>${reason}</p>
  ${last?`<strong class="iq-mark">${last.result.clean}/${last.result.attempts} · ${html(last.skill.drill.title)}</strong>`:''}
  <p>${later?plays[focus.id][model.format]:practiceTarget(focus.id,model.format,basis==='best'?'best':'work')}</p>
  ${later?cue(focus.id):''}${drill(focus.drill.id,focus.drill.title)}${later?'':cue(focus.id)}`:
  '<p>Review a match or finish all rounds of a drill to get a practice idea here.</p>'
 return `<small>Last 7 days · ${tally} · ${note}</small>${advice}`
}
type Scout=NonNullable<ReturnType<typeof opponentReport>>
function opponents(model:MatchIQ,scout:Scout|undefined,index:number,canReview:boolean){
 if(!scout)return '<p>Log the other side’s name to prepare for your next meeting.</p>'
 const {label,count,openerWins,deciders,deciderWins,tight,keep,adjust,focus,meetings,change,drill:rep}=scout
 const evidence=(pick:NonNullable<Scout['keep']>)=>pick.days>1?pick.days+' match days':when(pick.date)
 const choice=keep?(keep.days>1?'Repeat':'Try again'):adjust?'Try first':'Suggested opener'
 const stat=(title:string,wins:number,total:number)=>`<div><strong>${total?wins+' / '+total:'—'}</strong>${title}</div>`
 const rows=meetings.map(m=>{
  const hints=[m.best?'Held up · '+m.best:'',m.work?'Work on · '+m.work:''].filter(Boolean)
  const content=`<span class="scout-day">${when(m.day)}<b>${m.outcome} · ${html(m.score)}</b></span>
   ${hints.length?`<span class="scout-notes">${hints.join(' / ')}</span>`:canReview?'<span class="scout-notes">Review match</span>':''}`
  return canReview?`<button type="button" class="secondary scout-meeting" data-iq-review="${m.index}">${content}<i aria-hidden="true">›</i></button>`:
   `<div class="scout-meeting">${content}</div>`
 })
 return `<label>Opponent or team<select data-iq-rival>${model.opponents.map((o,i)=>`<option value="${i}" ${index===i?'selected':''}>${html(o.label)}</option>`).join('')}</select></label>
 <section class="scout-score" aria-label="Head to head">
  <div class="scout-banner">
   <img src="./brand/tennis/leagues-v4.webp" alt="" width="1200" height="400">
   <small>${html(label)}</small>
   <strong>${scout.record.wins}W · ${scout.record.losses}L</strong>
  </div>
  <div class="scout-stats">${stat('First sets won',openerWins,count)}${stat('Deciders won',deciderWins,deciders)}</div>
 </section>
 <div class="scout-plays">
  <div><small>${choice} · ${focus.skill}</small>${keep?`<span>${evidence(keep)}</span>`:''}
   <p>${html(scout.opening)}</p></div>
  ${adjust&&change?`<div><small>Adjust · ${adjust.value.skill}</small><span>${evidence(adjust)}</span>
   <p>${html(change)}</p></div>`:tight?`<div><small>On big points</small><span>${tight} of ${count} tight</span>
   <p>${plays[focus.id].reset}</p></div>`:''}
 </div>
 ${!keep&&!adjust&&canReview?'<p class="scout-tip">Review a match below to pick what to repeat and what to change.</p>':''}
 ${matchToolsHtml}
 ${cue(focus.id,'Preview '+focus.skill.toLowerCase()+' focus')}
 ${rep?drill(rep.id,rep.title):''}
 <section class="scout-history" aria-label="Previous meetings"><h4>Previous meetings</h4>
  <small class="iq-source">Matching names in your ${model.format} log. ${model.format==='doubles'?'Lineups can change. ':''}Your score comes first.</small>
  ${rows.slice(0,3).join('')}
  ${rows.length>3?`<div data-older-meetings hidden>${rows.slice(3).join('')}</div>
   <button type="button" class="secondary" data-iq-older aria-expanded="false">Show all ${count} meetings</button>`:''}
 </section>`
}
function partners(model:MatchIQ,selected:number){
 const group=model.partners[selected]
 if(!group)return '<p>Label a match below to see your record together. Use a different nickname for each partner.</p>'
 const {mine,partner,work}=chemistry(group.entries)
 return `<label>Partner<select data-iq-duo>${model.partners.map((o,i)=>`<option value="${i}" ${selected===i?'selected':''}>${html(o.label)}</option>`).join('')}</select></label>
 <strong class="iq-record">${record(group.entries)} <small>together</small></strong>
 <p>You · ${mine?.skill??'No strength picked'}<br>${html(group.label)} · ${partner?.skill??'No strength noted'}</p>
 ${mine&&partner?`<small>${mine===partner?'Shared strength':'Play to both strengths'}</small>
  <p>${plays[mine.id].doubles} ${plays[partner.id].pair}</p>`:''}
 ${work?`<small>Practice together · ${work.skill}</small><p>${practiceTarget(work.id,'doubles','work')}</p>${drill(work.drill.id,work.drill.title)}`:''}`
}
function partnerEditor(model:MatchIQ){
 return `<div class="iq-editor"><small>Match notes · Only on this device</small>
 <label>Match<select data-iq-match>${model.history.map(({card},i)=>`<option value="${i}">${when(card.match_date)} · ${card.outcome} · #${model.history.length-i}</option>`).join('')}</select></label>
 <span class="iq-match-label"></span><label>Partner nickname<input autocomplete="off" maxlength="32" placeholder="Use the same name each time" data-iq-label></label>
 <label>Their strength (optional)<select data-iq-skill><option value="">No pick</option>${tiqSkills.map(s=>`<option value="${s.id}">${s.skill}</option>`).join('')}</select></label>
 <button type="button" data-iq-save>Save partner</button>
 <button type="button" class="secondary" data-iq-clear>Remove label</button></div><span role="status"></span>`
}

export function mountMatchIQ(host:HTMLElement,owner:string,cards:readonly ReviewCard[],today:string,active:()=>boolean,actions:Actions){
 let sessions:CountedPractice[]|null|undefined
 let model:MatchIQ
 let scout:Scout|undefined,fixture:{index:number;routine:MatchWarmup}|undefined
 function scouting(index:number){
  scout=opponentReport(owner,model,index)
  return opponents(model,scout,index,!!actions.review)
 }
 const valid=()=>active()&&!host.hidden&&host.isConnected
 const body=host.closest<HTMLElement>('.tiq-body')!
 function build(format:Format){
  return matchIQ(owner,cards,format,today,sessions??[])
 }
 function bindPartners(index=0){
  const panel=host.querySelector<HTMLElement>('[data-iq-panel=pair] .iq-detail')
  if(!panel)return
  const pair=panel
  const choice=pair.querySelector<HTMLSelectElement>('[data-iq-match]')!
  const label=pair.querySelector<HTMLInputElement>('[data-iq-label]')!
  const strength=pair.querySelector<HTMLSelectElement>('[data-iq-skill]')!
  const clear=pair.querySelector<HTMLButtonElement>('[data-iq-clear]')!
  const status=pair.querySelector<HTMLElement>('[role=status]')!
  function fill(){
   const row=model.history[Number(choice.value)]
   pair.querySelector('.iq-match-label')!.textContent=[row.opponent,row.card.outcome,row.card.score].filter(Boolean).join(' · ')
   label.value=row.partner?.label??''
   strength.value=row.partner?.strength??''
   clear.hidden=!row.partner
   status.textContent=''
  }
  choice.value=String(index)
  choice.onchange=fill
  fill()
  function save(remove:boolean){
   if(!valid()||!choice.isConnected)return
   const row=Number(choice.value)
   const value=remove?'':label.value.trim()
   if(!remove&&!value){status.textContent='Enter a nickname for this partner.';label.focus();return}
   if(!savePartner(owner,model.history[row].card,value,strength.value)){
    status.textContent='Couldn’t update this device. Try again.'
    return
   }
   model=build('doubles')
   const selected=model.partners.findIndex(g=>g.entries.includes(model.history[row]))
   pair.innerHTML='<div class="iq-group">'+partners(model,Math.max(0,selected))+'</div>'+partnerEditor(model)
   host.querySelector('[data-iq-panel=pair] summary small')!.textContent=pairCaption()
   bindPartners(row)
   const note=pair.querySelector<HTMLElement>('[role=status]')!
   note.textContent=remove?'Label removed.':'Saved on this device.'
   const target=pair.querySelector<HTMLElement>('[data-iq-duo],[data-iq-match]')!
   target.focus({preventScroll:true})
   pair.closest('details')!.scrollIntoView({block:'start'})
  }
  pair.querySelector<HTMLButtonElement>('[data-iq-save]')!.onclick=()=>save(false)
  clear.onclick=()=>save(true)
 }
 function pairCaption(){
  return model.partners.length?names(model.partners.length,'partner')+' in your log':'Label your doubles matches'
 }
 function coachCaption(){
  return model.coaching.focus?.skill??'Your next practice'
 }
 function timeline(){
  const panel=host.querySelector<HTMLDetailsElement>('[data-iq-panel=track]')!
  if(panel.open)mountTimeline(panel,owner,cards,today,model,valid,actions,sessions===undefined,sessions===null)
  else panel.querySelector('.iq-detail')!.replaceChildren()
 }
 function render(format:Format){
  fixture=undefined
  model=build(format)
  host.innerHTML=`<div class="iq-heading"><h3>Match IQ</h3>
   <span><select data-iq-format aria-label="Match IQ format"><option value="singles">Singles</option><option value="doubles">Doubles</option></select></span></div>
   ${overview(model,actions)}
   <div class="iq-list">
    ${panel('track','Match timeline','Results, tactics & drills','')}
    ${panel('coach','Your weekly focus',coachCaption(),coaching(model,sessions===undefined,sessions===null))}
    ${format==='doubles'&&model.history.length?panel('pair','Doubles chemistry',pairCaption(),'<div class="iq-group">'+partners(model,0)+'</div>'+partnerEditor(model)):''}
    ${model.history.length?panel('scout','Scouting report',model.opponents.length?names(model.opponents.length,'opponent')+' in your log':'Opening plays','<div class="iq-group">'+scouting(0)+'</div>'):''}
   </div>`
  host.querySelector<HTMLSelectElement>('[data-iq-format]')!.value=format
  bindPartners()
  for(const detail of host.querySelectorAll('details')){
   detail.ontoggle=()=>{
    if(!valid()||!detail.isConnected||!detail.open)return
    for(const other of host.querySelectorAll('details'))if(other!==detail)other.open=false
    if(detail.dataset.iqPanel==='track'&&!detail.querySelector('[data-timeline-skill]'))timeline()
    detail.scrollIntoView({block:'start'})
   }
  }
 }
 host.onchange=e=>{
  const el=e.target
  if(!valid()||!(el instanceof HTMLSelectElement))return
  if(el.matches('[data-iq-format]')){
   render(el.value==='singles'?'singles':'doubles')
   body.scrollTop=0
   host.querySelector<HTMLElement>('[data-iq-format]')!.focus({preventScroll:true})
  }else if(el.matches('[data-iq-rival],[data-iq-duo]')){
   const group=el.closest<HTMLElement>('.iq-group')!
   group.innerHTML=el.matches('[data-iq-rival]')?scouting(Number(el.value)):partners(model,Number(el.value))
   group.querySelector('select')?.focus({preventScroll:true})
  }
 }
 host.onclick=e=>{
  const el=e.target instanceof Element?e.target.closest('button'):null
  if(!el||!valid()||!el.isConnected)return
  const {iqDrill,iqPlan,iqReview}=el.dataset
  if(el.matches('[data-match-warmup],[data-game-card]')&&scout){
   const {focus,adjust,detail,label,opening,record,keep}=scout
   const routine=fixture&&model.opponents[fixture.index]?.label===label?fixture.routine:
    matchWarmup({format:model.format,skill:focus,warm:plays[focus.id].warm,first:opening,reset:plays[focus.id].reset,
     rival:{label,record,keep,adjust,cue:detail?.court,lastChange:scout.lastChange}})
   openMatchTool(el,routine,valid)
  }
  if(el.matches('[data-iq-older]')){
   const older=host.querySelector<HTMLElement>('[data-older-meetings]')!
   older.hidden=!older.hidden
   el.setAttribute('aria-expanded',String(!older.hidden))
   el.textContent=older.hidden?'Show all '+scout?.count+' meetings':'Show fewer meetings'
   if(!older.hidden)older.querySelector('button')?.focus()
   else el.scrollIntoView({block:'nearest'})
  }
  if(iqDrill)actions.drill(iqDrill,el.closest('[data-iq-panel=scout]')?scout?.detail?.target:undefined)
  if(iqPlan)actions.plan(model.format,iqPlan as TiqSkillId)
  if(iqReview!==undefined)actions.review?.(model.history[Number(iqReview)].card,el)
  if(el.matches('[data-iq-log]'))actions.log?.()
 }
 return {
  open:render,
  scout(format:Format,label:string,routine:MatchWarmup,back:()=>void){
   if(!valid())return
   if(model.format!==format)render(format)
   const index=model.opponents.findIndex(g=>g.label.toLowerCase()===label.toLowerCase())
   const panel=host.querySelector<HTMLDetailsElement>('[data-iq-panel=scout]')
   if(index<0||!panel)return
   fixture={index,routine}
   panel.querySelector('.iq-group')!.innerHTML=scouting(index)
   const go=document.createElement('button')
   go.type='button'
   go.className='secondary scout-back'
   go.textContent='‹ Back to match prep'
   go.onclick=()=>{if(valid()&&go.isConnected)back()}
   panel.querySelector('.iq-detail')!.prepend(go)
   panel.open=true
   panel.querySelector('summary')!.focus({preventScroll:true})
  },
  training(rows:CountedPractice[]|null){
   sessions=rows
   if(!valid()||!model)return
   model=build(model.format)
   // Don't reset the selected opponent or a nickname being entered.
   host.querySelector('[data-iq-panel=coach] summary small')!.textContent=coachCaption()
   host.querySelector('[data-iq-panel=coach] .iq-detail')!.innerHTML=coaching(model,false,rows===null)
   timeline()
  }
 }
}
