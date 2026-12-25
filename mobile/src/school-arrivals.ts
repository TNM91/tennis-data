import {arrivalCourts,arrivalLabels,validArrival,type Arrival,type ArrivalAction} from '../../lib/school-arrivals'
import {jerseyLabel} from '../../lib/school-courts'
import type {SchoolBoard} from '../../lib/school-dashboard'
import {squads} from '../../lib/school-match'

function controls(row:Arrival,label:string){
 if(!row.mark)return ''
 return `<div class="arrival-options" role="group" aria-label="Check-in for ${label}">
  ${(['here','late','out'] as const).map(status=>`<button type="button" class="secondary" data-arrive="${status}"
   aria-pressed="${row.status===status}">${arrivalLabels[status]}</button>`).join('')}
  ${row.status!=='pending'?'<button type="button" class="secondary" data-arrive="pending">Clear check-in</button>':''}
 </div>`
}

export function arrivalHtml(b:SchoolBoard){
 const d=b.matches.detail!,rows=b.arrivals
 if(!rows.length)return ''
 if(b.role!=='staff'){
  const own=rows[0],line=d.lines.find(l=>l.id===own.line)!
  return `<section class="school-arrivals" data-check-line="${line.id}" tabindex="-1">
   <small>Court ${line.court} · Check-in</small>
   <h2>${own.status==='pending'?'Awaiting check-in':arrivalLabels[own.status]}</h2>
   <p>${b.role==='guardian'?'Shared with the coach, athlete and linked guardians. Your RSVP stays the same.':'Your guardian or coach can update this for you.'}</p>
   <div data-arrival-seat="self">${controls(own,'your athlete')}</div>
  </section>`
 }
 const courts=arrivalCourts(d.lines,rows)
 const ready=courts.filter(c=>c.status==='here').length
 const here=rows.filter(r=>r.status==='here').length
 const cards=courts.map(({line,players,status})=>{
   const count=players.filter(row=>row.status==='here').length
   const label=status==='here'?'Ready':arrivalLabels[status]
   return `<details class="arrival-row" data-state="${status}" data-check-line="${line.id}">
    <summary><span>Court ${line.court}<span>${squads[line.squad]} · ${line.doubles?'Doubles':'Singles'}</span></span>
     <b>${label}<span>${count}/${line.doubles?2:1} here</span></b></summary>
    ${players.map(row=>{
     const player=jerseyLabel(b.roster,row.seat==='partner'?line.partner!:line.player!)
     return `<div data-arrival-seat="${row.seat}">
      <div class="arrival-name"><strong>${player}</strong><span>${arrivalLabels[row.status]}</span></div>
      ${controls(row,player)}
      ${row.status==='out'||row.status==='late'?`<button type="button" class="secondary" data-review-cover>
       ${b.roster?.locked?'Review lineup lock':d.started?'Edit court':'Review substitutes'}</button>`:''}
     </div>`
    }).join('')}
    <button type="button" class="secondary" data-jump="${line.id}">Open court ${line.court}</button>
   </details>`
  })
 const split=courts.length-ready
 return `<section class="school-arrivals">
  <div class="arrival-title"><div><small>Court check-in</small><h2>${ready} of ${courts.length} ready</h2></div>
    <button class="secondary" type="button" data-arrival-refresh>Refresh</button></div>
  <div class="arrival-track" aria-hidden="true">${courts.map(c=>`<i data-state="${c.status}"></i>`).join('')}</div>
  <p>${here} of ${rows.length} ${rows.length===1?'player':'players'} checked in${d.started?' · Courts yet to start':''}</p>
  ${ready<3?cards.join(''):`${cards.slice(0,split).join('')}
   <details class="arrival-complete week-more"><summary>Ready courts · ${ready}</summary>${cards.slice(split).join('')}</details>`}
 </section>`
}

export function bindArrivals(host:HTMLElement,b:SchoolBoard,save:(action:ArrivalAction)=>void,refresh:()=>void){
 const post=b.matches.detail!.post
 const reload=host.querySelector<HTMLButtonElement>('[data-arrival-refresh]')
 if(reload)reload.onclick=refresh
 host.querySelectorAll<HTMLElement>('[data-arrival-seat]').forEach(box=>{
  const line=box.closest<HTMLElement>('[data-check-line]')!.dataset.checkLine!
  const seat=box.dataset.arrivalSeat
  const row=b.arrivals.find(a=>a.line===line&&a.seat===seat)
  if(!row?.mark)return
  const mark=row.mark
  box.querySelectorAll<HTMLButtonElement>('[data-arrive]').forEach(btn=>btn.onclick=()=>{
   const status=btn.dataset.arrive
   if(!validArrival(status)||status===row.status)return
   if(status==='out'&&!confirm('Mark this player as unable to play? The court stays assigned until the coach changes it.'))return
   save({intent:'arrival',post,line,mark,status})
  })
  const recovery=box.querySelector<HTMLButtonElement>('[data-review-cover]')
  if(recovery)recovery.onclick=()=>{
   const target=b.roster?.locked?host.querySelector<HTMLButtonElement>('[data-lineup-lock]'):
    host.querySelector<HTMLDetailsElement>(`[data-check-cover="${line}-${seat}"]`)??
    host.querySelector<HTMLDetailsElement>(`[data-line="${line}"] details`)
   if(!target)return
   if(target instanceof HTMLDetailsElement)target.open=true
   ;(target.querySelector('summary')??target).focus({preventScroll:true})
   target.scrollIntoView({block:'center'})
  }
 })
}

export function focusArrival(host:HTMLElement,line:string){
 const panel=host.querySelector<HTMLElement>(`[data-check-line="${line}"]`)
 if(!panel)return false
 const group=panel.closest<HTMLDetailsElement>('.arrival-complete')
 if(group)group.open=true
 if(panel instanceof HTMLDetailsElement)panel.open=true
 ;(panel.querySelector('summary')??panel).focus({preventScroll:true})
 panel.scrollIntoView({block:'center'})
 return true
}
