import {scoring} from '../scripts/schools/dual-score.mjs'
import {squads,type Meet,type Line} from '../../lib/school-match'
import {appearances,openings,pairKey,priorities,suggest,type PlanAction,type Priority,type Slot} from '../../lib/school-lineup'
import type {SchoolBoard} from '../../lib/school-dashboard'
import {html} from './html'
import {squadOpenings,type Roster} from '../../lib/school-squads'
import {jerseyLabel} from '../../lib/school-courts'

const plural=(n:number,word:string)=>n+' '+word+(n===1?'':'s')
const choices=(options:Record<string,string>,selected:string)=>Object.entries(options)
 .map(([key,value])=>`<option value="${html(key)}"${key===selected?' selected':''}>${html(value)}</option>`).join('')
const numbers=(values:number[],current:number)=>choices(Object.fromEntries(values.map(n=>[n,String(n)])),String(current))

export function plannerHtml(b:SchoolBoard){
 const plan=b.planning,d=b.matches.detail
 if(!plan||!d)return ''
 if(plan.kind==='family'){
  if(!plan.revision||(!b.matches.shared&&!plan.consent))return ''
  const status=plan.ready?'Available for selection':plan.consent?'Waiting for permission':'Going · Private reply'
  return `<section class="school-availability"><small>Lineup planning</small><h2>${status}</h2>
   <p>${plan.ready?'The coach can see this athlete is going.':plan.consent?
    'Every linked guardian must agree before the coach can see this reply.':
    'Only the team total includes this reply.'}${plan.consent!==null?' Sharing applies to this match only. Changing the reply resets it.':''}</p>
   ${plan.consent===null?'':`<button data-lineup-consent class="secondary">${plan.consent?'Stop sharing Going':'Share Going with coach'}</button>`}
   ${d.lines.length?'<p>Stopping sharing won’t remove a saved assignment.</p>':''}</section>`
 }
 if(b.roster?.locked)return ''
 const varsity=squadOpenings(d,plan,b.roster,'varsity'),jv=squadOpenings(d,plan,b.roster,'jv')
 const squad=jv.players.length&&(!varsity.players.length||d.lines.some(l=>l.squad==='varsity'))?'jv':'varsity'
 const free=squad==='jv'?jv:varsity,n=free.players.length,k=free.courts.length
 if(!k)return ''
 const doubles=Math.min(3,Math.floor(n/2),Math.floor(k/2))
 const singles=Math.min(6,k-doubles,n-2*doubles)
 const counts=Array.from({length:k+1},(_,i)=>i)
 return `<details class="school-compose smart-lineup" data-smart-plan ${!d.lines.length?'open':''}>
  <summary>Plan lineup <span data-ready-count>${n} available</span></summary>
  <form data-plan-setup>
   <p>${n?'Unassigned players with a shared “Going” reply.':'No unassigned players have shared “Going”. Every linked guardian must agree in Match Day. You can still add a court manually.'}</p>
   ${n?`<label>Squad<select name="squad">${choices(squads,squad)}</select></label>
   <div class="school-plan-fields"><label>Singles<select name="singles">${numbers(counts,singles)}</select></label>
    <label>Doubles<select name="doubles">${numbers(counts,doubles)}</select></label></div>
   <label>Scoring<select name="mode">${choices(scoring,'one')}</select></label>
   <label>Priority<select name="priority">${choices(priorities,'balanced')}</select></label>
   <p data-priority></p><p role="status"></p><button type="submit">Preview lineup</button>`:''}
  </form>
  <form data-plan-preview hidden></form>
 </details>`
}

