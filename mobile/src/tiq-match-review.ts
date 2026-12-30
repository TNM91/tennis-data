import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {PersonalMatch} from './personal-match-data'
import {matchPatterns} from './player-performance'
import {courtStory} from './court-recap'
import {drillGoalHtml,type DrillLookup,type ScorecardDrill} from './scorecard-drills'
import {html} from './html'
import {readMatchFocus} from './tiq-match-focus'
import {reviewKey as key} from './tiq-progress-keys'
import type {PracticeFollowUp} from './tiq-practice-progress'
import type {ScorecardPracticeCheck} from './tiq-practice-impact'
import {mountPracticeCheck} from './scorecard-practice-check'

export type ReviewCard=Pick<PersonalMatch,'id'|'match_date'|'score'|'format'|'outcome'> & {calendar_match_id?:string|null}
const pressure=['Composed','Mixed','Rushed']
export const reviewFingerprint=(match:ReviewCard)=>[match.match_date,match.format,match.outcome,match.score].join('|')
const skill=(id:string)=>tiqSkills.find(s=>s.id===id)
export function readReview(owner:string,match:ReviewCard){
 try{
  const data=JSON.parse(localStorage.getItem(key(owner,match.id))??'null')
  if(data?.match===reviewFingerprint(match))return {
   best:skill(data.best),work:skill(data.work),pressure:pressure.find(p=>p===data.pressure)
  }
 }catch{/* Optional device storage. */}
}
export function clearReview(owner:string,id:string){
 try{localStorage.removeItem(key(owner,id))}catch{/* Storage disabled. */}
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
 const reason=focus?'Work on '+focus.skill.toLowerCase()+context('work',focus):
  mood==='Rushed'?'Slow down on big points':strength?'Keep it sharp':recurring?.title??pattern?.reason??
   (story?.sets.length===3?'Practice closing out a deciding set.':story?.tight?'Rehearse the close games from this match.':'Rally warm-up · Change focus in Quick match review.')
 return {next,reason,strength,heldContext:strength?context('best',strength):'',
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

export type ReviewSchedule=(panel:HTMLElement,skill:Skill,pressure:()=>boolean)=>void
export type ReviewDrill=(id:string,goal:ScorecardDrill|undefined,trigger:HTMLButtonElement)=>void
const shortDate=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})

