import type {SupabaseClient} from '@supabase/supabase-js'
import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'
import {publicCompetitionOwner} from '../../lib/native-competitions-contract'
import {todayDateKey} from '../../lib/team-room-match-flow'
import websiteUi from '../generated/website-ui.json'
import {personalCalendarOccurrence,type CalendarOccurrence} from './calendar-data'
import {loadCompetitions} from './competitions-data'
import {listedExploreCourt,stLouisCourts,type ExploreCourt} from './explore-court-catalog'
import {preferredHittingClub} from './hitting-club-picker'
import {readSavedCourts} from './explore-saved-courts'
import {openCourtFinder} from './explore-court-finder'
import {bindTabSearch} from './tab-search'
import {openCourtDirections} from './explore-court-directions'
import {openCourtInfo,type LoadCourtFeedback} from './explore-court-info'
import {openCourtInvite,type CourtInviteCalendar} from './explore-court-invite'
import {createPrivateCourtStore} from './explore-private-courts'
import {html} from './match-details'
import {loadLatestCourtFeedback} from './personal-match-data'
import {loadTournaments} from './tournaments-data'
import './explore-nearby.css'

type OpenEvent=(trigger:HTMLElement,id?:string)=>void
export type ExploreLayout={last?:{area:string;width:number;viewportHeight:number;scrollY:number;height:number;empty:boolean}}
export type NearbyExploreOptions={owner:string;onTournaments:OpenEvent;onPlayers:(trigger:HTMLElement)=>void;layout?:ExploreLayout;calendar?:{
 changed:()=>void;open:(trigger:HTMLElement,event:CalendarOccurrence)=>void
}}
type ExploreEvent={id:string;kind:'league'|'tournament';name:string;date:string;location:string}

const areaPreference='tiq.explore.play-area'
const stLouisArea=/\b(?:st\.?\s*louis|saint\s+louis)\b|\b(?:ballwin|chesterfield|creve coeur|des peres|kirkwood|maryland heights|webster groves),?\s+(?:mo|missouri)\b/i
const monthFormat=new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'})

function nearbyAreaHtml(){
 return `<label class="explore-nearby-area" for="explore-area"><span>Area</span>
  <span class="explore-picker">
   <select id="explore-area"><option value="all">All areas</option><option value="stl">St. Louis area</option></select>
   ${websiteUi.actionIcons.down}
  </span>
 </label>`
}

export function nearbySectionsHtml(guest:boolean){
 return `<section class="native-section-group explore-court-launch" aria-label="Courts">
  <div class="explore-court-shortcuts" role="group" aria-label="Court shortcuts">
   <header class="tab-hero tab-hero-court explore-spotlight tab-discovery">
    <h1 tabindex="-1">Explore</h1>
    <p>Play in St. Louis.</p>
    <form class="tennis-lookup" role="search" aria-label="St. Louis courts">
     <label class="sr-only" for="explore-court-query">Search St. Louis courts by name, city or ZIP</label>
     <input type="search" id="explore-court-query" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="Court, city or ZIP">
     <button type="button" data-clear-query aria-label="Clear court search" hidden>Clear</button>
     <button type="submit" aria-label="Search courts" aria-haspopup="dialog">${websiteUi.actionIcons.search}</button>
    </form>
    <div class="explore-court-routes">
     <button type="button" class="secondary" data-nearby-find="all" aria-haspopup="dialog">Find courts near me</button>
     <button type="button" class="secondary" data-nearby-find="club" aria-haspopup="dialog">Tennis clubs</button>
    </div>
   </header>
   <div class="play-shortcuts">
    <button class="secondary" type="button" data-nearby-invite aria-haspopup="dialog" aria-labelledby="explore-hit" aria-describedby="explore-hit-caption">
     <img src="./brand/tennis/timing-v1.webp" width="1200" height="400" alt="" loading="lazy" decoding="async">
     <strong id="explore-hit">Invite to hit</strong>
     <span id="explore-hit-caption">Share a time and club</span>
    </button>
    <button class="secondary" type="button" data-nearby-players${guest?'':' aria-haspopup="dialog"'} aria-labelledby="explore-connect" aria-describedby="explore-connect-caption">
     <img src="./brand/tennis/bench-v2.webp" width="1200" height="400" alt="" loading="lazy" decoding="async">
     <strong id="explore-connect">Connect</strong>
     <span id="explore-connect-caption">${guest?'Sign in to add players':'Chat or add a player'}</span>
    </button>
   </div>
  </div>
  <div data-explore-saved hidden></div>
  <div class="explore-nearby-section-heading">
   <h2 id="explore-courts-title">Public courts</h2>
   <button type="button" class="secondary" data-nearby-find="public" aria-label="View all public courts" aria-haspopup="dialog">View all <span aria-hidden="true">›</span></button>
  </div>
  <ul class="explore-court-list" aria-labelledby="explore-courts-title"></ul>
 </section>
 <section class="native-section-group explore-nearby-section" aria-labelledby="explore-upcoming-title">
  <div class="explore-nearby-section-heading">
   <h2 id="explore-upcoming-title">Upcoming play</h2>${nearbyAreaHtml()}
  </div>
  <div data-explore-events>
   <div data-explore-event-list></div>
   <p class="explore-nearby-message" data-explore-event-status role="status"></p>
   <div data-explore-followups></div>
  </div>
  <div class="explore-nearby-actions">
   <button class="secondary" type="button" data-nearby-leagues><span aria-hidden="true">${websiteUi.icons.leagues}</span>Browse leagues</button>
   <button class="secondary" type="button" data-nearby-tournaments><span aria-hidden="true">${websiteUi.icons.tournaments}</span>${guest?'Sign in for tournaments':'Browse tournaments'}</button>
  </div>
 </section>`
}

