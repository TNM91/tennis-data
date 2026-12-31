import {clearMatchFocus} from './tiq-match-focus'
import {clearSkillMonths} from './skill-month'
import {developmentKey,syncKey,partnerNoteKey,reviewKey,takeawayKey,hitPlansKey} from './tiq-progress-keys'
import {localCalendarDate} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import {medalHtml} from './practice-awards'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {practiceGoals} from './practice-goal'
import {drillHistoryKey,readDrillEvidence,savedDrillChallenge} from './drill-progress'
import {html} from './match-details'

export const monthlyMedal={id:'monthly',tier:'Monthly',name:'Court Champion'} as const
type Goal={month:string;target:number;days:number[]}
type RecordBook={goal?:Goal;wins:Record<string,number>}
const key=(owner:string)=>'practice-month:v1:'+owner
const monthKey=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[012])$/.test(value)
const monthName=(month:string)=>new Date(month+'-01T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'})
const validDay=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=1&&n<=31
function read(owner:string):RecordBook{
 const book:RecordBook={wins:{}}
 try{
  const saved=JSON.parse(localStorage.getItem(key(owner))||'{}')
  for(const [month,target] of Object.entries(saved.wins??{}))if(monthKey(month)&&validDay(target))book.wins[month]=target
  const g=saved.goal
  if(monthKey(g?.month)&&validDay(g.target)&&Array.isArray(g.days))
   book.goal={month:g.month,target:g.target,days:g.days.filter(validDay)}
 }catch{ /* A missing or unreadable record starts empty. */ }
 return book
}
function save(owner:string,book:RecordBook){
 try{localStorage.setItem(key(owner),JSON.stringify(book));return true}catch{return false}
}
export function clearMonthlyGoal(owner:string){
 try{
  localStorage.removeItem(key(owner))
  localStorage.removeItem(developmentKey(owner))
  clearSkillMonths(owner)
  localStorage.removeItem('tiq:monthly-medals:'+owner)
  clearMatchFocus(owner)
  localStorage.removeItem(hitPlansKey(owner))
  localStorage.removeItem(syncKey(owner))
  for(let i=localStorage.length-1;i>=0;i--){
   const k=localStorage.key(i)
   if(k?.startsWith('tiq:active-days:'+owner+':')||k?.startsWith(takeawayKey(owner,''))||
     k?.startsWith(partnerNoteKey(owner,''))||k?.startsWith(reviewKey(owner,'')))localStorage.removeItem(k)
  }
 }catch{ /* Storage unavailable. */ }
}

export function monthlyGoal(owner:string,history:TrainingSession[],now=new Date()){
 const book=read(owner),today=localCalendarDate(now),month=today.slice(0,7)
 const previous=localCalendarDate(new Date(now.getFullYear(),now.getMonth()-1,1)).slice(0,7)
 const end=new Date(now.getFullYear(),now.getMonth()+1,0).getDate()
 const goal=book.goal?.month===month?book.goal:undefined
 const days=new Set(goal?.days.filter(day=>day<=now.getDate()))
 const prior=new Set<number>()
 let complete=history.length<80
 for(const row of history){
  const date=new Date(row.completedAt)
  if(row.playerUserId!==owner||!(date<=now))continue
  const day=localCalendarDate(date)
  if(day.startsWith(month))days.add(date.getDate())
  if(day.startsWith(previous))prior.add(date.getDate())
  if(day<previous+'-01')complete=true
 }
 const count=days.size
 const max=count+end-now.getDate()+(days.has(now.getDate())?0:1)
 const suggested=Math.min(max,Math.max(count+1,complete&&prior.size?prior.size+1:4))
 const won=book.wins[month]
 const target=won??goal?.target
 const earned=Boolean(won||target&&count>=target)
 const set=(value:number)=>{
  if(earned||!validDay(value)||value<=count||value>max)return false
  return save(owner,{wins:book.wins,goal:{month,target:value,days:[...days]}})
 }
 const record=()=>{
  if(!target)return false
  if(count===goal?.days.length&&(!earned||won))return false
  if(earned)book.wins[month]=target
  return save(owner,{goal:{month,target,days:[...days]},wins:book.wins})&&earned&&!won
 }
 return {month,count,max,suggested,prior:complete?prior.size:undefined,target,earned,record,set,wins:book.wins,
  todayLogged:days.has(now.getDate()),days,owner,history,now}
}

