import {captainWeek,captainWeeklyReport} from './captain-practice-week'
import type {SupabaseClient} from '@supabase/supabase-js'
import {CapacitorHttp} from '@capacitor/core'
import type {PracticeSeason} from '../../lib/practice-season'
import type {TeamScope} from './team-room-data'
import {html} from './html'

const rate=(n:number,total:number)=>total?Math.round(100*n/total)+'%':'—'
const share=(p:{won:number;total:number})=>rate(p.won,p.total)
const date=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
function report(r:PracticeSeason){
 if(!r.count)return '<p role="status">No records in this range. Mark attendance or save a score in a finished practice to get started.</p>'
 return `<section class="practice-recap">
 <div class="recap-stats"><div><b>${rate(r.present,r.marked)}</b>Attendance</div><div><b>${r.count}</b>Practices</div><div><b>${r.rounds}</b>Scores</div></div>
 ${r.months.map(m=>`<div class="season-month"><span>${date(m.month+'-01').replace(' 1,','')}</span><strong>${m.present} / ${m.marked} present</strong>
 <progress class="season-track" aria-label="Attendance for ${html(m.month)}" value="${m.present}" max="${m.marked}"></progress></div>`).join('')}
 <small>Only marked attendance and saved scores from finished or past sessions count. Linked players only.</small></section>
 ${r.mix?.length?`<section class="tiq-form"><div class="tiq-form-label">Try together next</div>
  <small>Based on scored doubles rounds in this range.</small>
  ${r.mix.map(pair=>`<div><b>${html(pair.name)}</b><small>Opponents ${pair.met}× · Partners ${pair.played}×</small></div>`).join('')}</section>`:''}
 <h2>Partnerships</h2>
 ${r.pairs.map(p=>`<div class="recap-row"><strong>${html(p.name)}</strong><b>${share(p)}</b><small>${p.played} ${p.played===1?'round':'rounds'} · ${p.wins}W ${p.losses}L ${p.ties}T · ${p.won}/${p.total} games won</small></div>`).join('')||'<p>Save a doubles score to see how pairs play together.</p>'}
 <h2>Player progress</h2><p>Games won across singles and doubles. Tap a player to compare the first and second halves of your date range.</p>
 ${r.players.map(p=>`<details><summary><span>${html(p.name)}</span><b>${share(p)}</b></summary>
 <p>${p.marked?p.present+' of '+p.marked+' marked practices attended':'Attendance unmarked'}</p>
 ${p.total?['First','Second'].map((label,i)=>{const h=i?p.late:p.early;return `<div class="recap-row">${label} half<b>${share(h)}</b><small>${h.total?h.won+' of '+h.total+' games won':'No scores'}</small></div>`}).join(''):'<p>No scores</p>'}</details>`).join('')}`
}
export function openPracticeSeason(client:SupabaseClient,owner:string,scope:TeamScope,current:()=>boolean){
 const dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-roll practice-courts practice-season'
 dialog.setAttribute('aria-label','Practice season')
 let closed=false
 const dispose=()=>{closed=true;dialog.remove();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const active=()=>!closed&&current()
 dialog.innerHTML=`<p class="stat-eyebrow">${html(scope.teamName)} · Captain only</p><h1 tabindex="-1" autofocus>Practice season</h1>
 <div data-season></div><button type="button" class="secondary" data-back>Back to practices</button>`
 const panel=dialog.querySelector<HTMLElement>('[data-season]')!
 type Period='season'|'week'|'previous'
 let savedRange:{start:string;end:string}|undefined
 async function load(range?:{start:string;end:string},period:Period='season'){
  panel.innerHTML='<p role="status">Loading practice records…</p>'
  try{
   const session=(await client.auth.getSession()).data.session
   if(!active()||session?.user.id!==owner)throw Error()
   const res=await CapacitorHttp.post({url:'https://www.tenaceiq.com/api/mobile/captain/practices/season',
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
    webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000,
    data:{team:scope.teamName,league:scope.leagueName,flight:scope.flight,...range}})
   if((await client.auth.getSession()).data.session?.user.id!==owner||!active()||res.status!==200||!res.data?.ok||res.data.owner!==owner)throw Error()
   const r:PracticeSeason=res.data.result
   if(range&&(r.start!==range.start||r.end!==range.end))throw Error()
   if(period==='season')savedRange=range
   panel.innerHTML=`<div class="captain-period" role="group" aria-label="Report period">
    ${(['season','week','previous'] as const).map(key=>`<button type="button" class="secondary" data-period="${key}" aria-pressed="${key===period}">${key==='season'?'Season':key==='week'?'This week':'Last week'}</button>`).join('')}
   </div>`+(period==='season'?`<details><summary>${date(r.start)} – ${date(r.end)}</summary>
    <form><label>From<input type="date" name="start" required value="${html(r.start)}" max="${html(r.today)}"></label>
    <label>Through<input type="date" name="end" required value="${html(r.end)}" max="${html(r.today)}"></label>
    <p role="alert"></p><button>Apply dates</button><button type="button" class="secondary" data-reset>Last 12 weeks</button></form></details>
    ${report(r)}`:`<p class="captain-dates">${date(r.start)} – ${date(r.end)}</p>${captainWeeklyReport(r)}`)
   panel.querySelectorAll<HTMLButtonElement>('[data-period]').forEach(button=>button.onclick=()=>{
    if(!active()||!button.isConnected)return
    const next=button.dataset.period as Period
    if(next!==period)void load(next==='season'?savedRange:captainWeek(r.today,next==='previous'),next)
   })
   dialog.querySelector('h1')!.focus({preventScroll:true})
   dialog.scrollTop=0
   if(period!=='season')return
   panel.querySelector('form')!.onsubmit=event=>{
    event.preventDefault()
    const f=new FormData(event.currentTarget as HTMLFormElement),start=String(f.get('start')),end=String(f.get('end'))
    if(start>end||Date.parse(end)-Date.parse(start)>365*86400000){
     panel.querySelector('[role=alert]')!.textContent='Choose up to 366 days with the start on or before the end.'
     return
    }
    void load({start,end})
   }
   panel.querySelector('[data-reset]')!.addEventListener('click',()=>void load())
  }catch{
   if(!active())return
   panel.innerHTML='<p role="alert">Couldn’t load practice records.</p><button>Try again</button>'+ (period==='season'?'':'<button class="secondary" data-season-return>Back to season</button>')
   panel.querySelector('[data-season-return]')?.addEventListener('click',()=>void load(savedRange))
   panel.querySelector('button')!.onclick=()=>void load(range,period)
  }
 }
 dialog.oncancel=e=>{e.preventDefault();dispose()}
 dialog.querySelector('[data-back]')!.addEventListener('click',dispose)
 document.body.append(dialog);dialog.showModal();void load()
 return {dispose,back:dispose,isOpen:()=>!closed}
}