function courtRow(court:ExploreCourt){
 const id=html(court.id),name=html(court.name)
 return `<li>
  <h3><button class="secondary" type="button" data-nearby-court-info="${id}" aria-label="Court info for ${name}" aria-describedby="area-${id}" aria-haspopup="dialog">${name}<span id="area-${id}">${html(court.area)}</span></button></h3>
  <button class="secondary" type="button" data-nearby-directions="${id}" aria-label="Directions to ${name}" aria-haspopup="dialog">Directions</button>
  ${court.access==='club'?`<button type="button" data-nearby-invite="${id}" aria-label="Invite to hit at ${name}" aria-haspopup="dialog">Invite here</button>`:''}
 </li>`
}

function eventHtml(event:ExploreEvent){
 const month=monthFormat.format(new Date(`${event.date}T12:00:00Z`))
 const kind=event.kind==='league'?'League':'Tournament'
 return `<li><button class="secondary explore-event" type="button" data-explore-kind="${event.kind}" data-explore-id="${html(event.id)}" aria-label="View ${event.kind} ${html(event.name)}" aria-describedby="explore-${event.kind}-${html(event.id)}">
  <time class="match-day-stamp" datetime="${event.date}"><small>${month}</small><b>${Number(event.date.slice(-2))}</b></time>
  <span class="explore-event-copy"><span>${kind}</span><strong>${html(event.name)}</strong><span>${html(event.location||'Location to be confirmed')}</span></span>
  <span class="explore-event-arrow" aria-hidden="true">›</span>
 </button><span class="sr-only" id="explore-${event.kind}-${html(event.id)}">${html(formatCalendarDay(event.date))}${event.location?' · '+html(event.location):''}</span></li>`
}

