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
