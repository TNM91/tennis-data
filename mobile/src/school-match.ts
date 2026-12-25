import {scoring,tiebreakAt} from '../scripts/schools/dual-score.mjs'
import {scoreLine,squads,type Meet,type MatchAction,type Matches,type Line} from '../../lib/school-match'
import type {SchoolBoard} from '../../lib/school-dashboard'
import {html} from './html'
import {plannerHtml} from './school-lineup'
import {readinessHtml} from './school-squads'
import {courtReceipts,familyCourt} from './school-courts'
import {arrivalHtml} from './school-arrivals'
import {arrivalCourts,arrivalLabels} from '../../lib/school-arrivals'
import {jerseyLabel} from '../../lib/school-courts'
import {eligible,type Roster} from '../../lib/school-squads'

const date=(s:string)=>html(new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))

export function matchPermission(b:SchoolBoard){
 const m=b.matches
 if(b.role==='staff')return `<section><small>Match Day</small><h2>Lineups & scoring · ${m.enabled?'Allowed':'Off'}</h2>
  <p>The school approves match access separately. Only athletes with permission from every linked guardian appear in the lineup builder.</p></section>`
 if(!m.enabled&&!m.consent)return ''
 return `<section><small>Match Day</small><h2>Individual results · ${m.shared?'On':'Off'}</h2>
  <p>When all linked guardians agree, school staff can assign this athlete to courts. Staff, the athlete and linked guardians can see the athlete’s check-in and match history. Only staff and guardians can mark arrivals.</p>
  <p>Turning this off hides personal results and stops new assignments. Team totals remain visible. Saved scores are retained.</p>
  ${b.role==='guardian'?`<p>Your choice · <strong>${m.consent?'Allowed':'Off'}</strong></p>
   <button class="secondary" type="button" data-match-consent>${m.consent?'Stop sharing match records':'Allow match records'}</button>`:''}</section>`
}

export function recentMatches(m:Matches){
 if(!m.recent.length)return ''
 const [first,...more]=m.recent
 const row=(r:Matches['recent'][number])=>`<button type="button" class="secondary" data-match="${r.post}">
  <span>${r.closed?'Final result':'Match Day'}</span><time datetime="${html(r.starts)}">${date(r.starts)}</time></button>`
 return `<div class="school-match-history">${row(first)}${more.length?`<details class="school-compose"><summary>Earlier matches · ${more.length}</summary>${more.map(row).join('')}</details>`:''}</div>`
}

function scoreboard(b:SchoolBoard,d:Meet){
 const m=b.matches
 const active=d.lines.length&&d.lines.some(l=>l.games&&scoreLine(l).result==='Pending')
 const status=d.closed?'Final':!d.started?'Upcoming':d.totals.length&&d.totals.every(t=>!t.open)?'Awaiting final':active?'In play':'Match Day'
 return `<header class="school-mast school-dual"><small>${html(b.school)}</small><h1 tabindex="-1">${status}</h1><p>${date(d.starts)}</p></header>
  ${(b.planning&&!d.lines.length)||b.courtNotices.some(n=>n.post===d.post)?'':`<div class="school-dual-totals" aria-label="Team scores" role="group">
   ${(['varsity','jv'] as const).map(k=>{
    const row=d.totals.find(t=>t.squad===k)
    return `<div><small>${squads[k]}</small><strong>${row?row.won+'–'+row.lost:'—'}</strong>
    <span>${!row?'No courts':row.open?row.open+(d.started?' unfinished':' scheduled'):row.won===row.lost?'Tie':row.won>row.lost?'Win':'Loss'}</span></div>`
   }).join('')}
  </div><p class="school-score-note">Team scores show courts won and lost.</p>`}
  ${m.code?`<p>Your Match Day code · <b>${m.code}</b></p>`:''}`
}

