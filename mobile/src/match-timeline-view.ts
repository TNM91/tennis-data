import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {planSkills} from './game-plan-card'
import {html} from './html'
import type {MatchIQ} from './match-iq'
import type {ReviewCard} from './tiq-match-review'
import {timelineCheck,timelinePage,type TimelineEvent,type TimelineFocus} from './match-timeline'
import './match-timeline.css'

const date=(day:string,year=false)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',
 {month:'short',day:'numeric',year:year?'numeric':undefined})
type Check=NonNullable<ReturnType<typeof timelineCheck>>
type TimelineActions={
 review?:(card:ReviewCard,button:HTMLButtonElement,sessionId?:string)=>void
 drill:(id:string,practiceCue?:string,pressure?:boolean)=>void
}
const label=(state:Check['after']['state'])=>state==='To review'||state==='Other skills'?'Unrated':state

function snapshot(check:Check,canReview:boolean){
 const {before,after,practice}=check
 const steps=[
  ...(before&&before.state!=='Other skills'&&before.state!=='To review'?[{day:before.date,title:'Before',result:label(before.state)}]:[]),
  {day:practice.day,title:'Drill',result:practice.result.clean+'/'+practice.result.attempts},
  {day:after.date,title:'Next match',result:label(after.state)}
 ]
 const crossYear=steps[0].day.slice(0,4)!==after.date.slice(0,4)
 return `<section class="mt-check" aria-label="From practice to play">
  <small>From practice to play</small>
  <h4>${planSkills[practice.skill.id]}</h4>
  <div class="mt-steps">${steps.map(s=>`<div>
   <time datetime="${s.day}">${date(s.day,crossYear)}</time><span>${s.title}</span><b>${s.result}</b>
  </div>`).join('')}</div>
  ${canReview&&after.state==='To review'?`<button type="button" class="secondary" data-check-match aria-label="Review match on ${date(after.date,true)}">Review match <span aria-hidden="true">→</span></button>`:''}
 </section>`
}

// The score is shown from the player's side, even for winner-first imports.
function eventHtml(event:TimelineEvent,position:number,canReview:boolean){
 const when=`<time datetime="${event.day}">${date(event.day,true)}</time>`
 if('session' in event){
  const {skill,context,result}=event.session
  const previous=event.prior?.result
  const kind=context==='alone'?'Solo':context==='partner'?'Partner':context==='doubles'?'Doubles':'Singles'
  return `<li class="mt-drill">
   <button type="button" data-repeat="${position}" aria-describedby="mt-drill-${position}" aria-label="Open ${html(skill.drill.title)} · ${html(result.label)} · ${date(event.day,true)}">
    <span class="mt-meta">${when}<b>Practice</b></span>
    <strong>${html(skill.drill.title)}</strong>
    <span class="mt-line">${kind} · ${html(result.label)}</span>
    <span class="mt-marks" id="mt-drill-${position}"><b>${result.clean}/${result.attempts}</b>
     <span>${previous?`<span class="mt-prior">Previous ${previous.percent}% → </span>`:''}${result.percent}%</span></span>
    <progress aria-label="Drill accuracy" value="${result.clean}" max="${result.attempts}"></progress>
   </button>
  </li>`
 }
 const {row,index}=event
 const {card,opponent,sets,best,work,mixed,strategy}=row
 const name=opponent||(card.format==='singles'?'Singles match':'Doubles match')
 const score=sets.map(s=>s.breaker?'['+s.us+'–'+s.them+']':s.us+'–'+s.them).join('  ')
 const picks=[
  best&&strategy?.result!=='best'?'Held up · '+planSkills[best.id]:'',
  work&&strategy?.result!=='work'?'Needs work · '+planSkills[work.id]:'',
  mixed?'Mixed · '+planSkills[mixed.id]:''
 ].filter(Boolean)
 const content=`<span class="mt-meta">${when}<b class="${card.outcome==='Won'?'mt-win':'mt-loss'}">${html(card.outcome)}</b></span>
  <strong>${html(name)}</strong>
  <span class="mt-score">${html(score)}</span>
  ${strategy?`<span class="mt-shift">${html(strategy.label)}</span>`:''}
  ${picks.map(s=>`<span class="mt-line">${html(s)}</span>`).join('')}
  ${!best&&!work&&!mixed&&canReview?'<span class="mt-line">Add a review</span>':''}`
 return `<li>${canReview?`<button type="button" data-iq-review="${index}" aria-label="Review ${html(name)} on ${date(event.day,true)}" aria-describedby="mt-event-${index}"><span id="mt-event-${index}">${content}</span></button>`:
  `<div>${content}</div>`}</li>`
}

