import type {SchoolBoard} from '../../lib/school-dashboard'
import {scoreLine,squads} from '../../lib/school-match'
import {coverOptions,eligible,groups,type Group,type Roster,type SquadAction} from '../../lib/school-squads'
import {html} from './html'
import {bindNumbers} from './school-courts'
import {jerseyLabel} from '../../lib/school-courts'
import {arrivalLabels} from '../../lib/school-arrivals'

const keys=Object.keys(groups) as Group[]
const code=(handle:string)=>handle.slice(0,8).toUpperCase()
export const manageSquads='<button type="button" class="secondary" data-manage-squads>Manage squads</button>'

export function squadHtml(b:SchoolBoard){
 const members=b.roster!.members
 const counts=keys.map(g=>`<button type="button" class="secondary" data-group="${g}" aria-pressed="false">
  <b>${members.filter(m=>m.eligibility===g).length}</b>${groups[g]}${g==='varsity'||g==='jv'?' only':''}</button>`).join('')
 return `<header class="school-mast squad-mast"><small>${html(b.school)}</small><h1 tabindex="-1">Squads</h1>
  <p>${members.length} ${members.length===1?'athlete':'athletes'} · Season roster</p></header>
  ${!members.length?'<section><h2>No players to assign</h2><p>Players appear once all linked guardians allow match records in Access.</p></section>':`
   <div class="squad-filters" role="group" aria-label="Filter by squad">${counts}</div>
   <p class="squad-note">Players start in Both. On hold keeps a player out of new lineups. Existing courts stay assigned.</p>
   <form class="squad-manager">
    <input type="search" maxlength="8" autocomplete="off" spellcheck="false" aria-label="Search roster by jersey, code or hint" placeholder="Find by #, code or hint">
    <div class="squad-tools"><button type="button" class="secondary" data-select-page>Select page</button>
     <button type="button" class="secondary" data-clear-picks>Clear picks</button></div>
    <div data-group-action hidden>
     <label>Eligibility<select name="eligibility">${keys.map(k=>`<option value="${k}">${groups[k]}</option>`).join('')}</select></label>
     <button type="submit">Apply</button>
     <details class="squad-review"><summary>Review picks</summary><div></div></details>
    </div>
    <span role="status"></span>
    <div class="squad-rows"></div>
    <button type="button" class="secondary" data-jump-picks hidden>Review picks</button>
    <div class="school-plan-fields"><button type="button" class="secondary" data-prev>Previous</button>
     <button type="button" class="secondary" data-next>Next</button></div>
   </form>`}`
}
export type SquadView={query:string;filter?:Group;selected:string[];eligibility:Group;handle:string}
export function bindSquads(host:HTMLElement,roster:Roster,save:(action:SquadAction,view?:SquadView)=>void,view?:SquadView){
 const form=host.querySelector<HTMLFormElement>('.squad-manager')
 if(!form)return
 const query=form.querySelector('input')!,box=form.querySelector<HTMLElement>('.squad-rows')!
 const action=form.querySelector<HTMLElement>('[data-group-action]')!
 const review=action.querySelector('details')!,jump=form.querySelector<HTMLButtonElement>('[data-jump-picks]')!
 const button=(name:string)=>form.querySelector<HTMLButtonElement>(name)!
 const previous=button('[data-prev]'),next=button('[data-next]'),clear=button('[data-clear-picks]'),page=button('[data-select-page]')
 const selected=new Set(view?.selected.filter(id=>roster.members.some(m=>m.handle===id))),size=10
 let start=0,filter=view?.filter,visible:Roster['members']=[]
 const all=host.querySelectorAll<HTMLButtonElement>('[data-group]')
 const group=form.querySelector('select')!
 if(view){
  group.value=view.eligibility
  query.value=view.query
  all.forEach(tab=>tab.setAttribute('aria-pressed',String(filter===tab.dataset.group)))
 }
 const update=()=>{
  const q=query.value.trim().toUpperCase()
  const matches=roster.members.filter(m=>(!filter||m.eligibility===filter)&&
   (jerseyLabel(roster,m.handle).includes(q)||m.hint.toUpperCase().startsWith(q)))
  if(view)start=Math.max(0,Math.floor(matches.findIndex(m=>m.handle===view!.handle)/size))*size
  visible=matches.slice(start,start+size)
  previous.disabled=start===0
  next.disabled=matches.length<=start+size
  previous.parentElement!.hidden=matches.length<=size
  clear.disabled=selected.size===0
  action.hidden=selected.size===0
  jump.hidden=selected.size===0
  if(!selected.size)review.open=false
  jump.textContent='Review picks · '+selected.size
  review.querySelector('summary')!.textContent=jump.textContent
  review.querySelector('div')!.innerHTML=Array.from(selected,h=>`<button type="button" class="secondary" data-unpick="${h}" aria-label="Remove ${code(h)} from picks">${code(h)} ×</button>`).join('')
  review.querySelectorAll<HTMLButtonElement>('[data-unpick]').forEach(btn=>btn.onclick=()=>{
   selected.delete(btn.dataset.unpick!)
   update()
   ;(selected.size?review.querySelector('summary')!:query).focus({preventScroll:true})
  })
  const rest=visible.filter(m=>!selected.has(m.handle)).length
  page.disabled=!rest||rest+selected.size>32
  const range=matches.length?(start+1)+'–'+(start+visible.length)+' of '+matches.length:'No matches'
  form.querySelector('[role=status]')!.textContent=range+' · '+selected.size+' of 32 selected'
  box.innerHTML=visible.map(m=>`<div class="squad-member">
   <button type="button" class="secondary" data-number-for="${m.handle}" aria-expanded="false"
    aria-label="${m.jersey==null?'Add jersey number':'Edit jersey '+m.jersey} for ${code(m.handle)}">${m.jersey==null?'# +':'#'+m.jersey}</button><label>
    <input type="checkbox" value="${m.handle}" ${selected.has(m.handle)?'checked':selected.size>=32?'disabled':''}>
    <span>${html(m.hint)} · ${code(m.handle)}</span><b>${groups[m.eligibility]}</b></label></div>`).join('')
  bindNumbers(box,roster,(handle,jersey)=>save({intent:'setJersey',handle,jersey,revision:roster.revision},{
   handle,filter,selected:[...selected],eligibility:group.value as Group,
   query:query.value.trim().startsWith('#')?(jersey==null?code(handle):'#'+jersey):query.value
  }))
  box.querySelectorAll('input').forEach(item=>item.onchange=()=>{
   if(item.checked)selected.add(item.value)
   else selected.delete(item.value)
   update()
   box.querySelector<HTMLInputElement>(`[value="${item.value}"]`)?.focus({preventScroll:true})
  })
 }
 const first=()=>{start=0;update()}
 all.forEach(btn=>btn.onclick=()=>{
  filter=filter===btn.dataset.group?undefined:btn.dataset.group as Group
  all.forEach(tab=>tab.setAttribute('aria-pressed',String(filter===tab.dataset.group)))
  first()
 })
 query.oninput=first
 query.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
 previous.onclick=()=>{start-=size;update();query.scrollIntoView({block:'start'})}
 next.onclick=()=>{start+=size;update();query.scrollIntoView({block:'start'})}
 clear.onclick=()=>{selected.clear();update()}
 page.onclick=()=>{visible.forEach(m=>selected.add(m.handle));update()}
 jump.onclick=()=>{
  review.open=true
  review.querySelector('summary')!.focus({preventScroll:true})
  action.scrollIntoView({block:'start'})
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const eligibility=group.value as Group
  if(selected.size&&confirm(`Set ${selected.size} selected ${selected.size===1?'player':'players'} to ${groups[eligibility]} for the season? Saved courts stay assigned.`))
   save({intent:'setSquad',handles:[...selected],revision:roster.revision,eligibility})
 }
 update()
 if(view){
  const target=box.querySelector<HTMLButtonElement>(`[data-number-for="${view.handle}"]`)??query
  view=undefined
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'center'})
 }
}

