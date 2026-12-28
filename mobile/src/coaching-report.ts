import {schoolBoard,type SchoolBoard} from '../../lib/school-dashboard'
import {drills,medals,cues,type Participant,type Practice,type DrillUpdate,type Rep} from '../../lib/school-practice'
import {bindSnapshot} from './family-snapshot'
import {html} from './html'

type Result=Rep&{followUp?:DrillUpdate|null}
type Session={starts:string;item:Result}
const time=(s:string)=>new Date(s).toLocaleDateString(undefined,{month:'short',day:'numeric'})
export function practiceProgress(source:Session[]){
 const rows=[...source].sort((a,b)=>Date.parse(b.starts)-Date.parse(a.starts))
 const completed=rows.filter(r=>r.item.followUp?.report==='done')
 const earned=rows.filter(r=>r.item.medal!=='none')
 const present=rows.filter(r=>r.item.attendance==='present').length
 const marked=rows.filter(r=>r.item.attendance!=='unmarked').length
 const pending=rows.find(({item:m})=>m.drill!=='none'&&m.followUp?.allowed&&!m.followUp.report)
 const help=rows.find(({item:m})=>m.followUp?.report==='help'&&!m.followUp.response)
 const assigned=rows.find(({item:m})=>m.drill!=='none'&&!m.followUp?.report)
 const last=rows.find(r=>r.item.cue!=='none')
 const cue=last?cues[last.item.cue]:''
 const next=help?'Ask for a demo · '+drills[help.item.drill]:pending?'Try '+drills[pending.item.drill]:
  assigned?'Assigned drill · '+drills[assigned.item.drill]:last?cue:
  completed.length?'Repeat '+drills[completed[0].item.drill]:'Your next drill will appear here.'
 const half=Math.floor(rows.length/2)
 const count=(sessions:Session[])=>sessions.filter(r=>r.item.followUp?.report==='done').length
 return {completed:completed.length,present,marked,earned,next,trend:half>=2?
  `Drills completed · Last ${half} sessions: ${count(rows.slice(0,half))}. Previous ${half}: ${count(rows.slice(half,half*2))}.`:'',cue}
}
function report(rows:Session[]){
 if(!rows.length)return '<p>Progress will appear after a shared practice.</p>'
 const s=practiceProgress(rows)
 return `<p>Recent sessions · ${rows.length}</p><dl class="family-stats">
  <div><dt>Attended</dt><dd>${s.marked?s.present+'/'+s.marked:'—'}</dd></div>
  <div><dt>Drills done</dt><dd>${s.completed}</dd></div><div><dt>Awards</dt><dd>${s.earned.length}</dd></div></dl>
  ${s.trend?`<p>${html(s.trend)}</p>`:''}
  ${s.earned.slice(0,3).map(r=>`<p class="family-honor">★ ${medals[r.item.medal]} · ${html(time(r.starts))}</p>`).join('')}
  <small>Next focus</small><strong>${html(s.next)}</strong>${s.cue&&s.cue!==s.next?`<p>${html(s.cue)}</p>`:''}`
}
export function guardianProgress(board:SchoolBoard){
 if(!board.guardianActivity||!board.coaching.shared||board.role!=='guardian')return ''
 const items=board.guardianActivity.items
 const rows=board.coaching.recent.flatMap(({post,starts})=>{
  const item=items.find(r=>r.post===post)
  return item&&Date.parse(starts)<=Date.now()?[{starts,item}]:[]
 })
 return `<details class="family-panel" data-player-report><summary>Player progress</summary>${report(rows)}</details>`
}

type Task={rank:number;starts:string;post:string;handle?:string;title:string;detail:string}
function followUp(m:Participant,practice:Practice,now:number):Task|undefined{
 const u=m.followUp
 const base={post:practice.post,handle:m.handle??undefined,starts:practice.starts,
  detail:[m.hint,m.code,time(practice.starts)].filter(Boolean).join(' · ')}
 if(u?.allowed&&u.report&&!u.response)return {...base,rank:u.report==='help'?0:1,title:u.report==='help'?'Demo requested':'Review check-in'}
 if(u?.allowed&&!u.report&&m.drill!=='none'&&now-Date.parse(practice.starts)>=7*86400000)
  return {...base,rank:2,title:'Check-in outstanding · 7+ days'}
 if(m.attendance==='away')return {...base,rank:3,title:'Missed practice'}
 return undefined
}
export function coachTasks(practices:Practice[],now=Date.now()){
 return practices.flatMap(p=>p.members.flatMap(m=>followUp(m,p,now)??[]))
  .sort((a,b)=>a.rank-b.rank||Date.parse(a.starts)-Date.parse(b.starts))
}

