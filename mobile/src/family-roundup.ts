import {events,schoolBoard} from '../../lib/school-dashboard'
import type {FamilyLink} from '../../lib/family-contract'
import {drills} from '../../lib/school-practice'
import {guardianWeek} from './guardian-week'
import {familyReference} from './family-onboarding'
import {bindSnapshot} from './family-snapshot'
import {html} from './html'
import './family-courtside.css'

type Row={title:string;detail:string;order:number;at:number;post?:string;update?:string;entry?:string}
export function familyRows(b:Parameters<typeof guardianWeek>[0],lesson:boolean,now=new Date()):Row[]{
 const w=guardianWeek(b,now)
 if(!w)return []
 const rows:Row[]=[]
 for(const p of b.posts){
  if(!p.starts||!p.cancelled&&Date.parse(p.starts)<w.time||p.cancelled&&p.seen)continue
  const at=Date.parse(p.starts)
  const label=lesson?'Lesson':events[p.topic as keyof typeof events]
  const state=p.cancelled?'Cancelled':!p.answer?'Reply needed':p.answer==='going'?'Going':p.answer==='maybe'?'Maybe':'Out'
  rows.push({order:p.cancelled?0:!p.answer?2:3,at,title:label+' · '+state,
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

// Short-lived, explicit reads only. Do not store coaching data in workspace preferences.
export function bindRoundup(host:HTMLElement,personal:FamilyLink[],visible:string[],
 read:(scope:string)=>Promise<unknown>,open:(id:string,row:Row)=>void){
 const links=personal.filter(l=>l.role==='guardian'&&l.status==='linked'&&visible.includes(l.id))
 if(links.length<2)return
 host.innerHTML=`<details class="family-panel"><summary><span><small>Family schedule</small>All athletes · ${links.length} links</span></summary><div data-family-agenda></div></details>`
 const panel=host.querySelector('details')!
 const agenda=host.querySelector<HTMLElement>('[data-family-agenda]')!
 let offset=0
 const refresh=bindSnapshot(panel,agenda,async(valid,expires)=>{
  const batch=links.slice(offset,offset+6)
  if(!valid())return
  agenda.innerHTML='<p role="status">Checking family schedules…</p>'
  const results:Array<{link:FamilyLink;row:Row}>=[]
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
  results.sort((a,b)=>a.row.order-b.row.order||a.row.at-b.row.at)
  const buttons=results.map(({link,row},i)=>{
   const ref=familyReference(link,personal)
   return `<button type="button" class="secondary family-row" data-agenda-index="${i}">
    <span><small>${html(link.athlete)} · ${html(link.school)}${ref?' · '+html(ref):''}</small>
    <strong>${html(row.title)}</strong><span>${html(row.detail)}</span></span><span aria-hidden="true">›</span></button>`
  })
  agenda.innerHTML=(failures?'<p role="alert">Some schedules could not be verified. Reopen to retry.</p>':'')+
   (!buttons.length&&!failures?'<p>No events or check-ins to review.</p>':'')+buttons.slice(0,5).join('')+
   (buttons.length>5?`<details><summary>Show ${buttons.length-5} more</summary>${buttons.slice(5).join('')}</details>`:'')
  if(links.length>6){
   const pager=document.createElement('button')
   pager.type='button';pager.className='secondary'
   pager.textContent=offset+6<links.length?'Next family links':'Back to first links'
   pager.onclick=()=>{
    if(!valid())return
    offset=offset+6<links.length?offset+6:0
    panel.querySelector('summary')!.focus()
    refresh()
   }
   agenda.prepend(pager)
   const range=document.createElement('p')
   range.textContent='Links '+(offset+1)+'–'+(offset+batch.length)+' of '+links.length
   agenda.prepend(range)
  }
  agenda.querySelectorAll<HTMLButtonElement>('[data-agenda-index]').forEach(btn=>btn.onclick=()=>{
   const {link,row}=results[Number(btn.dataset.agendaIndex)]
   if(valid()&&btn.isConnected&&Date.parse(link.expires)>Date.now())open(link.id,row)
  })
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