function record(m:Matches){
 if(!m.season.length)return ''
 return `<section class="school-season"><small>Season record</small>
  ${m.season.map(t=>`<p><strong>${squads[t.squad]}</strong><span>${t.won}W · ${t.lost}L · ${t.tied}T</span></p>`).join('')}
  ${m.personal?`<p><strong>Your courts</strong><span>${m.personal.won}W · ${m.personal.lost}L</span></p>`:''}
  <p>Final matches only</p></section>`
}

const choose=(key:string,label:string,options:Record<string,string>,current:string)=>`<label>${label}<select required name="${key}">
 ${Object.entries(options).map(([k,v])=>`<option value="${html(k)}"${k===current?' selected':''}>${html(v)}</option>`).join('')}</select></label>`
function editor(d:Meet,roster:Roster|null,l?:Line){
 if(!l&&d.lines.length>=40)return '<p>This match has all 40 assignments.</p>'
 const other=d.lines.filter(row=>row.id!==l?.id&&scoreLine(row).result==='Pending')
 const free=Array.from({length:10},(_,i)=>i+1).filter(n=>!other.some(row=>row.court===n))
 const people=d.members.filter(m=>!other.some(row=>[row.player,row.partner].includes(m.handle)))
 if(!free.length)return '<p>All ten courts are in use. Finish a court to free it up.</p>'
 if(!people.length)return `<p>${d.members.length?'All available athletes have a court.':'Athletes appear here once every linked guardian allows match records in Access.'}</p>`
 const available=Object.fromEntries(people.map(m=>[m.handle,m.hint+' · '+jerseyLabel(roster,m.handle)]))
 const picker=(key:'player'|'partner',label:string)=>`<div data-pick="${key}">
  ${people.length>10?`<input type="search" autocomplete="off" spellcheck="false" maxlength="8" aria-label="Find ${key}" placeholder="Find ${key} by #, code or hint">
   <span role="status"></span>`:''}
  ${choose(key,label,{'':'Choose '+key,...available},l?.[key]??'')}</div>`
 return `<form data-lineup>
  <div class="school-plan-fields">${choose('squad','Squad',squads,l?.squad??'varsity')}
   ${choose('court','Court',Object.fromEntries(free.map(n=>[n,String(n)])),String(l?.court??free[0]))}</div>
  ${choose('mode','Scoring',scoring,l?.mode??'one')}
  ${choose('kind','Format',{one:'Singles',pair:'Doubles'},l?.doubles?'pair':'one')}
  <p>Check each code on the athlete’s Match Day screen.</p>
  ${picker('player','Player')}
  ${picker('partner','Partner')}
  <button type="submit">${l?'Save changes':'Assign court'}</button>
 </form>`
}

function switcher(d:Meet,waiting:Map<string,string>){
 const open=d.lines.filter(l=>scoreLine(l).result==='Pending')
 if(open.length<2)return ''
 return `<div class="school-switch" role="group" aria-label="Jump to court">
   ${open.map(l=>{
    const score=scoreLine(l).sets.map((set:number[])=>set.join('–')).join(' · ')
    return `<button type="button" class="secondary" data-jump="${l.id}">
     <span>${squads[l.squad]} · Court ${l.court}</span><strong>${l.games?score:waiting.get(l.id)??'Ready'}</strong>
    </button>`
   }).join('')}</div>`
}

