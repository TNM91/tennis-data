import {readLeagueScheduleReview} from './native-league-schedule-contract'
import {nativeTournamentPlan} from './native-tournament-draw-plan'
import {eventDayFromRaw,eventMatchPhase} from './native-tournament-operations'
import {tournamentSlotMinutes} from './native-tournament-plan-contract'
import type {WeatherContext,DelayMatch} from './native-weather-delay'

type PlanData=Parameters<typeof nativeTournamentPlan>[0]
type RawEvent={plan:PlanData;revision:string;receipt:string|null;delayRevision?:string}
export function leagueWeatherContext(raw:{review:unknown;revision:string;receipt:string|null},owner:string,id:string):WeatherContext{
 const review=readLeagueScheduleReview({ok:true,...raw.review as object,owner,leagueId:id},owner,id)
 return {owner,source:'league',id,name:review.name,zone:review.zone,revision:raw.revision,receipt:raw.receipt,startsOn:review.startsOn,endsOn:review.endsOn,matches:review.matches.map(match=>({
  id:match.id,date:match.date,time:match.time,court:match.court,venue:match.venueId,a:match.a,b:match.b,players:[match.aId,match.bId],
  duration:match.duration??(review.format==='team'?120:90),canDelay:match.status!=='postponed'&&!!match.venueId&&match.duration!==null,
 }))}
}
export function tournamentWeatherContext(raw:RawEvent,owner:string,id:string):WeatherContext{
 const matches=raw.plan.divisions.flatMap(division=>{
  const day=eventDayFromRaw(raw,owner,id,division.id)
  return day.plan.matches.map(match=>{
   const phase=eventMatchPhase(day,match)
   return {id:division.id+':'+match.id,date:match.date,time:match.time,court:match.court,venue:raw.plan.id,a:match.a,b:match.b,
    players:[match.a,match.b].filter(name=>day.entrants.includes(name)).flatMap(name=>name.split(' / ').map(name=>name.trim().toLocaleLowerCase())),
    duration:tournamentSlotMinutes,canDelay:division.status==='scheduled'&&!match.winner&&!!match.date&&!!match.time&&!!match.court&&phase!=='called'&&phase!=='on_court'}
  })
 })
 return {owner,source:'tournament',id,name:raw.plan.name,zone:raw.plan.zone,revision:raw.delayRevision??raw.revision,matches,receipt:raw.receipt}
}
export function tournamentDelayChanges(raw:RawEvent,moved:{before:DelayMatch;after:DelayMatch}[]){
 const candidate=structuredClone(raw.plan)
 const changes=moved.map(({after})=>{
  const [division,match]=after.id.split(':')
  const row=candidate.divisions.find(row=>row.id===division)
  if(!row)throw Error('Division changed.')
  const resolved=nativeTournamentPlan(raw.plan,division).plan?.matches.find(row=>row.id===match)
  if(!resolved)throw Error('Match changed.')
  const slot={date:after.date,time:after.time,court:after.court}
  row.schedule={...row.schedule as object,[match]:slot}
  return {division,match,slot,sides:resolved.ready===false?[]:[resolved.a,resolved.b]}
 })
 for(const change of changes){
  const withoutOwn=structuredClone(candidate),row=withoutOwn.divisions.find(row=>row.id===change.division)!
  const schedule={...row.schedule as Record<string,unknown>};delete schedule[change.match];row.schedule=schedule
  const checked=nativeTournamentPlan(withoutOwn,change.division,{action:'slot',division:change.division,revision:raw.plan.revision,match:change.match,slot:change.slot})
  if(checked.code)throw Error(checked.code==='round'?'Leave enough time before the next round.':'A player or court conflicts with this delay. Review the selected matches.')
 }
 return changes
}
