import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'
import {matchInsights,type ReviewCard} from './tiq-match-review'
import {readMatchFocus,saveMatchFocus,type GameFormat} from './tiq-match-focus'
import {progressMatches,type CountedPractice} from './tiq-practice-progress'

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
type PlanSource={owner:string;cards:readonly ReviewCard[];today:string;practices?:readonly CountedPractice[];
 takeaway:(id:string)=>string|null}

export function matchDayPlan(source:PlanSource,format:GameFormat,choice?:TiqSkillId){
 const {owner,cards,today,practices=[],takeaway}=source
 const start=shiftCalendarDay(today,-27)
 const matches=progressMatches(cards,today).filter(c=>c.match_date>=start&&c.format===format)
 const {pick,latest}=matchInsights(owner,matches,format)
 const key=latest&&takeaway(latest.id)
 const selected=key&&Object.hasOwn(takeawaySkills,key)&&(format==='doubles'||key!=='doubles-return-first-move')?takeawaySkills[key]:undefined
 const saved=readMatchFocus(owner,today,format)
 const recent=practices.filter(p=>p.day>=start&&p.day<=today&&
  (!['singles','doubles'].includes(p.context)||format===p.context))
 const recommended=selected??pick?.skill.id??recent[0]?.skill.id??'return'
 const skill=tiqSkills.find(s=>s.id===(choice??saved?.id??recommended))!
 const reason=choice&&choice!==saved?.id?'Your choice':saved?'Your saved focus':
  selected?'Your last warm-up choice':pick?.title??(recent.length?'From your latest drill':'Start with the return')
 const practice=recent.find(p=>p.skill.id===skill.id)
 const play=plays[skill.id]
 const drillId=selected===skill.id&&key?key:skill.drill.id
 const priorities=[{label:'First game',cue:play[format]},format==='doubles'?{label:'With your partner',cue:play.pair}:{label:'Next ball',cue:play.next},
  {label:'Under pressure',cue:play.reset}]
 return {skill,format,drillId,reason,practice,priorities,warm:play.warm,saved:saved?.id}
}
export type GamePlan=ReturnType<typeof matchDayPlan>

export function mountGamePlan(host:HTMLElement,active:()=>boolean,options:{
 onChange?:(plan?:GamePlan)=>void;openDrill?:(id:string,trigger:HTMLButtonElement)=>void;focusChanged?:()=>void
}){
 let format:GameFormat|undefined,choice:TiqSkillId|undefined,identity=''
 let source:PlanSource|undefined,stored:TiqSkillId|undefined
 const valid=()=>active()&&host.isConnected
 host.innerHTML=`<div class="tiq-game-switch" role="group" aria-label="Game plan format">
   <button type="button" class="secondary" data-side="singles">Singles</button>
   <button type="button" class="secondary" data-side="doubles">Doubles</button></div>
  <div data-game-body></div><div role="status" data-game-status></div>`
 const group=host.querySelector<HTMLElement>('.tiq-game-switch')!
 const body=host.querySelector<HTMLElement>('[data-game-body]')!
 const status=host.querySelector<HTMLElement>('[data-game-status]')!
 const sides=group.querySelectorAll<HTMLButtonElement>('button')
 function paint(){
  if(!source||!valid())return
  status.textContent=''
  for(const side of sides)side.setAttribute('aria-pressed',String(side.dataset.side===format))
  if(!format){
   body.innerHTML='<p>Pick your format for three priorities and a warm-up.</p>'
   options.onChange?.()
   return
  }
  const savedChoice=readMatchFocus(source.owner,source.today,format)?.id
  if(stored!==savedChoice)choice=undefined
  stored=savedChoice
  const plan=matchDayPlan(source,format,choice)
  const {skill,priorities,reason,practice,saved}=plan
  const pinned=saved===skill.id
  body.innerHTML=`<div class="tiq-game-heading"><small>${format} · Match focus</small>
    <label><select aria-label="Match focus">${tiqSkills.map(s=>`<option value="${s.id}" ${s.id===skill.id?'selected':''}>${s.skill}</option>`).join('')}</select></label>
    <p>${html(reason)}${practice?` · Last drill ${practice.result.clean}/${practice.result.attempts}`:''}</p></div>
   <ol aria-label="Three priorities">${priorities.map((p,i)=>`<li><b aria-hidden="true">0${i+1}</b><div><strong>${p.label}</strong>${p.cue}</div></li>`).join('')}</ol>
   <div class="tiq-game-warm"><strong>On-court warm-up</strong>${plan.warm}
    ${options.openDrill?'<button class="secondary" type="button" data-game-drill>Open warm-up drill</button>':''}</div>
   <button type="button" class="${pinned?'secondary':''}" data-keep-focus>${pinned?'Clear today’s focus':saved?'Replace today’s focus':'Use for today’s '+format}</button>
   <p>${pinned?'Saved on this device. Review this focus on today’s '+format+' scorecards.':'Save a private prompt for today’s '+format+' scorecards on this device.'}</p>`
  const select=body.querySelector('select')!
  select.onchange=()=>{
   if(!valid()||!select.isConnected)return
   choice=tiqSkills.find(s=>s.id===select.value)?.id
   paint();body.querySelector('select')?.focus({preventScroll:true})
  }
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
