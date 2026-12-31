import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'
import {tennisDna} from './tiq-dna'
import {alternatives,plays} from './match-tactics'
import {matchWarmup} from './match-warmup'
import {bindMatchTools,matchToolsHtml} from './match-warmup-view'
import {matchPriorities} from './match-priorities'
import {eventBrief} from './player-intelligence'
import {weeklyMatchPlan} from './weekly-match-focus'
import {matchInsights,readReview,type ReviewCard} from './tiq-match-review'
import {readMatchFocus,saveMatchFocus,takeawaySkill,type GameFormat} from './tiq-match-focus'
import {fitsPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'
import {courtReplay,practiceProof} from './tiq-practice-impact'
import {practiceProofHtml,matchCueHtml} from './match-practice-proof'
import {mountCoachLoop,type CoachLoopOptions} from './tiq-coach-loop-view'

export function drillGamePlan(id:string,format:GameFormat,alternate=false){
 const key=tiqSkills.find(s=>s.drill.id===id)?.id??takeawaySkill(id,format)
 if(!key||id==='doubles-return-first-move'&&format!=='doubles')return
 const play=plays[key]
 return {skill:key,warm:play.warm,first:alternate?alternatives[key][format]:play[format],reset:format==='doubles'?play.pair:play.reset}
}
type PlanSource={practiceGain?:TiqSkillId;practiceForMatch?:import('./tiq-coach-loop').PracticeForMatch;competition?:import('./calendar-data').CalendarOccurrence;owner:string;cards:readonly ReviewCard[];today:string;matchDate?:string;practices?:readonly CountedPractice[];
 takeaway:(id:string)=>string|null}

export function matchDayPlan(source:PlanSource,format:GameFormat,choice?:TiqSkillId){
 const {owner,cards,today,practices=[],takeaway}=source
 const start=shiftCalendarDay(today,-27)
 const matches=progressMatches(cards,today).filter(c=>c.match_date>=start&&c.format===format)
 const {pick,latest}=matchInsights(owner,matches,format)
 // A single recent answer can suggest a focus. Only the longer Tennis DNA
 // sample can establish a recurring strength across separate match days.
 const dna=tennisDna(owner,cards,today,format)
 const weapon=dna.rows.find(row=>row.skill===dna.style)
 const advantage=weapon?{skill:weapon.skill,hits:weapon.held,total:dna.held,cue:plays[weapon.skill.id][format]}:undefined
 const key=latest&&takeaway(latest.id)
 const selected=takeawaySkill(key,format)
 // A focus saved for today's doubles must not pin tomorrow's assignment.
 const date=source.matchDate??today
 const saved=readMatchFocus(owner,date,format)
 const week=!saved&&!selected&&date>=today&&date<=shiftCalendarDay(today,6)&&practices.length
  ?weeklyMatchPlan(owner,cards,practices,today):undefined
 const practiced=week?.step==='play'&&week.format===format?week:undefined
 const recent=practices.filter(p=>p.day>=start&&p.day<=today&&fitsPractice(p,format))
 const brief=source.competition&&eventBrief(owner,cards,today,source.competition,format,[...practices],source.practiceForMatch)
 const rematch=brief?.record?brief:undefined
 const attempt=source.competition?brief?.replay:!selected?courtReplay(owner,cards,practices,today,format,date):undefined
 const recommended=brief?.focus.id??selected??attempt?.skill.id??practiced?.skill.id??pick?.skill.id??dna.priority?.id??source.practiceGain??recent[0]?.skill.id??dna.style?.id??'return'
 const original=saved?.id??recommended
 const skill=tiqSkills.find(s=>s.id===(choice??original))!
 const replay=attempt?.skill.id===skill.id?attempt:undefined
 const carry=brief?.carry?.skill.id===skill.id?brief.carry:undefined
 const weeklyResult=practiced?.skill.id===skill.id?practiced.result:undefined
 const personalized=!!(choice||saved||selected||rematch||weeklyResult||carry||pick||dna.priority||recent.length||dna.style)
 const reason=skill.id!==original?'Your choice':replay?(saved?'Your saved focus':'From practice')+' · '+replay.detail.label:saved?'Your saved focus':
  brief?brief.basis:selected?'Your last warm-up choice':weeklyResult?'From My Week · '+skill.drill.title:carry?'From your match reviews':pick?.title??(dna.priority?'Recurring focus in Tennis DNA':
   source.practiceGain===skill.id?'From your weekly practice gain':recent.length?'From your latest drill':dna.style?'Build on your strength':'Start with the return')
 const drillId=selected===skill.id&&key?key:skill.drill.id
 const drillTitle=LEVEL_UP_CARDS.find(c=>c.id===drillId)?.title??skill.drill.title
 // A custom scorecard warm-up may exercise the same skill with a different drill.
 const proof=replay?.proof??practiceProof(owner,cards,practices,today,format,drillId,date)
 const practice=proof?.practice
 const review=latest&&matches[1]?.match_date!==latest.match_date?readReview(owner,latest):undefined
 const reviewSkill=review?.work??review?.best
 const lastLook=latest&&reviewSkill?{
  day:latest.match_date,skill:reviewSkill.skill,aim:review?.work?'Needs work':'Held up',
  rep:recent.find(p=>p.day>latest.match_date&&p.skill.id===reviewSkill.id),
 }:undefined
 const followUp=proof?.day&&(proof.answer==='Held up'||proof.answer==='Needs work')
  ?{day:proof.day,answer:proof.answer}:undefined
 const {priorities,warm}=brief?.focus.id===skill.id?brief:matchPriorities(owner,cards,today,format,skill.id,replay?.detail)
 const routine=brief?.focus.id===skill.id?brief.routine:
  matchWarmup({format,skill,warm,first:priorities[0].cue,follow:priorities[1],reset:priorities[2].cue,rival:brief?.rival})
 return {routine,rematch,carry,replay,skill,format,drillId,drillTitle,reason,personalized,weeklyResult,proof,practice,followUp,advantage,lastLook,priorities,warm,saved:saved?.id,original}
}
export type GamePlan=ReturnType<typeof matchDayPlan>

const shortDay=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
function advantageHtml({advantage,skill,format}:GamePlan){
 if(!advantage)return ''
 const {skill:strength,hits,total,cue}=advantage
 const marks=Array.from({length:total},(_,i)=>`<i${i<hits?' class="hit"':''}></i>`).join('')
 return `<div class="prep-advantage">
   <small>Your advantage · ${format}</small>
   <div class="prep-strength"><strong>${strength.skill}</strong><div class="prep-marks" aria-hidden="true">${marks}</div></div>
   <div class="prep-evidence">${hits} of ${total} strength picks · Last 90 days</div>
   ${strength===skill?'':`<div class="prep-cue">${cue}</div>
    <button type="button" class="secondary" data-play-strength>Focus on ${strength.skill.toLowerCase()} <span aria-hidden="true">→</span></button>`}
  </div>`
}

export function mountGamePlan(host:HTMLElement,active:()=>boolean,options:{
 onChange?:(plan?:GamePlan)=>void;openDrill?:(id:string,trigger:HTMLButtonElement)=>void;focusChanged?:()=>void
 review?:(card:ReviewCard,button:HTMLButtonElement,sessionId:string)=>void
 coach?:CoachLoopOptions;formatHost?:HTMLElement
}){
 let format:GameFormat|undefined,choice:TiqSkillId|undefined,identity=''
 let source:PlanSource|undefined,stored:TiqSkillId|undefined
 const valid=()=>active()&&host.isConnected
 host.innerHTML=`<div class="tiq-game-switch" role="group" aria-label="Game plan format">
   <button type="button" class="secondary" data-side="singles">Singles</button>
   <button type="button" class="secondary" data-side="doubles">Doubles</button></div>
  <div data-coach-loop></div><div data-game-body></div><div role="status" data-game-status></div>`
 const coachHost=host.querySelector<HTMLElement>('[data-coach-loop]')!
 let coachKey='',coachCards:PlanSource['cards']|undefined,closeCoach:(()=>void)|undefined
 const container=host.closest('details')
 container?.addEventListener('toggle',()=>{if(!container.open)closeCoach?.()})
 const group=host.querySelector<HTMLElement>('.tiq-game-switch')!
 options.formatHost?.append(group)
 const body=host.querySelector<HTMLElement>('[data-game-body]')!
 const status=host.querySelector<HTMLElement>('[data-game-status]')!
 const sides=group.querySelectorAll<HTMLButtonElement>('button')
 function paint(previewSkill?:TiqSkillId){
  if(!source||!valid())return
  status.textContent=''
  for(const side of sides)side.setAttribute('aria-pressed',String(side.dataset.side===format))
  if(options.coach&&(coachKey!==identity+format||coachCards!==source.cards)){
   coachKey=identity+format
   coachCards=source.cards
   coachHost.replaceChildren()
   closeCoach=format?mountCoachLoop(coachHost,source,format,valid,options.coach,id=>{
    choice=id
    paint()
    const select=body.querySelector('select')
    select?.focus({preventScroll:true})
    select?.scrollIntoView({block:'nearest'})
    status.textContent='Preview only. Save the focus to use it on today’s scorecards.'
   },options.openDrill):undefined
  }
  if(!format){
   body.innerHTML='<p>Choose your format for a match focus, opening plays and a warm-up.</p>'
   options.onChange?.()
   return
  }
  const savedChoice=readMatchFocus(source.owner,source.today,format)?.id
  if(previewSkill)choice=previewSkill
  else if(stored!==savedChoice)choice=undefined
  stored=savedChoice
  const plan=matchDayPlan(source,format,choice)
  const {skill,priorities,reason,proof,saved,advantage,lastLook}=plan
  const pinned=saved===skill.id
  body.innerHTML=`${plan.rematch?.record?`<div class="pi-rematch"><small>Previous meetings · Matching name</small><strong>${html(plan.rematch.label)}</strong><p>${plan.rematch.record.wins}W · ${plan.rematch.record.losses}L in your ${format} log. Lineups can change.</p></div>`:''}${!plan.carry&&lastLook&&(!proof||lastLook.rep!==proof.practice)&&lastLook.day!==proof?.day?`<div class="last-match-brief">
    <small>Last ${format} · ${shortDay(lastLook.day)}</small><strong>${lastLook.skill} · ${lastLook.aim}</strong>
    <span>${lastLook.rep?`${shortDay(lastLook.rep.day)} · ${lastLook.rep.skill.drill.title} · ${lastLook.rep.result.clean}/${lastLook.rep.result.attempts}`:'Try it in the warm-up before your first point.'}</span>
   </div>`:''}<div class="tiq-game-heading">${advantageHtml(plan)}
    <small>${advantage?'Your focus':format+' · Your focus'}</small>
    <label><select aria-label="Match focus">${tiqSkills.map(s=>`<option value="${s.id}" ${s.id===skill.id?'selected':''}>${s.skill}</option>`).join('')}</select></label>
    <p>${html(reason)}</p>
    ${skill.id===plan.original?'':`<button type="button" class="secondary" data-restore-plan>${saved?'Back to saved focus':'Back to suggestion'}</button>`}</div>
   ${plan.carry?matchCueHtml(plan.carry):''}
   <div class="tiq-game-warm"><strong>On-court warm-up</strong>${html(plan.warm)}${matchToolsHtml}
    ${proof?practiceProofHtml(proof,!!options.review,!!plan.replay):''}
    ${options.openDrill?`<button class="secondary" type="button" data-game-drill>Open ${html(plan.drillTitle)}</button>`:''}</div>
   <ol aria-label="Three priorities">${priorities.map((p,i)=>`<li><b aria-hidden="true">0${i+1}</b><div><strong>${p.label}</strong>${p.cue}</div></li>`).join('')}</ol>
   <button type="button" class="${pinned?'secondary':''}" data-keep-focus>${pinned?'Clear today’s focus':saved?'Replace today’s focus':'Use for today’s '+format}</button>
   <p>${pinned?'Saved on this device. Review this focus on today’s '+format+' scorecards.':'Save a private prompt for today’s '+format+' scorecards on this device.'}</p>
   ${advantage?'':`<p class="prep-hint">Pick what held up in your ${format} reviews. A recurring strength across match days will appear here.</p>`}`
  bindMatchTools(body,plan.routine,valid)
  const select=body.querySelector('select')!
  const preview=(value?:TiqSkillId)=>{
   if(!valid()||!select.isConnected)return
   choice=value
   paint();body.querySelector('select')?.focus({preventScroll:true})
  }
  select.onchange=()=>preview(tiqSkills.find(s=>s.id===select.value)?.id)
  const useStrength=body.querySelector<HTMLButtonElement>('[data-play-strength]')
  if(useStrength)useStrength.onclick=()=>preview(advantage?.skill.id)
  const reset=body.querySelector<HTMLButtonElement>('[data-restore-plan]')
  if(reset)reset.onclick=()=>preview()
  const save=body.querySelector<HTMLButtonElement>('[data-keep-focus]')!
  save.onclick=()=>{
   if(!source||!valid()||!save.isConnected)return
   if(localCalendarDate()!==source.today){status.textContent='A new day has started. Reopen My Lab to refresh.';return}
   if(!saveMatchFocus(source.owner,source.today,plan.format,pinned?null:skill.id)){
    status.textContent='Couldn’t save on this device. You can still use the plan.';return
   }
   choice=undefined
   options.focusChanged?.()
   paint();body.querySelector<HTMLButtonElement>('[data-keep-focus]')?.focus({preventScroll:true})
   status.textContent=pinned?'Focus cleared.':skill.skill+' saved for today’s '+plan.format+'.'
  }
  const review=body.querySelector<HTMLButtonElement>('[data-practice-review]')
  if(review&&proof?.reviewCard){
   const card=proof.reviewCard
   review.onclick=()=>{if(valid()&&review.isConnected)options.review?.(card,review,proof.practice.sessionId)}
  }
  const drill=body.querySelector<HTMLButtonElement>('[data-game-drill]')
  if(drill)drill.onclick=()=>{if(valid()&&drill.isConnected)options.openDrill?.(plan.drillId,drill)}
  options.onChange?.(plan)
 }
 for(const side of sides)side.onclick=()=>{
  if(!valid()||group.hidden||side.dataset.side===format)return
  format=side.dataset.side==='singles'?'singles':'doubles';choice=undefined;paint()
 }
 return (data:PlanSource,id:string,known?:GameFormat,previewSkill?:TiqSkillId)=>{
  const next=JSON.stringify([data.owner,data.today,id,known])
  if(next!==identity){identity=next;format=known;choice=undefined}
  group.hidden=!!known;source=data;paint(previewSkill)
 }
}
