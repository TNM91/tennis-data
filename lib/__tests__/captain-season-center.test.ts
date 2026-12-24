import {describe,it,expect} from 'vitest'
import {readSeasonDesk,type SeasonDesk} from '../team-season-hub'
import {locationChange,needsVenue,prepareDate,rosterGroups,seasonReadiness,singlesOptions} from '../../mobile/src/season-prep'

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const desk:SeasonDesk={
 rows:[{id:id(80),choice:null,counts:null,match:{date:'2099-05-01',opponent:'Aces',timeZone:'America/Chicago',time:'16:00',facility:'Tennis Park'}}],
 contacts:['M. Lee','Rios María','K Morgan'].map((player,i)=>({id:id(50+i),player,memberId:i===2?id(4):null,hasEmail:false,invited:i>0})),
 members:['Marie Lee','Mira Lee','María Ríos','Sky Brown','K Morgan','Robin Lane','CJ Hall'].map((name,i)=>({name,id:id(i)})),
 replies:(['in','in','maybe','in','out','in'] as const).map((choice,i)=>({matchId:id(80),memberId:id(i),choice})),
}
describe('Captain center',()=>{
 it('counts only eligible players and separates a captain’s own reply from reminders',()=>{
  const now=new Date('2099-05-01T20:30:00Z')
  const stale={...desk.rows[0],id:id(81),match:{...desk.rows[0].match,time:'14:00'}}
  const next={...desk.rows[0],id:id(82),match:{...desk.rows[0].match,date:'2099-05-04',facility:'Court 3'}}
  const ready=seasonReadiness({...desk,rows:[next,stale,...desk.rows]},id(6),now)
  expect(ready.dates.map(d=>d.row.id)).toEqual([id(80),id(82)])
  expect(ready.dates[0]).toMatchObject({ownReplyNeeded:true,awaiting:[],needsVenue:false})
  expect(ready.dates[0].available.map(m=>m.id).sort()).toEqual([id(0),id(1),id(3),id(5)])
  expect(ready.dates[0].maybe.map(m=>m.id)).toEqual([id(2)])
  expect(ready.dates[1].awaiting).toHaveLength(6)
  expect(ready.dates[1].needsVenue).toBe(true)
  expect(ready.groups.invited.map(c=>c.player)).toEqual(['Rios María'])
  expect(ready.groups.joined.map(c=>c.player)).toEqual(['K Morgan'])
 })
 it('recognizes incomplete venues and updates only the reviewed match location',()=>{
  for(const text of ['','TBD · Court 2','Court 4','Courts 2-4','To be announced','N/A','Home','—'])expect(needsVenue(text)).toBe(true)
  for(const text of ['Vetta West','Court House Tennis Club','Central Park · Court 6'])expect(needsVenue(text)).toBe(false)
  const row=desk.rows[0]
  expect(locationChange(row,'TBA',true)).toBeNull()
  expect(locationChange(row,row.match.facility,false)).toBeNull()
  expect(locationChange(row,' City Club · Court 3 ',false)).toEqual({confirmed:true,notify:false,players:[],
   fixtures:[{id:row.id,expected:row.match,match:{...row.match,facility:'City Club · Court 3'}}]})
 })
 it('suggests ambiguous names without pretending they joined or offering already connected members',()=>{
  const groups=rosterGroups(readSeasonDesk(desk))
  expect(groups.suggestions(groups.unsent[0]).map(m=>m.name)).toEqual(['Marie Lee','Mira Lee'])
  expect(groups.suggestions(groups.invited[0]).map(m=>m.name)).toEqual(['María Ríos'])
  expect(groups.joined).toHaveLength(1)
  expect(groups.available.map(m=>m.id)).not.toContain(id(4))
  expect(()=>readSeasonDesk({...desk,contacts:[...desk.contacts,{...desk.contacts[2],id:id(57)}]})).toThrow()
 })
 it('only suggests available partners, holds out reserves and never uses a player twice',()=>{
  const history={starts:new Map([[id(1),3]]),pairs:[[0,2],[0,3],[0,1]].map(p=>({ids:p.map(id),played:4,wins:3}))}
  const plan=prepareDate(desk,id(80),3,1,history)
  expect(plan.courts.map(c=>c.players.map(p=>p.id))).toEqual([[id(5)],[id(0),id(3)]])
  expect(plan.courts[1].record).toBe('3W · 1L')
  expect(plan.bench.map(m=>m.id)).toEqual([id(1)])
  expect(plan.awaiting.map(m=>m.id)).toEqual([id(6)])
  expect(plan.maybe.map(m=>m.id)).toEqual([id(2)])
  expect(prepareDate(desk,id(80),6,2).short).toBe(2)
  expect(singlesOptions(59)).toEqual([1])
  expect(singlesOptions(4)).toEqual([0,2,4])
  expect(()=>prepareDate(desk,id(80),4,1)).toThrow()
 })
})