function lineCard(d:Meet,l:Line,roster:Roster|null,arrival?:string){
 const locked=!!roster?.locked
 const score=scoreLine(l),final=score.result!=='Pending'
 const canEdit=d.editable&&!d.closed
 const blocked=d.editable&&(!l.player||(l.doubles&&!l.partner))
 const tied=score.sets.at(-1)!.every((n:number)=>n===tiebreakAt(l.mode))
 const label=final?score.result:!l.games?arrival??'Ready':tied?'Tiebreak':'In play'
 const lineLabel='Court '+l.court
 const actors=l.doubles?[l.player,l.partner]:[l.player]
 const actions=canEdit&&d.started&&!blocked
 return `<article class="school-line" data-line="${l.id}" tabindex="-1">
  <div class="school-line-head"><small>${squads[l.squad]} · ${l.doubles?'Doubles':'Singles'}</small><b>${label}</b></div>
  <h2>${lineLabel}</h2>
  ${d.editable?`<p>${actors.map(handle=>handle?jerseyLabel(roster,handle):'Unavailable').join(' + ')}</p>`:''}
  <p>${scoring[l.mode]}</p>
  <table aria-label="${lineLabel} set scores"><thead><tr><th scope="col">Team</th>${score.sets.map((_:unknown,i:number)=>`<th scope="col">Set ${i+1}</th>`).join('')}</tr></thead>
   <tbody>${['Us','Them'].map((name,i)=>`<tr><th scope="row">${name}</th>${score.sets.map((set:number[])=>`<td>${set[i]}</td>`).join('')}</tr>`).join('')}</tbody></table>
  ${actions&&!final?`<div class="school-plan-fields"><button data-side="home">Us +1</button><button class="secondary" data-side="away">Them +1</button></div>
    <p>${tied?'Tap the team that won the tiebreak.':'Add one completed game at a time.'}</p>`:''}
  ${actions&&l.games?'<button class="secondary" data-side="undo">Undo last game</button>':''}
  ${d.editable&&d.lines.length>1?'<button type="button" class="secondary" data-overview>Back to scoreboard</button>':''}
  ${canEdit&&blocked&&!final?'<p>Permission changed. Scoring is paused on this court.</p>':''}
  ${canEdit&&!locked&&!l.games?`<details class="school-compose"><summary>Edit or substitute</summary>${editor(d,roster,l)}</details>`:''}
  ${canEdit&&!locked&&!final?'<button class="secondary" data-remove-line>Remove court</button>':''}
 </article>`
}

export function matchHtml(b:SchoolBoard,following:boolean){
 const m=b.matches,d=m.detail!
 const staff=b.role==='staff',canEdit=d.editable&&!d.closed,locked=!!b.roster?.locked
 const finish=canEdit&&d.totals.length>0&&d.totals.every(t=>!t.open)
 const familyCopy=m.shared?'No court assignment for this athlete.':'Individual match records are off.'
 const ticket=familyCourt(b)
 const waiting=new Map(arrivalCourts(d.lines,b.arrivals).map(({line,status})=>[line.id,status==='here'?'Ready':arrivalLabels[status]]))
 if(!staff&&b.arrivals.length)waiting.set(b.arrivals[0].line,arrivalLabels[b.arrivals[0].status])
 return `${scoreboard(b,d)}
  ${ticket}
  ${arrivalHtml(b)}
  ${!staff&&d.started&&!d.closed?`<button type="button" data-follow class="secondary" aria-pressed="${following}">${following?'Stop live updates':'Follow scores · 15 min'}</button>
    <p class="school-score-note">${following?'Refreshing every minute while open.':'Follow for a refresh every minute while open.'}</p>`:''}
  ${!staff&&!m.shared?'<button type="button" class="secondary" data-match-access>Review access</button>':''}
  ${d.lines.length?readinessHtml(b):''}
  ${courtReceipts(b)}
  ${staff&&(!waiting.size||d.lines.some(l=>!waiting.has(l.id)))?switcher(d,waiting):''}
  ${plannerHtml(b)}
  ${!d.lines.length?readinessHtml(b):''}
  ${canEdit&&!locked?`<details class="school-compose" ${d.lines.length||b.planning?'':'open'}><summary>Add a court</summary>${editor(d,b.roster)}</details>
   ${d.started?'':'<p>Scoring opens at match time. Refresh to start.</p>'}`:''}
  ${finish?'<button data-finish>Finalize match</button>':''}
  ${d.closed&&d.editable?'<button class="secondary" data-reopen>Reopen to correct</button>':''}
  ${ticket?'':d.lines.length?d.lines.map(line=>lineCard(d,line,b.roster,waiting.get(line.id))).join(''):`<p>${staff?'No courts assigned yet.':familyCopy}</p>`}
  ${record(m)}`
}

