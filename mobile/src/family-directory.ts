import type {FamilyLink,FamilyState} from '../../lib/family-contract'
import {html} from './html'
import {nativeActionIcon} from './native-action-icons'
import {workspaceState} from './workspaces'
import './coaching-access.css'

export function directoryEntry(owner:string){
 const staff=workspaceState(owner).visible.some(space=>space.role==='staff')
 return staff?`<section class="coach-lanes" aria-label="Coaching directory">
  <div class="ca-label">${nativeActionIcon('members')} Private roster</div>
  <p>Private coaching is for adults. Review teen approvals in Family links.</p>
  <button type="button" class="secondary" data-coach-families>Supervised athletes <span aria-hidden="true">›</span></button>
 </section>`:''
}

// Use only the server's masked labels. Never join by name, school label or email.
export function supervisedLinks(state:FamilyState,hidden:string[],staffOnly:boolean,now=Date.now()){
 return state.links.filter(link=>{
  if(!(Date.parse(link.expires)>now))return false
  if(link.role!=='office')return !staffOnly&&
   (link.role==='guardian'?state.band==='adult':state.band==='teen')
  if(state.band!=='adult')return false
  if(!staffOnly)return true
  if(!link.officeId||hidden.includes(link.officeId))return false
  return state.offices.some(o=>o.id===link.officeId)||link.lesson&&link.status!=='linked'
 })
}

export function directoryControls(links:FamilyLink[]){
 const count=links.filter(l=>l.status!=='linked').length
 return `<div class="family-directory">
   <label>Find an athlete or program<input type="search" data-dir-query placeholder="Account, link ID or program" autocomplete="off" maxlength="96"></label>
   <div class="dir-options" role="group" aria-label="Family approval status">
    <button class="secondary" type="button" data-dir-filter="all" aria-pressed="true">All · ${links.length}</button>
    <button class="secondary" type="button" data-dir-filter="pending" aria-pressed="false">Pending · ${count}</button>
    <button class="secondary" type="button" data-dir-filter="linked" aria-pressed="false">Linked · ${links.length-count}</button>
   </div>
   <p role="status" data-dir-result></p>
  </div>`
}

export function bindDirectory(host:HTMLElement,links:FamilyLink[]){
 const field=host.querySelector<HTMLInputElement>('[data-dir-query]')
 if(!field)return
 const rows=Array.from(host.querySelectorAll<HTMLElement>('.family-link[data-staff-link]'))
 const records=new Map(links.map(link=>[link.id,link]))
 const buttons=Array.from(host.querySelectorAll<HTMLButtonElement>('[data-dir-filter]'))
 let filter='all'
 const render=()=>{
  const query=field.value.trim().toLowerCase()
  let n=0
  rows.forEach(row=>{
   const l=records.get(row.dataset.id!)
   const matches=l&&Date.parse(l.expires)>Date.now()&&(filter==='all'||(filter==='linked')===(l.status==='linked'))&&
    (l.athlete+' '+l.school+' '+l.id.slice(0,8)).toLowerCase().includes(query)
   row.hidden=!matches
   if(matches)n++
  })
  for(const button of buttons)button.setAttribute('aria-pressed',String(filter===button.dataset.dirFilter))
  host.querySelector<HTMLElement>('[data-dir-result]')!.textContent=n?n+' family link'+(n===1?'':'s'):'No matching family links.'
 }
 buttons.forEach(button=>button.onclick=()=>{filter=button.dataset.dirFilter!;render()})
 field.oninput=render
 render()
}
export const supervisedHeading=(link:FamilyLink)=>link.role==='office'?
 `<h2>${html(link.athlete)}</h2><p>${html(link.school)} · Guardian ${html(link.guardian)}</p>`:
 `<h2>${html(link.school)}</h2><p>Athlete · ${html(link.athlete)}<br>Guardian · ${html(link.guardian)}</p>`
