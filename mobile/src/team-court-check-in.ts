import {courtArrivalLabels,type CourtCheckIn,type CourtCheckInChange,type CourtCheckIns,type CourtArrival} from '../../lib/native-team-court-check-in'
import type {SavedTeamLineup} from '../../lib/team-match-lineup-contract'
import {html} from './html'
import './team-court-check-in.css'

export function courtCheckInBoardHtml(lineup:SavedTeamLineup,arrivals:CourtCheckIns,owner:string,message=false) {
 if(!arrivals.team)return ''
 const statuses=new Map(arrivals.team.map(({player,status})=>[player,status]))
 let singles=0,doubles=0
 const courts=lineup.courts.map((court,index)=>({
  index,
  label:court.format==='singles'?`Singles ${++singles}`:`Doubles ${++doubles}`,
  players:court.players.map(id=>({id,name:id===owner?'You':lineup.names[id],status:statuses.get(id)})),
  late:court.players.some(id=>statuses.get(id)==='running_late'),
 })).sort((left,right)=>Number(right.late)-Number(left.late))
 return `<section class="team-court-check-ins" aria-label="Court check-ins"><h3 tabindex="-1">Court check-ins</h3>
  <ul class="team-court-check-in-list">${courts.map(court=>`<li class="team-court-check-in-row" data-readiness="${court.late?'late':court.players.every(p=>p.status==='here')?'ready':'waiting'}" ${court.late?'data-late':''}>
   <h4 tabindex="-1">${court.label}</h4><ul aria-label="${court.label} arrivals">${court.players.map(player=>
    `<li data-check-in-player="${html(player.id)}"><span>${html(player.name)}</span><span data-arrival="${player.status??'waiting'}">${
     player.status?courtArrivalLabels[player.status]:'No check-in yet'}</span></li>`).join('')}</ul>${message&&court.players.some(p=>p.id!==owner)?`<button type="button" class="secondary" data-tag-court="${court.index}">Tag court in team chat</button>`:''}</li>`).join('')}</ul></section>`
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