export function mountNearbyExplore(overview:HTMLElement,client:SupabaseClient,current:()=>boolean,options:NearbyExploreOptions,onLeagues:OpenEvent){
 const {owner,onTournaments}=options
 const guest=owner===publicCompetitionOwner
 const signedInOwner=guest?undefined:owner
 const loadFeedback:LoadCourtFeedback|undefined=signedInOwner
  ?(courtId,active)=>loadLatestCourtFeedback(client,signedInOwner,courtId,active):undefined
 const privateCourts=createPrivateCourtStore(signedInOwner)
 const picker=overview.querySelector<HTMLSelectElement>('#explore-area')!
 const upcoming=overview.querySelector<HTMLElement>('[data-explore-event-list]')!
 const eventStatus=overview.querySelector<HTMLElement>('[data-explore-event-status]')!
 const followups=overview.querySelector<HTMLElement>('[data-explore-followups]')!
 const browse=overview.querySelector<HTMLElement>('.explore-nearby-actions')!
 const lookup=overview.querySelector<HTMLFormElement>('.tennis-lookup')!
 const savedSlot=overview.querySelector<HTMLElement>('[data-explore-saved]')!
 const parks=overview.querySelector<HTMLElement>('.explore-court-list')!
 type Source=ExploreEvent['kind']
 const sources:Source[]=guest?['league']:['league','tournament']
 const events=new Map<Source,ExploreEvent[]>()
 const pending=new Set<Source>()
 const list=document.createElement('ul')
 list.className='explore-event-list'
 const rows=new WeakMap<ExploreEvent,HTMLElement>()
 const results=upcoming.parentElement!
 let invite:ReturnType<typeof openCourtInvite>|undefined
 let finder:ReturnType<typeof openCourtFinder>|undefined
 let directions:ReturnType<typeof openCourtDirections>|undefined
 let info:ReturnType<typeof openCourtInfo>

 const calendarFor=(trigger:HTMLElement):CourtInviteCalendar|undefined=>{
  const calendar=options.calendar
  if(!signedInOwner||!calendar)return
  return {client,changed:calendar.changed,open:saved=>{
   if(!current())return
   invite?.dispose();finder?.dispose();info?.dispose()
   calendar.open(trigger,personalCalendarOccurrence(saved))
  }}
 }

 try { if(localStorage.getItem(areaPreference)==='stl')picker.value='stl' } catch { /* Storage is optional. */ }

 function refreshCourts(){
  // A private address never belongs on the discovery screen or in an invitation.
  const saved=readSavedCourts(signedInOwner)
  const club=preferredHittingClub(saved)
  const caption=savedSlot.closest('section')?.querySelector<HTMLElement>('#explore-hit-caption')
  if(caption)caption.textContent=club?club.name:'Share a time and club'
  const court=listedExploreCourt(saved.home)??stLouisCourts.find(item=>saved.favorites.includes(item.id))
  const label=court?.id===saved.home?'Home court':'Favorite court'
  const key=court?label+court.id:'none'
  if(savedSlot.dataset.selection===key)return
  const active=document.activeElement
  const restore=active instanceof HTMLButtonElement&&(savedSlot.contains(active)||parks.contains(active))?active.dataset:null
  savedSlot.dataset.selection=key
  savedSlot.hidden=!court
  savedSlot.innerHTML=court?`<h2 id="explore-saved-title">${label}</h2>
    <ul class="explore-court-list" aria-labelledby="explore-saved-title">${courtRow(court)}</ul>`:''
  parks.innerHTML=stLouisCourts.filter(item=>item.access==='public'&&item!==court).slice(0,3).map(courtRow).join('')
  if(restore){
   const id=restore.nearbyCourtInfo||restore.nearbyInvite
   const action=restore.nearbyCourtInfo?'data-nearby-court-info':'data-nearby-invite'
   const replacement=id?overview.querySelector<HTMLButtonElement>(`[${action}="${CSS.escape(id)}"]`):null
   const fallback=restore.nearbyCourtInfo?'[data-nearby-find=all]':'.play-shortcuts [data-nearby-invite]'
   ;(replacement??overview.querySelector<HTMLButtonElement>(fallback)!).focus({preventScroll:true})
  }
 }

 function findCourts(trigger:HTMLElement,initialType:'all'|'club'|'public',initialQuery=''){
  if(!current()||finder?.isOpen())return
  finder=openCourtFinder(trigger,current,privateCourts,{
   owner:signedInOwner,loadFeedback,initialType,initialQuery,calendar:calendarFor(trigger),onClose:refreshCourts,
  })
 }
 const courtQuery=lookup.querySelector('input')!
 bindTabSearch(courtQuery)
 lookup.onsubmit=event=>{
  event.preventDefault()
  findCourts(lookup.querySelector<HTMLButtonElement>('button[type=submit]')!,'all',courtQuery.value.trim())
 }
 refreshCourts()

 function render(){
  const local=picker.value==='stl'
  const loading=pending.size>0
  const failed=!loading&&events.size<sources.length
  const today=todayDateKey(new Date(),Intl.DateTimeFormat().resolvedOptions().timeZone)
  const visible=sources.flatMap(source=>events.get(source)??[])
   .filter(event=>event.date>=today&&isValidCalendarDate(event.date)&&(!local||stLouisArea.test(event.location)))
   .sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name)).slice(0,4)
  // Keep the original button (and dialog return focus) when a slower feed
  // inserts a tournament ahead of a league or vice versa.
  const next=visible.map(event=>{
   let row=rows.get(event)
   if(!row){
    const template=document.createElement('template')
    template.innerHTML=eventHtml(event)
    row=template.content.firstElementChild as HTMLElement
    rows.set(event,row)
   }
   return row
  })
  for(const row of Array.from(list.children))if(!next.includes(row as HTMLElement))row.remove()
  next.forEach((row,index)=>{if(row!==list.children[index])list.insertBefore(row,list.children[index]??null)})
  if(next.length&&!list.parentElement)upcoming.append(list)
  if(!next.length)list.remove()
  const last=options.layout?.last
  const reserve=loading&&last?.area===picker.value&&last.width===window.innerWidth?last:undefined
  results.style.minBlockSize=reserve?reserve.height+'px':''
  results.toggleAttribute('data-checking',loading)
  const status=loading?'Checking upcoming play…':failed?'Some events couldn’t load.':visible.length?'':local?'No upcoming events listed in the St. Louis area.':'No upcoming events listed.'
  const openPlay=!visible.length&&!failed&&(!loading||reserve?.empty===true)
  browse.classList.toggle('explore-other-events',openPlay)
  eventStatus.className=status&&(!loading||!visible.length)?'explore-nearby-message':'sr-only'
  eventStatus.textContent=status||`${visible.length} upcoming ${visible.length===1?'event':'events'}`
  followups.innerHTML=(!loading&&local&&!visible.length?'<button class="secondary explore-nearby-followup" type="button" data-nearby-widen>Browse all areas</button>':'')+
   (!loading&&failed?'<button class="secondary explore-nearby-followup" type="button" data-nearby-retry>Try again</button>':'')
 }

 function changeArea(){
  try { localStorage.setItem(areaPreference,picker.value) } catch { /* The current selection still works. */ }
  render()
 }

 async function read(source:Source):Promise<ExploreEvent[]>{
  if(source==='league'){
   const {leagues}=await loadCompetitions(client,owner,current,'discover')
   return leagues.filter(item=>item.status==='active').map(item=>({id:item.id,kind:source,name:item.name,date:item.startsOn,location:item.location}))
  }
  const {tournaments}=await loadTournaments(client,owner,current)
  return tournaments.filter(item=>item.status!=='completed').map(item=>({id:item.id,kind:source,name:item.name,date:item.date,location:item.location}))
 }
 function load(){
  if(pending.size)return
  for(const source of sources){
   if(events.has(source))continue
   pending.add(source)
   void read(source).then(rows=>{if(current())events.set(source,rows)},()=>{/* A missing source stays retryable. */})
    .finally(()=>{pending.delete(source);if(current())render()})
  }
  render()
 }

 picker.onchange=changeArea
 overview.onclick=event=>{
  const target=event.target instanceof Element?event.target.closest<HTMLElement>('button,a'):null
  if(!target||!current())return
  if(target.matches('[data-nearby-leagues]'))onLeagues(target)
  else if(target.matches('[data-nearby-tournaments]'))onTournaments(target)
  else if(target.dataset.exploreKind==='league')onLeagues(target,target.dataset.exploreId)
  else if(target.dataset.exploreKind==='tournament')onTournaments(target,target.dataset.exploreId)
  else if(target.matches('[data-nearby-players]'))options.onPlayers(target)
  else if(target.dataset.nearbyFind){
   const type=target.dataset.nearbyFind
   if(type==='all'||type==='club'||type==='public')findCourts(target,type)
  }else if(target.matches('[data-nearby-invite]')&&!invite?.isOpen()){
   const selected=target.dataset.nearbyInvite
   if(selected&&listedExploreCourt(selected)?.access!=='club')return
   invite=openCourtInvite(target,current,signedInOwner,selected,refreshCourts,calendarFor(target))
  }else if(target.dataset.nearbyCourtInfo&&!info?.isOpen()){
   const court=stLouisCourts.find(venue=>venue.id===target.dataset.nearbyCourtInfo)
   if(court)info=openCourtInfo(court,target,current,{owner:signedInOwner,loadFeedback,onSaved:refreshCourts,calendar:calendarFor(target)})
  }else if(target.dataset.nearbyDirections&&!directions?.isOpen()){
   const court=stLouisCourts.find(venue=>venue.id===target.dataset.nearbyDirections)
   if(court)directions=openCourtDirections(court,target,current)
  }else if(target.matches('[data-nearby-widen]')){
   picker.value='all';picker.focus({preventScroll:true});changeArea()
  }else if(target.matches('[data-nearby-retry]')){
   picker.focus({preventScroll:true});void load()
  }
 }
 void load()
 const last=options.layout?.last
 if(last&&last.area===picker.value&&last.width===innerWidth&&last.viewportHeight===innerHeight&&last.scrollY>0){
  window.scrollTo(0,last.scrollY)
 }
 return {dispose:()=>{
  // Remember the position and occupied space in this session, never the event data.
  if(options.layout&&results.isConnected&&!pending.size&&events.size===sources.length){
   options.layout.last={area:picker.value,width:innerWidth,viewportHeight:innerHeight,scrollY:window.scrollY,
    height:results.getBoundingClientRect().height,empty:!list.childElementCount}
  }
  invite?.dispose();finder?.dispose();directions?.dispose();info?.dispose()
 },back:()=>{
  if(finder?.isOpen())return finder.back()
  if(info?.isOpen())return info.back()
  if(directions?.isOpen()){directions.dispose();return true}
  if(!invite?.isOpen())return false
  invite.dispose();return true
 }}
}
