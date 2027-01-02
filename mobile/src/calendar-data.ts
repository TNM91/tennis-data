import {privatePracticesHeader,practicesWarning,readCalendarPractices} from '../../lib/native-calendar-practices-contract'
import type {SupabaseClient} from '@supabase/supabase-js'
import {practiceCompletionHeader,readPracticeCompletionSummary,type PracticeCompletionSummary} from '../../lib/practice-completion-contract'
import {CapacitorHttp,type HttpOptions,type HttpResponse} from '@capacitor/core'
import {calendarObject as obj,calendarText as text,calendarId as id,calendarDate as date,calendarRevision as revision,calendarRange,calendarDraft,readCalendarCompetitionView,readCalendarTeamMatches,readSeasonMatches,matchDayHeader,type CalendarTeamMatch,seasonHeader,calendarTeamMatchesHeader,TEAM_MATCH_DATES_UNAVAILABLE,CHAT_HIT_DATES_UNAVAILABLE,type CalendarRange,type NativeCalendar,type CalendarIntent} from '../../lib/native-calendar-contract'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
import {weeklySkipTimes} from './calendar-skips'
import type {PlayerCompetitionScheduleEvent} from '../../lib/player-competition-schedule'
import {buildTennisCalendarFeed} from '../../lib/tiq-league-schedule-calendar'
import {eventCalendarStart,isValidCalendarDate} from '../../lib/calendar-date'
import {resolveCalendarLocation} from '../../lib/calendar-location'
import {buildPracticeCalendarRange} from '../../lib/captain-practice-rsvp'
import type {CalendarTeamPractice} from '../../lib/native-calendar-practices-contract'
import {leagueSubCalendarHeader} from '../../lib/league-sub-contract'
import {firstPartyBuild} from './build-scope'
import {practiceCalendarDetails,practiceMinutes} from './group-practice-calendar'
import {teamLeagueLabel,privateTeamRoomId} from '../../lib/private-team-contract'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {hittingPlanConfirmed,hittingPlanTimeZone,type HittingPlan} from '../../lib/hitting-plan'
import {hittingPlanCourt} from './explore-court-catalog'
import {chatHitsHeader,hitVenue,readCalendarChatHits,type CalendarChatHit} from '../../lib/chat-hit-contract'
import {groupPracticesHeader,groupPracticesWarning,readCalendarGroupPractices,type CalendarGroupPractice} from '../../lib/calendar-group-practices'
import {listedHittingClub} from '../../lib/hitting-clubs'
import {coachId} from '../../lib/native-coach-contract'
import {calendarPracticeFocusHeader,calendarPracticeFocusVersion,type ScorecardPractice} from '../../lib/level-up/scorecard-practice'
import type {CalendarWeeklyRep} from './calendar-weekly-reps'