export function coachingPanel(b:SchoolBoard){
 if(!b.coaching.enabled||b.role==='guardian'||b.role==='athlete'&&!b.coaching.shared)return ''
 return `<details class="family-panel" data-coach-report><summary>${b.role==='staff'?'Coach follow-up':'Player progress'}</summary>
  <div data-summary></div></details>`
}
export function bindReport(root:HTMLElement,b:SchoolBoard,read:(post:string)=>Promise<unknown>,go:(post:string,handle?:string)=>void){
 const panel=root.querySelector<HTMLDetailsElement>('[data-coach-report]')
 if(!panel)return
 const view=panel.querySelector<HTMLElement>('[data-summary]')!
 bindSnapshot(panel,view,async(live,expires)=>{
  expires(b.expires)
  if(!live())return
  view.innerHTML='<p role="status">Checking shared practices…</p>'
  const sessions:Practice[]=[]
  const recent=b.coaching.recent.filter(p=>Date.parse(p.starts)<=Date.now())
   .sort((a,c)=>Date.parse(c.starts)-Date.parse(a.starts)).slice(0,6)
  try{
   for(const {post} of recent){
    if(!live())return
    const fresh=schoolBoard(await read(post),b.scope,'practice')
    const d=fresh.coaching.detail
    if(fresh.role!==b.role||!fresh.coaching.enabled||!d||d.post!==post||
       fresh.role!=='staff'&&!fresh.coaching.shared||Date.parse(fresh.expires)<=Date.now())throw Error()
    expires(fresh.expires)
    if(d.started)sessions.push(d)
   }
   if(!live())return
   if(b.role==='athlete'){
    view.innerHTML=report(sessions.flatMap(d=>d.members.map(item=>({item,starts:d.starts}))))
    return
   }
   const tasks=coachTasks(sessions)
   const replies=b.posts.filter(p=>p.starts&&!p.cancelled&&Date.parse(p.starts)>Date.now()&&p.totals)
   const pending=replies.flatMap(p=>{
    const t=p.totals!
    const waiting=(b.students??0)-t.going-t.maybe-t.out
    return waiting>0?[`<button type="button" class="secondary family-row" data-follow-replies="${p.id}"><span>Awaiting ${waiting} · ${html(time(p.starts!))}</span><span aria-hidden="true">›</span></button>`]:[]
   })
   const rows=tasks.map((t,i)=>`<button type="button" class="secondary family-row" data-follow-index="${i}">
     <span><strong>${html(t.title)}</strong><span>${html(t.detail)}</span></span><span aria-hidden="true">›</span></button>`)
   view.innerHTML=`<p>${sessions.length===1?'1 shared session':sessions.length?'Last '+sessions.length+' shared sessions':'No recent shared sessions'} · ${tasks.length} follow-up${tasks.length===1?'':'s'}</p>
    ${rows.slice(0,4).join('')}${rows.length>4?`<details><summary>Show ${rows.length-4} more</summary>${rows.slice(4).join('')}</details>`:''}
    ${pending.join('')}${!rows.length&&!pending.length?'<p>All caught up.</p>':''}`
   view.querySelectorAll<HTMLButtonElement>('[data-follow-index]').forEach(btn=>btn.onclick=()=>{
    const t=tasks[Number(btn.dataset.followIndex)]
    if(live()&&btn.isConnected)go(t.post,t.handle)
   })
   view.querySelectorAll<HTMLButtonElement>('[data-follow-replies]').forEach(btn=>btn.onclick=()=>{
    if(!live()||!btn.isConnected)return
    const event=root.querySelector<HTMLElement>(`[data-post="${btn.dataset.followReplies}"]`)
    event?.focus({preventScroll:true});event?.scrollIntoView({block:'center'})
   })
  }catch{if(live())view.innerHTML='<p role="status">Couldn’t confirm access. Reopen to try again.</p>'}
 })
}
