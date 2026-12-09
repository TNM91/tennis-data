import {it,expect} from 'vitest'
import {leaguePrioritiesHtml} from '../../mobile/src/league-priorities'
import {competitionDetail} from '../../tests/fixtures/competitions-data'
it('places approvals before corrections, missing scores and scheduling without treating unknown confirmations as complete',()=>{
 const detail=competitionDetail();detail.fixtures[0].status='postponed';detail.moreFixtures=true
 const attention=[null,'30000000-0000-4000-8000-000000000001'].map((revision,index)=>({id:'row-'+index,revision,fixtureDigest:'1'.repeat(64),note:revision?'Check score':'',since:'2026-10-01T12:00:00Z',nextReminderAt:null}))
 const content=leaguePrioritiesHtml(detail,'2026-11-01',{reviews:2,attention,canSchedule:true,canConfirm:true})
 expect(content.indexOf('data-league-priority="reviews"')).toBeLessThan(content.indexOf('data-league-priority="corrections"'))
 expect(content.indexOf('data-league-priority="corrections"')).toBeLessThan(content.indexOf('data-league-priority="missing"'))
 expect(content.indexOf('data-league-priority="missing"')).toBeLessThan(content.indexOf('data-league-priority="schedule"'))
 expect(content).toContain('More matches are available in Schedule')
 expect(content).toContain('Check schedule confirmations separately from player availability')
 expect(content).not.toContain('confirmed schedule')
})
it('does not claim an unknown queue is empty or show a native-only shortcut on another season',()=>{
 const content=leaguePrioritiesHtml(competitionDetail(),'2026-11-01',{canSchedule:false})
 expect(content).not.toContain('No score or scheduling issues')
 expect(content).not.toContain('data-competition-round-ack')
})
