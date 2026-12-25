import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {Format} from '../../lib/tiq-performance'
import {html} from './html'
import {tennisDna,dnaDrill,type TennisDna} from './tiq-dna'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'
import {loadTrainingChoices,trainingIdentity} from './training-identity'
import {evolution,type Evolution} from './tiq-evolution'

// Example plays viewed from behind the near baseline. Coordinates are in feet.
const patterns:Record<TiqSkillId,{title:string;cue:string;from:string;to:string}>={
 serve:{title:'Serve first',cue:'Serve wide from the deuce side. Look for space on the next ball.',from:'22 80',to:'6 23'},
 return:{title:'Return pressure',cue:'Send the return deep crosscourt and recover before the reply.',from:'30 81',to:'8 6'},
 rally:{title:'Baseline builder',cue:'Build depth crosscourt. Wait for a short ball to change direction.',from:'6 80',to:'28 7'},
 movement:{title:'Court coverage',cue:'After a wide ball, recover toward the open angle. Split at contact.',from:'2 79',to:'17 76'},
 net:{title:'Net pressure',cue:'Step into a short volley and angle it away from the defender.',from:'14 45',to:'29 27'},
 points:{title:'Point construction',cue:'At 30–30, play deep through the middle and wait for an opening.',from:'25 78',to:'18 5'}
}
function court(id:TiqSkillId){
 const {from,to}=patterns[id]
 const movement=id==='movement'
 return `<svg class="dna-court" viewBox="-5 -8 46 96" aria-hidden="true">
  <defs><linearGradient id="dna-blue" x2="0" y2="1"><stop stop-color="#286ed6"/><stop offset="1" stop-color="#11377a"/></linearGradient></defs>
  <rect x="-4" y="-6" width="44" height="90" rx="4" fill="#051f49"/>
  <g fill="none" stroke="#c3e3ff" stroke-width=".55">
   <rect width="36" height="78" fill="url(#dna-blue)"/>
   <path d="M4.5 0V78M31.5 0V78M4.5 18H31.5M4.5 60H31.5M18 18V60M18 0V1M18 77V78"/>
   <path d="M-2 39H38" stroke="#041531" stroke-width="2"/><path d="M-2 38.5H38" stroke="white"/>
  </g>
  <path d="M${from} L${to}" stroke="#c4fa52" stroke-width="1.2" ${movement?'stroke-dasharray="2 1"':''}/>
  <g transform="translate(${from})"><circle r="1.55" fill="#fff" stroke="#102c5c" stroke-width=".5"/></g>
  <g transform="translate(${to})" fill="#c4fa52"><circle r="4" opacity=".25"/><circle r="2"/></g>
 </svg>`
}

function headline(data:TennisDna,trend?:Evolution){
 if(trend?.shift&&!data.style&&!data.mixed){
  const skill=trend.shift.current,play=patterns[skill.id]
  return `<small>Emerging strength</small><h3>${skill.skill}</h3>
   <p>Your most frequent strength in the last ${trend.recent} matches. Your overall style is still taking shape.</p>
   <span class="dna-cue">Try this</span><p>${play.cue}</p>${court(skill.id)}`
 }
 if(data.style){
  const skill=data.style,play=patterns[skill.id],hits=data.rows.find(row=>row.skill===skill)!.held
  return `<small>Match style</small><h3>${play.title}</h3>
   <p>You picked ${skill.skill.toLowerCase()} as a strength <b>${hits} of ${data.held}</b> times.</p>
   <span class="dna-cue">Try this</span><p>${play.cue}</p>${court(skill.id)}`
 }
 if(data.mixed)return `<small>Mixed results</small><h3>${data.priority!.skill}</h3>
  <p>You marked this most often as both a strength and a practice need. Watch when it holds up next time.</p>`
 const left=3-data.held
 return `<small>Match style</small><h3>${!data.played?'Start with a match':left>0?'Finding your style':'No clear favorite yet'}</h3>
  <p>${!data.played?'Log a completed '+data.format+' match and pick what held up in Quick match review.':
   left>0?'Answer “What held up?” on '+left+' more '+data.format+' '+(left===1?'scorecard':'scorecards')+' to look for a pattern.':
   'Your strengths vary. Look for a skill that stands out across different match days.'}</p>`
}

