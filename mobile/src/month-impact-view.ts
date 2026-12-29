import {html} from './html'
import type {ImpactSkill,MonthImpact} from './month-impact'
import type {WeekMatchSource} from './weekly-match-followup'

type Profile=MonthImpact[number]['dna']
const label=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
const formatName=(format:string)=>format==='singles'?'Singles':'Doubles'

function dnaHtml({current,previous}:Profile){
 if(!current)return '<p>More scorecards are needed to compare your last 30 days.</p>'
 const periods=[previous,current]
 const line=(key:'strength'|'focus',title:string)=>`<div><dt>${title}</dt>${periods.map(period=>
  `<dd>${html(period?.[key]??'—')}</dd>`).join('')}</div>`
 return `<details class="impact-dna"><summary>Tennis DNA evolution</summary>
  <dl><div><dt>30 days</dt><dd>Prior</dd><dd>Latest</dd></div>
   ${line('strength','Strength')}${line('focus','Focus')}
   <div><dt>Reviewed</dt><dd>${previous?.reviewed??'—'}</dd><dd>${current.reviewed}</dd></div></dl>
  <p>Each pattern needs a clear lead across at least three answers and two match days. A dash means there’s no clear pattern yet.</p>
 </details>`
}

function impactCard(row:ImpactSkill,active:boolean,review:boolean){
 const {skill,held,mixed,work,rated,total,priority,milestone,next,latest,latestReview}=row
 const marks=[[held,'Held up','held'],[mixed,'Mixed','mixed'],[work,'Needs work','work']] as const
 const title=milestone?'Consistent across match days':priority?'Focus for your next practice':rated?'Your match reviews':'Awaiting a skill review'
 return `<article class="impact-card" aria-label="${html(skill.skill)} after practice">
   <span class="impact-kicker">${title}</span>
   <h3>${html(skill.skill)} after practice</h3>
   <div class="impact-latest">Latest · ${label(latest)} <b>${html(latestReview)}</b></div>
   ${rated?`<dl class="impact-counts">${marks.map(([count,text,key])=>`<div>
     <dt>${text}</dt><dd class="impact-${key}"><progress aria-hidden="true" max="${rated}" value="${count}"></progress><b>${count}</b></dd>
    </div>`).join('')}</dl>`:''}
   <p>${rated} of ${total} ${row.format} ${total===1?'match':'matches'} rated for this skill. ${row.limited?'Recent records only.':''}</p>
   <p class="impact-tip"><strong>${html(skill.drill.title)}</strong>${html(skill.target)}</p>
   ${review&&next?`<button type="button" data-impact-score>Review ${label(next.match_date)} match</button>`:''}
   <button type="button" data-impact-plan>${active?'Open my 30-day plan':'Preview 30-day plan'}</button>
   <div role="status"></div>
  </article>`
}

export function mountMonthImpact(root:HTMLElement,report:MonthImpact,source:WeekMatchSource|undefined,
 current:()=>boolean,plan:{active:()=>boolean;preview:(skill:ImpactSkill['skill'])=>void}){
 const host=root.querySelector<HTMLElement>('[data-month-impact]')
 if(!host||!report.length)return
 const first=report.find(r=>r.skills.some(s=>s.priority))??report.find(r=>r.skills.length)??report[0]
 host.innerHTML=`<details class="month-impact">
  <summary><span>Match Impact Report<small>Practice and match reviews · Private</small></span></summary>
  ${report.length>1?`<label>Match format<select aria-label="Impact format">${report.map(r=>`<option value="${r.format}"${r===first?' selected':''}>${formatName(r.format)}</option>`).join('')}</select></label>`:
   `<small>${formatName(first.format)} · This month</small>`}
  <div data-impact-body></div>
  <p>We use the first match in this format 1–28 days after each drill. Each match counts once per skill. Your reviews describe how it felt, not what caused a win or loss.</p>
 </details>`
 const body=host.querySelector<HTMLElement>('[data-impact-body]')!
 const format=host.querySelector('select')
 const render=()=>{
  const data=report.find(r=>r.format===format?.value)??first
  const {skills}=data
  body.innerHTML=`${skills.length>1?`<label>Skill<select aria-label="Impact skill">${skills.map(s=>`<option>${html(s.skill.skill)}</option>`).join('')}</select></label>`:''}
   <div data-impact-card aria-live="polite"></div>${dnaHtml(data.dna)}`
  const select=body.querySelector('select')
  const slot=body.querySelector<HTMLElement>('[data-impact-card]')!
  const paint=()=>{
   const row=skills[select?.selectedIndex??0]
   if(!row){slot.innerHTML='<p>Save all rounds of a drill, then review that skill after your next match.</p>';return}
   slot.innerHTML=impactCard(row,plan.active(),!!source)
   slot.querySelector<HTMLButtonElement>('[data-impact-plan]')!.onclick=()=>{
    if(current()&&slot.isConnected)plan.preview(row.skill)
   }
   const review=slot.querySelector<HTMLButtonElement>('[data-impact-score]')
   if(review&&source&&row.next)review.onclick=()=>{
    if(current()&&review.isConnected&&row.next&&!source.review(row.next))
     slot.querySelector('[role=status]')!.textContent='Reopen My week to refresh this scorecard.'
   }
  }
  if(select)select.onchange=paint
  paint()
 }
 if(format)format.onchange=render
 render()
}