export function readinessHtml(b:SchoolBoard){
 const r=b.roster,d=b.matches.detail,p=b.planning
 if(!r||!d||!d.editable||d.closed)return ''
 const active=d.lines.filter(l=>scoreLine(l).result==='Pending')
 if(!active.length&&!r.locked)return manageSquads
 const pool=p?.kind==='staff'?p:null
 const going=new Set(pool?.players.map(v=>v.handle))
 let conflict=false
 const checks=active.flatMap(l=>{
  const seats=l.doubles?['player','partner'] as const:['player'] as const
  return seats.flatMap(seat=>{
   const id=l[seat],allowed=eligible(r,l.squad,id)
   const state=b.arrivals.find(a=>a.line===l.id&&a.seat===seat)?.status
   const concern=state==='out'||state==='late'
   if(allowed&&(!pool||going.has(id!)||state==='here')&&(!concern||d.started))return []
   if(!allowed)conflict=true
   const reason=!id?'Check match access':!allowed?'Check squad eligibility':concern?arrivalLabels[state]:'Recheck availability'
   const choices=pool?coverOptions(d,pool,r,l,seat):[]
   return [`<details class="week-player" data-check-cover="${l.id}-${seat}">
    <summary>${squads[l.squad]} · Court ${l.court} · ${id?jerseyLabel(r,id):seat==='player'?'Player':'Partner'}<span>${reason}</span></summary>
    <div>${r.locked?'<p>Unlock to review replacements.</p>':choices.length?
     `<small>Suggested substitutes</small>${choices.map(v=>`<button type="button" class="secondary week-action" data-cover="${v.handle}" data-court-line="${l.id}" data-seat="${seat}">
      <span>${jerseyLabel(r,v.handle)}<span>${v.pair?v.pair.won+'W · '+v.pair.lost+'L with partner':v.won+v.lost?
        v.won+'W · '+v.lost+'L in '+(l.doubles?'doubles':'singles'):'Season debut'}</span></span><b aria-hidden="true">›</b></button>`).join('')}`:
       '<p>No suggested substitute. Check the saved court.</p>'}
     <button class="secondary" data-jump="${l.id}">View court ${l.court}</button></div>
   </details>`]
  })
 })
 return `<section class="squad-ready">
   <small>${r.locked?'Lineup locked':'Lineup review'} · ${active.length} ${active.length===1?'court':'courts'}</small>
   <h2>${checks.length?checks.length+(checks.length===1?' spot to check':' spots to check'):r.locked?'Assignments locked':pool?'All players available':'Court assignments'}</h2>
   ${checks.length&&pool?'<p>Substitutes come from shared “Going” replies. Check with the team before swapping.</p>':''}
   ${checks.join('')}
   ${r.locked?'<p>Scoring stays open at match time. Unlock to change assignments.</p>':''}
   <div class="school-plan-fields">${manageSquads}
    <button class="secondary" data-lineup-lock ${!r.locked&&conflict?'disabled':''}>${r.locked?'Unlock':'Lock'} lineup</button></div>
   ${!r.locked&&conflict?'<p>Resolve squad or access issues before locking.</p>':''}
  </section>`
}
export function bindReadiness(host:HTMLElement,b:SchoolBoard,save:(action:SquadAction)=>void){
 const d=b.matches.detail,r=b.roster
 if(!r||!d)return
 const common={revision:d.revision,post:d.post}
 const lock=host.querySelector<HTMLButtonElement>('[data-lineup-lock]')
 if(lock)lock.onclick=()=>{
  if(confirm(r.locked?'Allow changes to assignments? Family confirmations pause until you lock the lineup again.':
    d.started?'Lock court assignments? Scoring stays available.':'Lock assignments and show each linked family its own update in Schools?'))
   save({...common,intent:'lockLineup',enabled:!r.locked})
 }
 host.querySelectorAll<HTMLButtonElement>('[data-cover]').forEach(btn=>btn.onclick=()=>{
  const line=d.lines.find(l=>l.id===btn.dataset.courtLine)!
  const seat=btn.dataset.seat as 'player'|'partner',handle=btn.dataset.cover!
  const current=line[seat]
  const mark=b.arrivals.find(a=>a.line===line.id&&a.seat===seat)?.mark
  if(confirm(`Put ${jerseyLabel(r,handle)} in ${current?'for '+jerseyLabel(r,current):'the open spot'} on ${squads[line.squad]} court ${line.court}? Lock the lineup to alert families in Schools.`))
   save({...common,intent:'substitute',handle,seat,line:line.id,...(mark?{mark}:{})})
 })
}
