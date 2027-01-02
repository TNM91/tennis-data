import type { SupabaseClient } from '@supabase/supabase-js'
import { eventCalendarStart } from './calendar-date'
import { loadActiveReviewedTeamRoomIds, loadReviewedTeamLinks, readReviewedTeamRooms, type ReviewedTeamRoom } from './first-party-team-scopes'
import { readCalendarTeamMatches, readSeasonMatches, type CalendarRange } from './native-calendar-contract'
import { loadFirstPartyNativeCompetitions } from './native-competitions'
import { fixtureId, readReviewedNextMatch, type ReviewedNextMatch, type TeamNextMatchChange } from './team-fixtures-contract'
import { readSavedTeamLineup } from './team-match-lineup-contract'
import { todayDateKey } from './team-room-match-flow'

export function upcomingTeamMatch(match: ReviewedNextMatch, now = new Date()) {
  if (!match.time) return match.date >= todayDateKey(now, match.timeZone)
  const start = eventCalendarStart(match.date, match.time, match.timeZone)
  return Boolean(start && start >= now)
}

export function teamMatchHasStarted(match: ReviewedNextMatch, now = new Date()) {
  if (!match.time) return match.date <= todayDateKey(now, match.timeZone)
  const start = eventCalendarStart(match.date, match.time, match.timeZone)
  return Boolean(start && start <= now)
}

export async function loadManualTeamFixture(service: SupabaseClient, room: ReviewedTeamRoom, includeLineup = false) {
  const table = service.from('native_team_next_fixtures')
  const query = includeLineup ? table.select('revision,fixture,lineup,published_lineup') : table.select('revision,fixture')
  const { data, error } = await query.eq('room_id', room.roomId).maybeSingle()
  if (error || data && !fixtureId(data.revision)) throw Error('Team match unavailable')
  const match = readReviewedNextMatch(data?.fixture)
  if (data?.fixture != null && !match) throw Error('Invalid team match')
  const lineup = includeLineup && data && 'lineup' in data ? readSavedTeamLineup(data.lineup) : null
  const publishedLineup = includeLineup && data && 'published_lineup' in data ? readSavedTeamLineup(data.published_lineup) : null
  const raw: unknown = data && 'published_lineup' in data ? data.published_lineup : null
  const revisedCourts = publishedLineup && raw && typeof raw === 'object' && 'revisedCourts' in raw &&
    Array.isArray(raw.revisedCourts) && raw.revisedCourts.every(n => Number.isInteger(n) && n >= 1 && n <= publishedLineup.courts.length)
    ? raw.revisedCourts : undefined
  return { revision: data ? String(data.revision) : null, match, lineup, publishedLineup, ...(revisedCourts ? {revisedCourts} : {}) }
}

export async function loadManualTeamNextMatch(service: SupabaseClient, room: ReviewedTeamRoom, includeLineup = false) {
  const { revision, match, lineup, publishedLineup, revisedCourts } = await loadManualTeamFixture(service, room, includeLineup)
  return { revision, nextMatch: match && upcomingTeamMatch(match) ? match : null,
    ...(lineup ? { lineup } : {}), ...(publishedLineup ? { publishedLineup } : {}), ...(revisedCourts ? {revisedCourts} : {}) }
}

async function calendarTeams(service:SupabaseClient,owner:string){
 const links=(await loadReviewedTeamLinks(service,owner,readReviewedTeamRooms(process.env.TIQ_FIRST_PARTY_TEAM_ROOMS))).filter(room=>!room.scheduleLeagueId)
 const ids=await loadActiveReviewedTeamRoomIds(service,owner,links)
 const scopes=new Map(links.map(({roomId,teamName,leagueName,leagueLabel,flight})=>[roomId,{teamName,leagueName,leagueLabel,flight}]))
 return {ids,scopes}
}

export async function loadSeasonCalendar(service:SupabaseClient,owner:string,range:CalendarRange,now=new Date(),includeStarted=false){
 const teams=await calendarTeams(service,owner)
 const [live,season]=await Promise.all([
  liveDates(service,teams,range,now,includeStarted).catch(()=>null),
  seasonDates(service,owner,teams,range,now).catch(()=>null)
 ])
 return {live:live?.upcoming??null,season,started:live?.started}
}

async function seasonDates(service:SupabaseClient,owner:string,{ids,scopes}:Awaited<ReturnType<typeof calendarTeams>>,range:CalendarRange,now:Date){
 if(!ids.length)return []
 const {data,error}=await service.from('team_season_dates')
  .select('id,room_id,fixture,team_season_availability(choice)').in('room_id',ids)
  .gte('match_date',range.from).lte('match_date',range.to).eq('team_season_availability.profile_id',owner).limit(501)
 if(error||!Array.isArray(data)||data.some(d=>!ids.includes(d.room_id)))throw Error('Season unavailable')
 return readSeasonMatches(data.map(d=>({roomId:d.room_id,revision:d.id,scope:scopes.get(d.room_id),match:d.fixture,
  choice:d.team_season_availability[0]?.choice??null})),range).filter(d=>upcomingTeamMatch(d.match,now))
}

