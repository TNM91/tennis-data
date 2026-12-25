import {schoolDevelopment} from './tiq-decisions'
import type {SchoolBoard} from '../../lib/school-dashboard'
import {seasonFocus,type SeasonPlayer,type SeasonReport} from '../../lib/school-season'
import {drills,medals,themes,type SessionPlan} from '../../lib/school-practice'
import {squads} from '../../lib/school-match'
import {html} from './html'

type Focus=SessionPlan['focus']
type Open=(target:'practice'|'match',post:string,focus?:Focus)=>void
export const short=(id:string)=>id.slice(0,8).toUpperCase()
export const stamp=(s:string,time=false)=>html(new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',
 ...(time?{hour:'numeric',minute:'2-digit'}:{})}))
const wl=(w:number,l:number)=>w+l?w+'W · '+l+'L':'—'
const split=(s:{sw:number;sl:number;dw:number;dl:number})=>`<div class="season-split">
 <span>Singles <b>${wl(s.sw,s.sl)}</b></span><span>Doubles <b>${wl(s.dw,s.dl)}</b></span></div>`

export function seasonLink(b:SchoolBoard){
 if(!b.matches.enabled&&!b.coaching.enabled)return ''
 const record=b.matches.season.map(t=>squads[t.squad]+' '+t.won+'–'+t.lost+(t.tied?'–'+t.tied:'')).join(' · ')
 return `<button class="secondary season-link" data-season type="button"><span>Season hub
  <span>${record||(b.role==='staff'?'Team progress & practice ideas':'Your season at a glance')}</span></span><b aria-hidden="true">›</b></button>`
}

function teams(b:SchoolBoard){
 if(!b.matches.enabled)return ''
 if(!b.report!.teams.length)return '<section><small>Team results</small><h2>Season starts here</h2><p>Varsity and JV records appear after the first match is finalized.</p></section>'
 return `<section class="season-results"><small>Team results · Final matches</small>
  ${b.report!.teams.map(t=>{
   const total=b.matches.season.find(r=>r.squad===t.squad)!
   return `<div class="season-squad">
    <div class="season-row"><h2>${squads[t.squad]}</h2><strong>${total.won}W · ${total.lost}L${total.tied?' · '+total.tied+'T':''}</strong></div>
    ${split(t)}
    <details><summary>Recent scores · ${t.recent.length}</summary>${t.recent.map(r=>`<button type="button" class="secondary" data-season-final="${r.post}">
     <span>${stamp(r.starts)}</span><b>${r.won===r.lost?'Tie':r.won>r.lost?'Win':'Loss'} · ${r.won}–${r.lost}</b><span aria-hidden="true">›</span></button>`).join('')}</details></div>`
  }).join('')}</section>`
}

function formRecent(form:string){
 if(!form)return '<p>Individual scores appear after a final result.</p>'
 const last=form.slice(0,5)
 const wins=(s:string)=>s.split('W').length-1
 if(last.length===1)return `<p>Latest result · <strong>${last==='W'?'Win':'Loss'}</strong></p>`
 return `<div class="season-form"><p>Last ${last.length} courts · Latest first</p>
  <div>${Array.from(last,s=>`<b class="${s==='W'?'is-win':''}" aria-label="${s==='W'?'Win':'Loss'}">${s}</b>`).join('')}</div>
  ${form.length===10?`<p>Wins in five courts · ${wins(last)} now, ${wins(form.slice(5))} previously</p>`:''}</div>`
}
export function profile(p:SeasonPlayer,staff:boolean){
 const r=p.results,t=p.training
 return `${r?`<div class="season-profile"><small>Court record</small>${split(r)}${formRecent(r.form)}
   ${schoolDevelopment(r)}
   ${staff&&r.pairs.length?`<h3>Most played partners</h3>${r.pairs.map(pair=>`<div class="season-row">
    <span>${short(pair.partner)}</span><strong>${wl(pair.won,pair.lost)}</strong></div>`).join('')}`:''}</div>`:''}
  ${t?`<div class="season-profile"><small>Practice · Last 14 days</small>
    <p>${t.here+t.away?`${t.here} attended · ${t.away} missed`:'No attendance marked yet.'}</p>
    ${t.medal?`<div class="school-honor"><small>${t.awards===1?'Player award':'Latest of '+t.awards+' awards'}</small><h2>${medals[t.medal]}</h2></div>`:''}
    ${t.drill?`<p>Latest drill · <strong>${html(drills[t.drill])}</strong></p>
     ${staff?'':`<button class="secondary" type="button" data-season-drill="${t.practice}">Review assigned drill</button>`}`:''}</div>`:''}`
}
function coachRoster(report:SeasonReport){
 const flagged=report.players.filter(p=>(p.training?.away??0)>=2).length
 return `<section class="season-roster school-roll"><small>Player development</small>
  <h2>${report.players.length?`${report.players.length} shared ${report.players.length===1?'profile':'profiles'}`:'No shared profiles yet'}</h2>
  ${!report.players.length?'<p>Profiles appear when all linked guardians allow practice or match records.</p>':`
   ${flagged?`<button class="secondary" type="button" aria-pressed="false" data-season-away>2+ absences · ${flagged}</button>
    <p>Past 14 days. Only marked absences count.</p>`:''}
   <label>Find an athlete<input type="search" data-season-find maxlength="8" placeholder="Player code or account hint" autocomplete="off" spellcheck="false"></label>
   <div data-season-picker></div><div data-season-player></div>`}
  </section>`
}

