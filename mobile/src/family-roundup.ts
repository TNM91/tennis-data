import {events,schoolBoard,type Answer} from '../../lib/school-dashboard'
import type {FamilyLink} from '../../lib/family-contract'
import {drills} from '../../lib/school-practice'
import {guardianWeek} from './guardian-week'
import {familyReference} from './family-onboarding'
import {bindSnapshot} from './family-snapshot'
import {familyWeeks,plannerChoice,weeklyPlanner,type PlannerChoice} from './family-planner'
import {html} from './html'
import './family-courtside.css'

type Row={title:string;detail:string;order:number;at:number;post?:string;update?:string;entry?:string;rsvp?:Answer|'pending'}
type Appointment={link:FamilyLink;row:Row}
export type FamilySlot={items:Appointment[];heading:'Same start'|'Shared event'|''}
export function familyRows(b:Parameters<typeof guardianWeek>[0],lesson:boolean,now=new Date()):Row[]{
 const w=guardianWeek(b,now)
 if(!w)return []
 const rows:Row[]=[]
 for(const p of b.posts){
  if(!p.starts||!p.cancelled&&Date.parse(p.starts)<w.time||p.cancelled&&p.seen)continue
  const at=Date.parse(p.starts)
  const label=lesson?'Lesson':events[p.topic as keyof typeof events]
  const state=p.cancelled?'Cancelled':!p.answer?'RSVP':p.answer==='going'?'Going':p.answer==='maybe'?'Maybe':'Out'
  rows.push({order:p.cancelled?0:!p.answer?2:3,at,title:label+' · '+state,rsvp:p.cancelled?undefined:p.answer??'pending',
   detail:new Date(at).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}),post:p.id})
 }
 for(const {item,at} of w.review)rows.push({order:1,title:'Review check-in',detail:drills[item.drill],at,entry:item.post})
 for(const {item,at} of w.recent){
  if(item.followUp?.allowed&&!item.followUp.report&&item.drill!=='none')
   rows.push({order:3,title:'Assigned drill',detail:drills[item.drill],at,entry:item.post})
 }
 const news=b.posts.find(p=>!p.starts&&!p.seen&&!p.cancelled)
 if(!lesson&&news)rows.push({order:2,title:'Team update',detail:'Read and acknowledge',at:Date.parse(news.posted),update:news.id})
 for(const {item,at,title} of w.feedback)if(!rows.some(row=>row.entry===item.post))
  rows.push({order:4,title:'Coach feedback',detail:title,at,entry:item.post})
 return rows
}

// We have start times only. Two athletes attending the same team post share one event.
export function familySlots(results:Appointment[]):FamilySlot[]{
 const starts=new Map<number,Appointment[]>()
 const slots:Appointment[][]=[]
 const ordered=[...results].sort((a,b)=>a.row.order-b.row.order||a.row.at-b.row.at||
  a.link.school.localeCompare(b.link.school)||a.link.id.localeCompare(b.link.id))
 for(const item of ordered){
  const {row}=item
  const active=row.post&&row.rsvp&&row.rsvp!=='out'
  const slot=active?starts.get(row.at):undefined
  if(slot)slot.push(item)
  else{
   const next=[item]
   slots.push(next)
   if(active)starts.set(row.at,next)
  }
 }
 return slots.map(items=>{
  const distinct=items.some(item=>item.row.post!==items[0].row.post)
  return {items,heading:distinct?'Same start':items.length>1?'Shared event':''}
 })
}

