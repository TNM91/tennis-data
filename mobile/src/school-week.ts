import type {SchoolBoard} from '../../lib/school-dashboard'
import {themes,type SessionPlan} from '../../lib/school-practice'
import {squads} from '../../lib/school-match'
import {weekMs,weekSummary} from '../../lib/school-week'
import {profile,short,stamp} from './school-season'
import {html} from './html'

type Open=(kind:'match'|'practice',post:string,focus?:SessionPlan['focus'],handle?:string)=>void

// Keep the short list immediately useful even on a 125-player roster.
function rows(items:string[],visible=3){
 const more=items.length-visible
 return items.slice(0,visible).join('')+(more>0?`<details class="week-more"><summary>Show ${more} more</summary>${items.slice(visible).join('')}</details>`:'')
}
function action(label:string,tip:string,attrs:string){
 return `<button type="button" class="secondary week-action" ${attrs}>
  <span>${label}<span>${tip}</span></span><b aria-hidden="true">›</b></button>`
}
const record=(won:number,lost:number)=>won+'W · '+lost+'L'
const courtBar=(won:number,lost:number)=>`<svg viewBox="0 0 100 5" aria-hidden="true" focusable="false">
 <rect width="100" height="5" rx="2.5" fill="#5077a4"/>
 <rect width="${100*won/(won+lost)}" height="5" rx="2.5" fill="#c5f55e"/>
</svg><span>${won} of ${won+lost} courts won</span>`
const player=(handle:string,caption:string)=>`<details class="week-player" data-week-player="${handle}">
 <summary>${short(handle)}<span>${caption}</span></summary><div></div></details>`

export function weeklyHtml(b:SchoolBoard){
 if(b.role!=='staff'||!b.week||!b.report)throw Error()
 const w=b.week,{squads:teams,here,away,gains,suggestion}=weekSummary(w)
 const now=Date.parse(w.asOf)
 const upcoming=b.posts.filter(p=>!p.cancelled&&p.starts&&Date.parse(p.starts)>now&&Date.parse(p.starts)<=now+weekMs)
 const plan=b.coaching.enabled&&upcoming.find(p=>p.topic==='practice')
 const nextMatch=b.matches.enabled&&upcoming.find(p=>p.topic==='match')
 const performance=b.matches.enabled?`<section class="week-results">
  <small>Team results · Finals</small><div class="week-teams">
   ${teams.map(t=>`<div><h2>${squads[t.squad]}</h2>
    ${t.recent.length?`<strong>${record(t.won,t.lost)}${t.tied?' · '+t.tied+'T':''}</strong>
     ${courtBar(t.sw+t.dw,t.sl+t.dl)}`:'<span>No finals yet</span>'}</div>`).join('')}</div>
  ${w.finals.length?`<details class="week-more"><summary>Final scores · ${w.finals.length}</summary>
    ${w.finals.map(f=>action(squads[f.squad]+' · '+stamp(f.starts),`Singles ${f.sw}–${f.sl} · Doubles ${f.dw}–${f.dl}`,`data-week-match="${f.post}"`)).join('')}</details>`:''}</section>`:''
 const tasks=[
  ...w.pending.map(p=>action(!p.total?'Set up courts':p.remaining?'Review open courts':'Finalize scores',
    stamp(p.starts,true)+(!p.total?' · No lineup':p.remaining?' · '+p.remaining+' unfinished':' · All courts complete'),
    `data-week-match="${p.post}"`)),
  ...w.missed.map(m=>action(short(m.handle)+' · '+m.misses+' missed practices','Check attendance · '+stamp(w.sessions.find(s=>s.post===m.post)!.starts),
   `data-week-roll="${m.post}" data-handle="${m.handle}"`)),
 ]
 const priorities=tasks.length?`<section class="week-tasks"><small>Follow up · ${tasks.length}</small>${rows(tasks)}</section>`:''
 const next=`<section class="season-next">
  <small>Next 7 days</small>
  ${b.coaching.enabled?`<h2>${html(themes[suggestion.focus])}</h2><p>${html(suggestion.reason)}</p>
   ${plan?`<p>Practice · ${stamp(plan.starts!,true)}</p><button type="button" data-week-plan="${plan.id}">Preview practice plan</button>`:
    '<p>No practice scheduled in the next seven days.</p>'}`:''}
  ${nextMatch?action('Next team match',stamp(nextMatch.starts!,true),`data-week-match="${nextMatch.id}"`):
   b.matches.enabled?'<p>No team match scheduled in the next seven days.</p>':''}
 </section>`
 const progress=b.matches.enabled?`<section class="week-progress">
  <small>Player progress</small><h2>Higher win rate · ${gains.length} ${gains.length===1?'player':'players'}</h2>
  <p>Previous week → last 7 days. At least two completed courts in each period.</p>
  ${rows(gains.map(r=>player(r.handle,record(r.previous_wins,r.previous_losses)+' → '+record(r.won,r.lost))))}
  <h2>Doubles partnerships · ${w.pairs.length}</h2>
  <p>Pairs with at least two wins and more wins than losses this week.</p>
  ${rows(w.pairs.map(p=>`<div class="week-pair"><strong>${record(p.won,p.lost)} together</strong>
   ${player(p.a,'Player profile')}${player(p.b,'Player profile')}</div>`),2)}
 </section>`:''
 const attendance=b.coaching.enabled?`<section class="week-roll">
  <small>Practice attendance</small><h2>${here+away?`${here} present · ${away} absent`:'No attendance marked'}</h2>
  <p>${w.sessions.length?'Across '+w.sessions.length+(w.sessions.length===1?' practice.':' practices.'):'No practices this week.'} Unmarked entries don’t count.</p>
  ${rows(w.sessions.map(s=>action(stamp(s.starts,true),s.here+s.away?`${s.here} present · ${s.away} absent`:'No marks yet',`data-week-roll="${s.post}"`)),2)}
 </section>`:''
 return `<header class="school-mast week-mast"><small>${html(b.school)}</small>
  <h1 tabindex="-1">Weekly report</h1><p>Last 7 days · ${stamp(w.asOf,true)}</p></header>
  ${performance}${priorities}${next}${progress}${attendance}`
}

export function bindWeek(host:HTMLElement,b:SchoolBoard,open:Open){
 if(b.role!=='staff'||!b.week||!b.report)throw Error()
 const players=new Map(b.report.players.map(p=>[p.handle,p]))
 const plan=host.querySelector<HTMLButtonElement>('[data-week-plan]')
 if(plan)plan.onclick=()=>open('practice',plan.dataset.weekPlan!,weekSummary(b.week!).suggestion.focus)
 host.querySelectorAll<HTMLButtonElement>('[data-week-match]').forEach(btn=>{
  btn.onclick=()=>open('match',btn.dataset.weekMatch!)
 })
 host.querySelectorAll<HTMLButtonElement>('[data-week-roll]').forEach(btn=>{
  btn.onclick=()=>open('practice',btn.dataset.weekRoll!,undefined,btn.dataset.handle)
 })
 host.querySelectorAll<HTMLDetailsElement>('[data-week-player]').forEach(panel=>{
  panel.ontoggle=()=>{
   const box=panel.querySelector('div')!
   box.innerHTML=panel.open?profile(players.get(panel.dataset.weekPlayer!)!,true):''
  }
 })
}
