import {expect,it} from 'vitest'
import {tournamentGroupFilters} from '../../tests/fixtures/mobile-tournament-groups'

it('keeps an unfiltered default for local tournament checks',()=>{
 expect(tournamentGroupFilters()).toEqual({})
 expect(tournamentGroupFilters('all')).toEqual({})
})

it('divides tournament cases into complementary draw and event-day groups',()=>{
 const draw=tournamentGroupFilters('draw'),day=tournamentGroupFilters('event-day')
 expect(draw.grep).toBeUndefined();expect(day.grepInvert).toBeUndefined()
 for(const title of ['competition operations: reviewed call','organizer tournament queue: filter','match check-in: doubles','queue scheduling: exact match','event day result: retirement','Tournament Desk publishes a draw','a player enters a tournament']){
  const eventDay=/^(competition operations|organizer tournament queue|match check-in|queue scheduling|player match schedule|tournament confirmations|event day result):/.test(title)
  const full='mobile-webkit mobile-tournaments.e2e.ts '+title
  expect(day.grep!.test(full),title).toBe(eventDay)
  expect(draw.grepInvert!.test(full),title).toBe(eventDay)
 }
})

it('rejects unknown or blank groups instead of silently dropping coverage',()=>{
 for(const group of ['','event-day ','other'])expect(()=>tournamentGroupFilters(group)).toThrow('Unknown native tournament test group')
})
it('assigns Safari draw followups once without moving Event Day or ordinary draw coverage',()=>{
 const main=tournamentGroupFilters('draw-main'),followups=tournamentGroupFilters('draw-followups'),draw=tournamentGroupFilters('draw')
 for(const title of ['entrant refresh binds by name','entrant refresh clears offline evidence','draw match refresh clears withheld schedules','native Back from a draw match cancels a held refresh','long standings return keeps an entrant visible','standings filters reset when choosing a division','standings refresh errors clear controls','saved schedule changes: tournament player sees the move','Tournament Desk publishes a draw','competition operations: reviewed call']){
  const full='mobile-webkit mobile-tournaments.e2e.ts '+title
  expect(Number(!main.grepInvert!.test(full))+Number(followups.grep!.test(full)),title).toBe(draw.grepInvert!.test(full)?0:1)
 }
})
it('keeps new knockout journeys separate from the retained draw shards in each engine',()=>{
 const selected=(group:string,title:string)=>{const filter=tournamentGroupFilters(group);return (!filter.grep||filter.grep.test(title))&&(!filter.grepInvert||!filter.grepInvert.test(title))}
 for(const title of ['knockout draw: published connections at 320px','knockout draw: refresh replaces changed progression','draw round shortcuts preserve search','entrant refresh binds by name','competition operations: reviewed call']){
  expect(['draw-main','draw-followups','draw-knockout'].filter(group=>selected(group,title)).length,title).toBe(selected('draw',title)?1:0)
  expect(['draw-main-chromium','draw-knockout'].filter(group=>selected(group,title)).length,title).toBe(selected('draw',title)?1:0)
 }
})
it('keeps the court lane and its measured followups complementary',()=>{
 const main=tournamentGroupFilters('event-day-courts-main'),followups=tournamentGroupFilters('event-day-court-followups'),all=tournamentGroupFilters('event-day-courts')
 for(const title of ['organizer tournament queue: reviews identify the players and schedule before each court action at 320px','organizer tournament queue: an uncertain court save retains its reviewed schedule','match check-in: review, cancel and saved arrivals retain the court queue','queue scheduling: unfinished fields retain the existing Back protection','queue scheduling: conflicts preserve the draft','queue scheduling: a confirmed save updates the selected match','competition operations: reviewed call','Tournament Desk publishes a draw']){
  const selected=Number(main.grep!.test(title)&&!main.grepInvert!.test(title))+Number(followups.grep!.test(title))
  expect(selected,title).toBe(all.grep!.test(title)?1:0)
 }
})
it('keeps entry reviews and the remaining entry cases complementary without selecting other Event Day work',()=>{
 const main=tournamentGroupFilters('event-day-entries-main'),followups=tournamentGroupFilters('event-day-entry-followups'),all=tournamentGroupFilters('event-day-entries')
 for(const title of ['competition operations: entry desk status counts at 320px','competition operations: entry decision is explicit','competition operations: entry changes require review','competition operations: all divisions opens the correct match','competition operations: check-in desk filters','competition operations: a division completing during review','competition operations: needs attention at 320px','queue scheduling: exact match','tournament confirmations: current counts','Tournament Desk publishes a draw']){
  const selected=Number(main.grep!.test(title)&&!main.grepInvert!.test(title))+Number(followups.grep!.test(title))
  expect(selected,title).toBe(all.grep!.test(title)?1:0)
 }
})
it('retains every result, player schedule and confirmation case exactly once across the result groups',()=>{
 const groups=['event-day-results-main','event-day-confirmations','event-day-result-matches','event-day-result-corrections','event-day-player-results'].map(tournamentGroupFilters),all=tournamentGroupFilters('event-day-results')
 for(const title of ['competition operations: needs attention at 320px','tournament confirmations: current counts at 390px','player match schedule: a moved match','event day result: the current on-court match opens without saving','event day result: failed fresh desk reads withhold confirmation','event day result: changed players withhold the stale form','event day result: inactive parent controls cannot send a result','event day result: walkover records a winner','queue scheduling: a confirmed save','Tournament Desk publishes a draw']){
  const selected=groups.filter(group=>(!group.grep||group.grep.test(title))&&(!group.grepInvert||!group.grepInvert.test(title)))
  expect(selected.length,title).toBe(all.grep!.test(title)?1:0)
 }
})
it('moves player schedule cases off the full court lane and places confirmation journeys in the existing results lane',()=>{
 for(const title of ['player match schedule: current court','tournament confirmations: reminder review']){
  expect(tournamentGroupFilters('event-day').grep!.test(title)).toBe(true)
  expect(tournamentGroupFilters('event-day-results').grep!.test(title)).toBe(true)
  expect(tournamentGroupFilters('event-day-courts').grep!.test(title)).toBe(false)
  expect(tournamentGroupFilters('event-day-entries').grep!.test(title)).toBe(false)
 }
})
it('assigns entry, court and result/attention journeys exactly once across the existing Safari jobs',()=>{
 const groups=['event-day-entries','event-day-courts','event-day-results'].map(tournamentGroupFilters)
 for(const title of ['competition operations: reviewed call','competition operations: needs attention at 320px','organizer tournament queue: filter','match check-in: doubles','queue scheduling: exact match','player match schedule: latest venue','event day result: retirement','Tournament Desk publishes a draw','a player enters a tournament']){
  const full='mobile-webkit mobile-tournaments.e2e.ts '+title,selected=groups.filter(group=>group.grep!.test(full))
  expect(selected.length,title).toBe(tournamentGroupFilters('event-day').grep!.test(full)?1:0)
 }
})
