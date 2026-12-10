import {describe,it,expect} from 'vitest'
import {tournamentCourts,tournamentCourtAction,currentTournamentCourtTarget,newTournamentCourtState,canRescheduleTournamentCourt,canReturnTournamentCourtToQueue,tournamentRescheduleGuard,type TournamentCourtTarget} from '../native-tournament-courts'
import type {TournamentOverview} from '../native-tournament-overview'
import type {EventDay} from '../native-tournament-operations'

const match=(id='r1-m1',court='Court 1',time='10:00')=>({id,label:'Round 1',round:1,a:'Alex Ace',b:'Sam Serve',date:'2026-12-09',time,court,winner:'',score:'',phase:'ready' as const,missing:[]})
const snapshot=():TournamentOverview=>({owner:'owner',event:'event',name:'City Open',revision:'1'.repeat(32),zone:'America/Chicago',checkedAt:'2026-12-10T03:00:00Z',divisions:[{id:'singles',name:'Singles',status:'scheduled',notice:'',pendingEntries:0,matches:[match()]}]})
const other=(s:TournamentOverview)=>({...s.divisions[0],id:'doubles',name:'Doubles',matches:[{...match('r1-m1','01','10:30'),a:'Casey / Jordan',b:'Riley / Drew'}]})

describe('tournament court view',()=>{
 it('opens queue reviews only for the exact current active match in an unfinished division',()=>{
  const row=tournamentCourts(snapshot()).courts[0].scheduled[0],m=row.match
  const day:EventDay={owner:'owner',event:'event',revision:'1'.repeat(32),plan:{id:'event',name:'City Open',date:m.date,zone:'America/Chicago',revision:'1'.repeat(32),division:'singles',divisions:[{id:'singles',name:'Singles',format:'round_robin',status:'scheduled',entries:2,pending:0,drawNotice:''}],matches:[m]},entrants:[m.a,m.b],arrivals:[m.a,m.b].map(name=>({name,checkedIn:true})),calls:[],entries:[],receipt:null}
  for(const phase of ['called','on_court'] as const){
   row.match.phase=phase;expect(canReturnTournamentCourtToQueue(row)).toBe(true)
   day.calls=[{match:m.id,status:phase,a:m.a,b:m.b,slot:[m.date,m.time,m.court].join('|'),version:'1'}]
   const target:TournamentCourtTarget={kind:'court-match',division:'singles',revision:day.revision,match:m.id,action:'queue',expected:{a:m.a,b:m.b,date:m.date,time:m.time,court:m.court,phase},returnTo:{...newTournamentCourtState(),court:'1',scroll:0}}
   expect(currentTournamentCourtTarget(day,target)).toBe(true)
   expect(currentTournamentCourtTarget({...day,revision:'2'.repeat(32)},target)).toBe(false)
   expect(currentTournamentCourtTarget({...day,plan:{...day.plan,division:'doubles'}},target)).toBe(false)
   expect(currentTournamentCourtTarget({...day,calls:[]},target)).toBe(false)
   expect(currentTournamentCourtTarget({...day,plan:{...day.plan,matches:[{...m,time:'11:00'}]}},target)).toBe(false)
   expect(currentTournamentCourtTarget({...day,plan:{...day.plan,matches:[{...m,a:m.b,b:m.a}]}},target)).toBe(false)
   expect(currentTournamentCourtTarget({...day,plan:{...day.plan,divisions:[{...day.plan.divisions[0],status:'completed'}]}},target)).toBe(false)
  }
  for(const phase of ['ready','waiting','finished'] as const)expect(canReturnTournamentCourtToQueue({...row,match:{...m,phase}})).toBe(false)
  expect(canReturnTournamentCourtToQueue({...row,division:{...row.division,status:'completed'}})).toBe(false)
  expect(canReturnTournamentCourtToQueue({...row,match:{...m,winner:m.a}})).toBe(false)
 })
 it('offers moves for assigned queued matches even with overlaps, but not active, finished, incomplete or closed matches',()=>{
  const s=snapshot(),row=tournamentCourts(s).courts[0].scheduled[0]
  expect(canRescheduleTournamentCourt({...row,overlap:true})).toBe(true)
  for(const phase of ['called','on_court','finished'] as const)expect(canRescheduleTournamentCourt({...row,match:{...row.match,phase}})).toBe(false)
  expect(canRescheduleTournamentCourt({...row,match:{...row.match,court:''}})).toBe(false)
  expect(canRescheduleTournamentCourt({...row,division:{...row.division,status:'completed'}})).toBe(false)
 })
 it('binds a move to the exact plan, sides and assignment and confirms a lost reply without moving a newly called match',()=>{
  const m=match(),day:EventDay={owner:'owner',event:'event',revision:'2'.repeat(32),plan:{id:'event',name:'City Open',date:m.date,zone:'America/Chicago',revision:'1'.repeat(32),division:'singles',divisions:[{id:'singles',name:'Singles',format:'round_robin',status:'scheduled',entries:2,pending:0,drawNotice:''}],matches:[m]},entrants:[m.a,m.b],arrivals:[],calls:[],entries:[],receipt:null}
  const target={division:'singles',match:m.id,action:'reschedule' as const,revision:day.plan.revision,sides:[m.a,m.b] as [string,string],slot:[m.date,m.time,m.court] as [string,string,string]}
  expect(tournamentRescheduleGuard(day,target)).toBe('ready') // desk revisions can change independently of the draw
  day.calls=[{match:m.id,a:m.a,b:m.b,slot:target.slot.join('|'),status:'called',version:'1'}]
  expect(tournamentRescheduleGuard(day,target)).toBe('active')
  day.calls=[];day.plan.revision='3'.repeat(32);expect(tournamentRescheduleGuard(day,target)).toBe('stale')
  day.plan.revision=target.revision;m.a='New player';expect(tournamentRescheduleGuard(day,target)).toBe('stale');m.a=target.sides[0]
  m.court='Court 2';expect(tournamentRescheduleGuard(day,target)).toBe('stale')
  day.plan.revision='3'.repeat(32);day.calls=[{match:m.id,a:m.a,b:m.b,slot:[m.date,m.time,m.court].join('|'),status:'on_court',version:'2'}]
  expect(tournamentRescheduleGuard(day,target,{revision:target.revision,slot:{date:m.date,time:m.time,court:m.court}})).toBe('saved')
  m.winner=m.a;expect(tournamentRescheduleGuard(day,target)).toBe('closed')
 })
 it('groups court aliases across divisions, keeps division-qualified match identity and flags intersecting scheduled windows',()=>{
  const s=snapshot();s.divisions.push(other(s));const model=tournamentCourts(s)
  expect(model.date).toBe('2026-12-09');expect(model.courts).toHaveLength(1)
  const court=model.courts[0];expect(court.key).toBe('1');expect(court.scheduled.map(r=>r.key)).toEqual(['singles|r1-m1','doubles|r1-m1'])
  expect(court.scheduled.every(r=>r.overlap)).toBe(true);expect(court.attention).toBe(true);expect(tournamentCourtAction(court.scheduled[0],court)).toBe('review')
 })
 it('does not flag back-to-back slots, completed results or similarly named but distinct courts',()=>{
  const s=snapshot();s.divisions[0].matches.push(match('r1-m2','Court 1','11:00'),match('r1-m3','Court 10','10:00'),{...match('r1-m4','Court 1','10:30'),winner:'Alex Ace',score:'6-4 6-3',phase:'finished'})
  const courts=tournamentCourts(s).courts;expect(courts.map(c=>c.key)).toEqual(['1','10']);expect(courts.every(c=>!c.attention)).toBe(true);expect(courts[0].finished).toHaveLength(1)
 })
 it('keeps recorded court calls visible on another date and never turns a scheduled start into actual court activity',()=>{
  const s=snapshot();s.divisions[0].matches[0]={...match(),phase:'on_court'};s.divisions[0].matches.push({...match('r1-m2','Court 1','12:00'),date:'2026-12-10'})
  const court=tournamentCourts(s,'2026-12-10').courts[0];expect(court.active).toHaveLength(1);expect(court.scheduled).toHaveLength(1);expect(tournamentCourtAction(court.scheduled[0],court)).toBe('review');expect(tournamentCourtAction(court.active[0],court)).toBe('result')
  s.divisions[0].matches[0].phase='ready';expect(tournamentCourts(s,'2026-12-09').courts[0].active).toHaveLength(0)
 })
 it('shows multiple recorded calls without silently choosing an available court and withholds another start',()=>{
  const s=snapshot();s.divisions[0].matches[0]={...match(),phase:'called'};s.divisions[0].matches.push({...match('r1-m2','1','13:00'),phase:'on_court'})
  const court=tournamentCourts(s).courts[0];expect(court.active).toHaveLength(2);expect(court.attention).toBe(true);expect(court.active.map(r=>tournamentCourtAction(r,court))).toEqual(['result','review'])
 })
 it('includes incomplete assignments, unknown draws and completed divisions truthfully',()=>{
  const s=snapshot();s.divisions[0].matches=[match('r1-m1','',''),{...match('r1-m2'),date:'2026-02-30'}]
  s.divisions.push({...other(s),status:'open',notice:'Draw needed',matches:[]},{...other(s),id:'closed',status:'completed'})
  const model=tournamentCourts(s);expect(model.courts).toEqual([]);expect(model.incomplete).toHaveLength(2);expect(model.unpublished).toBe(1);expect(tournamentCourtAction(model.incomplete[0])).toBe('schedule')
 })
 it('uses the event time zone for the default day and retains all dates for explicit selection',()=>{
  const s=snapshot();s.divisions[0].matches.push({...match('r1-m2'),date:'2026-12-10'})
  expect(tournamentCourts(s).date).toBe('2026-12-09');expect(tournamentCourts(s,'2026-12-10').date).toBe('2026-12-10');expect(tournamentCourts(s).dates).toEqual(['2026-12-09','2026-12-10'])
 })
 it('keeps a scheduled court reserved while earlier results are needed without offering a call or check-in',()=>{
  const s=snapshot();s.divisions[0].matches[0]={...match(),a:'Winner of semifinal 1',b:'Winner of semifinal 2',ready:false,phase:'waiting',missing:['Waiting for earlier results']}
  const court=tournamentCourts(s).courts[0];expect(court.attention).toBe(true);expect(court.scheduled[0].match.missing).toEqual(['Waiting for earlier results']);expect(tournamentCourtAction(court.scheduled[0],court)).toBe('review');expect(court.active).toEqual([])
 })
 it('keeps a large shared-court schedule complete without producing a quadratic pair list',()=>{
  const s=snapshot();s.divisions.push(other(s));s.divisions.forEach((d,index)=>{d.matches=Array.from({length:500},(_,i)=>({...match(`r${Math.floor(i/99)+1}-m${i%99+1}`),a:'Player '+index+' '+i}))})
  const court=tournamentCourts(s).courts[0];expect(court.scheduled).toHaveLength(1000);expect(new Set(court.scheduled.map(r=>r.key)).size).toBe(1000);expect(court.scheduled.every(r=>r.overlap)).toBe(true)
 })
 it('opens the existing call review only for the exact current match and rejects changed sides, slot, phase and revision',()=>{
  const m=match(),day={owner:'owner',event:'event',revision:'1'.repeat(32),plan:{id:'event',name:'City Open',date:m.date,zone:'America/Chicago',revision:'1'.repeat(32),division:'singles',divisions:[{id:'singles',name:'Singles',format:'round_robin',status:'scheduled',entries:2,pending:0,drawNotice:''}],matches:[m]},entrants:[m.a,m.b],arrivals:[m.a,m.b].map(name=>({name,checkedIn:true})),calls:[],entries:[],receipt:null} satisfies EventDay
  const target:TournamentCourtTarget={kind:'court-match',division:'singles',revision:day.revision,match:m.id,action:'call',expected:{a:m.a,b:m.b,date:m.date,time:m.time,court:m.court,phase:'ready'},returnTo:{...newTournamentCourtState(),court:'1',scroll:0}}
  expect(currentTournamentCourtTarget(day,target)).toBe(true)
  for(const changed of [{...day,revision:'2'.repeat(32)},{...day,arrivals:[]},{...day,plan:{...day.plan,division:'doubles'}},{...day,plan:{...day.plan,matches:[{...m,a:m.b,b:m.a}]}},{...day,plan:{...day.plan,matches:[{...m,court:'Court 2'}]}}])expect(currentTournamentCourtTarget(changed,target)).toBe(false)
 })
})