export function bindReview(host:HTMLElement,owner:string,match:ReviewCard,active:()=>boolean,
 options:{practice?:ReviewDrill;goal?:DrillLookup;schedule?:ReviewSchedule;history:()=>ReviewCard[];changed:()=>void
  followUp:()=>PracticeFollowUp;recap:()=>ScorecardPracticeCheck[];review:(card:ReviewCard,trigger:HTMLButtonElement)=>boolean}){
 const saved=readReview(owner,match)
 const gameFocus=()=>readMatchFocus(owner,match.match_date,match.format)
 const skillOptions='<option value="">Skip</option>'+tiqSkills.map(s=>`<option value="${s.id}">${s.skill}</option>`).join('')
 host.insertAdjacentHTML('beforeend',`<details class="tiq-check"><summary>Quick match review</summary>
  <div class="tiq-game-reflect" hidden><small></small>
   <strong></strong><span data-after-practice></span>
   <div class="tiq-pressure"><button type="button" class="secondary" data-reflect="best">Held up</button>
    <button type="button" class="secondary" data-reflect="work">Needs work</button></div></div>
  <label>What held up?<span><select data-best>${skillOptions}</select></span></label>
  <label>What needs work?<span><select data-work>${skillOptions}</select></span></label>
  <div role="group" aria-label="On big points"><strong>On big points I felt</strong>
   <div class="tiq-pressure">${pressure.map(p=>`<button type="button" class="secondary" data-feeling="${p}">${p}</button>`).join('')}</div>
  </div>
  <p role="status"></p></details><div data-tip aria-live="polite"></div>`)
 const root=host.querySelector<HTMLDetailsElement>('.tiq-check')!
 const [best,work]=Array.from(root.querySelectorAll('select'))
 const choices=root.querySelectorAll<HTMLButtonElement>('[data-feeling]')
 let mood=saved?.pressure??''
 best.value=saved?.best?.id??'';work.value=saved?.work?.id??''
 const status=root.querySelector<HTMLElement>('[role=status]')!,tip=host.querySelector<HTMLElement>('[data-tip]')!
 const reflection=root.querySelector<HTMLElement>('.tiq-game-reflect')!
 const practice=options.practice
 const goal=()=>tip.dataset.drill?options.goal?.(tip.dataset.drill,match.format):undefined
 let prompt:Skill|undefined
 const check=mountPracticeCheck(root,match.format,refresh,(item,field)=>{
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
  const practiced=check(options.recap(),plan??previous?.focus,rated)
  prompt=plan??practiced??previous?.focus
  root.toggleAttribute('data-reviewing-drill',!!practiced&&practiced===prompt&&!rated)
  const prior=previous?.focus===prompt?previous:undefined
  reflection.hidden=!prompt||rated&&!prior
  if(prompt&&!reflection.hidden){
   reflection.querySelector('small')!.textContent=match.format+(prior||practiced===prompt?' · After practice':' · Match Day')
   reflection.querySelector('strong')!.textContent=rated?prompt.skill+' · '+(prior?.answer??'Not rated'):
    'How did your '+prompt.skill.toLowerCase()+' hold up?'
   reflection.querySelector('[data-after-practice]')!.textContent=prior?
    'Needs work on '+shortDate(prior.before.match_date)+' · '+prompt.drill.title+' on '+shortDate(prior.drill.day):''
   reflection.querySelector<HTMLElement>('.tiq-pressure')!.hidden=rated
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
  status.textContent=best.value||work.value||mood?'Saved on this device · Private':'Private on this device · Optional'
  const {next,reason,strength,heldContext}=scorecardRecommendation(owner,match,options.history(),{
   best:skill(best.value),work:skill(work.value),pressure:mood
  })
  const held=strength?`<p><b>Held up</b> · ${strength.skill}${heldContext}</p>`:''
  // Preserve the calendar receipt when another answer changes but the drill stays the same.
  if(!next){
   tip.innerHTML=mood?`<p>Big points · ${html(mood)}</p>`:''
   delete tip.dataset.drill
  }else{
   if(tip.dataset.drill!==next.drill.id){
    tip.dataset.drill=next.drill.id
    tip.innerHTML=`<div data-drill-reason></div>
     <strong>${next.drill.title}</strong><p>${html(next.target)}</p>
     <div data-drill-goal></div>
     <div data-practice-check hidden></div>
     <div data-review-actions>
      ${options.schedule?'<button type="button" class="primary" data-recap-book aria-haspopup="dialog">Schedule practice</button>':''}
      ${practice?'<button type="button" class="secondary" data-open-drill aria-haspopup="dialog" aria-label="Open '+next.drill.title+'">Open drill</button>':''}
     </div>
     <span data-week-receipt></span>`
    const button=tip.querySelector<HTMLButtonElement>('[data-open-drill]')
    if(button)button.onclick=()=>{if(active()&&button.isConnected)practice?.(next.drill.id,goal(),button)}
    options.schedule?.(tip,next,()=>!!goal()?.pressure)
   }
   tip.querySelector('[data-drill-reason]')!.innerHTML=held+'<small>'+html(reason)+'</small>'
  }
  refresh()
 }
 function save(){
  if(!active()||!root.isConnected)return
  try{
   if(!best.value&&!work.value&&!mood)localStorage.removeItem(key(owner,match.id))
   else localStorage.setItem(key(owner,match.id),JSON.stringify({match:reviewFingerprint(match),best:best.value,work:work.value,pressure:mood}))
  }catch{
   const last=readReview(owner,match)
   best.value=last?.best?.id??'';work.value=last?.work?.id??'';mood=last?.pressure??''
   render()
   root.open=true
   status.textContent='Couldn’t save on this device.'
   return
  }
  render()
  options.changed()
 }
 root.onchange=save
 function reflect(skill:Skill,answer:'best'|'work'){
  const existing=readReview(owner,match)
  if(existing?.best||existing?.work||(existing?.pressure??'')!==mood){
   root.open=true
   reflection.hidden=true
   status.textContent='Your focus changed. Reopen this scorecard to refresh.'
   return
  }
  const field=answer==='best'?best:work
  field.value=skill.id;save()
  if(root.open&&field.value)field.focus({preventScroll:true})
 }
 for(const b of root.querySelectorAll<HTMLButtonElement>('[data-reflect]'))b.onclick=()=>{
  if(!active()||!root.isConnected||!prompt||best.value||work.value)return
  const expected=prompt
  refresh()
  if(expected!==prompt){
   status.textContent='Your focus changed. Review the updated question.'
   return
  }
  reflect(expected,b.dataset.reflect==='best'?'best':'work')
 }
 for(const b of choices)b.onclick=()=>{mood=mood===b.dataset.feeling?'':b.dataset.feeling!;save()}
 render()
 return refresh
}