export async function loadCalendarTeamMatches(service: SupabaseClient, owner: string, range: CalendarRange, now = new Date()) {
 return (await liveDates(service,await calendarTeams(service,owner),range,now,false)).upcoming
}

async function liveDates(service:SupabaseClient,{ids,scopes}:Awaited<ReturnType<typeof calendarTeams>>,range:CalendarRange,now:Date,includeStarted:boolean){
  if(!ids.length)return {upcoming:[],started:[]}
  const { data, error } = await service.from('native_team_next_fixtures').select('room_id,revision,fixture')
    .in('room_id', ids).limit(ids.length)
  if (error || !Array.isArray(data) || data.some(row => !ids.includes(row.room_id))) throw Error('Team match dates unavailable')
  // Reuse the same membership-scoped read. A court remains available on its
  // venue date, but a match that has begun must never appear as a future RSVP.
  const started=new Set<string>()
  const dates=readCalendarTeamMatches(data.flatMap(({ room_id: roomId, revision, fixture }) => {
    if (fixture === null) return []
    const match = readReviewedNextMatch(fixture)
    if (!match) throw Error('Invalid team match')
    if(match.date < range.from || match.date > range.to)return []
    if(!upcomingTeamMatch(match,now)){
      if(!includeStarted||match.date!==todayDateKey(now,match.timeZone)||!teamMatchHasStarted(match,now))return []
      started.add(roomId)
    }
    return [{ roomId, revision, match, scope: scopes.get(roomId) }]
  }), range)
  return {upcoming:dates.filter(m=>!started.has(m.roomId)),started:dates.filter(m=>started.has(m.roomId))}
}

export async function saveManualTeamNextMatch(service: SupabaseClient, owner: string, room: ReviewedTeamRoom, change: TeamNextMatchChange) {
  const previous = change.expected && change.nextMatch ? await loadManualTeamFixture(service, room) : null
  const archive = previous && previous.revision === change.expected && previous.match && change.nextMatch &&
    (previous.match.date !== change.nextMatch.date || previous.match.opponent !== change.nextMatch.opponent ||
     previous.match.time && (previous.match.time !== change.nextMatch.time || previous.match.timeZone !== change.nextMatch.timeZone)) &&
    teamMatchHasStarted(previous.match)
  const { data, error } = await service.rpc('set_native_team_next_fixture', {
    p_owner: owner, p_room: room.roomId, p_team: room.teamName, p_league: room.leagueName, p_flight: room.flight,
    p_expected: change.expected, p_revision: change.revision, p_fixture: change.nextMatch, p_archive: Boolean(archive),
  }).retry(false)
  if (error?.code==='23505'&&error.message.includes('season date'))return 409
  if (error || ![200, 400, 403, 409].includes(data)) throw Error('Team match could not be confirmed')
  return data as 200 | 400 | 403 | 409
}

export async function loadReviewedTeamNextMatch(db: SupabaseClient, owner: string, room: ReviewedTeamRoom, now = new Date()) {
  if (!room.scheduleLeagueId) return null
  const { detail, publishedSchedule } = await loadFirstPartyNativeCompetitions(db, owner, {
    scope: 'discover', query: '', selected: room.scheduleLeagueId,
  }, false, true)
  if (!detail || detail.league.format !== 'team' || detail.league.name !== room.leagueName ||
      detail.league.flight !== room.flight || detail.league.status !== 'active' ||
      detail.moreFixtures || detail.moreParticipants ||
      (!publishedSchedule && detail.participants.filter(team => team.name === room.teamName && team.status === 'active').length !== 1)) return null

  const { timeZone } = detail.league
  const today = todayDateKey(now, timeZone)
  const candidates: ReviewedNextMatch[] = []
  for (const fixture of publishedSchedule ?? detail.fixtures) {
    if (fixture.date < today || !['confirmed', 'coordinator_set'].includes(fixture.status)) continue
    const home = fixture.a === room.teamName, away = fixture.b === room.teamName
    if (home === away) continue
    const match = readReviewedNextMatch({
      opponent: home ? fixture.b : fixture.a, date: fixture.date, time: fixture.time.slice(0, 5), facility: fixture.facility, timeZone,
    })
    if (match && upcomingTeamMatch(match, now)) candidates.push(match)
  }
  return candidates.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '24:00').localeCompare(b.time || '24:00'))[0] ?? null
}
