import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {PersonalMatch} from './personal-match-data'
import {matchPatterns} from './player-performance'
import {courtStory} from './court-recap'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {drillGoalHtml,type DrillLookup,type ScorecardDrill} from './scorecard-drills'
import {html} from './html'
import {plays,practiceTarget} from './match-tactics'
import {practiceDebrief} from './match-debrief'
import {readMatchFocus} from './tiq-match-focus'
import {partnerNoteKey,reviewKey as key} from './tiq-progress-keys'
import type {PracticeFollowUp} from './tiq-practice-progress'
import type {ScorecardPracticeCheck} from './tiq-practice-impact'
import {mountPracticeCheck} from './scorecard-practice-check'
import {strategyChange,type StrategyChange} from './strategy-review'
import {mountStrategyReview} from './strategy-review-view'

export type ReviewCard=Pick<PersonalMatch,'id'|'match_date'|'score'|'format'|'outcome'> & {calendar_match_id?:string|null;opponent?:string}
const pressure=['Composed','Mixed','Rushed']
export const reviewFingerprint=(match:ReviewCard)=>[match.match_date,match.format,match.outcome,match.score].join('|')
const skill=(id:string)=>tiqSkills.find(s=>s.id===id)
export function readReview(owner:string,match:ReviewCard){
 try{
  const data=JSON.parse(localStorage.getItem(key(owner,match.id))??'null')
  if(data?.match===reviewFingerprint(match))return {
   best:skill(data.best),work:skill(data.work),pressure:pressure.find(p=>p===data.pressure),
   detail:typeof data.detail==='string'?data.detail:undefined,
   ...(data.change?{change:strategyChange(data.change,data.best,data.work)}:{})
  }
 }catch{/* Optional device storage. */}
}
export function clearReview(owner:string,id:string){
 try{localStorage.removeItem(key(owner,id));localStorage.removeItem(partnerNoteKey(owner,id))}catch{/* Storage disabled. */}
}
type Skill=typeof tiqSkills[number]
type Review=NonNullable<ReturnType<typeof readReview>>

// The log puts the current captain result ahead of its private copy. Keep
// that ordering, including when a score has been corrected.
export function reviewWindow(cards:readonly ReviewCard[],format?:ReviewCard['format']){
 const seen=new Set<string>(),recent:ReviewCard[]=[]
 for(const card of cards){
  const key=card.calendar_match_id||card.id
  if(seen.has(key))continue
  seen.add(key)
  if(format&&card.format!==format)continue
  recent.push(card)
  if(recent.length===5)break
 }
 return recent
}

// Ties go to the most recently reported answer. A skipped question
// contributes to neither the numerator nor the denominator.
function frequent<T>(answers:(T|undefined)[]):{value:T;count:number;total:number}|undefined{
 const counts=new Map<T,number>()
 let total=0
 for(const answer of answers)if(answer!==undefined){
  total++
  counts.set(answer,(counts.get(answer)??0)+1)
 }
 return Array.from(counts,([value,count])=>({value,count,total})).sort((a,b)=>b.count-a.count)[0]
}
function summarize(reviews:Review[]){
 const best=frequent(reviews.map(r=>r.best)),work=frequent(reviews.map(r=>r.work))
 const mood=frequent(reviews.map(r=>r.pressure))
 const rushed=reviews.filter(r=>r.pressure==='Rushed').length
 const repeated=work&&work.count>=2?{skill:work.value,title:work.value.skill+' was a focus after '+work.count+' matches'}:
  rushed>=2?{skill:skill('points')!,title:'Rushed on big points in '+rushed+' matches'}:undefined
 return {best,work,mood,repeated,reviewed:reviews.length}
}
function reviewsOf(owner:string,cards:ReviewCard[]){
 return cards.flatMap(card=>{
  const note=readReview(owner,card)
  if(note?.best&&note.best===note.work){
   return note.pressure?[{...note,best:undefined,work:undefined}]:[]
  }
  return note&&(note.best||note.work||note.pressure)?[note]:[]
 })
}
export function reviewPattern(owner:string,cards:readonly ReviewCard[]){
 return summarize(reviewsOf(owner,reviewWindow(cards))).repeated
}

