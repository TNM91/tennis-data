import { describe, expect, it } from 'vitest'
import { seasonPlan, suggestCourts, type ImportRow, type SetupSnapshot } from '../../mobile/src/season-plan'
import { readSeasonSetup } from '../captain-season-setup'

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
