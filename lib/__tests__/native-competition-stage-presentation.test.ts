import {describe,it,expect} from 'vitest'
import {competitionProgressHtml} from '../../mobile/src/competition-progress'
import {tournamentStageDrawHtml,tournamentStageLabel} from '../../mobile/src/tournament-stage-draw'
import {tournamentDetailHtml} from '../../mobile/src/tournaments-view'
import {tournamentStandingsHtml} from '../../mobile/src/tournament-standings-finder'
import {leagueMatchViewHtml} from '../../mobile/src/league-match-finder'
import {leagueStandingsViewHtml} from '../../mobile/src/league-list-finder'
import {nativeTournamentDraw} from '../native-tournament-draw'
import {tournamentSnapshot} from '../../tests/fixtures/native-tournaments'
import {competitionDetail} from '../../tests/fixtures/competitions-data'

const names=['Alex Ace','Casey Court','Jordan Serve','Morgan Spin','Taylor Net','Drew Return']
const groups=()=>{const d=tournamentSnapshot('event-one','division-one').detail!;d.active!.format='group_playoffs';Object.assign(d,nativeTournamentDraw({format:'group_playoffs',entrants:names,results:{},schedule:{}}));return d}

describe('published stage and match-day presentation',()=>{
 it('combines only canonical, consistently labelled group slots and keeps the unresolved playoff',()=>{
  const d=groups(),before=JSON.stringify(d),output=tournamentStageDrawHtml(d,d.matches)
  expect(d.matches.map(m=>tournamentStageLabel(m,'group_playoffs'))).toContain('Group A');expect(output).toContain('<h4>Group B</h4>');expect(output).toContain('<h4>Playoffs</h4>');expect(output).toContain('Awaiting earlier results');expect(output).not.toContain('data-bracket-jump-');expect(output).not.toContain('Qualified');expect(JSON.stringify(d)).toBe(before)
 })
 it('does not group similarly named entrants or inconsistent slot metadata',()=>{
  const match=groups().matches[0]
  for(const changed of [{id:'g17-r1-m1'},{id:'g1-r2-m1'},{round:99},{label:'Group B · Round 1'},{label:'Group A · Other round'}]){const row={...match,...changed};expect(tournamentStageLabel(row,'group_playoffs')).toBe(row.label)}
  expect(tournamentStageLabel({...match,id:'t1-r1-m1',round:11,label:'Group A tie-break · Final'},'group_playoffs')).toBe('Group A tie-break')
  expect(tournamentStageLabel({...match,id:'p-r1-m1',round:22,label:'Final'},'group_playoffs')).toBe('Final')
 })
 it('counts actual loaded results including walkovers and never generates missing pairings',()=>{
  const d=tournamentSnapshot('event-one','division-one').detail!,before=JSON.stringify(d),output=tournamentDetailHtml(d,'draw')
  expect(output).toContain('aria-label="Round-robin progress"');expect(output.match(/data-competition-draw-match=/g)).toHaveLength(d.matches.length);expect(output).toContain('value="1" max="2"');expect(output).not.toContain('data-bracket-next=');expect(output).toContain('1 result recorded');expect(JSON.stringify(d)).toBe(before)
  d.matches[1]={...d.matches[1],winner:d.matches[1].b,outcome:'walkover',score:''};expect(tournamentDetailHtml(d,'draw')).toContain('value="2" max="2"')
 })
 it('keeps division progress distinct from the filtered group count and withholds unavailable data',()=>{
  const d=tournamentSnapshot('event-one','division-one').detail!,filtered=tournamentDetailHtml(d,'draw',{query:'Jordan',round:'',day:'',court:''})
  expect(filtered).toContain('value="1" max="2"');expect(filtered).toContain('value="0" max="1"');expect(filtered.match(/data-competition-draw-match=/g)).toHaveLength(1)
  d.drawNotice='Refresh the draw';expect(tournamentDetailHtml(d,'draw')).not.toContain('competition-progress');expect(tournamentStandingsHtml(d)).not.toContain('standing-row')
 })
 it('retains exact original positions and saved equal records inside group headings',()=>{
  const d=groups();d.standings=[{...d.standings[0],name:'Same player',group:'Group A'},{...d.standings[0],name:'Same player',group:'Group B'},{...d.standings[0],name:'Other player',group:'Group A'}];const before=JSON.stringify(d),output=tournamentStandingsHtml(d)
  expect(output.match(/data-tournament-entrant="\d+"/g)).toEqual(['data-tournament-entrant="0"','data-tournament-entrant="1"','data-tournament-entrant="2"']);expect(output).toContain('Group B standings');expect(output).toContain('<li value="2">');expect(output).not.toContain('champion');expect(output).not.toContain('qualified');expect(JSON.stringify(d)).toBe(before)
 })
 it('requires complete confirmed schedule details and separates terminal fixtures from readiness',()=>{
  const d=competitionDetail(),base=d.fixtures[0];d.fixtures=[base,{...base,id:'missing',time:''},{...base,id:'proposal',status:'proposed'},{...base,id:'done',status:'completed'},{...base,id:'cancelled',status:'cancelled'},{...base,id:'postponed',status:'postponed'}]
  const before=JSON.stringify(d),output=leagueMatchViewHtml(d,'fixtures')
  expect(output).toContain('value="1" max="4"');expect(output).toContain('1 with confirmed details');expect(output).toContain('3 need details or confirmation');expect(output).toContain('1 completed');expect(output).toContain('1 cancelled');expect(output).toContain('Awaiting a new date');expect(JSON.stringify(d)).toBe(before)
  d.moreFixtures=true;expect(leagueMatchViewHtml(d,'fixtures')).toContain('Schedule shown · loaded sample');expect(leagueMatchViewHtml(d,'fixtures',{query:'missing',day:'',status:''})).not.toContain('competition-progress')
 })
 it('preserves league standings order and point values rather than decorating an inferred winner',()=>{
  const d=competitionDetail(),before=JSON.stringify(d);d.standings[1].wins=d.standings[0].wins;const output=leagueStandingsViewHtml(d,{query:'Rally',status:''});expect(output).toContain('<li value="2">');expect(output).toContain('<strong>7</strong>');expect(output).toContain('Match record');expect(output).not.toContain('Winner');d.standings[1].wins=0;expect(JSON.stringify(d)).toBe(before)
 })
 it('escapes labels and declines invalid or empty progress denominators',()=>{
  expect(competitionProgressHtml('<Group "A">',1,3)).toContain('&lt;Group &quot;A&quot;&gt;');for(const [a,b] of [[0,0],[4,3],[-1,3],[1,1.5],[NaN,3]])expect(competitionProgressHtml('Pool',a,b)).toBe('')
 })
})
