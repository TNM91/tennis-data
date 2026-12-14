import {describe,it,expect} from 'vitest'
import type {TournamentMatch} from '../native-tournaments-contract'
import {tournamentMatchPresentation} from '../../mobile/src/tournament-match-presentation'
import {tournamentScheduleMatchHtml} from '../../mobile/src/tournament-schedule-match'
import {tournamentDrawMatchHtml} from '../../mobile/src/tournament-draw-match'
import {tournamentDetailHtml} from '../../mobile/src/tournaments-view'
import {tournamentSnapshot} from '../../tests/fixtures/native-tournaments'

const match=(patch:Partial<TournamentMatch>={}):TournamentMatch=>({id:'r2-m1',label:'Round 2',round:2,a:'Alex Ace',b:'Jordan Serve',winner:'',score:'',date:'2026-12-20',time:'9:00',court:'2',...patch})

describe('published tournament schedule presentation',()=>{
 it('uses the same complete-slot and court-call meaning in draw and schedule',()=>{
  for(const [courtStatus,state,label]of [['called','called','Called to court'],['on_court','on-court','On court']]as const){
   const m=match({courtStatus}),before=JSON.stringify(m),presentation=tournamentMatchPresentation(m)
   expect(presentation).toMatchObject({state,label,day:'2026-12-20',time:'09:00',court:'Court 2',scheduled:true})
   expect(tournamentScheduleMatchHtml(m)).toContain(`data-tournament-schedule-state="${state}"`)
   const draw=tournamentDrawMatchHtml(m,'America/Chicago','Round 2');expect(draw).toContain(`data-bracket-state="${state}"`);expect(draw).toContain('9:00 AM');expect(JSON.stringify(m)).toBe(before)
  }
 })
 it('does not turn partial, invalid or unresolved slots into a scheduled or called match',()=>{
  for(const patch of [{date:'2026-02-30'},{time:'24:10'},{time:''},{court:'  '}]){
   const m=match({...patch,courtStatus:'on_court'});expect(tournamentMatchPresentation(m)).toMatchObject({state:'unscheduled',scheduled:false});expect(tournamentScheduleMatchHtml(m)).not.toContain('>On court<')
  }
  expect(tournamentMatchPresentation(match({ready:false,courtStatus:'called'})).state).toBe('waiting')
  expect(tournamentScheduleMatchHtml(match({ready:false}))).toContain('Waiting for opponents')
 })
 it('keeps pending details explicit rather than inventing a time or court',()=>{
  const output=tournamentScheduleMatchHtml(match({time:'',court:''}))
  expect(output).toContain('Details pending');expect(output).toContain('Time to be confirmed');expect(output).toContain('Court to be confirmed');expect(output).not.toContain('9:00 AM');expect(output).not.toContain('Awaiting result')
 })
 it('distinguishes future published schedules from recorded results',()=>{
  const m=match(),output=tournamentScheduleMatchHtml(m)
  expect(output).toContain('>Scheduled</span>');expect(output).not.toContain('data-recorded-winner');expect(output).not.toContain('Awaiting result')
  expect(output.indexOf('competition-opponents')).toBeLessThan(output.indexOf('fixture-schedule'))
 })
 it.each(['walkover','retirement']as const)('retains a recorded %s without a fake score or a court-call claim',outcome=>{
  const output=tournamentScheduleMatchHtml(match({winner:'Alex Ace',outcome,courtStatus:'called'}))
  expect(output).toContain('Result recorded');expect(output).toContain('data-recorded-winner>Alex Ace');expect(output).toContain(`data-outcome-kind="${outcome}"`);expect(output).not.toContain('Called to court');expect(output).not.toContain('6-0')
 })
 it('keeps the overview schedule link and escapes player, round and court text',()=>{
  const m=match({id:'r1-"<',label:'Round <final>',a:'Alex <script>',court:'Indoor <West>'}),output=tournamentScheduleMatchHtml(m,true)
  expect(output).toContain('data-competition-schedule-jump="r1-&quot;&lt;"');expect(output).toContain('View in schedule');expect(output).toContain('Alex &lt;script&gt;');expect(output).toContain('Round &lt;final&gt;');expect(output).toContain('Indoor &lt;West&gt;');expect(output).not.toContain('<script>');expect(output).not.toContain('data-competition-schedule-match=')
 })
 it('preserves published filtering, match identity, day grouping and source data',()=>{
  const d=tournamentSnapshot('event-one','division-one').detail!;const before=JSON.stringify(d)
  const output=tournamentDetailHtml(d,'schedule',{query:'Casey',round:'',day:'2026-11-14',court:'2'})
  expect(output).toContain('data-competition-schedule-match="r1-m2"');expect(output).toContain('1 of 2 matches');expect(output).toContain('Court 2');expect(output).not.toContain('data-competition-schedule-match="r2-m1"');expect(JSON.stringify(d)).toBe(before)
 })
})