type State=ReturnType<typeof monthlyGoal>
export function goalDrill({owner,history,now}:State){
 const latest=history.filter(row=>row.playerUserId===owner&&Date.parse(row.completedAt)<=now.getTime())
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))[0]
 const last=latest&&LEVEL_UP_CARDS.find(card=>card.id===drillHistoryKey(latest))
 const card=last??LEVEL_UP_CARDS.find(item=>item.id==='wall-rally-rhythm')!
 const evidence=last&&readDrillEvidence(last,latest)
 const step=evidence&&savedDrillChallenge([latest,...history],card,practiceGoals(owner).get(latest.id))
 const pressure=(step?.version??evidence?.version)==='pressure'
 return {cardId:card.id,title:card.title,pressure,cue:step?.advance?'You hit 7/10 or better in two rounds. Try adding pressure.':step?.direction??card.cue}
}
export type GoalDrill=ReturnType<typeof goalDrill>
export function goalProgress(state:State,showDrill=true){
 const {target,earned,count,month}=state
 if(!target)return ''
 const drill=showDrill&&!earned?goalDrill(state):null
 return `<div class="monthly-progress" data-earned="${earned}">
   ${medalHtml({...monthlyMedal,tier:earned?'Monthly':''})}
   <div><small>${monthName(month)}</small><h4>${earned?'Court Champion earned':'Practice goal'}</h4></div>
   <progress aria-label="Monthly practice days" max="${target}" value="${Math.min(count,target)}"></progress>
   <p>${earned?count+' practice '+(count===1?'day':'days')+' · Goal of '+target+' met':count+' of '+target+' practice '+(target===1?'day':'days')+' · '+(target-count)+' to go'}</p>
   ${drill?`<div class="goal-drill">
     <small>${state.todayLogged?'Today logged · Up next':'Next practice'}</small>
     <strong>${html(drill.title)}</strong>
     <p>${html(drill.cue)}</p>
     <button type="button" data-progress-control="goal-drill" data-card="${html(drill.cardId)}" data-history-version="${drill.pressure?'pressure':'control'}">Open drill<span class="sr-only"> ${html(drill.title)}</span></button>
   </div>`:''}
 </div>`
}

export function mountMonthlyGoal(host:HTMLElement,owner:string,rows:TrainingSession[],active:()=>boolean,open:(button:HTMLButtonElement,pick:GoalDrill)=>void){
 const draw=(edit=false,notice='')=>{
  const state=monthlyGoal(owner,rows)
  state.record()
  const {target,count,prior,earned,month,max,suggested,wins}=state
  const past=Object.keys(wins).filter(key=>key<month).sort().reverse()
  const canSet=max>count&&!earned
  const editing=canSet&&(!target||edit)
  host.innerHTML=`${goalProgress(state,!editing)}
   ${!target?`<h4>Court Champion · ${monthName(month)}</h4>`:''}
   ${editing?`<p>${prior?'Last month you practiced on '+prior+' '+(prior===1?'day':'days')+'. ':''}${count} ${count===1?'day':'days'} logged this month. Reach your goal to earn Court Champion.</p>
   <label>Practice days this month<span data-goal-picker><select data-days>${Array.from({length:max-count},(_,i)=>{
    const n=count+i+1
    return `<option value="${n}" ${n===(target&&target<=max?target:suggested)?'selected':''}>${n} ${n===1?'day':'days'}</option>`
   }).join('')}</select></span></label>
   <button type="button" class="secondary" data-save-goal>${target?'Save changes':'Set monthly goal'}</button>
   ${target?'<button type="button" class="secondary" data-cancel-goal>Cancel</button>':''}`
   :canSet?'<button type="button" class="secondary" data-edit-goal>Adjust goal</button>':earned?'':'<p>Set a new goal next month.</p>'}
   <p role="status" tabindex="-1">${notice}</p>
   ${past.length?`<details><summary>Past monthly medals (${past.length})</summary><ul>${past.map(m=>`<li>${monthName(m)} · ${wins[m]} ${wins[m]===1?'day':'days'}</li>`).join('')}</ul></details>`:''}
   <small>Goals and medals saved on this device.</small>`
  const status=host.querySelector<HTMLElement>('[role=status]')!
  const select=host.querySelector<HTMLSelectElement>('[data-days]')
  host.onclick=event=>{
   if(!active()||!host.isConnected||!(event.target instanceof Element))return
   const button=event.target.closest('button')
   if(!button)return
   if(button.dataset.progressControl==='goal-drill'){
    open(button,goalDrill(state))
   }else if(button.hasAttribute('data-save-goal')){
    const fresh=monthlyGoal(owner,rows)
    if(fresh.month!==month||fresh.count!==count||fresh.target!==target){draw(false,'Your progress changed. Check your goal again.');return}
    if(!fresh.set(Number(select?.value))){status.textContent='Couldn’t save this goal on your device. Try again.';return}
    draw(false,'Monthly goal saved.')
   }else if(button.hasAttribute('data-edit-goal'))draw(true)
   else if(button.hasAttribute('data-cancel-goal')){draw();host.querySelector<HTMLElement>('[data-edit-goal]')?.focus()}
  }
  if(edit)select?.focus()
  if(notice)status.focus()
 }
 draw()
}
