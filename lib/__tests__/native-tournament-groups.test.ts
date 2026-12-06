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
  const eventDay=/^(competition operations|organizer tournament queue|match check-in|queue scheduling|event day result):/.test(title)
  const full='mobile-webkit mobile-tournaments.e2e.ts '+title
  expect(day.grep!.test(full),title).toBe(eventDay)
  expect(draw.grepInvert!.test(full),title).toBe(eventDay)
 }
})

it('rejects unknown or blank groups instead of silently dropping coverage',()=>{
 for(const group of ['','event-day ','other'])expect(()=>tournamentGroupFilters(group)).toThrow('Unknown native tournament test group')
})
