import {courtArrivalLabels,type CourtCheckIn,type CourtCheckInChange,type CourtCheckIns,type CourtArrival} from '../../lib/native-team-court-check-in'
import type {SavedTeamLineup} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {availableLineupReserves} from './team-lineup-publication'
import type {TeamResults} from '../../lib/team-results-contract'
import {coverOptions,coverRecord} from './team-day-insights'
import {html} from './html'
import './team-court-check-in.css'

export function courtCheckInBoardHtml(lineup:SavedTeamLineup,arrivals:CourtCheckIns,owner:string,message=false) {
 if(!arrivals.team)return ''
 const statuses=new Map(arrivals.team.map(({player,status})=>[player,status]))
 let singles=0,doubles=0
 const priority={late:0,missing:1,travel:2,ready:3}
 const courts=lineup.courts.map((court,index)=>{
  const players=court.players.map(id=>({id,name:id===owner?'You':lineup.names[id],status:statuses.get(id)}))
  const late=players.filter(p=>p.status==='running_late').length
  const missing=players.filter(p=>!p.status).length
  const traveling=players.filter(p=>p.status==='on_my_way').length
  const state:keyof typeof priority=late?'late':missing?'missing':traveling?'travel':'ready'
  return {index,players,late,state,
   label:court.format==='singles'?`Singles ${++singles}`:`Doubles ${++doubles}`,
   summary:late?`${late} late`:missing?`${missing} to check in`:traveling?`${traveling} en route`:'All here'}
 }).sort((a,b)=>priority[a.state]-priority[b.state])
 const ready=courts.filter(c=>c.state==='ready').length
 return `<section class="team-court-check-ins" aria-label="Court check-ins"><h3 tabindex="-1">Court check-ins</h3>
  ${courts.length>1?`<div class="court-overview" role="group" aria-label="Jump to court">
   <strong>${ready} of ${courts.length} courts ready</strong>
   ${courts.map(c=>`<button type="button" class="secondary" data-jump-court="${c.index}" data-state="${c.state}">
    <span>${c.label}</span><small>${c.summary}</small></button>`).join('')}
  </div>`:''}
  <ul class="team-court-check-in-list">${courts.map(court=>`<li class="team-court-check-in-row" data-court-index="${court.index}" data-readiness="${court.late?'late':court.state==='ready'?'ready':'waiting'}" ${court.late?'data-late':''}>
   <h4 tabindex="-1">${court.label}</h4><ul aria-label="${court.label} arrivals">${court.players.map(player=>
    `<li data-check-in-player="${html(player.id)}"><span>${html(player.name)}</span><span data-arrival="${player.status??'waiting'}">${
     player.status?courtArrivalLabels[player.status]:'No check-in yet'}</span></li>`).join('')}</ul>${message&&court.players.some(p=>p.id!==owner)?`<button type="button" class="secondary" data-tag-court="${court.index}">Tag court in team chat</button>`:''}</li>`).join('')}</ul></section>`
}

export function bindCourtOverview(host:HTMLElement){
 const board=host.querySelector('.team-court-check-ins')
 board?.querySelectorAll<HTMLButtonElement>('[data-jump-court]').forEach(button=>{
  button.onclick=()=>{
   const row=board.querySelector<HTMLElement>(`[data-court-index="${button.dataset.jumpCourt}"]`)
   row?.querySelector('h4')?.focus({preventScroll:true})
   row?.scrollIntoView({block:'center'})
  }
 })
}

export function showCourtBackups(host:HTMLElement,lineup:SavedTeamLineup,replies:TeamMatchReplies|null|undefined,
 open:(player:string,button:HTMLButtonElement)=>void,loadHistory:()=>Promise<TeamResults>,fixtureId:string,live=false){
 const board=host.querySelector('.team-court-check-ins')
 if(!board||!replies?.lineupRoster||replies.sharedLineup?.version!==lineup.version)return
 const backups=availableLineupReserves([...lineup.courts,...(replies.savedLineup?.courts??[])],replies.lineupRoster)
 const out=new Set(replies.lineupRoster.filter(p=>p.choice==='out').map(p=>p.id))
 board.querySelectorAll<HTMLElement>('[data-check-in-player]').forEach(row=>{
  const id=row.dataset.checkInPlayer!
  if(!out.has(id)&&!row.querySelector('[data-arrival="running_late"]'))return
  const panel=document.createElement('details')
  panel.className='court-backups'
  panel.innerHTML=`<summary>${out.has(id)?'Out · Backups':'View backups'} (${backups.length})</summary>
   ${backups.length?`<p>Marked In · Unassigned</p><ul>${backups.map(p=>`<li>${html(p.name)}</li>`).join('')}</ul>`:'<p>No unassigned teammates marked In.</p>'}
   ${live?'<p>Send a private request once the player withdraws in Match Day.</p>':'<p>Review your private lineup before publishing changes.</p>'}
   <button type="button" class="secondary">${live?'Open live court':'Review replacement'}</button>`
  panel.querySelector('button')!.onclick=event=>open(id,event.currentTarget as HTMLButtonElement)
  const court=lineup.courts.find(c=>c.players.includes(id))
  if(court&&backups.length){
   const list=panel.querySelector('ul')!
   const note=panel.querySelector('p')!
   note.setAttribute('role','status')
   let loaded=false
   panel.ontoggle=async()=>{
    if(!panel.open||loaded||!panel.isConnected)return
    loaded=true
    note.textContent='Checking team results…'
    try{
     const history=await loadHistory()
     if(!panel.isConnected)return
     const options=coverOptions(history,court.players,backups,[...out,id],fixtureId)
     const hasResults=options.some(p=>p.format)
     note.textContent=hasResults?(history.more?'Marked In · Recent results':'Marked In · Team results'):'No matching court results yet.'
     const empty=hasResults?`<small>No ${history.more?'recent ':''}${court.format} results${history.more?'':' yet'}</small>`:''
     list.innerHTML=options.map(p=>`<li>${html(p.name)}${coverRecord(p,lineup.names,court.format==='doubles')||empty}</li>`).join('')
    }catch{
     loaded=false
     note.textContent='Team results unavailable.'
    }
   }
  }
  row.append(panel)
 })
}

export function courtCheckInControlsHtml(own:CourtCheckIn|null,locked:boolean,pending:boolean) {
 return `<div class="team-own-arrival"><p><strong>Your arrival</strong><span>${own?courtArrivalLabels[own.status]:'No check-in yet'}</span></p>
  <div class="team-own-arrival-actions" role="group" aria-label="Your arrival">${Object.entries(courtArrivalLabels).map(([status,label])=>
   `<button type="button" class="secondary" data-court-arrival="${status}" aria-pressed="${own?.status===status}" ${locked||pending?'disabled':''}>${label}</button>`).join('')}</div>
  <p class="rating-context">Running late alerts your captains.</p>
  ${pending&&!locked?'<button type="button" class="secondary" data-retry-court-arrival>Retry same check-in</button>':''}</div>`
}

export function focusCourtCheckIn(host:HTMLElement,player:string) {
 const row=Array.from(host.querySelectorAll<HTMLElement>('[data-check-in-player]')).find(item=>item.dataset.checkInPlayer===player)
 const heading=row?.closest('.team-court-check-in-row')?.querySelector<HTMLElement>('h4')
 if(!heading)return false
 heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest'})
 return true
}

export function courtCheckInChange(revision:string,lineupVersion:string,own:CourtCheckIn|null,status:CourtArrival):CourtCheckInChange {
 return {revision,lineupVersion,expected:own?.id??null,id:crypto.randomUUID(),status}
}
