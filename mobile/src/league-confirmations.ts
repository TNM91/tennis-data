import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {readScheduleAcknowledgement,type RoundAcknowledgements} from '../../lib/native-schedule-acknowledgement'
import {formatCalendarDay,isValidCalendarDate} from '../../lib/calendar-date'
import {formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {html} from './html'
import {competitionScheduleJumpHtml} from './competition-match-card'

export type LeagueConfirmationFilter='attention'|'all'
export type LeagueConfirmationView={filter:LeagueConfirmationFilter;limit:number}
export const emptyLeagueConfirmationView=():LeagueConfirmationView=>({filter:'attention',limit:5})

export async function loadLeagueConfirmations(client:SupabaseClient,owner:string,league:string,current:()=>boolean,send:ScenarioSend):Promise<RoundAcknowledgements>{
 const resource='round:'+league
 const session=await scenarioOwner(client,owner,current)
 const response=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/competitions/acknowledgement?'+new URLSearchParams({source:'league',resource}),method:'GET',
  headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store'},webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000})
 await scenarioOwner(client,owner,current)
 if(!current()||response.status!==200||response.data?.ok!==true||response.data.scope!=='first-party')throw Error('League confirmations unavailable.')
 const result=readScheduleAcknowledgement(response.data.confirmation,owner,'league',resource)
 if(!('round' in result)||result.round.some(match=>!match.manager))throw Error('League confirmation access changed.')
 return result
}

export function leagueConfirmationRows(data:RoundAcknowledgements){
 return data.round.filter(match=>!['completed','cancelled'].includes(match.snapshot.status)).map(match=>{
  const s=match.snapshot,linked=match.groups.filter(group=>group.linked)
  const confirmed=linked.filter(group=>group.acknowledged).length,waiting=linked.length-confirmed,unlinked=match.groups.length-linked.length
  const incomplete=!match.open||!isValidCalendarDate(s.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)||!s.facility.trim()||!s.court?.trim()
  return {match,confirmed,waiting,unlinked,incomplete,attention:incomplete||waiting>0||unlinked>0||!match.groups.length}
 })
}

export function leagueConfirmationsHtml(data:RoundAcknowledgements|null|undefined,view:LeagueConfirmationView,scheduledIds:ReadonlySet<string>){
 const heading='<h4 tabindex="-1" data-league-confirmations-heading>Schedule confirmations</h4>'
 if(!data)return `<div class="league-confirmations" data-league-confirmations>${heading}<p>Confirmations could not be checked. Refresh the league or review round readiness to try again.</p></div>`
 const rows=leagueConfirmationRows(data),attention=rows.filter(row=>row.attention),shown=(view.filter==='attention'?attention:rows).slice(0,view.limit)
 const total=rows.reduce((total,row)=>({confirmed:total.confirmed+(row.incomplete?0:row.confirmed),waiting:total.waiting+(row.incomplete?0:row.waiting),unlinked:total.unlinked+row.unlinked}),{confirmed:0,waiting:0,unlinked:0})
 return `<div class="league-confirmations" data-league-confirmations>${heading}<p>${attention.length?`${attention.length} of ${rows.length} upcoming matches need attention.`:rows.length?'Linked contacts confirmed the complete schedules checked.':'No upcoming matches in this check.'} Schedule details only; check availability and lineups separately.</p>
  ${rows.length?`<dl class="league-confirmation-counts" aria-label="Schedule confirmation counts"><div><dt>Confirmed</dt><dd>${total.confirmed}</dd></div><div><dt>Not confirmed</dt><dd>${total.waiting}</dd></div><div><dt>Unlinked contacts</dt><dd>${total.unlinked}</dd></div><div><dt>Incomplete schedules</dt><dd>${rows.filter(row=>row.incomplete).length}</dd></div></dl><p class="rating-context">Confirmed and not confirmed counts cover complete schedules only. Unlinked contacts need separate follow-up.</p>
  <div class="schedule-ack-filters" role="group" aria-label="Filter league confirmations">${([['attention',`Needs attention (${attention.length})`],['all',`All matches (${rows.length})`]] as const).map(([value,label])=>`<button type="button" class="secondary" data-league-confirmation-filter="${value}" aria-pressed="${view.filter===value}">${label}</button>`).join('')}</div>
  ${!shown.length?'<p>No matches in this check need schedule follow-up.</p>':''}<ul class="event-day-list">${shown.map(({match,incomplete,confirmed,waiting,unlinked})=>{
   const s=match.snapshot,when=[isValidCalendarDate(s.date)?formatCalendarDay(s.date):'Date needed',s.time?formatTournamentEventTime(s.time):'Time needed',s.zone||''].filter(Boolean).join(' · ')
   return `<li data-league-confirmation-match="${html(match.resource)}"><strong>${html(match.title)}</strong><small>${html(when)}</small><small>${html(s.facility.trim()||'Venue needed')} · ${html(s.court?.trim()||'Court needed')}</small><p>${incomplete?'Complete the schedule before requesting confirmations.':!match.groups.length?'Connect the captains or entry contacts.':`${confirmed} confirmed${waiting?' · '+waiting+' not confirmed':''}${unlinked?' · '+unlinked+' unlinked':''}`}</p><div class="league-confirmation-actions"><button type="button" class="secondary" data-league-confirmation="${html(match.resource)}">${incomplete?'Review details':'Review confirmations'}<span class="sr-only"> for ${html(match.title)}</span></button>${incomplete?`<button type="button" class="secondary" data-league-confirmation-schedule="${html(match.resource)}">Complete schedule<span class="sr-only"> for ${html(match.title)}</span></button>`:''}${scheduledIds.has(match.resource)?competitionScheduleJumpHtml(match.resource,match.title,'Open match'):''}</div></li>`
  }).join('')}</ul>${(view.filter==='attention'?attention:rows).length>shown.length?'<button type="button" class="secondary" data-league-confirmation-more>Show more matches</button>':''}`:''}
  ${data.more?'<p class="rating-context">Confirmation checks cover the next 25 published matches. Open Schedule for later rounds.</p>':''}</div>`
}
