import {describe,expect,it} from 'vitest'
import {nextTeamPractice,playedCourts,recognition} from '../../mobile/src/captain-follow-up'
import {teamPracticeFocus} from '../../mobile/src/team-practice-plans'

const alex={id:'10000000-0000-4000-8000-000000000001',name:'Alex',roles:['player']}
const sam={id:'10000000-0000-4000-8000-000000000002',name:'Sam',roles:['player']}
const room={members:[alex,sam],blockedMembers:[]}
const courts=(...courtScores:string[])=>playedCourts({won:1,lost:1,revision:'r',courtScores})
const pair={...courts('6-4 6-3')[0],players:[alex,sam]}

describe('captain match follow-up',()=>{
 it('keeps court numbers and excludes defaults, incomplete courts and totals alone',()=>{
  expect(courts('W-DEFAULT','4-6 5-7','L-DEFAULT','3-').map(c=>c.number)).toEqual([2])
  expect(nextTeamPractice(courts('W-DEFAULT','L-DEFAULT'))).toBeUndefined()
  expect(playedCourts({won:1,lost:0,revision:'r'})).toEqual([])
 })
 it('separates deciding games from tiebreak points and chooses one drill',()=>{
  expect(nextTeamPractice(courts('6-4 2-6 6-2'))?.key).toBe('pressure')
  expect(nextTeamPractice(courts('7-6(4) 6-1'))?.key).toBe('pressure')
  expect(nextTeamPractice(courts('4-6 6-3 10-7'))?.key).toBe('finish')
  const pick=nextTeamPractice(courts('4-6 6-3 10-7','4-6 6-2 8-10','W-DEFAULT'))!
  expect(pick.key).toBe('decider')
  expect(pick.reason).toContain('1–1')
  expect(teamPracticeFocus(pick.key)).not.toContain('1–1')
  expect(nextTeamPractice([pair])?.key).toBe('pairs')
  expect(nextTeamPractice(courts('6-4 6-3'))?.key).toBe('returns')
 })
 it('offers opt-in mentions only for a complete unambiguous pair of current teammates',()=>{
  const praise=recognition(pair,room,'captain')
  expect(praise.message).not.toMatch(/Alex|Sam/)
  expect(praise.tagged?.message).toContain('@Alex @Sam')
  expect(praise.tagged?.mentions.map(tag=>tag.profileId)).toEqual([alex.id,sam.id])
  expect(recognition(pair,room,alex.id).tagged).toBeUndefined()
  expect(recognition(pair,{...room,members:[alex]},'captain').tagged).toBeUndefined()
  expect(recognition(pair,{...room,blockedMembers:[sam]},'captain').tagged).toBeUndefined()
  expect(recognition(pair,{...room,members:[alex,sam,{...alex,id:'third'}]},'captain').tagged).toBeUndefined()
 })
 it('does not imply a win on a lost court',()=>{
  expect(recognition(courts('4-6 6-2 8-10')[0],room,'captain').message).toContain('pushing it to a decider')
  expect(recognition(courts('4-6 2-6')[0],room,'captain').message).toContain('representing the team')
 })
})