export function mountTimeline(panel:HTMLDetailsElement,owner:string,cards:readonly ReviewCard[],today:string,
 model:MatchIQ,valid:()=>boolean,actions:TimelineActions,loading:boolean,failed:boolean){
 const host=panel.querySelector<HTMLElement>('.iq-detail')!
 const focus=host.querySelector<HTMLSelectElement>('[data-timeline-skill]')?.value??'all'
 const limit=Number(host.querySelector('ol')?.dataset.limit)||8
 const focused=host.contains(document.activeElement)
 const events=model.events
 host.innerHTML=`<div class="mt-bar"><select aria-label="Timeline skill" data-timeline-skill>
  <option value="all">All skills</option>${tiqSkills.map(s=>`<option value="${s.id}">${planSkills[s.id]}</option>`).join('')}
  </select><small role="status"></small></div>
  ${loading?'<p>Loading practice history…</p>':failed?'<p>Practice history is unavailable. Reopen Match IQ to try again.</p>':''}
  <div class="mt-body"></div>`
 const picker=host.querySelector<HTMLSelectElement>('[data-timeline-skill]')!
 const content=host.querySelector<HTMLElement>('.mt-body')!
 picker.value=focus
 function paint(limit:number,firstNew?:number){
  const focus=picker.value as TimelineFocus
  const {items,total}=timelinePage(events,focus,limit)
  const canReview=!!actions.review
  const {recent}=model
  const record=(offset:number)=>{
   const wins=recent.slice(offset,offset+5).filter(r=>r.card.outcome==='Won').length
   return wins+'W · '+(5-wins)+'L'
  }
  const trend=focus==='all'&&recent.length===10&&recent[4].card.match_date!==recent[5].card.match_date&&recent[9].card.match_date!==model.history[10]?.card.match_date?
   `<div class="mt-trend"><span>Previous 5 <b>${record(5)}</b></span><span aria-hidden="true">→</span><span>Latest 5 <b>${record(0)}</b></span></div>`:''
  const check=timelineCheck(owner,cards,today,model.format,model.history,items.slice(0,8))
  host.querySelector('[role=status]')!.textContent=total?items.length+' of '+total+' shown':''
  const empty=focus==='all'?'Your completed matches and scored drills will appear here.':
   'No '+planSkills[focus].toLowerCase()+' reviews or drills here yet.'
  content.innerHTML=`${check?snapshot(check,canReview):''}${trend}
   ${items.length?`<ol class="mt-list" data-limit="${limit}" aria-label="Matches and practice, newest dates first">
    ${items.map((item,i)=>eventHtml(item,i,canReview)).join('')}
   </ol>`:loading?'':`<p>${html(empty)}</p>`}
   ${items.length<total?'<button type="button" class="secondary" data-earlier>Show earlier activity</button>':''}`
  const review=content.querySelector<HTMLButtonElement>('[data-check-match]')
  if(check&&review)review.onclick=()=>{
   const row=model.history[check.index]
   // A partial review must reopen in the editor, preserving the existing answer.
   if(valid()&&review.isConnected)actions.review?.(row.card,review,row.best||row.work||row.mixed?undefined:check.practice.sessionId)
  }
  for(const repeat of content.querySelectorAll<HTMLButtonElement>('[data-repeat]'))repeat.onclick=()=>{
   const item=items[Number(repeat.dataset.repeat)]
   if(valid()&&repeat.isConnected&&'session' in item)actions.drill(item.session.skill.drill.id,undefined,item.session.result.version==='pressure')
  }
  const earlier=content.querySelector<HTMLButtonElement>('[data-earlier]')
  if(earlier)earlier.onclick=()=>{if(valid()&&earlier.isConnected)paint(items.length+8,items.length)}
  if(firstNew!==undefined){
   const next=content.querySelectorAll('li')[firstNew]
   next.tabIndex=-1
   next.focus({preventScroll:true})
   next.scrollIntoView({block:'start'})
  }
 }
 picker.onchange=()=>{if(valid()&&picker.isConnected)paint(8)}
 paint(limit)
 if(focused)picker.focus({preventScroll:true})
}