// My Lab and the open scorecard must agree about the next drill. A
// player's own review takes precedence over an inferred score pattern.
export function scorecardRecommendation(owner:string,match:ReviewCard,history:readonly ReviewCard[],review=readReview(owner,match)){
 const {best:strength,work:focus,pressure:mood}=review??{}
 const story=courtStory(match.score,match.outcome)
 const previous=history.filter(c=>c.match_date<=match.match_date)
 const sample=reviewWindow([match,...previous],match.format)
 const others=reviewsOf(owner,sample.slice(1))
 // Another match on this date might have been played later. Only let
 // earlier, valid reviews fill in a missing answer on this scorecard.
 const earlier=sample.slice(1).filter(c=>c.match_date<match.match_date&&courtStory(c.score,c.outcome))
 const recurring=story&&reviewPattern(owner,earlier)
 const pattern=matchPatterns(sample).suggestion
 const fallback=story?
  tiqSkills.find(s=>s.drill.id===pattern?.id)??skill(story.tight||story.sets.length===3?'points':'rally'):undefined
 const next=focus??(mood==='Rushed'?skill('points'):strength)??recurring?.skill??fallback
 const repeated=(key:'best'|'work',s:Skill)=>1+others.filter(note=>note[key]===s).length
 const context=(key:'best'|'work',s:Skill)=>{
  const n=repeated(key,s)
  return n>1?' · '+n+' '+match.format+' reviews':''
 }
 const workContext=focus?context('work',focus):''
 const change=review?.change
 const reason=change&&next&&change.area===next.id&&(change.result==='work'||!focus&&mood!=='Rushed')?
  (change.result==='best'?'Your adjustment helped · ':'Practice your adjustment · ')+next.skill:focus?'Work on '+focus.skill.toLowerCase()+workContext:
  mood==='Rushed'?'Slow down on big points':strength?'Keep it sharp':recurring?.title??pattern?.reason??
   (story?.sets[2]?.breaker?'Rehearse a match tiebreak.':story?.sets.length===3?'Practice closing out a deciding set.':story?.tight?'Rehearse the close games from this match.':'Start with a steady rally.')
 const answer=next&&focus!==strength&&(next===focus||next===strength)?next===focus?'work':'best':undefined
 const debrief=story&&next&&answer?practiceDebrief(next.id,match.format,answer,review?.detail):undefined
 const target=debrief?.selected?.target??(answer&&next?practiceTarget(next.id,match.format,answer):next?.target)
 return {next,target,debrief,reason,strength,workContext,heldContext:strength?context('best',strength):'',
  fromReview:!!(focus||strength||mood==='Rushed'||recurring),fromPattern:!!pattern}
}

export function matchInsights(owner:string,cards:readonly ReviewCard[],format?:ReviewCard['format']){
 const matches=reviewWindow(cards,format)
 const reviews=reviewsOf(owner,matches)
 const signals=summarize(reviews)
 const form=matchPatterns(matches)
 const scorePick=tiqSkills.find(s=>s.drill.id===form.suggestion?.id)
 const recent=reviews[0]
 const direct=recent?.work??(recent?.pressure==='Rushed'?skill('points'):undefined)
 const pick=signals.repeated??(direct?{skill:direct,title:'From your latest review'}:
  scorePick&&form.suggestion?{skill:scorePick,title:form.suggestion.reason}:
  signals.best&&signals.best.count>=2?{skill:signals.best.value,title:'Build on a strength'}:undefined)
 return {...signals,form,pick,count:matches.length,latest:matches[0]}
}

function signal(label:string,value:string,count:number,total:number){
 const tally=total===1?'One answer':count+' of '+total+' answers'
 return `<div class="tiq-signal"><span>${label}</span><strong>${html(value)}</strong>
  <span>${count===1&&total>1?'Latest · ':''}${tally}</span></div>`
}
export function signalsHtml(data:ReturnType<typeof summarize>){
 const {best,work,mood}=data
 return (best?signal('Held up',best.value.skill,best.count,best.total):'')+
  (work?signal('Needs work',work.value.skill,work.count,work.total):'')+
  (mood?signal('Big points',mood.value,mood.count,mood.total):'')
}

// A saved plan identifies a day and format, never an individual opponent.
// If the player logged two matches, let them choose a skill in the full review.
export function scorecardFocus(owner:string,match:ReviewCard,history:readonly ReviewCard[],today:string){
 if(match.match_date>today||!courtStory(match.score,match.outcome))return
 const identity=match.calendar_match_id||match.id
 if(history.some(c=>c.match_date===match.match_date&&c.format===match.format&&
   (c.calendar_match_id||c.id)!==identity))return
 return readMatchFocus(owner,match.match_date,match.format)
}