type Available=ReturnType<typeof openings>
function courtCards(d:Meet,free:Available,slots:Slot[],roster:Roster|null){
 const members=new Map(d.members.map(m=>[m.handle,m.hint]))
 const player=(id:string,side:'player'|'partner',i:number)=>{
  const p=free.players.find(v=>v.handle===id)!
  const recent=p.form?`<span class="form-marks" aria-label="Latest results first">${[...p.form].map(v=>`<b class="mark-${v}">${v}</b>`).join('')}</span>`:''
  return `<button type="button" class="secondary" data-slot="${i}" data-side-pick="${side}" aria-expanded="false">
   <span class="pick-title"><span>${html(members.get(id)!)} · ${jerseyLabel(roster,id)}</span><span>Change</span></span>
   <span class="pick-detail"><span>${p.form?plural(appearances(p),'court'):'Season debut'}</span>${recent}</span></button>`
 }
 return slots.map(({player:a,partner:b,court},i)=>{
  const pair=b&&free.pairs.get(pairKey(a,b))
  return `<article class="draft-court">
   <div><label>Court <select data-court-index="${i}" aria-label="Court for line ${i+1}">${numbers(free.courts,court)}</select></label>
    <small>${b?'Doubles':'Singles'}</small></div>
   ${player(a,'player',i)}${b?player(b,'partner',i):''}
   ${b?`<p>${pair?pair.won+'W · '+pair.lost+'L together':'First pairing this season'}</p>`:''}
  </article>`
 }).join('')
}