export function bindMatch(host:HTMLElement,d:Meet,roster:Roster|null,save:(action:MatchAction)=>void){
 const common={post:d.post,revision:d.revision}
 const jump=(target:HTMLElement)=>{
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start'})
 }
 host.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach(button=>{
  button.onclick=()=>jump(host.querySelector<HTMLElement>(`[data-line="${button.dataset.jump}"]`)!)
 })
 host.querySelectorAll<HTMLButtonElement>('[data-overview]').forEach(button=>{
  button.onclick=()=>{
   host.scrollTop=0
   host.querySelector<HTMLElement>('h1')!.focus({preventScroll:true})
  }
 })
 const click=(selector:string,action:()=>void)=>{
  const button=host.querySelector<HTMLButtonElement>(selector)
  if(button)button.onclick=action
 }
 click('[data-finish]',()=>{if(confirm('Finalize all courts and update the season record for each squad?'))save({...common,intent:'finish'})})
 click('[data-reopen]',()=>{if(confirm('Remove this match from season records until you finalize it again?'))save({...common,intent:'reopen'})})
 host.querySelectorAll<HTMLFormElement>('[data-lineup]').forEach(form=>{
  const select=(name:string)=>form.elements.namedItem(name) as HTMLSelectElement
  const partner=select('partner')
  const sync=()=>{
   partner.disabled=select('kind').value==='one'
   partner.closest<HTMLElement>('[data-pick]')!.hidden=partner.disabled
   for(const opt of partner.options)opt.disabled=!!opt.value&&opt.value===select('player').value
   if(partner.value===select('player').value)partner.value=''
  }
  form.onchange=sync
  const filters=Array.from(form.querySelectorAll<HTMLElement>('[data-pick]'),box=>{
   const input=box.querySelector('input'),choices=box.querySelector('select')!
   const [placeholder,...all]=Array.from(choices.options)
   const status=box.querySelector<HTMLElement>('[role=status]')
   const filter=()=>{
    const query=input?.value.trim().toUpperCase()??''
    const squad=select('squad').value as Line['squad']
    const rows=all.filter(opt=>eligible(roster,squad,opt.value)&&
     (jerseyLabel(roster,opt.value).includes(query)||opt.text.toUpperCase().startsWith(query)))
    const previous=choices.value
    choices.replaceChildren(placeholder,...rows)
    choices.value=rows.some(opt=>opt.value===previous)?previous:''
    sync()
    if(status)status.textContent=rows.length===0?'No matching athlete.':!query?'':rows.length===1?'1 match · Check the code below.':rows.length+' matches'
    placeholder.textContent=rows.length?'Choose '+choices.name:'No eligible players'
   }
   if(input)input.oninput=filter
   return filter
  })
  const refresh=()=>filters.forEach(filter=>filter())
  select('squad').onchange=refresh
  if(roster)refresh()
  sync()
  form.onsubmit=e=>{
   e.preventDefault()
   const player=select('player').value
   if(!partner.disabled&&(!partner.value||partner.value===player))return
   const line=form.closest<HTMLElement>('[data-line]')?.dataset.line??null
   save({...common,intent:'lineup',line,player,partner:partner.disabled?null:partner.value,
     court:Number(select('court').value),squad:select('squad').value as Line['squad'],mode:select('mode').value as Line['mode']})
  }
 })
 for(const l of d.lines){
  const card=host.querySelector<HTMLElement>(`[data-line="${l.id}"]`)
  if(!card)continue
  card.querySelectorAll<HTMLButtonElement>('[data-side]').forEach(button=>button.onclick=()=>{
   const side=button.dataset.side as 'home'|'away'|'undo'
   if(side==='undo'&&scoreLine(l).result!=='Pending'&&!confirm('Reopen this court and undo the last game?'))return
   save({...common,intent:'game',line:l.id,side})
  })
  const remove=card.querySelector<HTMLButtonElement>('[data-remove-line]')
  if(remove)remove.onclick=()=>{if(confirm('Remove court '+l.court+' and its unfinished score for everyone?'))save({...common,intent:'removeLine',line:l.id})}
 }
}
