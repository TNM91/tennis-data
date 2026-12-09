import {describe,it,expect} from 'vitest'
import {tournamentOverviewFromRaw,readTournamentOverview} from '../native-tournament-overview'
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
})
