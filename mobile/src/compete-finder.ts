import type {SupabaseClient} from '@supabase/supabase-js'
import {isValidCalendarDate} from '../../lib/calendar-date'
import {loadCompetitions} from './competitions-data'
import {loadTournaments} from './tournaments-data'
import {bindTabSearch} from './tab-search'
import {leagueStatus,tournamentStatus} from './competition-directory'
import {html} from './match-details'

type Kind='league'|'tournament'
type EventRow={id:string;name:string;date:string;end?:string;location:string;detail:string;status:string}
type Listing={rows:EventRow[];more:boolean}
type OpenEvent=(kind:Kind,id:string,trigger:HTMLButtonElement)=>void
const kinds:Kind[]=['league','tournament']
const titles={league:'Leagues',tournament:'Tournaments'}
let dayFormat:Intl.DateTimeFormat|undefined
function eventDates({date,end}:EventRow){
 if(!isValidCalendarDate(date))return 'Date to be confirmed'
 const start=new Date(date+'T12:00:00Z')
 dayFormat??=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
 return end&&end>date&&isValidCalendarDate(end)&&typeof dayFormat.formatRange==='function'
  ?dayFormat.formatRange(start,new Date(end+'T12:00:00Z')):dayFormat.format(start)
}

function cards(kind:Kind,{rows,more}:Listing){
 if(!rows.length)return ''
 const list=(items:EventRow[])=>'<ul>'+items.map(item=>{
  return `<li><button class="secondary" type="button" data-open-event="${html(item.id)}" aria-haspopup="dialog">
   <small>${html(item.status)}</small><strong>${html(item.name)}</strong>
   <span>${html([eventDates(item),item.detail].filter(Boolean).join(' · '))}</span>
   <span>${html(item.location||'Location to be confirmed')}</span>
  </button></li>`
 }).join('')+'</ul>'
 return `<h2>${titles[kind]}</h2>${list(rows.slice(0,3))}
  ${rows.length>3?`<details><summary>Show ${rows.length-3} more ${kind}${rows.length===4?'':'s'}</summary>${list(rows.slice(3))}</details>`:''}
  ${more?'<p>Try a longer name to narrow the list.</p>':''}`
}

export function bindCompeteFinder(host:HTMLElement,client:SupabaseClient,owner:string,current:()=>boolean,open:OpenEvent){
 const form=host.querySelector<HTMLFormElement>('[data-compete-finder] .tennis-lookup')
 if(!form)return
 const input=form.querySelector('input')!
 const submit=form.querySelector<HTMLButtonElement>('button[type=submit]')!
 const syncClear=bindTabSearch(input)
 const results=host.querySelector<HTMLElement>('#compete-results')!
 const status=results.querySelector<HTMLElement>('[role=status]')!
 const slots={league:results.querySelector<HTMLElement>('[data-event-list=league]')!,tournament:results.querySelector<HTMLElement>('[data-event-list=tournament]')!}
 const loaded=new Map<Kind,Listing>()
 const pending=new Set<Kind>()
 let revision=0
 function reset(){
  revision++
  results.hidden=true
  status.textContent=''
  for(const kind of kinds)slots[kind].replaceChildren()
  loaded.clear();pending.clear()
 }
 function clear(){
  reset();input.value='';syncClear();input.focus()
 }
 async function read(kind:Kind,query:string,active:()=>boolean):Promise<Listing>{
  if(kind==='league'){
   const {leagues,moreLeagues}=await loadCompetitions(client,owner,active,'discover',query)
   return {more:moreLeagues,rows:leagues.map(l=>({
    id:l.id,name:l.name,date:l.startsOn,end:l.endsOn,location:l.location,
    status:[l.testMode?'Private test':'',leagueStatus(l.status)].filter(Boolean).join(' · '),
    detail:[l.format==='team'?'Team':'Individual',l.flight].filter(Boolean).join(' · '),
   }))}
  }
  const {tournaments,more}=await loadTournaments(client,owner,active,query)
  return {more,rows:tournaments.map(t=>({
   id:t.id,name:t.name,date:t.date,location:t.location,
   status:[t.testMode?'Private test':'',tournamentStatus(t)].filter(Boolean).join(' · '),
   detail:t.isEvent?'':t.formatLabel,
  }))}
 }
 function summarize(){
  const count=Array.from(loaded.values()).reduce((sum,list)=>sum+list.rows.length,0)
  const more=Array.from(loaded.values()).some(list=>list.more)
  status.textContent=pending.size?'Searching competitions…':loaded.size<2?'Some results are unavailable':
   count?`${count}${more?'+':''} ${count===1&&!more?'competition':'competitions'} found`:
    input.value.trim()?'No matches. Try a shorter name.':'No competitions listed yet.'
 }
 function search(sources:Kind[]){
  const query=input.value.trim()
  const version=revision
  const active=()=>version===revision&&current()&&results.isConnected
  for(const kind of sources){
   if(pending.has(kind))continue
   pending.add(kind)
   slots[kind].replaceChildren()
   void read(kind,query,active).then(list=>{
    if(!active())return
    loaded.set(kind,list)
    slots[kind].innerHTML=cards(kind,list)
   }).catch(()=>{
    if(active())slots[kind].innerHTML=`<button type="button" class="secondary" data-retry="${kind}">Retry ${titles[kind].toLowerCase()}</button>`
   }).finally(()=>{
    if(active()){pending.delete(kind);summarize()}
   })
  }
  results.hidden=false
  summarize()
  // Keep the input and results adjacent in keyboard order. The live status announces changes.
  submit.focus({preventScroll:true})
 }
 form.onsubmit=event=>{
  event.preventDefault()
  if(!current()||pending.size)return
  reset();search(kinds)
 }
 input.oninput=reset
 input.onkeydown=event=>{
  if(event.key==='Escape'&&!event.isComposing&&!results.hidden){event.preventDefault();clear()}
 }
 results.onclick=event=>{
  const button=event.target instanceof Element?event.target.closest('button'):null
  if(!button||!current())return
  if(button.hasAttribute('data-compete-clear')){clear();return}
  const kind=button.closest<HTMLElement>('[data-event-list]')?.dataset.eventList
  if(kind!=='league'&&kind!=='tournament')return
  if(button.hasAttribute('data-retry')){search([kind]);return}
  const id=button.dataset.openEvent
  if(id&&loaded.get(kind)?.rows.some(row=>row.id===id))open(kind,id,button)
 }
}