function nextPlan(b:SchoolBoard){
 if(!b.coaching.enabled)return ''
 const suggestion=seasonFocus(b.report!.teams)
 const next=b.posts.find(p=>p.topic==='practice'&&p.starts&&!p.cancelled)
 return `<section class="season-next"><small>Practice idea</small><h2>${html(themes[suggestion.focus])}</h2><p>${html(suggestion.reason)}</p>
  ${next?`<p>Next practice · ${stamp(next.starts!,true)}</p>
   <button type="button" data-season-plan="${next.id}">Preview practice plan</button>`:
   '<p>Preview this focus once a practice is on the schedule.</p>'}</section>`
}

export function seasonHtml(b:SchoolBoard,athlete:string){
 const report=b.report!,staff=b.role==='staff'
 const family=report.players[0]
 return `<header class="school-mast season-mast"><small>${html(b.school)}</small><h1 tabindex="-1">Season hub</h1>
  <p>${staff?'Coach overview':b.role==='guardian'?'Athlete · '+html(athlete):'Your progress'}</p></header>
  ${staff?`<button type="button" class="secondary season-link week-link" data-week><span>Weekly coaching report
   <span>Last 7 days & what’s next</span></span><b aria-hidden="true">›</b></button>`+teams(b)+nextPlan(b)+coachRoster(report):`
   <section class="season-personal" aria-label="Athlete progress">
    ${family?profile(family,false):'<p>Individual records are off. Each linked guardian can review sharing in Access.</p>'}
    ${(b.matches.enabled&&!b.matches.shared)||(b.coaching.enabled&&!b.coaching.shared)?
     '<button type="button" class="secondary" data-season-access>Review access</button>':''}
   </section>${teams(b)}`}`
}

export function bindSeason(host:HTMLElement,b:SchoolBoard,open:Open,access:()=>void){
 const report=b.report!
 host.querySelectorAll<HTMLButtonElement>('[data-season-final]').forEach(btn=>{
  btn.onclick=()=>open('match',btn.dataset.seasonFinal!)
 })
 const plan=host.querySelector<HTMLButtonElement>('[data-season-plan]')
 if(plan)plan.onclick=()=>open('practice',plan.dataset.seasonPlan!,seasonFocus(report.teams).focus)
 const drill=host.querySelector<HTMLButtonElement>('[data-season-drill]')
 if(drill)drill.onclick=()=>open('practice',drill.dataset.seasonDrill!)
 const review=host.querySelector<HTMLButtonElement>('[data-season-access]')
 if(review)review.onclick=access
 const search=host.querySelector<HTMLInputElement>('[data-season-find]')
 if(!search)return
 const filter=host.querySelector<HTMLButtonElement>('[data-season-away]')
 const picker=host.querySelector<HTMLElement>('[data-season-picker]')!
 const panel=host.querySelector<HTMLElement>('[data-season-player]')!
 const populate=()=>{
  const query=search.value.trim().toUpperCase()
  const rows=report.players.filter(p=>(filter?.ariaPressed!=='true'||(p.training?.away??0)>=2)&&
   (short(p.handle!).includes(query)||p.hint!.toUpperCase().startsWith(query)))
  picker.innerHTML=rows.length?`<label>Athlete<select>${rows.map(p=>`<option>${short(p.handle!)} · ${html(p.hint)}</option>`).join('')}</select></label>`:
    '<p role="status">No matching athlete.</p>'
  const select=picker.querySelector('select')
  if(!select){panel.replaceChildren();return}
  const show=()=>{panel.innerHTML=profile(rows[select.selectedIndex],true)}
  select.onchange=show
  show()
 }
 if(filter)filter.onclick=()=>{filter.ariaPressed=String(filter.ariaPressed!=='true');populate()}
 search.oninput=populate
 populate()
}