export type ReviewSchedule=(panel:HTMLElement,skill:Skill,pressure:()=>boolean,target:()=>string)=>void
export type ReviewDrill=(id:string,goal:ScorecardDrill|undefined,trigger:HTMLButtonElement,practiceCue?:string)=>void
const shortDate=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})

export function bindReview(host:HTMLElement,owner:string,match:ReviewCard,active:()=>boolean,
 options:{practiceId?:string;cutoff?:()=>string;skipDebrief?:(id:string)=>void;openMyWeek?:(button:HTMLButtonElement)=>void;practice?:ReviewDrill;goal?:DrillLookup;schedule?:ReviewSchedule;history:()=>ReviewCard[];changed:()=>void
  followUp:()=>PracticeFollowUp;recap:()=>ScorecardPracticeCheck[];review:(card:ReviewCard,trigger:HTMLButtonElement)=>boolean}){
 const saved=readReview(owner,match)
 const gameFocus=()=>match.match_date>(options.cutoff?.()??'')?scorecardFocus(owner,match,options.history(),localCalendarDate()):undefined
 const skillOptions='<option value="">Skip</option>'+tiqSkills.map(s=>`<option value="${s.id}">${s.skill}</option>`).join('')
 host.insertAdjacentHTML('beforeend',`<section class="tiq-game-reflect" aria-label="Opening play review" hidden>
   <small></small><strong></strong><div data-first-play></div><span data-after-practice></span>
   <div data-play-answer>
    <div role="group" aria-label="Rate your opening play">
     <button type="button" class="secondary" data-reflect="best">Held up</button>
     <button type="button" class="secondary" data-reflect="work">Needs work</button>
    </div>
    <button type="button" class="secondary" data-skip-play>I didn’t try it</button>
   </div>
  </section>
  <div class="recap-practice" role="group" aria-label="Next practice">
   <div data-quick-focus></div>
   <div data-tip aria-live="polite"></div>
  </div>
  <details class="tiq-check"><summary><span>Quick match review</span><small data-review-prompt></small></summary>
  <label>What held up?<span><select data-best>${skillOptions}</select></span></label>
  <label><strong>What needs work?<small aria-hidden="true" data-focus-hint></small></strong><span><select data-work>${skillOptions}</select></span></label>
  <div role="group" aria-label="On big points"><strong>On big points I felt</strong>
   <div class="tiq-pressure">${pressure.map(p=>`<button type="button" class="secondary" data-feeling="${p}">${p}</button>`).join('')}</div>
  </div>
  <p role="status" tabindex="-1"></p></details>`)
 const root=host.querySelector<HTMLDetailsElement>('.tiq-check')!
 const [best,work]=Array.from(root.querySelectorAll('select'))
 const quick=host.querySelector<HTMLElement>('[data-quick-focus]')!
 const field=work.closest('label')!
 const focusHint=field.querySelector<HTMLElement>('[data-focus-hint]')!
 function focusState(){
  work.options[0].textContent=root.open?'Skip':work.value?'Clear focus':'Choose'
  quick.toggleAttribute('data-picked',!!work.value)
  focusHint.textContent=work.value?'Saved privately':'Private · Optional'
 }
 // Keep a single, native focus picker. In the expanded review it belongs
 // beside the strength question, including when entered from Match IQ.
 function placeFocus(){
  if(root.open)best.closest('label')!.after(field)
  else quick.append(field)
  focusState()
 }
 root.ontoggle=placeFocus
 const choices=root.querySelectorAll<HTMLButtonElement>('[data-feeling]')
 let mood=saved?.pressure??''
 let detail=saved?.detail,practiceCue:string|undefined
 let change=saved?.change
 best.value=saved?.best?.id??'';work.value=saved?.work?.id??''
 placeFocus()
 const status=root.querySelector<HTMLElement>('[role=status]')!,tip=host.querySelector<HTMLElement>('[data-tip]')!
 const reflection=host.querySelector<HTMLElement>('.tiq-game-reflect')!
 const summary=root.querySelector('summary')!
 const question=host.querySelector<HTMLElement>('[data-recap-question]')
 if(question)summary.after(question)
 let skipped:Skill|undefined
 let nextTarget=''
 const practice=options.practice
 const goal=()=>tip.dataset.drill&&!practiceCue?options.goal?.(tip.dataset.drill,match.format):undefined
 let prompt:Skill|undefined
 const practiceCard=host.querySelector<HTMLElement>('.recap-practice')!
 const strategy=mountStrategyReview(reflection,root,practiceCard,reportChange,undoChange)
 const check=mountPracticeCheck(practiceCard,match.format,refresh,(item,field)=>{
  if(!active()||!root.isConnected||best.value||work.value)return
  const latest=options.recap().find(c=>c.practice.skill===item.practice.skill)
  if(!latest||latest.practice.time!==item.practice.time){refresh();return}
  reflect(item.practice.skill,field)
 })
 function refresh(){
  if(!active()||!root.isConnected)return
  const milestone=tip.querySelector<HTMLElement>('[data-drill-goal]')
  if(milestone)milestone.innerHTML=drillGoalHtml(goal())
  const {previous,next}=options.followUp()
  const rated=!!(best.value||work.value)
  const plan=gameFocus()
  const checks=options.recap()
  const replay=checks.find(c=>c.replay&&c.before&&c.before.date>(options.cutoff?.()??''))
  const focus=plan??replay?.practice.skill??previous?.focus
  // A jump from a specific drill can differ from the saved opening play.
  // Keep the actual plan intact and ask only one question.
  const requested=options.practiceId?checks.find(c=>c.practice.sessionId===options.practiceId):undefined
  const skip=!requested&&focus&&!rated&&!checks.some(c=>c.practice.skill===focus)
  const practiced=check(skip?[]:checks,requested?.practice.skill??focus,rated)
  prompt=practiced&&practiced!==focus?undefined:focus
  const prior=previous?.focus===prompt?previous:undefined
  const detail=replay&&replay.practice.skill===prompt?replay.replay:undefined
  practiceCard.toggleAttribute('data-reviewing-drill',!!practiced&&practiced===prompt&&!rated)
  reflection.hidden=!prompt||rated&&(!prior||!!detail||!!change)||skipped===prompt&&!rated
  practiceCard.toggleAttribute('data-awaiting-play',!!(plan||detail)&&!reflection.hidden&&!rated)
  strategy.update(!rated&&match.match_date<=localCalendarDate()&&!!courtStory(match.score,match.outcome),
   reflection.hidden?undefined:plan?.id,change)
  quick.hidden=!!change||!!prompt&&!!(plan||detail)&&rated&&(prompt.id===work.value||prompt.id===best.value)
  if(prompt&&!reflection.hidden){
   reflection.querySelector('small')!.textContent=detail?'Private · '+match.format+' · '+detail.label:plan?'Match debrief · '+match.format:'Private · '+match.format+' · After practice'
   reflection.querySelector('strong')!.textContent=rated?prompt.skill+' · '+(prior?.answer??'Not rated'):
    'How did your '+prompt.skill.toLowerCase()+' hold up?'
   reflection.querySelector<HTMLElement>('[data-first-play]')!.textContent=rated?'':detail?.court??plays[prompt.id][match.format]
   reflection.querySelector('[data-after-practice]')!.textContent=detail&&replay?
    shortDate(replay.practice.day)+' · '+prompt.drill.title+' · '+replay.practice.result.clean+'/'+replay.practice.result.attempts:prior?
    'Needs work on '+shortDate(prior.before.match_date)+' · '+prompt.drill.title+' on '+shortDate(prior.drill.day):''
   reflection.querySelector<HTMLElement>('[data-play-answer]')!.hidden=rated
  }
  const panel=tip.querySelector<HTMLElement>('[data-practice-check]')
  if(!panel)return
  panel.hidden=!next||next.focus.id!==work.value
  if(!next||panel.hidden)return
  const {after,drill,answer}=next
  const step=(date:string,label:string)=>`<li><time datetime="${date}">${shortDate(date)}</time><strong>${label}</strong></li>`
  panel.innerHTML=`<small>${next.focus.skill} · ${match.format}</small>
   <ol aria-label="From match to practice">
    ${step(next.before.match_date,'Needs work')}
    ${step(drill.day,'Drill · '+drill.result.clean+'/'+drill.result.attempts)}
    ${after?step(after.match_date,answer??'Not rated'):''}
   </ol>
   ${!after?'<span>Check back after your next '+match.format+' match.</span>':
    answer?'':'<button class="secondary" type="button">Review '+shortDate(after.match_date)+' '+match.format+'</button>'}`
  const link=panel.querySelector('button')
  if(after&&link)link.onclick=()=>{
   if(!active()||!link.isConnected)return
   if(!options.review(after,link))panel.textContent='Reopen the match log to check the latest score.'
  }
 }
 function render(){
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.feeling===mood))
  const reviewed=!!(best.value||work.value||mood)
  focusState()
  status.textContent=reviewed?'Saved on this device · Private':'Private on this device · Optional'
  root.querySelector('[data-review-prompt]')!.textContent=reviewed?'Saved privately · Edit answers':
   'scoreOrder' in match?'Strengths & big points':'Strengths, big points & warm-up'
  const {next,target,debrief,reason,strength,workContext,heldContext}=scorecardRecommendation(owner,match,options.history(),{
   best:skill(best.value),work:skill(work.value),pressure:mood,detail,change
  })
  detail=debrief?.selected?.id
  practiceCue=debrief?.selected?.target
  const held=strength?`<p><b>Held up</b> · ${strength.skill}${heldContext}</p>`:''
  // Preserve the calendar receipt when another answer changes but the drill stays the same.
  nextTarget=target??''
  if(!next){
   tip.innerHTML=mood?`<p>Big points · ${html(mood)}</p>`:''
   delete tip.dataset.drill
  }else{
   if(tip.dataset.drill!==next.drill.id){
    tip.dataset.drill=next.drill.id
    const minutes=LEVEL_UP_CARDS.find(card=>card.id===next.drill.id)?.durationMinutes
    tip.innerHTML=`<div data-debrief hidden></div><small class="recap-next">Next drill${minutes?' · '+minutes+' min':''}</small><div data-drill-reason></div>
     <strong>${next.drill.title}</strong><p data-practice-target></p>
     <div data-review-actions>
      ${practice?'<button type="button" class="primary" data-open-drill aria-haspopup="dialog" aria-label="Open '+next.drill.title+'">Open drill <span aria-hidden="true">›</span></button>':''}
      ${options.schedule?'<button type="button" class="secondary" data-recap-book aria-haspopup="dialog">Schedule practice</button>':''}
     </div>
     <span data-week-receipt></span>
     <div data-drill-goal></div>
     <div data-practice-check hidden></div>
     ${options.openMyWeek?'<button type="button" class="secondary" hidden data-review-week aria-haspopup="dialog">View My Week <span aria-hidden="true">›</span></button>':''}`
    const button=tip.querySelector<HTMLButtonElement>('[data-open-drill]')
    if(button)button.onclick=()=>{if(active()&&button.isConnected)practice?.(next.drill.id,goal(),button,practiceCue)}
    options.schedule?.(tip,next,()=>!!goal()?.pressure,()=>nextTarget)
   }
   const refine=tip.querySelector<HTMLElement>('[data-debrief]')!
   refine.hidden=!debrief
   if(debrief){
    const heldUp=debrief.answer==='best'
    const question=heldUp?'What worked?':'What got in the way?'
    refine.innerHTML=`<small>${html(next.skill)} · ${heldUp?'Held up':'Needs work'}</small>
     <b>${question}</b><div role="group" tabindex="-1" aria-label="${question}">
      ${debrief.choices.map(c=>`<button type="button" class="secondary" aria-label="${html(c.label)}" data-detail="${c.id}" aria-pressed="${c.id===detail}">${html(c.label)}</button>`).join('')}
     </div><span>${tip.hasAttribute('data-practice-saved')?'Changes here won’t update a scheduled practice.':detail?'Drill updated · Private on this device':'Optional · Tailor your next drill'}</span>`
    for(const button of refine.querySelectorAll<HTMLButtonElement>('[data-detail]'))button.onclick=()=>{
     if(!active()||!button.isConnected)return
     if(!unchanged())return
     const id=button.dataset.detail!
     detail=detail===id?undefined:id
     if(save())refine.querySelector<HTMLButtonElement>('[data-detail="'+id+'"]')?.focus({preventScroll:true})
     else status.focus()
    }
   }else refine.replaceChildren()
   tip.querySelector('[data-practice-target]')!.textContent=nextTarget
   const week=tip.querySelector<HTMLButtonElement>('[data-review-week]')
   if(week){
    const today=localCalendarDate()
    week.hidden=!work.value||work.value===best.value||match.match_date>today||match.match_date<shiftCalendarDay(today,-6)
    week.onclick=()=>{if(active()&&week.isConnected)options.openMyWeek?.(week)}
   }
   const explain=work.value&&!workContext?'':'<small>'+html(reason)+'</small>'
   tip.querySelector('[data-drill-reason]')!.innerHTML=debrief?(work.value?held+explain:''):held+explain
  }
  refresh()
 }
 function unchanged(){
  const current=readReview(owner,match)
  if((current?.work?.id??'')===work.value&&(current?.best?.id??'')===best.value&&
    (current?.pressure??'')===mood&&current?.detail===detail&&
    current?.change?.from===change?.from&&current?.change?.area===change?.area&&current?.change?.result===change?.result)return true
  root.open=true
  status.textContent='Your review changed. Reopen this scorecard to refresh.'
  status.focus()
  return false
 }
 function save(){
  if(!active()||!root.isConnected)return
  change=strategyChange(change,best.value,work.value)
  try{
   if(!best.value&&!work.value&&!mood)localStorage.removeItem(key(owner,match.id))
   else localStorage.setItem(key(owner,match.id),JSON.stringify({match:reviewFingerprint(match),best:best.value,work:work.value,pressure:mood,detail,change}))
  }catch{
   const last=readReview(owner,match)
   best.value=last?.best?.id??'';work.value=last?.work?.id??'';mood=last?.pressure??'';detail=last?.detail;change=last?.change
   render()
   root.open=true
   status.textContent='Couldn’t save on this device.'
   return
  }
  render()
  options.changed()
  return true
 }
 best.onchange=work.onchange=()=>{detail=undefined;save()}
 function reportChange(answer:StrategyChange){
  if(!active()||!root.isConnected||best.value||work.value||!unchanged())return
  // Don't attribute an adjustment to an opener if another score arrived
  // or the saved play changed while the player was choosing a tactic.
  if(answer.from!==(reflection.hidden?undefined:gameFocus()?.id)){
   refresh()
   root.open=true
   status.textContent='Your opening play changed. Check the updated review.'
   status.focus()
   return
  }
  change=answer
  const field=answer.result==='best'?best:work
  field.value=answer.area
  detail=undefined
  if(!save()){status.focus();return}
  root.open=false
  strategy.receipt.focus({preventScroll:true})
  strategy.receipt.scrollIntoView({block:'start'})
 }
 function undoChange(){
  if(!active()||!root.isConnected||!change||!unchanged())return
  const field=change.result==='best'?best:work
  if(detail?.startsWith(change.area+'/'+change.result+'/'))detail=undefined
  field.value=''
  change=undefined
  if(!save()){status.focus();return}
  if(!reflection.hidden){
   reflection.querySelector<HTMLButtonElement>('[data-reflect]')!.focus({preventScroll:true})
   reflection.scrollIntoView({block:'start'})
  }else{
   root.open=true
   summary.focus()
  }
 }
 function reflect(skill:Skill,answer:'best'|'work'){
  const existing=readReview(owner,match)
  if(existing?.best||existing?.work||(existing?.pressure??'')!==mood){
   root.open=true
   reflection.hidden=true
   status.textContent='Your focus changed. Reopen this scorecard to refresh.'
   status.focus()
   return
  }
  const answerField=answer==='best'?best:work
  answerField.value=skill.id;save()
  if(!answerField.value){status.focus();return}
  root.open=false
  const next=tip.querySelector<HTMLElement>('[data-debrief]:not([hidden])')
  const destination=next?.querySelector<HTMLElement>('[role=group]')??summary
  destination.focus({preventScroll:true})
  if(next)next.scrollIntoView({block:'start'})
  else summary.scrollIntoView({block:'nearest'})
 }
 reflection.querySelector<HTMLButtonElement>('[data-skip-play]')!.onclick=()=>{
  if(!active()||!root.isConnected||!prompt||best.value||work.value)return
  skipped=prompt
  options.skipDebrief?.(match.id)
  refresh()
  summary.focus({preventScroll:true})
 }
 for(const b of reflection.querySelectorAll<HTMLButtonElement>('[data-reflect]'))b.onclick=()=>{
  if(!active()||!root.isConnected||reflection.hidden||!prompt||best.value||work.value)return
  const expected=prompt
  refresh()
  if(expected!==prompt){
   root.open=true
   status.textContent='Your focus changed. Review the updated question.'
   status.focus()
   return
  }
  reflect(expected,b.dataset.reflect==='best'?'best':'work')
 }
 for(const b of choices)b.onclick=()=>{
  mood=mood===b.dataset.feeling?'':b.dataset.feeling!
  if(!work.value&&mood==='Rushed')detail=undefined
  save()
 }
 render()
 return refresh
}
