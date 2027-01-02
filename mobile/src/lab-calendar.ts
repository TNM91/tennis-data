import type {SupabaseClient} from '@supabase/supabase-js'
import {CapacitorHttp,type HttpOptions,type HttpResponse} from '@capacitor/core'
import {eventCalendarStart,isValidCalendarDate} from '../../lib/calendar-date'
import {html} from './match-details'
import {calendarRequest,calendarOccurrences,calendarTournamentEntry,isCurrentCalendarOccurrence,isPracticeInProgress,isScheduledCompetitionMatch,localCalendarDate,shiftCalendarDay,type CalendarOccurrence,type CalendarPractice,type CalendarTournamentEntry} from './calendar-data'
import {loadCalendarSources} from './calendar-practices-data'
import {needsCalendarReply,scheduleSummary} from './calendar-planner'
import {declinedDate,labPriorities,labTeamFixtures,nextLabTeamChange} from './lab-priorities'
import {readCalendarWeeklyReps} from './calendar-weekly-reps'
import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import type {CalendarTeamMatch,NativeCalendar} from '../../lib/native-calendar-contract'
import {calendarScorecardSeed,hittingPlanScorecardSeed,type CalendarScorecardSeed} from './personal-match-data'
import {hittingPlanTimeZone} from '../../lib/hitting-plan'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {hittingPlanCourt} from './explore-court-catalog'
import {firstPartyBuild} from './build-scope'
import websiteUi from '../generated/website-ui.json'
export type CourtEvent={id:string;source:'personal'|'competition';title:string;date:string;time:string;location:string;detail:string;kind:string;readiness:string;recurrence:string}
export type CourtCalendar={events:CourtEvent[];competitionUnavailable:boolean}
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Calendar unavailable.');return v as Record<string,unknown>}
const text=(v:unknown,max=2000)=>{if(typeof v!=='string'||v.length>max)throw Error('Calendar unavailable.');return v}
export function parseCourtCalendar(value:unknown):CourtCalendar{
 const r=object(value)
 if(r.ok!==true||!Array.isArray(r.items)||!Array.isArray(r.competitionItems)||r.items.length>10000||r.competitionItems.length>10000||JSON.stringify(r).length>8000000)throw Error('Calendar unavailable.')
 const competitionUnavailable=text(r.competitionWarning).length>0
 const events:CourtEvent[]=[]
 for(const source of ['personal','competition'] as const)for(const raw of source==='personal'?r.items:r.competitionItems){
  const e=object(raw),date=text(e.date,10),time=text(e.time,20),id=text(e.id,300)
  if(!id||!isValidCalendarDate(date)||time&&!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time))throw Error('Calendar unavailable.')
  const kind=text(source==='personal'?e.kind:e.eventType,30),response=e.responseStatus
  const recurrence=source==='personal'?text(e.recurrenceRule,30):''
  if(source==='personal'&&!['practice','match','lesson','reminder','availability'].includes(kind)||source==='competition'&&!['match','competition'].includes(kind)||!['','FREQ=DAILY','FREQ=WEEKLY','FREQ=MONTHLY'].includes(recurrence))throw Error('Calendar unavailable.')
  if(source==='competition'&&(response!==undefined&&!['','available','unavailable'].includes(String(response))||e.responseIsStale!==undefined&&typeof e.responseIsStale!=='boolean'))throw Error('Calendar unavailable.')
  events.push({id,source,title:text(e.title)||'Calendar event',date,time,location:text(e.location),detail:source==='competition'?text(e.detail):'',kind,recurrence,readiness:source==='personal'?'Personal calendar':response==='unavailable'?'Marked unavailable':response==='available'&&!e.responseIsStale?'Availability confirmed':'Availability needs a reply'})
 }
 if(new Set(events.map(e=>e.source+':'+e.id)).size!==events.length)throw Error('Calendar unavailable.')
 return {events:events.sort((a,b)=>(a.date+'T'+a.time).localeCompare(b.date+'T'+b.time)),competitionUnavailable}
}
export async function loadCourtCalendar(client:SupabaseClient,owner:string,current:()=>boolean,send:(o:HttpOptions)=>Promise<HttpResponse>=o=>CapacitorHttp.get(o)){
 const own=async()=>{const {data,error}=await client.auth.getSession();if(error||!current()||data.session?.user.id!==owner)throw Error('Calendar unavailable.');return data.session}
 const session=await own(),r=await send({url:'https://www.tenaceiq.com/api/player/calendar-items',headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store'},webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000})
 await own();if(r.status!==200)throw Error('Calendar unavailable.');return parseCourtCalendar(r.data)
}
export function courtCalendarHtml(calendar:CourtCalendar,now=new Date()){
 const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'),upcoming=calendar.events.filter(e=>e.date>=today)
 // Match the website's next-match rule. Recurring personal entries retain their saved date;
 // do not invent occurrences that the account endpoint did not return.
 const next=calendar.competitionUnavailable?undefined:upcoming.find(e=>e.kind==='match')
 const dateLabel=(e:CourtEvent)=>new Date(e.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'})+(e.time?' · '+e.time.slice(0,5):' · Time not set')
 const values:Record<string,string>=next?{TIQ_EVENT_TITLE:next.title,TIQ_EVENT_DATE:dateLabel(next),TIQ_EVENT_DETAIL:[next.detail,next.location].filter(Boolean).join(' · ')||'Saved match',TIQ_EVENT_READINESS:next.readiness}:{}
 const card=next?'<div class="website-ui website-lab">'+websiteUi.nextCourt.replace(/TIQ_EVENT_[A-Z]+/g,key=>html(values[key]||''))+'</div>':''
 return card+(calendar.competitionUnavailable?'<p role="alert">Competition dates are unavailable. These personal dates may not include your next match. Refresh to try again.</p>':'')+'<details id="lab-calendar-dates"><summary>Saved calendar dates</summary><p>Account calendar entries and league or tournament dates. Team-room practices and dates saved only in a browser are not included. Availability replies and calendar edits are available on the website.</p>'+(upcoming.length?upcoming.slice(0,100).map(e=>'<article><h3>'+html(e.title)+'</h3><p>'+html(dateLabel(e))+'</p><p>'+html([e.kind,e.location,e.detail,e.readiness].filter(Boolean).join(' · '))+'</p>'+(e.recurrence?'<p>Repeats '+html(e.recurrence.replace('FREQ=','').toLowerCase())+' from the saved date. Future occurrences are not expanded here.</p>':'')+'</article>').join('')+(upcoming.length>100?'<p>Showing the next 100 saved entries.</p>':''):'<p>No upcoming saved dates in the calendars loaded.</p>')+'</details>'
}
function highlightDateParts(event:CalendarOccurrence,now:Date){
 const today=event.timeZone?todayDateKey(now,event.timeZone):localCalendarDate(now)
 const days=(Date.parse(event.date)-Date.parse(today))/86400000
 const label=new Date(event.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})
 const date=days===0?'Today':days===1?'Tomorrow · '+label:days>1?'In '+days+' days · '+label:label
 const time=formatCaptainPracticeTimeRange(event.time.slice(0,5),event.endTime)
 const start=event.timeZone&&time&&!event.hittingPlan?eventCalendarStart(event.date,event.time.slice(0,5),event.timeZone):null
 const zone=event.hittingPlan?'CT':start?new Intl.DateTimeFormat('en-US',{timeZone:event.timeZone,timeZoneName:'short'}).formatToParts(start).find(part=>part.type==='timeZoneName')?.value:''
 const when=[date,time&&zone?time+' '+zone:time].filter(Boolean).join(' · ')
 return {when,where:hittingPlanCourt(event)?.destination??event.location}
}
export function highlightDateDetails(event:CalendarOccurrence,now:Date){
 const {when,where}=highlightDateParts(event,now)
 return [when,where].filter(Boolean).join(' · ')
}
function fillDateStamp(stamp:Element,date:string){
 const day=new Date(date+'T12:00:00Z')
 stamp.querySelector('small')!.textContent=day.toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})
 stamp.querySelector('b')!.textContent=String(day.getUTCDate())
}
type OpenCalendarHighlight=(button:HTMLButtonElement,event:CalendarOccurrence|undefined,onClose:(changed:boolean)=>void)=>void
type TeamAction='lineup'|'check-in'|'scores'
type CalendarHighlightShortcuts={
 today?:HTMLElement
 dailySchedule?:(day:CalendarOccurrence[],open:(button:HTMLButtonElement,event:CalendarOccurrence)=>void,openDay:boolean,featuredTeam?:string,upcoming?:CalendarOccurrence[],lead?:{key:string;button:HTMLButtonElement})=>void
 team?:(button:HTMLButtonElement,team:CalendarTeamMatch,action:TeamAction,onReturn:(changed:boolean)=>void)=>void
 replies?:{button:HTMLButtonElement;open:OpenCalendarHighlight}
 tournament?:{button:HTMLButtonElement;open:(button:HTMLButtonElement,entry:CalendarTournamentEntry,onClose:(changed:boolean)=>void)=>void}
 practice?:(button:HTMLButtonElement,practice:CalendarPractice,event:CalendarOccurrence,startNow?:boolean)=>void
 scorecard?:(seed:CalendarScorecardSeed)=>void
}
// Only wake at a real change to the match card. Keep the current controls
// mounted while a dialog owns focus, including dialogs removed without close().
function watchTeamChange(at:number,active:()=>boolean,update:()=>void){
 let dialogWatch:MutationObserver|undefined
 let timer:number
 const check=()=>{
  dialogWatch?.disconnect()
  if(!active())return
  if(document.hidden){
   document.addEventListener('visibilitychange',check,{once:true})
   return
  }
  const remaining=at-Date.now()
  if(remaining>0){timer=window.setTimeout(check,remaining);return}
  const dialog=document.querySelector('dialog[open]')
  if(dialog?.parentNode){
   dialogWatch=new MutationObserver(check)
   dialogWatch.observe(dialog,{attributes:true,attributeFilter:['open']})
   dialogWatch.observe(dialog.parentNode,{childList:true})
   return
  }
  update()
 }
 timer=window.setTimeout(check,Math.max(0,at-Date.now()))
 return ()=>{
  clearTimeout(timer)
  document.removeEventListener('visibilitychange',check)
  dialogWatch?.disconnect()
 }
}
export function createCalendarHighlights(client:SupabaseClient,currentOwner:()=>string|undefined){
 let version=0
 let stopClock:(()=>void)|undefined
 const stopTeamClock=()=>{stopClock?.();stopClock=undefined}
 let cached:{owner:string;from:string;today:string;expires:number;read:Promise<NativeCalendar|null>;value?:NativeCalendar|null}|null=null
 const clear=()=>{version++;cached=null}
 let refreshPractice=(calendarChanged:boolean)=>{if(calendarChanged)clear()}
 const readWeek=(owner:string)=>{
  const now=new Date(),today=localCalendarDate(now)
  const clubYesterday=firstPartyBuild?shiftCalendarDay(todayDateKey(now,hittingPlanTimeZone),-1):today
  const from=clubYesterday<today?clubYesterday:today
  if(cached?.owner===owner&&cached.from===from&&cached.today===today&&Date.now()<cached.expires)return cached.read
  const request=++version
  const active=()=>request===version&&currentOwner()===owner
  const read=loadCalendarSources(client,owner,active,{from,to:shiftCalendarDay(today,6)},
   (client,owner,current,query)=>calendarRequest(client,owner,current,query,undefined,undefined,true)).catch(()=>null)
  cached={owner,from,today,expires:Date.now()+5*60_000,read}
  void read.then(value=>{
   if(!active()||cached?.read!==read)return
   cached.value=value
   if(!value||value.warnings.length)cached.expires=Date.now()+30_000
  })
  return read
 }
 // On a warm tab switch, place the actual event before the rest of the page
 // measures or restores focus. readWeek still checks owner, day and expiry.
 const paintWeek=(owner:string,paint:(calendar:NativeCalendar|null)=>void)=>{
  const read=readWeek(owner)
  if(cached?.read===read&&cached.value!==undefined)paint(cached.value)
  else void read.then(calendar=>{if(cached?.read===read)paint(calendar)})
 }
 const mount=(host:HTMLElement,owner:string,current:()=>boolean,linked:boolean,
  open:OpenCalendarHighlight,kind:'up-next'|'match'='up-next',
  shortcuts?:CalendarHighlightShortcuts)=>{
  const {replies,tournament,practice,scorecard}=shortcuts??{}
  const matchOnly=kind==='match'
  host.innerHTML=`<button type="button" class="secondary app-tool" data-calendar-state="loading">
   <span class="app-tool-icon" aria-hidden="true">${matchOnly||shortcuts?.today?'<span class="match-day-stamp"><small></small><b></b></span>':websiteUi.icons.calendar}</span>
   <span class="app-tool-copy">
    <small data-next-kicker>${matchOnly?'Your next match':'Your calendar'}</small>
    <strong data-next-title>Open Calendar</strong>
    <span data-next-details>Matches, lessons and practice.</span>
    <span class="lab-next-action" data-next-action hidden>View event</span>
   </span><span aria-hidden="true">›</span>
  </button>${scorecard?`<button type="button" class="secondary app-tool" data-lab-calendar-scorecard hidden>
   <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.tournaments}</span>
   <span class="app-tool-copy">
    <small data-scorecard-kicker>Completed today</small>
    <strong data-scorecard-opponent></strong>
    <span class="lab-next-action">Open scorecard</span>
   </span><span aria-hidden="true">›</span>
  </button>`:''}`
  const button=host.querySelector<HTMLButtonElement>('button')!
  const scorecardButton=host.querySelector<HTMLButtonElement>('[data-lab-calendar-scorecard]')
  const kicker=button.querySelector<HTMLElement>('[data-next-kicker]')!
  const title=button.querySelector<HTMLElement>('[data-next-title]')!
  const details=button.querySelector<HTMLElement>('[data-next-details]')!
  const action=button.querySelector<HTMLElement>('[data-next-action]')!
  if(!matchOnly)button.hidden=true
  const calendarButton=document.createElement('button')
  calendarButton.type='button'
  calendarButton.className='secondary lab-next-calendar'
  calendarButton.textContent='View in Calendar'
  const quick=document.createElement('div')
  quick.className='lab-practice-start'
  quick.innerHTML='<div><small>Next practice</small><strong></strong><span></span></div><button type="button" data-lab-start>Start practice</button><p role="status"></p>'
  const start=quick.querySelector('button')!
  const status=quick.querySelector('p')!
  let upcomingPractice:CalendarOccurrence|undefined
  const completedButton=document.createElement('button')
  completedButton.type='button';completedButton.className='secondary lab-next-calendar';completedButton.dataset.labPracticeCompletion=''
  let completedPractice:CalendarOccurrence|undefined
  const active=()=>host.isConnected&&current()
  let event:CalendarOccurrence|undefined
  let scheduledPractice:CalendarPractice|undefined
  let lastCalendar:NativeCalendar|null=null
  let paintedMinute=0
  // Reuse an unchanged week, but always recheck the owner, day and cache lifetime.
  const returnFromTeam=(changed:boolean)=>{
   if(!active())return
   if(changed||!lastCalendar||lastCalendar.warnings.length){afterClose(true);return}
   paintWeek(owner,calendar=>{
    if(calendar!==lastCalendar||paintedMinute!==Math.floor(Date.now()/60000))paint(calendar)
   })
  }
  let replyEvent:CalendarOccurrence|undefined
  let tournamentEntry:CalendarTournamentEntry|undefined
  let completedScorecard:CalendarScorecardSeed|undefined
  const paint=(calendar:NativeCalendar|null)=>{
   if(!active())return
   lastCalendar=calendar
   const now=new Date()
   paintedMinute=Math.floor(now.getTime()/60000)
   const incomplete=!calendar||calendar.warnings.length>0
   const events=calendar?calendarOccurrences(calendar):[]
   const expanded=!!host.querySelector('.daily-teams[open]')
   const focusedMatch=document.activeElement===button&&event?.source==='team'&&event.kind==='match'?event.key:undefined
   const focusedAction=host.contains(document.activeElement)&&document.activeElement?.closest('[data-lab-team]')?document.activeElement as HTMLElement:null
   host.querySelectorAll('[data-lab-team]').forEach(el=>el.remove())
   // Season dates also use source "team" but have no Match Day room.
   const fixtures=shortcuts?.team&&calendar?labTeamFixtures(calendar,now):[]
   if(shortcuts?.team){
    stopTeamClock()
    const change=nextLabTeamChange(fixtures,now)
    if(change!==undefined)stopClock=watchTeamChange(change,()=>active()&&currentOwner()===owner,()=>paint(calendar))
   }
   const startedCount=fixtures.filter(f=>f.started).length
   completedPractice=practice?events.filter(item=>item.practiceCompletion?.state==='completed').sort((a,b)=>a.practiceCompletion?.state==='completed'&&b.practiceCompletion?.state==='completed'?b.practiceCompletion.completedAt.localeCompare(a.practiceCompletion.completedAt):0)[0]:undefined
   if(completedPractice){completedButton.textContent='Completed practice: '+completedPractice.title+' · View saved session';if(!completedButton.isConnected)host.append(completedButton)}
   else completedButton.remove()
   if(scorecardButton){
    const today=localCalendarDate(now)
    const completed=incomplete?[]:calendar.competitions.flatMap(match=>{
     if(match.kind!=='tournament'||match.status!=='Completed'||match.date!==today)return []
     const seed=calendarScorecardSeed(match,today)
     return seed?[seed]:[]
    })
    const clubToday=todayDateKey(now,hittingPlanTimeZone)
    const clubYesterday=shiftCalendarDay(clubToday,-1)
    const hittingScorecard=completed.length===1?undefined:events.reduce<{title:string;seed:CalendarScorecardSeed}|undefined>((latest,item)=>{
     const seed=item.date===clubToday||item.date===clubYesterday?hittingPlanScorecardSeed(item,now):undefined
     return seed?{title:item.title,seed}:latest
    },undefined)
    completedScorecard=completed.length===1?completed[0]:hittingScorecard?.seed
    if(!completedScorecard&&document.activeElement===scorecardButton)button.focus({preventScroll:true})
    scorecardButton.hidden=!completedScorecard
    const hitDay=hittingScorecard?.seed.date===clubToday?'Earlier today':'Yesterday'
    scorecardButton.querySelector<HTMLElement>('[data-scorecard-kicker]')!.textContent=hittingScorecard
     ?hitDay+(clubToday!==today?' · CT':''):'Completed today'
    scorecardButton.querySelector<HTMLElement>('[data-scorecard-opponent]')!.textContent=hittingScorecard?hittingScorecard.title:completedScorecard?.opponent
     ?'vs '+completedScorecard.opponent:'Tournament match'
   }
   const matches=matchOnly&&calendar
    ?new Map(calendar.competitions.filter(item=>item.eventType==='match').map(item=>[item.id,item]))
    :null
   const links=practice?readCalendarWeeklyReps(owner):undefined
   const linkedRep=(item:CalendarOccurrence)=>item.source==='personal'&&item.kind==='practice'&&!item.recurring?links?.get(item.id):undefined
   let skippedDone=false
   const today=shortcuts?.today
   const eligible=(item:CalendarOccurrence)=>{
    if(!calendar)return false
    if((matches&&(item.source!=='competition'||!matches.has(item.id)))||!isCurrentCalendarOccurrence(item,calendar,now))return false
    if(!linkedRep(item)?.progress?.completed)return true
    skippedDone=true
    return false
   }
   let nextAlert:string|undefined
   let replyLabel=''
   if(today&&firstPartyBuild&&!matchOnly){
    const remaining=events.filter(eligible)
    const confirmedMatches=new Set(calendar?.competitions.filter(c=>isScheduledCompetitionMatch(c)&&c.responseStatus==='available'&&!c.responseIsStale).map(c=>c.id))
    const {day,pending,lead,preview,extras,openDay}=labPriorities(remaining,now,confirmedMatches)
    event=lead
    if(lead&&needsCalendarReply(lead))replyLabel=pending.length===1?'1 reply due':'Reply needed'
    button.toggleAttribute('data-today-replies',!!replyLabel)
    const playable=day.filter(e=>e.source!=='competition'||confirmedMatches.has(e.id))
    shortcuts?.dailySchedule?.(playable,(b,item)=>{
     b.focus({preventScroll:true})
     if(b.closest('.daily-warning')){open(b,item,afterClose);return}
     if(item.practiceFocus){void startPractice(b,item);return}
     const team=item.source==='team'&&item.kind==='match'&&calendar?.teamMatches?.find(m=>m.roomId===item.id)
     if(team&&shortcuts.team){shortcuts.team(b,team,'lineup',returnFromTeam);return}
     open(b,item,afterClose)
    },!incomplete&&openDay&&!startedCount,lead?.source==='team'&&fixtures.some(f=>f.item.key===lead.key)?lead.key:undefined,incomplete?[]:remaining.filter(e=>e.source==='competition'&&(confirmedMatches.has(e.id)||e.matchNeedsReply)),
     lead?.source==='competition'&&!incomplete&&confirmedMatches.has(lead.id)?{key:lead.key,button}:undefined)
    const alerts=pending.length?scheduleSummary(remaining,{reviewReplies:true}).replyWarnings:undefined
    if(event)nextAlert=alerts?.get(event.key)?.label
    const timing=(item:CalendarOccurrence)=>{
     const warning=alerts?.get(item.key)
     return warning?'<span class="reply-timing">'+html(warning.label)+' · '+html(warning.other.title)+'</span>':''
    }
    const hasMatchOrEvent=Boolean(lead||startedCount)
    if(today.hasAttribute('data-upcoming')!==hasMatchOrEvent){
     today.toggleAttribute('data-upcoming',hasMatchOrEvent)
     today.dispatchEvent(new Event('agendachange'))
    }
    const state=today.querySelector<HTMLElement>('[data-today-state]')!
    const previewButton=today.querySelector<HTMLButtonElement>('[data-agenda-preview]')!
    const list=today.querySelector<HTMLDetailsElement>('.today-agenda')!
    const summary=list.querySelector('summary')!
    const focused=today.contains(document.activeElement)
    // Reuse this calendar read. No extra fetch on expand or event open.
    const week=today.querySelector<HTMLDetailsElement>('.play-week')
    if(week){
     week.hidden=!remaining.length
     const count=pending.length
     const totals=week.querySelector('small')!
     totals.textContent=[remaining.length+(remaining.length===1?' event':' events'),
      count?count+' to answer':'',incomplete?'Partial':''].filter(Boolean).join(' · ')
     if(alerts?.size){
      const flag=document.createElement('strong')
      flag.textContent=alerts.size+(alerts.size===1?' timing alert':' timing alerts')
      totals.append(flag)
     }
     const renderWeek=()=>{
      if(!week.open||!active())return
      const rows=week.querySelector('div')!
      const focusedKey=rows.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.weekEvent:undefined
      const items=[...pending,...remaining.filter(item=>!needsCalendarReply(item))]
      rows.replaceChildren(...items.map(item=>{
       const b=document.createElement('button')
       b.type='button'
       b.dataset.weekEvent=item.key
       b.className='secondary'
       const {when,where}=highlightDateParts(item,now)
       b.innerHTML='<time datetime="'+html(item.date)+'">'+html(when)+'</time><strong>'+html(item.title)+'</strong>'+
        (where?'<span>'+html(where)+'</span>':'')+timing(item)+
        (needsCalendarReply(item)?'<b>Review &amp; reply <i aria-hidden="true">›</i></b>':declinedDate(item)?'<span>'+html(item.readiness)+'</span>':'')
       b.onclick=()=>{if(active()&&b.isConnected){b.focus({preventScroll:true});open(b,item,afterClose)}}
       return b
      }))
      if(focusedKey)(Array.from(rows.querySelectorAll('button')).find(b=>b.dataset.weekEvent===focusedKey)??week.querySelector('summary'))?.focus({preventScroll:true})
     }
     week.ontoggle=renderWeek
     if(week.open)renderWeek()
    }
    // Keep the next court and the answer it needs ahead of optional training.
    // On an open day a distant event can wait until after today's drill.
    const focus=today.querySelector<HTMLElement>('.daily-focus')
    const scheduleFirst=Boolean(pending.length||day.length||startedCount)
    if(focus&&host.parentElement===today&&scheduleFirst!==(focus.previousElementSibling===list)){
     if(focus.contains(document.activeElement)){
      if(scheduleFirst)focus.before(host,previewButton,list)
      else focus.after(host,previewButton,list)
     }else if(scheduleFirst)list.after(focus)
     else host.before(focus)
    }
    const total=day.length+startedCount
    const count=total?total+(total===1?' event today':' events today'):pending.length?'Plan your week':'Open day'
    state.textContent=[incomplete?'Some dates unavailable':count,pending.length>1?pending.length+' replies due':''].filter(Boolean).join(' · ')
    const reply=preview&&needsCalendarReply(preview)
    previewButton.hidden=!preview
    previewButton.toggleAttribute('data-today-replies',!!reply&&!replyLabel)
    previewButton.replaceChildren()
    previewButton.onclick=null
    if(preview){
     const match=preview.kind==='match'||confirmedMatches.has(preview.id)
     const label=!reply?(match?'Next match':'Up next'):replyLabel?'Also needs a reply':pending.length===1?'1 reply due':'Review & reply'
     previewButton.innerHTML='<span><small>'+html(label)+'</small><strong>'+html(preview.title)+'</strong>'+
      '<span>'+html(highlightDateDetails(preview,now))+'</span>'+timing(preview)+'</span><span aria-hidden="true">›</span>'
     previewButton.onclick=()=>{
      if(!active()||!previewButton.isConnected||previewButton.hidden)return
      previewButton.focus({preventScroll:true})
      open(previewButton,preview,afterClose)
     }
    }
    list.hidden=!extras.length
    summary.textContent=(extras.every(item=>day.includes(item))?'More today':extras.every(item=>pending.includes(item))?'Pending replies':'Today & replies')+' · '+extras.length
    const rows=list.querySelector('div')!
    rows.replaceChildren(...extras.map(item=>{
     const b=document.createElement('button')
     b.type='button';b.className='secondary'
     b.innerHTML='<strong>'+html(item.title)+'</strong><span>'+html(highlightDateDetails(item,now))+'</span>'+timing(item)+(pending.includes(item)?'<b>Review &amp; reply</b>':'')
     b.onclick=()=>{if(active()&&b.isConnected){b.focus({preventScroll:true});open(b,item,afterClose)}}
     return b
    }))
    if(focused&&(!today.contains(document.activeElement)||document.activeElement?.closest('[hidden]')))today.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
   }else event=events.find(eligible)
   scheduledPractice=event&&practice?(event.practiceFocus??linkedRep(event)):undefined
   if(firstPartyBuild&&practice&&!matchOnly){
    upcomingPractice=calendar?events.find(item=>item.source==='personal'&&item.kind==='practice'&&!item.recurring&&item.practiceFocus&&!item.practiceCompletion&&isCurrentCalendarOccurrence(item,calendar,now)):undefined
    if(upcomingPractice){
     quick.querySelector('div')!.hidden=upcomingPractice===event
     quick.querySelector('strong')!.textContent=upcomingPractice.title
     quick.querySelector('span')!.textContent=highlightDateDetails(upcomingPractice,now)
     start.setAttribute('aria-label','Start practice · '+upcomingPractice.title)
     if(!quick.isConnected)button.after(quick)
    }else quick.remove()
    status.textContent=''
   }
   if(tournament){
    const next=calendar?events.find(item=>{
     const match=item.source==='competition'?matches?.get(item.id):undefined
     return match&&calendarTournamentEntry(match)&&isScheduledCompetitionMatch(match)&&isCurrentCalendarOccurrence(item,calendar,now)
    }):undefined
    const match=next?matches?.get(next.id):undefined
    tournamentEntry=calendarTournamentEntry(match)
    if(!tournamentEntry&&document.activeElement===tournament.button){
     const fallback=event?button:host.parentElement?.querySelector<HTMLElement>('h1')
     fallback?.focus({preventScroll:true})
    }
    tournament.button.hidden=!tournamentEntry
    tournament.button.querySelector<HTMLElement>('[data-compete-event-name]')!.textContent=match?.competitionName??''
   }
   if(replies){
    const pending=calendar?events.filter(item=>item.matchNeedsReply&&isCurrentCalendarOccurrence(item,calendar,now)):[]
    replyEvent=pending[0]
    const count=replies.button.querySelector('[data-reply-count]')
    if(count){
     count.textContent=String(pending.length)
     replies.button.setAttribute('aria-description',pending.length+' awaiting a reply in the next seven days')
    }
    if(!replyEvent&&document.activeElement===replies.button){
     const destination=event?button:host.parentElement?.querySelector<HTMLElement>('h1')
     destination?.focus({preventScroll:true})
    }
    replies.button.hidden=!replyEvent
   }
   if(matchOnly){
    if(!event&&host.contains(document.activeElement)){
     host.parentElement?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true})
    }
    host.hidden=!event
    if(!event)return
   }
   if(!matchOnly)button.hidden=!event
   button.dataset.calendarState=event?'event':'empty'
   const featured=fixtures.find(f=>f.item.key===event?.key)
   // Dock the featured match under its calendar button. Keep a started
   // fixture separate so tomorrow’s opponent is never shown twice.
   const primary=fixtures[0]
   const ticket=({item,team,day,started,arrival}:typeof fixtures[number],first:boolean)=>{
    const row=document.createElement('div')
    row.className='lab-fixture'
    row.dataset.eventKey=item.key
    row.toggleAttribute('data-before-serve',day&&!started)
    row.setAttribute('role','group')
    row.setAttribute('aria-label',item.title)
    // The featured calendar button already displays its date and venue.
    if(item.key!==event?.key){
     row.innerHTML=`<div class="lab-fixture-heading">
      <span class="match-day-stamp" aria-hidden="true"><small></small><b></b></span>
      <div><small>${day?'Match Day':first?'Next team match':'Team match'}</small><h3>${html(item.title)}</h3>
       <p>${html(highlightDateDetails(item,now))}</p></div></div>`
     fillDateStamp(row.querySelector('.match-day-stamp')!,item.date)
    }
    const actions=document.createElement('div')
    actions.className='lab-fixture-actions'
    const add=(key:TeamAction,label:string)=>{
     const b=document.createElement('button')
     b.type='button';b.className='secondary';b.dataset.teamAction=key
     if(key===(started?'scores':arrival?'check-in':'lineup')){
      b.dataset.priority=''
      b.setAttribute('aria-description',started?'Past the scheduled start':arrival?'Match starts within the hour':'Before your match')
     }
     b.textContent=label
     b.onclick=()=>{if(active()&&b.isConnected)shortcuts?.team?.(b,team,key,returnFromTeam)}
     actions.append(b)
    }
    if(!started)add('lineup','RSVP & lineup')
    add('check-in',day?'Check-in':'Check-in & scores')
    if(day)add('scores','Live scores')
    row.append(actions)
    return row
   }
   const mountTicket=(fixture:typeof fixtures[number],others:typeof fixtures)=>{
    const strip=document.createElement('section')
    strip.className='md-season'
    strip.dataset.labTeam=''
    strip.dataset.eventKey=fixture.item.key
    strip.append(ticket(fixture,true))
    if(others.length){
     const more=document.createElement('details')
     more.className='daily-teams'
     more.open=expanded
     more.innerHTML='<summary>Other team matches · '+others.length+'</summary>'
     const showOthers=()=>{
      if(!more.open||more.childElementCount>1)return
      for(const other of others)more.append(ticket(other,false))
     }
     more.ontoggle=showOthers
     showOthers()
     strip.append(more)
    }
    if(fixture===featured){
     strip.classList.add('lab-team-actions')
     button.after(strip)
    }else if(fixture.started)host.prepend(strip)
    else host.append(strip)
   }
   if(primary){
    const first=primary.started?primary:featured??primary
    mountTicket(first,fixtures.filter(f=>f!==featured&&f!==first))
    if(featured&&featured!==first)mountTicket(featured,[])
   }
   if(focusedAction||(focusedMatch&&focusedMatch!==event?.key)){
    const key=focusedMatch??focusedAction?.closest<HTMLElement>('.lab-fixture')?.dataset.eventKey
    const row=Array.from(host.querySelectorAll<HTMLElement>('.lab-fixture')).find(el=>el.dataset.eventKey===key)
    const destination=focusedAction?.matches('summary')?host.querySelector<HTMLElement>('.daily-teams summary'):
     row?.querySelector<HTMLElement>('[data-team-action="'+(focusedAction?.dataset.teamAction??'check-in')+'"]')??row?.querySelector('button')
    const more=destination?.closest('details')
    if(more&&!destination?.matches('summary'))more.open=true
    const restore=destination??(event?button:today?.querySelector('h2'))
    restore?.focus({preventScroll:true})
   }
   kicker.textContent=replyLabel||(matchOnly?'Your next match':!event?'Your calendar':isPracticeInProgress(event,now)?'Scheduled now':incomplete?'Next loaded date':featured?.day?'Match Day':'Up next')
   const match=event?matches?.get(event.id):undefined
   if(scheduledPractice){if(!calendarButton.isConnected)host.append(calendarButton)}
   else if(calendarButton.isConnected){
    if(document.activeElement===calendarButton)button.focus({preventScroll:true})
    calendarButton.remove()
   }
   const stamp=button.querySelector('.match-day-stamp')
   if(stamp&&event)fillDateStamp(stamp,event.date)
   title.textContent=match?.opponent?'vs '+match.opponent:event?.title??'Open Calendar'
   action.hidden=!event
   if(!event){details.textContent=incomplete?'Check your tennis dates.':skippedDone?'No other dates in the next 7 days.':'No events in the next 7 days.';return}
   const teamPractice=event.source==='team'&&event.kind==='practice'
   const needsReply=needsCalendarReply(event)
   action.toggleAttribute('data-reply-needed',Boolean(needsReply))
   if(featured)action.textContent=featured.arrival?'Starts within the hour · View in Calendar':'View in Calendar'
   else if(replyLabel)action.textContent=teamPractice?'RSVP to practice':event.readiness.startsWith('Schedule changed')?'Review schedule change':'Review & reply'
   else if(teamPractice||event.groupPractice)action.textContent=(needsReply?'RSVP':'View practice')+' · '+event.readiness
   else if(matchOnly||event.source==='competition'&&calendar?.competitions.some(item=>item.id===event?.id&&item.eventType==='match'))action.textContent=(needsReply?'Review match':'View match')+' · '+event.readiness
   else action.textContent=scheduledPractice?'Open practice drill':event.hittingPlan?'View plan · '+event.readiness:event.source==='team'?(needsReply?'Review & reply':'View match'):'View event'
   const {when,where}=highlightDateParts(event,now)
   // Keep each time with its AM/PM suffix, even at larger text sizes.
   const stampText=today?when.replace(/ (AM|PM)\b/g,'\u00a0$1'):when
   details.textContent=[match?.opponent?match.competitionName:'',stampText].filter(Boolean).join(' · ')
   if(where){
    const venue=document.createElement('span')
    venue.className='next-venue'
    venue.textContent=where
    details.append(' ',venue)
   }
   if(nextAlert){
    const note=document.createElement('span')
    note.className='reply-timing'
    note.textContent=nextAlert
    details.append(note)
   }
  }
  const refresh=()=>paintWeek(owner,paint)
  const afterClose=(changed:boolean)=>{
   if(!changed)return
   clear()
   if((linked||shortcuts?.team)&&active())refresh()
  }
  if(!matchOnly)refreshPractice=calendarChanged=>{
   if(calendarChanged)afterClose(true)
   else if(lastCalendar)paint(lastCalendar)
  }
  button.onclick=()=>{
   if(!active())return
   button.focus({preventScroll:true})
   if(scheduledPractice&&practice&&event)practice(button,scheduledPractice,event)
   else open(button,event,afterClose)
  }
  start.onclick=()=>{if(upcomingPractice)void startPractice(start,upcomingPractice)}
  const startPractice=async(trigger:HTMLButtonElement,original:CalendarOccurrence)=>{
   if(!active()||!practice||start.disabled||trigger.disabled)return
   const daily=trigger.closest('.daily-focus')?.querySelector<HTMLElement>('[data-daily-notice]')
   const report=(message:string)=>{
    if(daily)daily.textContent=message
    else status.textContent=message
   }
   start.disabled=trigger.disabled=true
   report('Checking practice…')
   clear()
   const read=readWeek(owner)
   const fresh=await read
   start.disabled=trigger.disabled=false
   if(!active()||!trigger.isConnected)return
   if(cached?.read!==read||!fresh){report('Couldn’t verify the date. Try again.');return}
   const item=calendarOccurrences(fresh).find(row=>row.source==='personal'&&row.id===original.id)
   const display=(row:CalendarOccurrence)=>[row.date,row.time,row.title,row.location,row.practiceFocus?.cardId,row.practiceFocus?.target]
   if(!item?.practiceFocus||item.kind!=='practice'||item.recurring||item.practiceCompletion||!isCurrentCalendarOccurrence(item,fresh,new Date())||
      display(item).some((value,i)=>value!==display(original)[i])){
    paint(fresh)
    report('Practice changed. Check the updated details before starting.')
    if(!trigger.isConnected)button.focus({preventScroll:true})
    return
   }
   report('')
   practice(trigger,item.practiceFocus,item,true)
  }
  calendarButton.onclick=()=>{
   if(!active()||!event)return
   calendarButton.focus({preventScroll:true})
   open(calendarButton,event,changed=>{
    if(active()&&!calendarButton.isConnected)button.focus({preventScroll:true})
    afterClose(changed)
   })
  }
  completedButton.onclick=()=>{if(active()&&completedPractice){completedButton.focus({preventScroll:true});open(completedButton,completedPractice,afterClose)}}
  if(replies)replies.button.onclick=()=>{
   if(!active()||!replyEvent)return
   replies.button.focus({preventScroll:true})
   replies.open(replies.button,replyEvent,afterClose)
  }
  if(tournament)tournament.button.onclick=()=>{
   if(!active()||!tournamentEntry)return
   tournament.button.focus({preventScroll:true})
   tournament.open(tournament.button,tournamentEntry,afterClose)
  }
  if(scorecardButton&&scorecard)scorecardButton.onclick=()=>{
   if(active()&&completedScorecard)scorecard(completedScorecard)
  }
  if(linked||shortcuts?.team)refresh()
  return afterClose
 }
 const mountLesson=(button:HTMLButtonElement,owner:string,current:()=>boolean,open:OpenCalendarHighlight)=>{
  const title=button.querySelector('strong')!
  const details=button.querySelector('.app-tool-copy > span')!
  const defaultTitle=title.textContent
  const defaultDetails=details.textContent
  const kicker=document.createElement('small')
  kicker.textContent='Next lesson'
  kicker.hidden=true
  title.before(kicker)
  const active=()=>button.isConnected&&current()
  let lesson:CalendarOccurrence|undefined
  const paint=(calendar:NativeCalendar|null)=>{
   if(!active())return
   const now=new Date()
   lesson=calendar?calendarOccurrences(calendar).find(event=>
    event.source==='coach'&&event.kind==='lesson'&&isCurrentCalendarOccurrence(event,calendar,now)):undefined
   title.textContent=lesson?.title??defaultTitle
   details.textContent=lesson?highlightDateDetails(lesson,now):defaultDetails
   kicker.hidden=!lesson
   button.toggleAttribute('data-next-lesson',Boolean(lesson))
  }
  const refresh=()=>paintWeek(owner,paint)
  refresh()
  return ()=>{
   if(!active())return
   button.focus({preventScroll:true})
   open(button,lesson,changed=>{
    if(!changed)return
    clear()
    if(active())refresh()
   })
  }
 }
 return {mount,mountLesson,clear,stopTeamClock,expire:()=>{if(cached)cached.expires=0},
  refreshPractice:(calendarChanged:boolean)=>refreshPractice(calendarChanged)}
}