function evolutionHtml(result:Evolution|undefined){
 if(!result)return `<details class="dna-wait"><summary>Tennis DNA Evolution</summary>
  <p>Review six or more matches in this format across at least four days. A repeated skill in your answers will show how your game is changing.</p></details>`
 const {changes,shift}=result
 const line=(row:typeof changes[number])=>`<div class="dna-change">
  <div><strong>${row.skill.skill}</strong><span>${row.label}</span></div>
  ${[row.earlier,row.recent].map((group,i)=>`<div><span>${i?'Recent':'Earlier'}</span>
   <strong>${group.hits} / ${group.total}</strong><svg aria-hidden="true" width="100%" height="5"><rect fill="currentColor" rx="2" height="5" width="${group.hits/group.total*100}%"/></svg></div>`).join('')}
 </div>`
 return `<div class="dna-evolution" role="group" aria-label="Tennis DNA Evolution"><small>Tennis DNA Evolution</small>
  ${shift?`<p>Top strength · <b>${shift.previous.skill} → ${shift.current.skill}</b></p>`:''}
  ${line(changes[0])}
  <details><summary>${changes.length>1?'Compare all patterns':'How to read this'}</summary>
   ${changes.slice(1).map(line).join('')}
   <p>Earlier ${result.earlier} matches vs. latest ${result.recent}. Each side needs three answers across two or more days. We keep each match day together and show skills that recurred on different days in at least one group. Your TiQ stays the same.</p>
  </details></div>`
}

function breakdown(data:TennisDna,selected:TiqSkillId){
 const bar=(count:number,total:number)=>`<span aria-hidden="true"><svg width="100%" height="6"><rect width="${100*count/(total||1)}%" height="6" rx="3" fill="currentColor"/></svg>${total?count:'–'}</span>`
 return `<div class="dna-chart" role="group" aria-label="Choose a skill to practice">
  <div aria-hidden="true"><strong>Skills</strong><span>Held up</span><span>Needs work</span></div>
  ${data.rows.map(({skill,held,work})=>`<button type="button" class="secondary" data-dna-skill="${skill.id}" aria-pressed="${selected===skill.id}"
   aria-label="${skill.skill}. Held up ${held} of ${data.held} answers. Needs work ${work} of ${data.work} answers.">
   <strong>${skill.skill}</strong>${bar(held,data.held)}${bar(work,data.work)}</button>`).join('')}
 </div>`
}

