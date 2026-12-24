import { describe, expect, it } from 'vitest'
import { seasonPlan, suggestCourts, type ImportRow, type SetupSnapshot } from '../../mobile/src/season-plan'
import { readSeasonSetup } from '../captain-season-setup'
import { checkCaptainRows } from '../../mobile/src/captain-import'

const zone='America/Chicago',now=new Date('2030-01-01T17:00Z')
const empty:SetupSnapshot={roster:{contacts:[],joined:[]},season:[]}
const id='00000000-0000-4000-8000-000000000001'
const secondId='00000000-0000-4000-8000-000000000002'
const match={date:'2030-03-08',time:'17:00',opponent:'West',facility:'Park',side:'home' as const,timeZone:zone}
const scheduled={id,match,choice:null,counts:[2,1,0]}
const row=(data:Record<string,string>,options:Partial<ImportRow>={}):ImportRow=>({data,errors:[],number:1,...options})
const game=(date:string,options:Partial<ImportRow>={})=>row({date,time:'17:00',opponent:'West',venue:'Park'},options)
const plan=(snapshot:SetupSnapshot,players:ImportRow[],games:ImportRow[])=>seasonPlan(snapshot,'Aces',players,games,zone,now)
describe('Smart season setup',()=>{
 it('fills missing information on a reviewed exact match without replacing existing details',()=>{
  const roster={joined:[],contacts:[{id,player:'Jordan Hill',role:'Singles',email:'',phone:'555-0102'}]}
  const player=row({player:'Jordan Hill',phone:'5550102',email:'jordan@example.org'})
  expect(plan({roster,season:[]},[player],[])).toMatchObject({problems:1,players:[],fills:[]})
  const result=plan({roster,season:[]},[{...player,approved:true}],[])
  expect(result.fills).toEqual([{id,player:'Jordan Hill',email:'jordan@example.org',phone:''}])
  expect(result.players).toEqual([])
  const change={players:[],fixtures:[],notify:false,confirmed:true,fills:result.fills}
  expect(readSeasonSetup(change)).toEqual(change)
  for(const patch of [{email:'bad'},{role:'Coach'},{id:'x'},{email:''}]){
   expect(readSeasonSetup({...change,fills:[{...result.fills[0],...patch}]})).toBeNull()
  }
  expect(readSeasonSetup({...change,fills:[...result.fills,...result.fills]})).toBeNull()
  checkCaptainRows([player],{kind:'roster',roster},'Aces',zone)
  expect(player.fill).toEqual(result.fills[0])
  player.data.phone='555-0120'
  checkCaptainRows([player],{kind:'roster',roster},'Aces',zone)
  expect(player.fill).toBeUndefined()
  expect(player.errors.length).toBeGreaterThan(0)
 })
 it('keeps name, contact and roster conflicts private and never links accounts by approximation',()=>{
  const roster={joined:['Alex Lee'],contacts:[{player:'Sam Green',id,role:'',email:'sam@example.org',phone:'5551234567'}]}
  const players=[
   row({player:'Alex   Lee'}),row({player:'Lee, Alex'}),row({player:'A. Lee'}),
   row({player:'Pat Hill',phone:'+1 (555) 123-4567'}),row({player:'Pat Hill',email:'SAM@example.org'}),
   row({player:'Sam Green',email:'other@example.org'}),row({player:'Ivy West'}),row({player:'Ivy West'}),
   row({player:'Terry Cole',team:'Other'}),row({player:'Ivy West'},{skip:true}),
  ]
  const result=plan({...empty,roster},players,[])
  expect(result.cards.map(c=>c.state)).toEqual(['saved','possible','possible','possible','duplicate','duplicate','new','duplicate','fix','skipped'])
  expect(result.players).toEqual([{player:'Ivy West',email:'',phone:'',role:''}])
  expect(plan({...empty,roster},[{...players[3],resolve:'new'}],[]).players[0].player).toBe('Pat Hill')
 })
 it('reserves repeat opponents, excludes history and protects the active fixture',()=>{
  const second={...scheduled,id:secondId,match:{...match,date:'2030-04-08'}}
  const snapshot={...empty,season:[scheduled,second],live:{...match,date:'2030-02-10'}}
  const rows=[game('2029-12-30'),game('2030-02-10'),game('2030-03-15'),game(second.match.date)]
  const first=plan(snapshot,[],rows)
  expect(first.games.map(g=>g.state)).toEqual(['past','held','link','same'])
  expect(first.games[2].candidates).toEqual([scheduled])
  expect(first.edits).toHaveLength(0)
  rows[2].resolve=id
  expect(plan(snapshot,[],rows).games[2].state).toBe('change')
  rows[2].approved=true
  const {edits,missing}=plan(snapshot,[],rows)
  expect(missing).toEqual([])
  expect(edits).toEqual([{id,expected:match,match:{...match,date:'2030-03-15'}}])
  expect(readSeasonSetup({players:[],confirmed:true,notify:true,fixtures:edits})).toBeTruthy()
  rows[2].resolve='new'
  const rematch=plan(snapshot,[],rows)
  expect(rematch.edits[0].id).toBeNull()
  expect(rematch.missing).toEqual([scheduled])
 })
 it('never publishes a cancelled or postponed match or bye, including quick add',()=>{
  for(const status of ['Cancelled','CANCELED','Rain out','PPD','Postponed until May','Bye']){
   const item=game(match.date)
   item.data.status=status
   const result=plan({...empty,season:[scheduled]},[],[item])
   expect(result.games[0].state).toBe('notice')
   expect(result.reviewDates).toEqual([scheduled])
   expect(result.edits).toEqual([])
   checkCaptainRows([item],{kind:'schedule',dates:[]},'Aces',zone,now)
   expect(item.errors.join(' ')).toContain('skip this row')
  }
  expect(plan(empty,[],[row({...game(match.date).data,opponent:'BYE'})]).edits).toHaveLength(0)
  expect(plan(empty,[],[row({...game(match.date).data,status:'Rescheduled'})]).edits).toHaveLength(1)
 })
 it('separates omitted dates from unresolved moves, skipped rows, protected matches and history',()=>{
  const other={...scheduled,id:secondId,match:{...match,opponent:'East',date:'2030-04-06'}}
  const snapshot={...empty,season:[scheduled,other]}
  const moved=game('2030-03-20')
  expect(plan(snapshot,[],[moved]).reviewDates).toEqual([other])
  expect(plan(snapshot,[],[moved,row({...other.match},{skip:true})]).reviewDates).toEqual([])
  expect(plan(snapshot,[],[]).reviewDates).toEqual([])
  expect(plan(snapshot,[],[game(match.date,{skip:true})]).reviewDates).toEqual([])
  const protectedMatch=plan({...snapshot,live:match},[],[moved])
  expect(protectedMatch.games[0].state).toBe('link')
  expect(protectedMatch.games[0].candidates).toEqual([])
  expect(protectedMatch.edits).toEqual([])
  expect(plan({...snapshot,live:match},[],[{...moved,resolve:'new'}]).edits[0].id).toBeNull()
  expect(seasonPlan(snapshot,'Aces',[],[moved],zone,new Date('2030-03-15')).reviewDates).toEqual([other])
 })
 it('blocks conflicting statuses in either order until the captain excludes one',()=>{
  const cancelled=row({...game(match.date).data,status:'Cancelled'})
  const scheduledRow=game(match.date)
  for(const rows of [[scheduledRow,cancelled],[cancelled,scheduledRow]]){
   expect(plan(empty,[],rows)).toMatchObject({problems:1,edits:[]})
  }
  expect(plan(empty,[],[scheduledRow,{...cancelled,skip:true}]).edits).toHaveLength(1)
  expect(plan(empty,[],[{...scheduledRow,skip:true},cancelled]).edits).toHaveLength(0)
 })
 it('reuses the original id when an old date is marked cancelled and a move is approved',()=>{
  const cancelled=row({date:match.date,opponent:'West',status:'Cancelled'},{errors:['Set a start time']})
  const moved=game('2030-03-15',{resolve:id,approved:true})
  const result=plan({...empty,season:[scheduled]},[row({player:'Sam Green'})],[cancelled,moved])
  expect(result.problems).toBe(0)
  expect(result.edits).toEqual([{id,expected:match,match:{...match,date:'2030-03-15'}}])
  expect(result.reviewDates).toEqual([])
  expect(result.players.map(p=>p.player)).toEqual(['Sam Green'])
 })
 it('blocks occupied dates, invalid local times and ambiguous stale targets',()=>{
  const snapshot={...empty,season:[scheduled]}
  const result=plan(snapshot,[],[
   row({date:match.date,time:match.time,opponent:'East',venue:'Park'}),
   row({date:'2030-03-10',time:'02:30',opponent:'East',venue:'Park'}),
   game('2030-03-12',{resolve:secondId,approved:true}),
  ])
  expect(result.problems).toBe(3)
  expect(result.edits).toEqual([])
 })
 it('suggests a directory venue only when recognizable and leaves unknown locations alone',()=>{
  expect(suggestCourts('Vetta West Tennis Club')[0]?.address).toContain('Harvestowne')
  expect(suggestCourts('Tennis Club')).toEqual([])
  expect(suggestCourts('Imaginary Venue')).toEqual([])
 })
})
