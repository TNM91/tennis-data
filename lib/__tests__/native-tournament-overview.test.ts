import {describe,it,expect} from 'vitest'
import {tournamentOverviewFromRaw,readTournamentOverview} from '../native-tournament-overview'
import {tournamentAttention} from '../native-tournament-attention'
const owner='10000000-0000-4000-8000-000000000001',event='10000000-0000-4000-8000-000000000002'
const id=(i:number)=>'tiq-native-division-10000000-0000-4000-8000-'+String(i).padStart(12,'0')
const raw=()=>({revision:'1'.repeat(32),receipt:null,plan:{id:'tiq-native-event-'+event,name:'City Open',date:'2099-06-06',zone:'America/Chicago',revision:'1'.repeat(32),
 divisions:[1,2,3].map(i=>({id:id(i),name:'Division '+i,status:i===3?'open':'scheduled',format:'round_robin',entrants:['Player '+i+' A','Player '+i+' B'],pending:0,results:{},schedule:{'r1-m1':{date:'2099-06-06',time:'10:00',court:String(i)}}}))},
 arrivals:[1,2].flatMap(i=>[' A',' B'].map(s=>({division:id(i),name:'Player '+i+s,checkedIn:true}))),
 calls:[{division:id(2),match:'r1-m1',a:'Player 2 A',b:'Player 2 B',slot:'2099-06-06|10:00|2',status:'on_court',version:'v1'}],
 entries:[{id:owner,entryId:null,division:id(1),one:'Player 1 A',two:'',name:'Player 1 A',status:'confirmed',note:'Private eligibility note',version:'v1',paired:false}]})
describe('all-division tournament overview',()=>{
 it('projects all divisions from one consistent snapshot with qualified match identity and no entry notes',()=>{
  const overview=tournamentOverviewFromRaw(raw(),owner,event)
  expect(overview.divisions.map(d=>d.matches[0]?.phase)).toEqual(['ready','on_court',undefined])
  expect(overview.divisions.map(d=>d.id)).toEqual([1,2,3].map(id))
  expect(overview.divisions[0].matches[0].id).toBe(overview.divisions[1].matches[0].id)
  expect(overview.divisions[2].status).toBe('open')
  expect(JSON.stringify(overview)).not.toContain('Private eligibility note')
  expect(readTournamentOverview(overview,owner,event)).toEqual(overview)
 })
 it('ignores a stale call after rescheduling and names missing check-ins without inventing readiness',()=>{
  const value=raw();value.calls[0].slot='2099-06-06|09:00|2';value.arrivals=[]
  const overview=tournamentOverviewFromRaw(value,owner,event)
  expect(overview.divisions[1].matches[0]).toMatchObject({phase:'waiting',missing:['Check-in needed: Player 2 A','Check-in needed: Player 2 B']})
 })
 it('rejects another owner, duplicate divisions and partial or contradictory match state',()=>{
  const overview=tournamentOverviewFromRaw(raw(),owner,event)
  expect(()=>readTournamentOverview(overview,'another',event)).toThrow()
  expect(()=>readTournamentOverview({...overview,divisions:[overview.divisions[0],overview.divisions[0]]},owner,event)).toThrow()
  const changed=structuredClone(overview);changed.divisions[0].matches[0].winner='Player 1 A'
  expect(()=>readTournamentOverview(changed,owner,event)).toThrow()
  expect(()=>readTournamentOverview({...overview,divisions:[]},owner,event)).toThrow()
 })
 it('prioritizes entry review, draws, missing schedules and check-in across divisions without leaking entry records',()=>{
  const value=raw();value.plan.divisions[0].pending=2;value.plan.divisions[1].pending=1;value.arrivals=[];value.calls=[];value.plan.divisions[1].schedule['r1-m1']={date:'',time:'',court:''}
  const overview=tournamentOverviewFromRaw(value,owner,event),items=tournamentAttention(readTournamentOverview(overview,owner,event))
  expect(items.map(item=>item.target.kind)).toEqual(['entries','entries','draw','schedule','check-in'])
  expect(items[0]).toMatchObject({label:'Review 2 pending entries',target:{division:id(1),revision:'1'.repeat(32)}})
  expect(items[3].target).toMatchObject({division:id(2),match:'r1-m1'})
  expect(items[4].target).toMatchObject({division:id(1),match:'r1-m1'})
  expect(new Set(items.map(item=>item.key)).size).toBe(items.length)
  expect(JSON.stringify(items)).not.toContain('Private eligibility note')
 })
 it('does not flag called, on-court, finished or unpublished matches for schedule or check-in actions',()=>{
  const overview=tournamentOverviewFromRaw(raw(),owner,event)
  for(const phase of ['called','on_court','finished'] as const){const copy=structuredClone(overview);copy.divisions[0].matches[0].phase=phase;copy.divisions[0].matches[0].date='';copy.divisions[0].matches[0].missing=['Check-in needed: Player 1 A'];expect(tournamentAttention(copy).map(item=>item.target.kind)).toEqual(['draw'])}
  const completed=structuredClone(overview);completed.divisions.forEach(d=>{d.status='completed';d.notice='';d.matches.forEach(m=>{m.phase='waiting';m.date='';m.missing=['Check-in needed: '+m.a]})});expect(tournamentAttention(completed)).toEqual([])
 })
 it('keeps older overview responses usable without treating unknown pending entries as zero and rejects invalid counts',()=>{
  const overview=tournamentOverviewFromRaw(raw(),owner,event)
  const older={...overview,divisions:overview.divisions.map(d=>({...d,pendingEntries:undefined}))}
  expect(readTournamentOverview(older,owner,event).divisions.every(d=>d.pendingEntries===null)).toBe(true)
  for(const value of [-1,.5,'1',Number.MAX_SAFE_INTEGER+1])expect(()=>readTournamentOverview({...overview,divisions:[{...overview.divisions[0],pendingEntries:value}]},owner,event)).toThrow('Entry count unavailable')
 })
})