type Actions={
 review?:(card:ReviewCard,button:HTMLButtonElement)=>void;log?:()=>void;drill:(id:string)=>void
}
export function mountDna(host:HTMLElement,owner:string,cards:readonly ReviewCard[],today:string,
 active:()=>boolean,actions:Actions){
 const select=host.querySelector<HTMLSelectElement>('[data-dna-format]')!
 const body=host.querySelector<HTMLElement>('[data-dna-content]')!
 let profile:TennisDna|undefined,selected:TiqSkillId|undefined,practices:CountedPractice[]=[]
 function drillDetail(){
  const panel=body.querySelector<HTMLElement>('[data-dna-training]')
  const skill=tiqSkills.find(s=>s.id===selected)
  if(!panel||!profile||!skill)return
  const label=skill===profile.priority?'Recurring focus':skill===profile.focus&&profile.work?'Latest focus':
   skill===profile.style?'Build on your strength':'Practice'
  panel.innerHTML=`<small>${label} · ${skill.skill}</small>
   <p>${skill.target}</p><span data-dna-score></span>
   <button type="button" data-dna-drill>Open ${skill.drill.title}</button>`
  const button=panel.querySelector('button')!
  button.onclick=()=>{if(active()&&button.isConnected)actions.drill(skill.drill.id)}
  showScore(profile,skill.id)
 }
 function showScore(data:TennisDna,id:TiqSkillId){
  const slot=body.querySelector<HTMLElement>('[data-dna-score]')
  const entry=dnaDrill(data,id,practices)
  if(slot)slot.textContent=entry?'Last drill · '+entry.result.clean+'/'+entry.result.attempts+' · '+entry.result.label:''
 }
 function paint(format:Format){
  if(!active())return
  select.value=format
  const data=tennisDna(owner,cards,today,format)
  const trend=evolution(owner,cards,today,format)
  profile=data
  selected=data.focus?.id
  let chosen
  try{chosen=trainingIdentity(loadTrainingChoices(owner,localStorage).style)}catch{/* The profile works without a saved style. */}
  const missing=data.missing
  const date=missing&&new Date(missing.match_date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
  body.innerHTML=`<div class="dna-hero">
    <div>${headline(data,trend)}</div>
    <span role="status">${format==='singles'?'Singles':'Doubles'} · ${data.played} ${data.played===1?'match':'matches'} · ${data.reviewed} reviewed</span>
    ${data.priority?`<button type="button" class="secondary" data-dna-next>Next focus · ${data.priority.skill}<span aria-hidden="true">↓</span></button>`:''}
   </div>
   ${missing&&actions.review?`<button type="button" class="secondary" data-dna-review>Review ${date} ${format} match</button>`:
    !data.played&&actions.log?'<button type="button" class="secondary" data-dna-log>Open match log</button>':''}
   ${selected?evolutionHtml(trend)+breakdown(data,selected)+'<div data-dna-training aria-live="polite"></div>':''}
   ${chosen?`<p class="dna-chosen">Your chosen style in Level Up · <b>${html(chosen.title.replace(/^The /,''))}</b></p>`:''}
   <details><summary>How your profile works</summary>
    <p>Your latest 12 completed ${format} scorecards in the last 90 days count here. Only loaded matches are included. Each answer counts once. Skips and a skill marked both ways are left out.</p>
    <p>${data.held} answers about strengths · ${data.work} about practice needs. Each bar shows the share of answers in its column.</p>
    <p>A skill needs a clear lead, at least three answers in its column and a third of those answers across two or more days. The court shows a suggested play. No shots are tracked.</p>
    <p>Sync private reviews from Performance. Your TiQ rating and chosen style stay the same.</p>
   </details>`
  const review=body.querySelector<HTMLButtonElement>('[data-dna-review]')
  if(review&&missing)review.onclick=()=>{if(active()&&review.isConnected)actions.review?.(missing,review)}
  const log=body.querySelector<HTMLButtonElement>('[data-dna-log]')
  if(log)log.onclick=()=>{if(active()&&log.isConnected)actions.log?.()}
  const buttons=body.querySelectorAll<HTMLButtonElement>('[data-dna-skill]')
  const next=body.querySelector<HTMLButtonElement>('[data-dna-next]')
  if(next)next.onclick=()=>{
   if(!active()||!next.isConnected)return
   body.querySelector<HTMLButtonElement>(`[data-dna-skill="${data.priority!.id}"]`)?.click()
   body.querySelector<HTMLButtonElement>('[data-dna-drill]')?.focus({preventScroll:true})
  }
  for(const button of buttons)button.onclick=()=>{
   if(!active()||!button.isConnected)return
   selected=button.dataset.dnaSkill as TiqSkillId
   for(const b of buttons)b.setAttribute('aria-pressed',String(button===b))
   drillDetail()
   body.querySelector('[data-dna-training]')?.scrollIntoView({block:'nearest'})
  }
  drillDetail()
 }
 select.onchange=()=>paint(select.value==='doubles'?'doubles':'singles')
 return {
  open:(format:Format,reset:boolean)=>{if(!profile||reset)paint(format)},
  training:(rows:CountedPractice[])=>{
   practices=rows
   if(active()&&profile&&selected)showScore(profile,selected)
  }
 }
}
