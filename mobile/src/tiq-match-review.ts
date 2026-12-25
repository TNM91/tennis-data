import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {PersonalMatch} from './personal-match-data'

export type ReviewCard=Pick<PersonalMatch,'id'|'match_date'|'score'|'format'|'outcome'>
const pressure=['Composed','Mixed','Rushed']
const key=(owner:string,id:string)=>'tiq:match-check:v1:'+owner+':'+id
const fingerprint=(match:ReviewCard)=>[match.match_date,match.format,match.outcome,match.score].join('|')
const skill=(id:string)=>tiqSkills.find(s=>s.id===id)
export function readReview(owner:string,match:ReviewCard){
 try{
  const data=JSON.parse(localStorage.getItem(key(owner,match.id))??'null')
  if(data?.match===fingerprint(match))return {
   best:skill(data.best),work:skill(data.work),pressure:pressure.find(p=>p===data.pressure)
  }
 }catch{/* Optional device storage. */}
}
export function clearReview(owner:string,id:string){
 try{localStorage.removeItem(key(owner,id))}catch{/* Storage disabled. */}
}
export function reviewPattern(owner:string,cards:readonly ReviewCard[]){
 const rows=Array.from(new Map(cards.map(m=>[m.id,m])).values()).slice(0,5).map(m=>readReview(owner,m))
 const counts=tiqSkills.map(s=>({skill:s,count:rows.filter(r=>r?.work===s).length}))
 const rushed=rows.filter(r=>r?.pressure==='Rushed').length
 const top=counts.sort((a,b)=>b.count-a.count)[0]
 if(top.count>=2)return {title:top.skill.skill+' was a focus after '+top.count+' matches',skill:top.skill}
 if(rushed>=2)return {title:'Rushed in '+rushed+' matches',skill:skill('points')!}
}
export function bindReview(host:HTMLElement,owner:string,match:ReviewCard,active:()=>boolean,practice?: (id:string)=>void){
 const saved=readReview(owner,match)
 const options='<option value="">Skip</option>'+tiqSkills.map(s=>`<option value="${s.id}">${s.skill}</option>`).join('')
 host.insertAdjacentHTML('beforeend',`<details class="tiq-check"><summary>Quick match review</summary>
  <label>What held up?<span><select data-best>${options}</select></span></label>
  <label>What needs work?<span><select data-work>${options}</select></span></label>
  <div role="group" aria-label="On big points"><strong>On big points I felt</strong>
   <div class="tiq-pressure">${pressure.map(p=>`<button type="button" class="secondary" data-feeling="${p}">${p}</button>`).join('')}</div>
  </div>
  <p role="status"></p><div data-tip></div></details>`)
 const root=host.querySelector<HTMLDetailsElement>('.tiq-check')!
 const [best,work]=Array.from(root.querySelectorAll('select'))
 const choices=root.querySelectorAll<HTMLButtonElement>('[data-feeling]')
 let mood=saved?.pressure??''
 best.value=saved?.best?.id??'';work.value=saved?.work?.id??''
 const status=root.querySelector('p')!,tip=root.querySelector<HTMLElement>('[data-tip]')!
 function render(){
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.feeling===mood))
  status.textContent=best.value||work.value||mood?'Saved on this device · Private':'Private on this device · Optional'
  const next=skill(work.value)||(mood==='Rushed'?skill('points'):undefined)
  tip.innerHTML=next?`<p>${next.target}</p>${practice?'<button type="button" class="secondary">Open '+next.drill.title+'</button>':''}`:''
  const button=tip.querySelector('button')
  if(button&&next)button.onclick=()=>{if(active()&&button.isConnected)practice?.(next.drill.id)}
 }
 function save(){
  if(!active()||!root.isConnected)return
  render()
  try{
   if(!best.value&&!work.value&&!mood)localStorage.removeItem(key(owner,match.id))
   else localStorage.setItem(key(owner,match.id),JSON.stringify({match:fingerprint(match),best:best.value,work:work.value,pressure:mood}))
  }catch{status.textContent='Couldn’t save on this device.'}
 }
 root.onchange=save
 for(const b of choices)b.onclick=()=>{mood=mood===b.dataset.feeling?'':b.dataset.feeling!;save()}
 render()
}
