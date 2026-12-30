import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'
import {tennisDna} from './tiq-dna'
import {matchInsights,readReview,type ReviewCard} from './tiq-match-review'
import {readMatchFocus,saveMatchFocus,type GameFormat} from './tiq-match-focus'
import {fitsPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'
import {practiceOutings} from './tiq-practice-impact'
import {mountCoachLoop,type CoachLoopOptions} from './tiq-coach-loop-view'

const plays:Record<TiqSkillId,{warm:string;singles:string;doubles:string;next:string;pair:string;reset:string}>={
 serve:{warm:'Call wide or body. Hit two serves to each side, then two second serves.',
  singles:'Serve to the body and look for a forehand into the open court.',
  doubles:'Tell your partner the serve target and agree on a poach or stay.',
  next:'Recover inside the baseline on a short return. Stay back on a deep one.',
  pair:'If your partner crosses, cover the open half of the court.',
  reset:'At 30–30, pick your most reliable serve before you bounce the ball.'},
 return:{warm:'Block four returns deep, two off each wing. Split as the server hits.',
  singles:'Return through the middle with depth. Recover before the next shot.',
  doubles:'Return low crosscourt past the net player. Recover with your partner.',
  next:'Step in on a short second serve, then split as the server hits again.',
  pair:'Agree on a lob signal if the net player starts crossing early.',
  reset:'On a big return, shorten the backswing and aim well inside the lines.'},
 rally:{warm:'Build two crosscourt rallies of eight balls. Leave room above the net.',
  singles:'Build crosscourt. Change direction when a short ball lets you step in.',
  doubles:'Keep the ball low crosscourt until you can attack the middle together.',
  next:'Recover toward the open angle. Step up when the next ball lands short.',
  pair:'Follow a deep crosscourt ball forward together. Split before the reply.',
  reset:'When stretched, lift the ball deep and give yourself time to recover.'},
 movement:{warm:'Trade six gentle feeds. Split at contact and recover after each ball.',
  singles:'Recover toward the middle of the likely angles after each shot.',
  doubles:'Shift together toward the ball. Split as the opponent strikes it.',
  next:'Use small adjustment steps to make room for a full swing.',
  pair:'Call the switch on a lob and move across to cover the open side.',
  reset:'If you feel late, watch contact and time your split before chasing pace.'},
 net:{warm:'Trade four forehand and four backhand volleys with a compact stroke.',
  singles:'Approach down the line on a short ball and split before the pass.',
  doubles:'Close the middle together. Aim your first volley low at the feet.',
  next:'Follow your approach toward the line. Stay balanced for a lob.',
  pair:'Call the middle before the point. Cover the lob when your partner closes.',
  reset:'On a low volley, lift it deep and get balanced for the next ball.'},
 points:{warm:'Play two points from 30–30. Call your first two shots before each point.',
  singles:'Choose the serve or return target and where you want the next ball.',
  doubles:'Call the opening pattern with your partner before the first point.',
  next:'If the return takes away your planned shot, reset with depth.',
  pair:'Agree on a safe middle target if the first play breaks down.',
  reset:'At deuce, pause and name one reliable pattern before you step up.'}
}
const takeawaySkills:Record<string,TiqSkillId>={
 'serve-target-ladder':'serve','return-depth-lane':'return','crosscourt-consistency':'rally','doubles-return-first-move':'return'
}
// A player who wants a different opening can work on the same skill with
// a second, concrete pattern. Keep doubles calls distinct from singles.
const alternatives:Record<TiqSkillId,Record<GameFormat,string>>={
 serve:{
  singles:'Serve wide, then play behind your opponent as they recover.',
  doubles:'Serve down the T. Have your partner look for the first volley in the middle.'},
 return:{
  singles:'Send the first two returns deep crosscourt. Aim well inside the sideline.',
  doubles:'If the net player crowds the net, lob the return over their backhand.'},
 rally:{
  singles:'Play deep through the middle to take away angles. Step in on the short ball.',
  doubles:'Dip the ball at the closer player’s feet. Move in together on a high reply.'},
 movement:{
  singles:'Recover with one crossover step after a wide ball, then split at contact.',
  doubles:'Move up with your partner on a deep ball. Stop and split before the reply.'},
 net:{
  singles:'Approach deep through the middle. Cover the easier pass down the line.',
  doubles:'Start one step off the net and look to cut off a floating crosscourt return.'},
 points:{
  singles:'Give yourself two crosscourt shots before looking for a change of direction.',
  doubles:'Pick one target between the opponents. Agree who takes the middle ball.'},
}
export function drillGamePlan(id:string,format:GameFormat,alternate=false){
 const key=tiqSkills.find(s=>s.drill.id===id)?.id??(Object.hasOwn(takeawaySkills,id)?takeawaySkills[id]:undefined)
 if(!key||id==='doubles-return-first-move'&&format!=='doubles')return
 const play=plays[key]
 return {skill:key,warm:play.warm,first:alternate?alternatives[key][format]:play[format],reset:format==='doubles'?play.pair:play.reset}
}
type PlanSource={owner:string;cards:readonly ReviewCard[];today:string;practices?:readonly CountedPractice[];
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
 const selected=key&&Object.hasOwn(takeawaySkills,key)&&(format==='doubles'||key!=='doubles-return-first-move')?takeawaySkills[key]:undefined
 const saved=readMatchFocus(owner,today,format)
 const recent=practices.filter(p=>p.day>=start&&p.day<=today&&fitsPractice(p,format))
 const recommended=selected??pick?.skill.id??dna.priority?.id??recent[0]?.skill.id??dna.style?.id??'return'
 const original=saved?.id??recommended
 const skill=tiqSkills.find(s=>s.id===(choice??original))!
 const reason=skill.id!==original?'Your choice':saved?'Your saved focus':
  selected?'Your last warm-up choice':pick?.title??(dna.priority?'Recurring focus in Tennis DNA':
   recent.length?'From your latest drill':dna.style?'Build on your strength':'Start with the return')
 const play=plays[skill.id]
 const drillId=selected===skill.id&&key?key:skill.drill.id
 const drillTitle=LEVEL_UP_CARDS.find(c=>c.id===drillId)?.title??skill.drill.title
 // A custom scorecard warm-up may exercise the same skill with a different drill.
 const practice=recent.find(p=>p.skill.drill.id===drillId)
 const review=latest&&matches[1]?.match_date!==latest.match_date?readReview(owner,latest):undefined
 const takeawaySkill=review?.work??review?.best
 const lastLook=latest&&takeawaySkill?{
  day:latest.match_date,skill:takeawaySkill.skill,aim:review?.work?'Needs work':'Held up',
  rep:recent.find(p=>p.day>latest.match_date&&p.skill.id===takeawaySkill.id),
 }:undefined
 const outing=practice&&practiceOutings(owner,matches,[practice],today,format)[0]
 const followUp=outing?.match&&(outing.state==='Held up'||outing.state==='Needs work')
  ?{day:outing.match.match_date,answer:outing.state}:undefined
 const priorities=[{label:'First game',cue:play[format]},format==='doubles'?{label:'With your partner',cue:play.pair}:{label:'Next ball',cue:play.next},
  {label:'Under pressure',cue:play.reset}]
 return {skill,format,drillId,drillTitle,reason,practice,followUp,advantage,lastLook,priorities,warm:play.warm,saved:saved?.id,original}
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
 coach?:CoachLoopOptions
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
 const body=host.querySelector<HTMLElement>('[data-game-body]')!
 const status=host.querySelector<HTMLElement>('[data-game-status]')!
 const sides=group.querySelectorAll<HTMLButtonElement>('button')
 function paint(){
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
  if(stored!==savedChoice)choice=undefined
  stored=savedChoice
  const plan=matchDayPlan(source,format,choice)
  const {skill,priorities,reason,practice,saved,followUp,advantage,lastLook}=plan
  const pinned=saved===skill.id
  body.innerHTML=`${lastLook?`<div class="last-match-brief">
    <small>Last ${format} · ${shortDay(lastLook.day)}</small><strong>${lastLook.skill} · ${lastLook.aim}</strong>
    <span>${lastLook.rep?`${shortDay(lastLook.rep.day)} · ${lastLook.rep.skill.drill.title} · ${lastLook.rep.result.clean}/${lastLook.rep.result.attempts}`:'Try it in the warm-up before your first point.'}</span>
   </div>`:''}<div class="tiq-game-heading">${advantageHtml(plan)}
    <small>${advantage?'Your focus':format+' · Your focus'}</small>
    <label><select aria-label="Match focus">${tiqSkills.map(s=>`<option value="${s.id}" ${s.id===skill.id?'selected':''}>${s.skill}</option>`).join('')}</select></label>
    <p>${html(reason)}</p>
    ${skill.id===plan.original?'':`<button type="button" class="secondary" data-restore-plan>${saved?'Back to saved focus':'Back to suggestion'}</button>`}</div>
   <div class="tiq-game-warm"><strong>On-court warm-up</strong>${plan.warm}
    ${practice&&(practice!==lastLook?.rep||followUp)?`<div class="prep-history">${shortDay(practice.day)} drill · ${practice.result.clean}/${practice.result.attempts}
     ${followUp?`<br>${shortDay(followUp.day)} match · ${followUp.answer}`:''}</div>`:''}
    ${options.openDrill?`<button class="secondary" type="button" data-game-drill>Open ${html(plan.drillTitle)}</button>`:''}</div>
   <ol aria-label="Three priorities">${priorities.map((p,i)=>`<li><b aria-hidden="true">0${i+1}</b><div><strong>${p.label}</strong>${p.cue}</div></li>`).join('')}</ol>
   <button type="button" class="${pinned?'secondary':''}" data-keep-focus>${pinned?'Clear today’s focus':saved?'Replace today’s focus':'Use for today’s '+format}</button>
   <p>${pinned?'Saved on this device. Review this focus on today’s '+format+' scorecards.':'Save a private prompt for today’s '+format+' scorecards on this device.'}</p>
   ${advantage?'':`<p class="prep-hint">Pick what held up in your ${format} reviews. A recurring strength across match days will appear here.</p>`}`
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
  const drill=body.querySelector<HTMLButtonElement>('[data-game-drill]')
  if(drill)drill.onclick=()=>{if(valid()&&drill.isConnected)options.openDrill?.(plan.drillId,drill)}
  options.onChange?.(plan)
 }
 for(const side of sides)side.onclick=()=>{
  if(!valid()||group.hidden||side.dataset.side===format)return
  format=side.dataset.side==='singles'?'singles':'doubles';choice=undefined;paint()
 }
 return (data:PlanSource,id:string,known?:GameFormat)=>{
  const next=JSON.stringify([data.owner,data.today,id,known])
  if(next!==identity){identity=next;format=known;choice=undefined}
  group.hidden=!!known;source=data;paint()
 }
}
