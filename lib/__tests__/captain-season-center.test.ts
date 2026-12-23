import {describe,it,expect} from 'vitest'
import {readSeasonDesk,type SeasonDesk} from '../team-season-hub'
import {prepareDate,rosterGroups,singlesOptions} from '../../mobile/src/season-prep'

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const desk:SeasonDesk={
 rows:[{id:id(80),choice:null,counts:null,match:{date:'2099-05-01',opponent:'Aces',timeZone:'America/Chicago',time:'16:00',facility:'Tennis Park'}}],
 contacts:['M. Lee','Rios María','K Morgan'].map((player,i)=>({id:id(50+i),player,memberId:i===2?id(4):null,hasEmail:false,invited:i>0})),
 members:['Marie Lee','Mira Lee','María Ríos','Sky Brown','K Morgan','Robin Lane','CJ Hall'].map((name,i)=>({name,id:id(i)})),
 replies:(['in','in','maybe','in','out','in'] as const).map((choice,i)=>({matchId:id(80),memberId:id(i),choice})),
}
describe('Captain center',()=>{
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