export function bindPlanner(host:HTMLElement,b:SchoolBoard,save:(action:PlanAction)=>void){
 const d=b.matches.detail,plan=b.planning
 if(!plan||!d)return
 const post=d.post
 if(plan.kind==='family'){
  const share=host.querySelector<HTMLButtonElement>('[data-lineup-consent]')
  if(share)share.onclick=()=>{
   if(plan.consent||confirm('Let the school coach see Going for this match once all linked guardians agree?'))
    save({intent:'lineupConsent',post,revision:plan.revision,enabled:!plan.consent})
  }
  return
 }
 const setup=host.querySelector<HTMLFormElement>('[data-plan-setup]')
 if(!setup||!setup.querySelector('select'))return
 const available={varsity:squadOpenings(d,plan,b.roster,'varsity'),jv:squadOpenings(d,plan,b.roster,'jv')}
 const preview=host.querySelector<HTMLFormElement>('[data-plan-preview]')!
 const value=(name:string)=>(setup.elements.namedItem(name) as HTMLSelectElement).value
 const submit=setup.querySelector('button')!
 const jump=(el:HTMLElement)=>{
  el.focus({preventScroll:true})
  el.scrollIntoView({block:'nearest'})
 }
 const sync=()=>{
  const squad=value('squad') as Line['squad'],free=available[squad]
  host.querySelector('[data-ready-count]')!.textContent=free.players.length+' available · '+squads[squad]
  const singles=Number(value('singles')),doubles=Number(value('doubles'))
  const needed=singles+2*doubles,extra=needed-free.players.length,courts=singles+doubles
  const problem=!free.players.length?'No eligible players with a shared reply for this squad.':!courts?'Choose at least one court.':courts>free.courts.length?
    plural(free.courts.length,'court')+' open. Reduce the number of lines.':extra>0?'Need '+plural(extra,'more player')+'. Try fewer courts.':''
  setup.querySelector('[data-priority]')!.textContent={
   form:'Favor recent wins and results in each format.',
   balanced:'Mix recent form, pair records and playing time.',
   rotate:'Start with players who have played the fewest courts this season.',
  }[value('priority') as Priority]
  const status=setup.querySelector<HTMLElement>('[role=status]')!
  status.textContent=problem||plural(courts,'court')+' · '+plural(needed,'player')+' · '+(-extra)+' remaining'
  status.classList.toggle('short',!!problem)
  submit.disabled=!!problem
 }
 setup.onchange=sync
 sync()
 setup.onsubmit=event=>{
  event.preventDefault()
  if(submit.disabled)return
  const squad=value('squad') as Line['squad'],mode=value('mode') as Line['mode']
  const free=available[squad]
  const slots=suggest(free,Number(value('singles')),Number(value('doubles')),value('priority') as Priority)
  if(!slots.length)return
  setup.hidden=true
  preview.hidden=false
  preview.innerHTML=`<h2 tabindex="-1">${squads[squad]} preview</h2>
   <p>${scoring[mode]} · ${priorities[value('priority') as Priority]}<br>Latest results first. Pick a player or court to swap.</p>
   <button type="button" class="secondary" data-reset-plan>Adjust setup</button>
   <div class="draft-lines"></div><p role="status"></p>
   <p>Families can see their own assignments once saved.</p>
   <button type="submit">Save ${plural(slots.length,'court')}</button>`
  const lines=preview.querySelector<HTMLElement>('.draft-lines')!
  const status=preview.querySelector('[role=status]')!
  preview.querySelector<HTMLButtonElement>('[data-reset-plan]')!.onclick=()=>{
   preview.hidden=true
   preview.replaceChildren()
   setup.hidden=false
   jump(setup.querySelector('select')!)
  }
  function render(){
   lines.innerHTML=courtCards(d!,free,slots,b.roster)
   lines.querySelectorAll<HTMLSelectElement>('[data-court-index]').forEach(select=>{
    select.onchange=()=>{
     const index=Number(select.dataset.courtIndex),court=Number(select.value)
     const other=slots.find(s=>s.court===court)
     if(other)other.court=slots[index].court
     slots[index].court=court
     render()
     status.textContent=other?'Court numbers swapped.':'Court number updated.'
     jump(lines.querySelector(`[data-court-index="${index}"]`)!)
    }
   })
   lines.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach(button=>{
    button.onclick=()=>{
     const expanded=button.getAttribute('aria-expanded')==='true'
     lines.querySelector('[data-replace]')?.remove()
     lines.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded','false')
     if(expanded)return
     button.setAttribute('aria-expanded','true')
     const slot=slots[Number(button.dataset.slot)],key=button.dataset.sidePick as 'player'|'partner'
     const previous=slot[key]!
     const box=document.createElement('div')
     box.dataset.replace=''
     box.innerHTML=`${free.players.length>10?'<input type="search" autocomplete="off" maxlength="8" aria-label="Find by code or hint" placeholder="Find by code or hint">':''}
      <select aria-label="Replacement player"></select><span role="status"></span>`
     button.after(box)
     const select=box.querySelector('select')!,filter=box.querySelector('input')
     const choicesFor=free.players.filter(p=>p.handle!==previous).map(({handle})=>{
      const hint=d!.members.find(m=>m.handle===handle)!.hint
      const owner=slots.find(s=>s.player===handle||s.partner===handle)
      return {handle,hint,label:jerseyLabel(b.roster,handle)+' · '+hint+(owner?' · Swap C'+owner.court:' · Available')}
     })
     const update=()=>{
      const query=filter?.value.trim().toUpperCase()??''
      const found=choicesFor.filter(p=>jerseyLabel(b.roster,p.handle).includes(query)||p.hint.toUpperCase().startsWith(query))
      select.replaceChildren(new Option('Choose player',''),...found.map(row=>new Option(row.label,row.handle)))
      select.disabled=!found.length
      box.querySelector('span')!.textContent=found.length?'':'No other players found.'
     }
     if(filter){
      filter.oninput=update
      filter.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();select.focus()}}
     }
     update()
     select.onchange=()=>{
      const handle=select.value
      if(!handle)return
      const other=slots.find(s=>s.player===handle||s.partner===handle)
      if(other)other[other.player===handle?'player':'partner']=previous
      slot[key]=handle
      render()
      status.textContent=other?'Players swapped.':'Player replaced.'
      jump(lines.querySelector(`[data-slot="${button.dataset.slot}"][data-side-pick="${key}"]`)!)
     }
     jump(filter??select)
    }
   })
  }
  render()
  preview.onsubmit=e=>{
   e.preventDefault()
   if(confirm(`Save ${plural(slots.length,'court')} for ${squads[squad]}? Each family can see its own assignment.`))
    save({intent:'saveLineup',post,revision:d.revision,squad,mode,slots})
  }
  const title=preview.querySelector('h2')!
  jump(title)
  title.scrollIntoView({block:'start'})
 }
}