export function readCalendarItem(raw:unknown):PlayerCalendarItem|null{
 if(raw===null)return null
 const r=obj(raw),draft=calendarDraft({id:r.id,title:r.title,date:r.date,time:r.time,location:r.location,kind:r.kind,recurrenceRule:r.recurrenceRule,availabilityStatus:r.availabilityStatus,venueDirectoryId:r.venueDirectoryId||'',venuePreferenceId:r.venuePreferenceId||'',hittingPlan:r.hittingPlan,practiceFocus:r.practiceFocus})
 if(draft.hittingPlan&&!hittingPlanCourt(draft))delete draft.hittingPlan
 return {...draft,createdAt:revision(r.createdAt),updatedAt:revision(r.updatedAt),...(r.practiceCompletion!==undefined&&draft.practiceFocus?{practiceCompletion:readPracticeCompletionSummary(r.practiceCompletion)}:{})}
}
const time=(v:unknown)=>{const s=text(v,20);if(s&&!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(s))throw Error('Calendar time unavailable.');return s}
const unique=<T extends {id:string}>(list:T[])=>{if(new Set(list.map(e=>e.id)).size!==list.length)throw Error('Refresh the calendar.');return list}
export function readCalendar(value:unknown,owner:string,range:CalendarRange):NativeCalendar{
 const r=obj(value),window=obj(r.range)
 if(r.ok!==true||r.owner!==owner||window.from!==range.from||window.to!==range.to||JSON.stringify(r).length>3000000||!Array.isArray(r.personal)||r.personal.length>500||!Array.isArray(r.competitions)||r.competitions.length>1000||!Array.isArray(r.coach)||r.coach.length>1000||!Array.isArray(r.warnings)||r.warnings.length>6)throw Error('Calendar account or dates changed. Refresh to try again.')
 const personal=unique(r.personal.map(p=>{const item=readCalendarItem(p);if(!item)throw Error();return item}))
 const competitions=unique(r.competitions.map((raw):NativeCalendar['competitions'][number]=>{
  const e=obj(raw)
  if(!['league','tournament'].includes(String(e.kind))||!['match','competition'].includes(String(e.eventType))||!['','available','unavailable'].includes(String(e.responseStatus??''))||typeof e.responseIsStale!=='boolean')throw Error('Competition dates unavailable.')
  const event={id:id(e.id),kind:e.kind,eventType:e.eventType,competitionId:id(e.competitionId),competitionName:text(e.competitionName,2000),title:text(e.title,2000),date:date(e.date),time:time(e.time),location:text(e.location,2000),opponent:text(e.opponent,2000),detail:text(e.detail,8000),href:'',status:text(e.status,80),responseStatus:e.responseStatus||'',responseUpdatedAt:e.responseUpdatedAt?revision(e.responseUpdatedAt):'',responseIsStale:e.responseIsStale} as PlayerCompetitionScheduleEvent
  const publishedView=readCalendarCompetitionView(event,e.publishedView)
  const scorecardFormat=firstPartyBuild&&publishedView&&event.eventType==='match'&&(e.scorecardFormat==='singles'||e.scorecardFormat==='doubles')?e.scorecardFormat:undefined
  const timeZone=firstPartyBuild&&publishedView&&e.kind==='league'&&typeof e.timeZone==='string'
   ? text(e.timeZone,80):undefined
  if(timeZone)new Intl.DateTimeFormat('en',{timeZone})
  return {...event,publishedView,...(scorecardFormat?{scorecardFormat}:{}),...(timeZone?{timeZone}:{})}
 }))
 const coach=unique(r.coach.map(raw=>{const e=obj(raw);if(!['lesson','reminder'].includes(String(e.kind)))throw Error();return {id:id(e.id),title:text(e.title,2000),date:date(e.date),time:time(e.time),location:text(e.location,2000),detail:text(e.detail,8000),kind:e.kind as 'lesson'|'reminder'}}))
 if([...competitions,...coach].some(e=>e.date<range.from||e.date>range.to))throw Error('Calendar range changed.')
 const warnings=r.warnings.map(w=>text(w,300))
 let seasonMatches:NativeCalendar['seasonMatches']
 if(firstPartyBuild&&r.seasonMatches!==undefined){
  try{seasonMatches=readSeasonMatches(r.seasonMatches,range)}
  catch{warnings.push(TEAM_MATCH_DATES_UNAVAILABLE)}
 }
 let startedTeamMatches:NativeCalendar['startedTeamMatches']
 if(firstPartyBuild&&r.startedTeamMatches!==undefined){
  try{startedTeamMatches=readCalendarTeamMatches(r.startedTeamMatches,range)}
  catch{warnings.push(TEAM_MATCH_DATES_UNAVAILABLE)}
 }
 let teamMatches:NativeCalendar['teamMatches']
 if(firstPartyBuild&&r.teamMatches!==undefined){
  try{teamMatches=readCalendarTeamMatches(r.teamMatches,range)}
  catch{warnings.push(TEAM_MATCH_DATES_UNAVAILABLE)}
 }
 let chatHits:NativeCalendar['chatHits']
 if(firstPartyBuild&&r.chatHits!==undefined){
  try{chatHits=readCalendarChatHits(r.chatHits,range.from,range.to)}
  catch{warnings.push(CHAT_HIT_DATES_UNAVAILABLE)}
 }
 let groupPractices:NativeCalendar['groupPractices']
 if(firstPartyBuild&&r.groupPractices!==undefined&&!warnings.includes(groupPracticesWarning)){
  try{groupPractices=readCalendarGroupPractices(r.groupPractices,range)}
  catch{warnings.push(groupPracticesWarning)}
 }
 let practices:NativeCalendar['practices']
 if(firstPartyBuild&&r.practices!==undefined&&!warnings.includes(practicesWarning)){
  try{
   const parsed=readCalendarPractices({ok:true,owner,range,practices:r.practices},owner,range)
   if(parsed.some(p=>!privateTeamRoomId(p.scope.leagueName)))throw Error('Invalid practice scope')
   practices=parsed
  }catch{warnings.push(practicesWarning)}
 }
 return {owner,range,personal,competitions,coach,warnings,...(practices?{practices}:{}),...(warnings.includes(practicesWarning)?{practicesUnavailable:true}:{}),...(seasonMatches?{seasonMatches}:{}),...(teamMatches?{teamMatches}:{}),...(startedTeamMatches?{startedTeamMatches}:{}),...(chatHits?{chatHits}:{}),...(groupPractices?{groupPractices}:{})}
}
export class CalendarRequestFault extends Error{constructor(public status:number,message:string){super(message)}}
export async function calendarRequest(client:SupabaseClient,owner:string,current:()=>boolean,query:Record<string,string>={},intent?:CalendarIntent,send:(o:HttpOptions)=>Promise<HttpResponse>=o=>intent?CapacitorHttp.post(o):CapacitorHttp.get(o),includeMatchDay=false){
 const own=async()=>{const {data,error}=await client.auth.getSession();if(error||!current()||data.session?.user.id!==owner||!data.session.access_token)throw Error('Sign in again to open your calendar.');return data.session}
 const session=await own()
 const endpoint=firstPartyBuild?'https://www.tenaceiq.com/api/mobile/first-party/calendar':'https://www.tenaceiq.com/api/mobile/calendar'
 const headers:Record<string,string>={Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',[calendarPracticeFocusHeader]:String(calendarPracticeFocusVersion)}
 if(firstPartyBuild){headers[practiceCompletionHeader]='1';headers[leagueSubCalendarHeader]='1'}
 if(intent)headers['Content-Type']='application/json'
 else if(firstPartyBuild&&query.from&&query.to){if(includeMatchDay)headers[matchDayHeader]='1';headers[calendarTeamMatchesHeader]='1';headers[seasonHeader]='1';headers[chatHitsHeader]='1';headers[privatePracticesHeader]='1';headers[groupPracticesHeader]='1'}
 const result=await send({url:endpoint+(Object.keys(query).length?'?'+new URLSearchParams(query):''),headers,...(intent?{data:intent}:{}),webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000})
 await own()
 const r=obj(result.data)
 if(result.status!==200||r.ok!==true)throw new CalendarRequestFault(result.status,result.status===409?'This date changed. Check the saved entry and review it again.':'The calendar result couldn’t be confirmed. Check the saved entry before trying again.')
 if(r.owner!==owner||firstPartyBuild&&r.releaseScope!=='first-party'||JSON.stringify(r).length>3000000)throw Error('Calendar account changed.')
 return r
}
export const localCalendarDate=(now=new Date())=>[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
export function shiftCalendarDay(day:string,days:number){date(day);const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function calendarWindow(day:string,mode:'week'|'month'):CalendarRange{
 date(day);const d=new Date(day+'T12:00:00Z')
 if(mode==='week'){const from=shiftCalendarDay(day,-((d.getUTCDay()+6)%7));return calendarRange(from,shiftCalendarDay(from,6))}
 const first=day.slice(0,7)+'-01',next=new Date(first+'T12:00:00Z');next.setUTCMonth(next.getUTCMonth()+1);return calendarRange(first,shiftCalendarDay(next.toISOString().slice(0,10),-1))
}
export function shiftCalendarPeriod(day:string,mode:'week'|'month',direction:number){
 if(mode==='week')return shiftCalendarDay(day,direction*7)
 const d=new Date(day.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+direction);return d.toISOString().slice(0,10)
}
export type CalendarPractice=CalendarWeeklyRep|ScorecardPractice
export type CalendarOccurrence={competitionMatch?:{opponent:string};availabilityStatus?:PlayerCalendarItem['availabilityStatus'];scorecardFormat?:'singles'|'doubles';key:string;id:string;source:'personal'|'competition'|'coach'|'team'|'chat';endTime?:string;timeZone?:string;teamStatus?:CalendarTeamPractice['status'];title:string;date:string;time:string;location:string;detail:string;kind:string;recurring:boolean;readiness:string;matchNeedsReply?:boolean;hittingPlan?:HittingPlan;practiceFocus?:ScorecardPractice;practiceCompletion?:PracticeCompletionSummary;chatHit?:CalendarChatHit;groupPractice?:CalendarGroupPractice}
export function calendarCoachAssignmentId(event:Pick<CalendarOccurrence,'id'|'kind'|'source'>){
 if(event.source!=='coach')return
 const prefix=event.kind==='lesson'?'coach-lesson-':event.kind==='reminder'?'coach-assignment-':''
 if(!prefix||!event.id.startsWith(prefix))return
 try{return coachId(event.id.slice(prefix.length))}catch{return}
}
export const isScheduledCompetitionMatch=(event:PlayerCompetitionScheduleEvent)=>event.eventType==='match'&&(event.status==='Confirmed'||event.status==='Scheduled')
export type CalendarTournamentEntry={parent:string;division:string}
export function calendarTournamentEntry(event:NativeCalendar['competitions'][number]|undefined):CalendarTournamentEntry|undefined {
 if (firstPartyBuild) return undefined
 if(event?.kind!=='tournament'||!event.publishedView)return
 const {id,divisionId}=event.publishedView
 return divisionId?{parent:id,division:divisionId}:{parent:'',division:id}
}
export const personalOccurrenceKey=(id:string,day:string)=>`personal:${id}:${day}`
export function personalCalendarOccurrence(p:PlayerCalendarItem,day=p.date):CalendarOccurrence{
 const hittingPlan=hittingPlanCourt(p)?p.hittingPlan:undefined
 return {key:personalOccurrenceKey(p.id,day),id:p.id,source:'personal',title:p.title,date:day,time:p.time,location:p.location,
  detail:p.kind==='availability'?(p.availabilityStatus==='available'?'Personal note · Available':'Personal note · Unavailable'):'Personal '+p.kind,
  ...(p.kind==='availability'?{availabilityStatus:p.availabilityStatus}:{}),
  kind:p.kind,recurring:!!p.recurrenceRule,readiness:hittingPlan?(hittingPlanConfirmed(p)?'Confirmed':'Proposed'):'',
  ...(hittingPlan?{hittingPlan,timeZone:hittingPlanTimeZone,detail:'Hitting plan'}:{}),
  ...(p.practiceFocus?{practiceFocus:p.practiceFocus}:{}),...(p.practiceCompletion?{practiceCompletion:p.practiceCompletion}:{})}
}
export function chatHitOccurrence(hit:CalendarChatHit):CalendarOccurrence|undefined{
 const club=listedHittingClub(hit.clubId)
 if(!club||hit.status!=='accepted')return
 return {key:'chat-hit:'+hit.id,id:hit.id,source:'chat',chatHit:hit,timeZone:hittingPlanTimeZone,
   kind:'practice',title:'Hit with '+hit.partner,date:hit.date,time:hit.time,location:hitVenue(club.name,hit)+' · '+club.destination,
   detail:'Hitting plan',recurring:false,readiness:'Confirmed'}
}
export function teamMatchOccurrence({roomId,match,scope}:CalendarTeamMatch):CalendarOccurrence{
 return {
  key:'team-match:'+roomId,id:roomId,source:'team',kind:'match',title:`${scope.teamName} vs ${match.opponent}`,date:match.date,
  time:match.time,timeZone:match.timeZone,location:match.facility,detail:teamLeagueLabel(scope),recurring:false,readiness:'Scheduled',
 }
}
export function calendarOccurrences(calendar:NativeCalendar):CalendarOccurrence[]{
 const entries:CalendarOccurrence[]=[]
 // Show just the exception on its date. Keep the unavailable occurrence for
 // conflict checks, including Quick Play's default times and incoming offers.
 const skipped=weeklySkipTimes(calendar.personal)
 for(const p of calendar.personal){
  for(let day=calendar.range.from;day<=calendar.range.to;day=shiftCalendarDay(day,1)){
   const offset=(Date.parse(day+'T12:00:00Z')-Date.parse(p.date+'T12:00:00Z'))/86400000
   const matches=offset>=0&&(day===p.date||p.recurrenceRule==='FREQ=DAILY'||p.recurrenceRule==='FREQ=WEEKLY'&&offset%7===0||p.recurrenceRule==='FREQ=MONTHLY'&&day.slice(8)===p.date.slice(8))
   if(!matches)continue
   if(p.kind==='availability'&&p.availabilityStatus==='available'&&skipped.has(day+'T'+p.time.slice(0,5)))continue
   entries.push(personalCalendarOccurrence(p,day))
  }
 }
 for(const c of calendar.competitions){
  const readiness=c.status==='Completed'?'Completed':c.responseIsStale?'Schedule changed · Reply again':c.responseStatus==='available'?'Available':c.responseStatus==='unavailable'?'Can’t play':'No reply yet'
  entries.push({
   key:'competition:'+c.id,id:c.id,source:'competition',title:c.title,date:c.date,time:c.time,location:c.location,
   ...(c.scorecardFormat?{scorecardFormat:c.scorecardFormat}:{}),
   ...(isScheduledCompetitionMatch(c)&&c.responseStatus==='available'&&!c.responseIsStale?
    {competitionMatch:{opponent:c.opponent}}:{}),
   ...(c.timeZone?{timeZone:c.timeZone}:{}),
   detail:[c.competitionName,c.detail,c.status].filter(Boolean).join(' · '),kind:c.kind,recurring:false,readiness,
   matchNeedsReply:isScheduledCompetitionMatch(c)&&(!c.responseStatus||Boolean(c.responseIsStale)),
  })
 }
 for(const c of calendar.coach)entries.push({...c,key:'coach:'+c.id,source:'coach',recurring:false,readiness:'Shared by your coach'})
 for(const p of calendar.groupPractices??[]){
  const start=new Date(p.startsAt),date=localCalendarDate(start)
  if(date<calendar.range.from||date>calendar.range.to)continue
  entries.push({key:'group-practice-'+p.id,id:p.id,source:'chat',kind:'practice',groupPractice:p,
   title:p.title,date,time:start.toTimeString().slice(0,5),location:p.court,detail:'Group practice',recurring:false,readiness:'Confirmed'})
 }
 for(const hit of calendar.chatHits||[]){
  const event=chatHitOccurrence(hit)
  if(event)entries.push(event)
 }
 for(const {revision,match,scope,choice} of calendar.seasonMatches||[])entries.push({
  key:'season-match:'+revision,id:revision,source:'team',kind:'match',title:`${scope.teamName} vs ${match.opponent}`,date:match.date,
  time:match.time,timeZone:match.timeZone,location:match.facility,detail:teamLeagueLabel(scope),recurring:false,
  readiness:choice?({in:'In',out:'Out',maybe:'Maybe'})[choice]:'No reply yet',
 })
 for(const team of calendar.teamMatches||[])entries.push(teamMatchOccurrence(team))
 for(const p of calendar.practices||[])entries.push({key:'team-practice:'+p.id,id:p.id,source:'team',title:p.title,date:p.date,time:p.time,endTime:p.endTime,teamStatus:p.status,location:p.location,detail:[p.scope.teamName,teamLeagueLabel(p.scope),p.scope.flight,p.status==='confirmed'?'Scheduled':p.status[0].toUpperCase()+p.status.slice(1)].filter(Boolean).join(' · '),kind:'practice',recurring:false,readiness:p.status==='cancelled'?'Cancelled':p.status==='completed'?'Completed':({in:'In',out:'Out',maybe:'Maybe',unanswered:'No reply yet',waitlist:'Waitlist'}[p.response])+(p.captainConfirmed?' · Captain-confirmed':'')})
 return entries.sort((a,b)=>(a.date+'T'+(a.time||'00:00')+a.title).localeCompare(b.date+'T'+(b.time||'00:00')+b.title))
}
export function isPracticeInProgress(event:CalendarOccurrence,now:Date){
 const time=now.toTimeString().slice(0,5)
 return event.date===localCalendarDate(now)&&event.teamStatus==='confirmed'&&
  Boolean(event.time&&event.endTime&&event.time<=time&&time<event.endTime)
}

export function isCurrentCalendarOccurrence(event:CalendarOccurrence,calendar:NativeCalendar,now:Date){
 if(event.practiceCompletion?.state==='completed'||event.source==='team'&&event.kind==='practice'&&event.readiness==='Out')return false
 if(event.source==='competition'&&calendar.competitions.some(match=>match.id===event.id&&match.status==='Completed'))return false
 if(event.groupPractice)return Date.parse(event.groupPractice.startsAt)>=now.getTime()
 if(event.chatHit)return Date.parse(event.chatHit.startsAt)>=now.getTime()
 if(event.timeZone){
  if(!event.time)return event.date>=todayDateKey(now,event.timeZone)
  const startsAt=eventCalendarStart(event.date,event.time,event.timeZone)
  return Boolean(startsAt&&startsAt>=now)
 }
 const today=localCalendarDate(now)
 if(event.date<today||event.kind==='availability'||event.teamStatus==='cancelled'||event.teamStatus==='completed')return false
 return event.date>today||!event.time||event.time.slice(0,5)>=now.toTimeString().slice(0,5)||isPracticeInProgress(event,now)
}

export const isExportableHittingPlan=(event:CalendarOccurrence|null)=>Boolean(event?.hittingPlan&&event.time&&event.timeZone&&hittingPlanConfirmed(event))

export const exportableCalendarOccurrences=(entries:CalendarOccurrence[])=>entries.filter(event=>{
 if(event.hittingPlan)return isExportableHittingPlan(event)
 if(event.source!=='team')return true
 if(event.kind==='match')return !event.time||Boolean(event.timeZone&&eventCalendarStart(event.date,event.time,event.timeZone))
 return event.teamStatus!=='cancelled'&&(!event.time||Boolean(buildPracticeCalendarRange(event.date,event.time,event.endTime)))
})
export function calendarExport(entries:CalendarOccurrence[],zone:string){
 if(entries.length>10000||!zone||zone.length>80)throw Error('Choose a smaller calendar export.')
 try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format()}catch{throw Error('Choose a valid time zone.')}
 return buildTennisCalendarFeed(exportableCalendarOccurrences(entries).map(e=>{
  if(e.groupPractice){
   const copy=practiceCalendarDetails(e.groupPractice)
   return {id:e.key,title:copy.title,date:e.date,startsAt:new Date(copy.start),location:copy.location,description:copy.notes,durationMinutes:practiceMinutes}
  }
  const range=e.source==='team'&&e.kind==='practice'?buildPracticeCalendarRange(e.date,e.time,e.endTime):null
  const startsAt=e.chatHit?new Date(e.chatHit.startsAt):e.time&&e.timeZone?eventCalendarStart(e.date,e.time,e.timeZone):null
  const duration=range?(Number(range.end.slice(9,11))*60+Number(range.end.slice(11,13)))-(Number(range.start.slice(9,11))*60+Number(range.start.slice(11,13))):e.source==='coach'&&e.kind==='lesson'?60:90
  return {id:e.key,title:e.title,date:e.date,time:e.time,...(startsAt?{startsAt}:{}),location:e.location,
   description:[e.detail,e.readiness,e.recurring?'One occurrence from a repeating personal entry.':''].filter(Boolean).join('\n'),durationMinutes:duration}
 }),{calendarName:'TenAceIQ · Your tennis',timeZone:zone,includeEventUrls:false})
}

export function calendarMatchExport(event:Pick<CalendarOccurrence,'key'|'title'|'date'|'time'|'location'>,zone:string,{allowDateOnly=false}={}){
 const startsAt=eventCalendarStart(event.date,event.time.slice(0,5),zone)
 if(!startsAt&&(!allowDateOnly||event.time||!isValidCalendarDate(event.date)))return null
 const {key:id,title,date,location}=event
 return buildTennisCalendarFeed([{id,title,date,location,...(startsAt?{startsAt}:{})}],{calendarName:'TenAceIQ · Your tennis',timeZone:zone,includeEventUrls:false})
}

export function calendarMatchVenueHref({location,kind,detail}:{
 location:string;kind?:PlayerCompetitionScheduleEvent['kind'];detail?:string
}){
 const parts=location.trim().split(' · ')
 const last=parts.at(-1)||''
 // Tournament schedules repeat the assigned court in the match detail.
 const assignedCourt=kind==='tournament'&&last&&detail?.endsWith(' · '+last)
 if(assignedCourt||/^Courts?\s+#?(?:\d+[a-z]?|[a-z])$/i.test(last))parts.pop()
 return appleMapsVenueHref(parts.join(' · '))
}

export function appleMapsVenueHref(location:string){
 const venue=location.trim()
 if(!venue||/^(?:location |venue )?(?:tbd|tba|to be confirmed|to be determined|not set)$/i.test(venue))return ''
 const query=new URLSearchParams({q:resolveCalendarLocation(venue)})
 return `https://maps.apple.com/?${query}`
}
