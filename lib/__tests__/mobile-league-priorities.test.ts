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
it('puts entry approvals and missing captain links first and distinguishes limited or unavailable checks',()=>{
 const r={format:'team' as const,checkedAt:'2026-12-09T12:00:00Z',pending:2,morePending:false,moreContacts:false,contacts:[
  {id:'10000000-0000-4000-8000-000000000001',name:'Team A',link:'captain' as const,self:false},
  {id:'10000000-0000-4000-8000-000000000002',name:'Team B',link:'entrant' as const,self:false},
  {id:'10000000-0000-4000-8000-000000000003',name:'Team C',link:'missing' as const,self:false},
 ]}
 const content=leaguePrioritiesHtml(competitionDetail(),'2026-12-09',{canReviewEntries:true,entryReadiness:r,canSchedule:false,reviews:3})
 expect(content).toContain('2 entries awaiting approval');expect(content).toContain('2 teams need a captain link')
 expect(content.indexOf('data-league-priority="entries"')).toBeLessThan(content.indexOf('data-league-priority="entry-contacts"'))
 expect(content.indexOf('data-league-priority="entry-contacts"')).toBeLessThan(content.indexOf('data-league-priority="reviews"'))
 const limited=leaguePrioritiesHtml(competitionDetail(),'2026-12-09',{canReviewEntries:true,entryReadiness:{...r,pending:100,morePending:true,moreContacts:true},canSchedule:false})
 expect(limited).toContain('At least 100 entries');expect(limited).toContain('Contact checks cover the first 100')
 const unknown=leaguePrioritiesHtml(competitionDetail(),'2026-12-09',{canReviewEntries:true,canSchedule:false,reviews:0,attention:[]})
 expect(unknown).toContain('Entry readiness could not be checked');expect(unknown).toContain('data-league-priority="entries"');expect(unknown).not.toContain('No score or scheduling issues')
 const hidden=leaguePrioritiesHtml(competitionDetail(),'2026-12-09',{entryReadiness:r,canSchedule:false})
 expect(hidden).not.toContain('data-league-priority="entries"');expect(hidden).not.toContain('Team B')
})
