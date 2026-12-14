import {describe,expect,it} from 'vitest'
import {nativeTournamentDraw} from '../native-tournament-draw'
import type {TournamentMatch} from '../native-tournaments-contract'
import {knockoutMatchConnections,tournamentKnockoutFocusHtml,tournamentKnockoutMatchRenderer} from '../../mobile/src/tournament-knockout-draw'
import {tournamentDetailHtml} from '../../mobile/src/tournaments-view'
import {tournamentSnapshot} from '../../tests/fixtures/native-tournaments'

const names=['Alex Ace','Casey Court','Jordan Serve','Morgan Spin','Taylor Net','Drew Return','Riley Rally','Sam Volley']
function draw(entrants=names){
 return nativeTournamentDraw({format:'single_elimination',entrants,results:{'r1-m1':{winner:entrants[0],score:'6-4, 6-3'},'r1-m2':{winner:entrants[6],score:'',outcome:'walkover'}},schedule:{'r2-m1':{date:'2026-12-20',time:'10:00',court:'2'}}})
}
const byId=(matches:TournamentMatch[],id:string)=>matches.find(match=>match.id===id)!
describe('published knockout connections',()=>{
 it('connects actual feeder matches to the resolved sides and the next published round',()=>{
  const {matches}=draw(),semi=byId(matches,'r2-m1')
  expect(semi.a).toBe('Alex Ace');expect(semi.b).toBe('Riley Rally')
  const path=knockoutMatchConnections(semi,matches)
  expect(path.feeders.map(row=>[row.side,row.match.id,row.match.winner])).toEqual([['a','r1-m1','Alex Ace'],['b','r1-m2','Riley Rally']])
  expect(path.next?.match.id).toBe('r3-m1');expect(path.next?.side).toBe('a')
  expect(byId(matches,'r3-m1').winner).toBe('')
 })
 it.each([2,3,4,5,8,16,64])('retains every published playable match in a %i-entry field without fabricating bye matches',count=>{
  const entrants=Array.from({length:count},(_,i)=>'Player '+(i+1)),{matches}=nativeTournamentDraw({format:'single_elimination',entrants,results:{},schedule:{}})
  expect(matches).toHaveLength(count-1)
  const render=tournamentKnockoutMatchRenderer(matches,'')
  const markup=matches.map(render).join('')
  expect(markup.match(/data-competition-draw-match=/g)).toHaveLength(count-1)
  expect(markup).not.toContain('>Bye<')
  for(const match of matches){const path=knockoutMatchConnections(match,matches);expect(path.feeders.every(source=>matches.includes(source.match))).toBe(true);if(path.next)expect(matches).toContain(path.next.match)}
 })
 it('keeps the published bye recipient while showing only the one actual feeder',()=>{
  const {matches}=nativeTournamentDraw({format:'single_elimination',entrants:['A','B','C'],results:{},schedule:{}}),final=byId(matches,'r2-m1')
  expect(final.a).toBe('A');expect(knockoutMatchConnections(final,matches).feeders.map(row=>[row.side,row.match.id])).toEqual([['b','r1-m2']])
 })
 it('does not infer a connection from a shared name, stale winner, wrong side, or noncanonical match id',()=>{
  const {matches}=draw(),first=byId(matches,'r1-m1'),semi=byId(matches,'r2-m1')
  for(const changed of [{...semi,a:'Sam Volley'},{...semi,a:'Winner R1.1'},{...semi,id:'p-r2-m1'},{...semi,round:3}]){
   const rows=matches.map(match=>match.id===semi.id?changed:match)
   expect(knockoutMatchConnections(first,rows).next).toBeNull()
  }
  expect(knockoutMatchConnections({...first,id:'r99-m1',round:99},matches)).toEqual({feeders:[],next:null})
 })
 it('keeps filtered cards connected to the complete published draw',()=>{
  const d=tournamentSnapshot('event-one','division-one').detail!;Object.assign(d.active!,{format:'single_elimination'});Object.assign(d,draw())
  const markup=tournamentDetailHtml(d,'draw',{query:'Riley',round:'Round 2',day:'',court:''})
  expect(markup.match(/data-competition-draw-match=/g)).toHaveLength(1)
  expect(markup).toContain('data-bracket-feeder="r1-m1"');expect(markup).toContain('data-bracket-feeder="r1-m2"');expect(markup).toContain('data-bracket-next="r3-m1"')
  expect(markup).toContain('2 of 7 recorded')
 })
 it('makes only verified neighboring matches actionable and binds each link to its source',()=>{
  const {matches}=draw(),output=tournamentKnockoutMatchRenderer(matches,'')(byId(matches,'r2-m1'))
  for(const target of ['r1-m1','r1-m2','r3-m1'])expect(output).toContain(`data-bracket-jump-source="r2-m1" data-bracket-jump-target="${target}"`)
  expect(output).not.toContain('data-bracket-jump-target="r1-m3"');expect(output).toContain('aria-label="Open Final · Match 1: Winner R2.1 vs Winner R2.2"')
 })
 it('opens the exact linked match outside retained filters without changing the published draw',()=>{
  const d=tournamentSnapshot('event-one','division-one').detail!;d.active!.format='single_elimination';Object.assign(d,draw());const saved=structuredClone(d)
  const output=tournamentDetailHtml(d,'draw',{query:'Alex',round:'Round 2',day:'',court:''},undefined,'r3-m1')
  expect(output.match(/data-competition-draw-match=/g)).toHaveLength(1);expect(output).toContain('data-bracket-focused="r3-m1"');expect(output).toContain('Final · Match 1')
  expect(output).not.toContain('tournament-match-filters');expect(output).toContain('Return to draw');expect(d).toEqual(saved)
 })
 it('withholds removed, unavailable and changed-format targets while retaining a clear route back',()=>{
  const d=tournamentSnapshot('event-one','division-one').detail!;d.active!.format='single_elimination';Object.assign(d,draw())
  for(const changed of [{...d,matches:[]},{...d,drawNotice:'The draw is unavailable.'},{...d,active:{...d.active!,format:'round_robin'}}]){
   const output=tournamentKnockoutFocusHtml(changed,'r2-m1');expect(output).toContain('Match unavailable');expect(output).toContain('Return to draw');expect(output).not.toContain('data-competition-draw-match=');expect(output).not.toContain('Alex Ace');expect(output).not.toContain('data-bracket-jump-target=')
  }
 })
 it('shows saved results and actual court calls without inventing scores or live status',()=>{
  const {matches}=draw(),render=tournamentKnockoutMatchRenderer(matches,'America/Chicago')
  const walkover=render(byId(matches,'r1-m2'))
  expect(walkover).toContain('>Walkover</p>');expect(walkover).not.toContain('>6-0');expect(walkover).toContain('data-bracket-winner="true"')
  expect(render(byId(matches,'r3-m1'))).toContain('Waiting for earlier match')
  expect(render(byId(matches,'r2-m1'))).toContain('>Scheduled</span>')
  expect(render({...byId(matches,'r2-m1'),courtStatus:'on_court'})).toContain('>On court</span>')
  expect(render({...byId(matches,'r2-m1'),date:'',time:'',court:''})).toContain('Awaiting schedule')
  expect(render({...byId(matches,'r2-m1'),date:'2026-02-30',courtStatus:'on_court'})).toContain('Awaiting schedule')
  expect(render({...byId(matches,'r2-m1'),time:'25:99'})).toContain('Awaiting schedule')
  expect(render({...byId(matches,'r2-m1'),ready:false,courtStatus:'on_court'})).toContain('Waiting for earlier match')
 })
 it('escapes entrant names and retains the original saved score order',()=>{
  const {matches}=draw(),render=tournamentKnockoutMatchRenderer(matches,''),source=byId(matches,'r1-m1')
  const output=render({...source,a:'<img src=x>',winner:'<img src=x>',score:'4-6, 6-2, [10-8]'})
  expect(output).not.toContain('<img');expect(output).toContain('&lt;img src=x&gt;');expect(output).toContain('4-6, 6-2, [10-8]');expect(output).toContain('Time zone not published')
  expect(source.score).toBe('6-4, 6-3')
 })
 it.each(['round_robin','group_playoffs'])('preserves %s draw presentation without assigning knockout relationships',format=>{
  const d=tournamentSnapshot('event-one','division-one').detail!;d.active!.format=format
  const output=tournamentDetailHtml(d,'draw')
  expect(output).not.toContain('data-bracket-jump-');expect(output).not.toContain('data-bracket-next=');expect(output).not.toContain('data-bracket-feeder=');expect(output).toContain('data-competition-draw-match="r1-m2"');expect(output).toContain('data-bracket-details=')
 })
})