function agendaList(agenda:HTMLElement,results:Appointment[],personal:FamilyLink[],choice:PlannerChoice,
 valid:()=>boolean,open:(id:string,row:Row)=>void){
 const slots=familySlots(results)
 const pending=results.filter(item=>item.row.rsvp==='pending').length
 const weeks=familyWeeks(slots,new Date())
 const hasDates=weeks.length>1||weeks[0].days.some(day=>day.slots.length)
 if(!hasDates||!pending&&choice.view==='replies')choice.view='all'
 const list=document.createElement('div')
 const render=()=>{
  const targets:Appointment[]=[]
  const group=({items,heading}:FamilySlot)=>{
   const shown=choice.view==='replies'?items.filter(item=>item.row.rsvp==='pending'):items
   if(!shown.length)return ''
   const when=html(choice.view==='week'
    ?new Date(items[0].row.at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'})
    :items[0].row.detail)
   const rows=shown.map(item=>{
    const {link,row}=item
    const ref=familyReference(link,personal)
    const index=targets.push(item)-1
    return `<button type="button" class="secondary family-row" data-agenda-index="${index}"${heading?` aria-description="${html(row.detail)}"`:''}>
     <span><small>${html(link.athlete)}${ref?' · '+html(ref):''}<br>${html(link.school)}</small>
     <strong>${html(row.title)}</strong>${heading?'':`<span>${when}</span>`}</span><span aria-hidden="true">›</span></button>`
   }).join('')
   if(!heading)return rows
   const hidden=items.length-shown.length
   return `<div class="family-start" role="group" aria-label="${heading} · ${when}">
    <div class="family-slot-title"><strong>${heading}</strong><span>${when}</span></div>
    ${rows}${hidden?`<small>${hidden} already answered at this time</small>`:''}</div>`
  }
  if(choice.view==='week'){
   list.innerHTML=weeklyPlanner(weeks,choice,group)
   list.querySelectorAll<HTMLButtonElement>('[data-planner-offset],[data-planner-day]').forEach(btn=>btn.onclick=()=>{
    if(!valid()||!btn.isConnected||btn.disabled)return
    const {plannerDay,plannerOffset}=btn.dataset
    if(plannerOffset!==undefined)choice.offset=Number(plannerOffset)
    choice.day=plannerDay===undefined?-1:Number(plannerDay)
    render()
    list.querySelector<HTMLElement>(plannerDay===undefined?'.fp-range [role=status]':'[data-planner-day][aria-pressed=true]')?.focus({preventScroll:true})
   })
  }else{
   const groups=slots.map(group).filter(Boolean)
   // Keep the whole time slot together at the disclosure boundary.
   list.innerHTML=groups.slice(0,5).join('')+(groups.length>5?`<details><summary>Show ${groups.length-5} more</summary>${groups.slice(5).join('')}</details>`:'')
  }
  list.querySelectorAll<HTMLButtonElement>('[data-agenda-index]').forEach(btn=>btn.onclick=()=>{
   if(!valid()||!btn.isConnected)return
   const {link,row}=targets[Number(btn.dataset.agendaIndex)]
   if(Date.parse(link.expires)>Date.now())open(link.id,row)
  })
 }
 if(hasDates){
  const filters=document.createElement('div')
  filters.className='family-toggle'
  filters.setAttribute('role','group')
  filters.setAttribute('aria-label','Filter family schedule')
  const option=(view:PlannerChoice['view'],title:string)=>{
   const button=document.createElement('button')
   button.type='button'
   button.textContent=title
   if(view==='replies'){
    const badge=document.createElement('span')
    badge.textContent=String(pending)
    button.append(badge)
    button.setAttribute('aria-label','Reply needed · '+pending)
   }
   button.setAttribute('aria-pressed',String(choice.view===view))
   button.onclick=()=>{
    if(!valid()||!button.isConnected||choice.view===view)return
    choice.view=view
    filters.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
    render()
   }
   filters.append(button)
  }
  option('all','All')
  option('week','Week')
  if(pending)option('replies','Reply')
  agenda.append(filters)
 }
 agenda.append(list)
 render()
}

// Short-lived, explicit reads only. Do not store coaching data in workspace preferences.
export function bindRoundup(host:HTMLElement,personal:FamilyLink[],visible:string[],
 read:(scope:string)=>Promise<unknown>,open:(id:string,row:Row)=>void){
 const links=personal.filter(l=>l.role==='guardian'&&l.status==='linked'&&visible.includes(l.id))
 if(!links.length||links.length===1&&personal.length>1)return
 host.innerHTML=`<details class="family-panel"><summary><span><small>Family schedule</small>${links.length===1?'Events & replies':'All athletes · '+links.length+' links'}</span></summary><div data-family-agenda></div></details>`
 const panel=host.querySelector('details')!
 const agenda=host.querySelector<HTMLElement>('[data-family-agenda]')!
 let offset=0
 let choice=plannerChoice()
 const refresh=bindSnapshot(panel,agenda,async(valid,expires)=>{
  const batch=links.slice(offset,offset+6)
  if(!valid())return
  agenda.innerHTML='<p role="status">Checking family schedules…</p>'
  const results:Appointment[]=[]
  let failures=0,index=0
  const worker=async()=>{
   while(index<batch.length&&valid()){
    const link=batch[index++]
    if(Date.parse(link.expires)<=Date.now()){failures++;continue}
    try{
     const board=schoolBoard(await read(link.id),link.id,'guardianActivity')
     if(board.role!=='guardian'||Date.parse(board.expires)<=Date.now())throw Error()
     if(!valid())return
     expires(link.expires)
     expires(board.expires)
     for(const row of familyRows(board,!!link.lesson))results.push({link,row})
    }catch{failures++}
   }
  }
  await Promise.all([worker(),worker()])
  if(!valid())return
  agenda.innerHTML=(failures?'<p role="alert">Some schedules could not be verified. Reopen to retry.</p>':'')+
   (!results.length&&!failures?'<p>No events or check-ins to review.</p>':'')
  if(results.length)agendaList(agenda,results,personal,choice,valid,open)
  if(links.length>6){
   const pager=document.createElement('button')
   pager.type='button';pager.className='secondary'
   pager.textContent=offset+6<links.length?'Next family links':'Back to first links'
   pager.onclick=()=>{
    if(!valid())return
    offset=offset+6<links.length?offset+6:0
    choice=plannerChoice()
    panel.querySelector('summary')!.focus()
    refresh()
   }
   agenda.prepend(pager)
   const range=document.createElement('p')
   range.textContent='Links '+(offset+1)+'–'+(offset+batch.length)+' of '+links.length
   agenda.prepend(range)
  }
 })
 return (scope:string)=>{
  if(!panel.isConnected||!panel.open||!links.slice(offset,offset+6).some(l=>l.id===scope))return
  // Keep a guardian's place when the agenda is being read.
  if(agenda.querySelector('[data-family-reload]'))return
  const notice=document.createElement('button')
  notice.type='button';notice.dataset.familyReload='';notice.className='secondary family-reload'
  notice.textContent='New family update · Refresh'
  notice.onclick=()=>{if(notice.isConnected){panel.querySelector('summary')!.focus();refresh()}}
  agenda.prepend(notice)
 }
}
