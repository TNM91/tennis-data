import {describe,expect,it} from 'vitest'
import {dailyActivities} from '../../mobile/src/daily-focus'
import {labPriorities,labTeamFixtures,nextLabTeamChange} from '../../mobile/src/lab-priorities'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'

const now=new Date('2026-12-18T20:00:00Z')
function slot(id:string, changes:Partial<CalendarOccurrence>={}):CalendarOccurrence{
 return {key:id,id,source:'team',kind:'match',date:'2026-12-18',time:'19:00',timeZone:'America/Chicago',
  title:id,location:'',detail:'',recurring:false,readiness:'In',...changes}
}
const plan=(items:CalendarOccurrence[],matches:string[]=[])=>labPriorities(items,now,new Set(matches))

describe('My Lab court priorities',()=>{
 it('uses the earliest serve or local midnight, even when the clocks change',()=>{
  const team=(roomId:string,timeZone:string,time='')=>({roomId,revision:roomId,
   scope:{teamName:roomId,leagueName:'City',flight:'4.0'},
   match:{opponent:'Spinners',date:'2027-03-14',time,facility:'Park',timeZone}})
  const chicago=team('midwest','America/Chicago','09:00')
  const untimed=team('east','America/New_York')
  const next=(at:string,teamMatches=[chicago,untimed])=>{
   const date=new Date(at)
   return nextLabTeamChange(labTeamFixtures({teamMatches},date),date)
  }
  expect(next('2027-03-14T05:10:00Z')).toBe(Date.parse('2027-03-14T06:00:00Z'))
  expect(next('2027-03-14T06:10:00Z')).toBe(Date.parse('2027-03-14T13:00:00Z'))
  expect(next('2027-03-14T13:00:00Z')).toBe(Date.parse('2027-03-14T14:00:00.001Z'))
  expect(next('2027-03-14T14:00:00Z')).toBe(Date.parse('2027-03-14T14:00:00.001Z'))
  expect(next('2027-03-14T14:00:00.001Z')).toBe(Date.parse('2027-03-15T04:00:00Z'))
  expect(next('2027-03-15T04:00:00Z')).toBe(Date.parse('2027-03-15T05:00:00Z'))
  expect(next('2027-03-15T05:00:00Z')).toBeUndefined()
 })
 it('keeps the right room through first serve and removes it at venue midnight',()=>{
  const fixture=(roomId:string,date:string,time:string)=>({roomId,revision:roomId,scope:{teamName:roomId,leagueName:'City',flight:'4.0'},
   match:{opponent:'Spinners',date,time,facility:'Park',timeZone:'America/Chicago'}})
  const game=fixture('court','2026-12-18','18:00')
  const next=fixture('next','2026-12-19','09:00')
  const unknown=fixture('tbd','2026-12-18','')
  const week={teamMatches:[next,unknown,game]}
  const during=new Date('2026-12-19T01:00:00Z')
  expect(labTeamFixtures(week,now)[0]).toMatchObject({day:true,started:false,team:game})
  expect(labTeamFixtures(week,during).map(r=>[r.team.roomId,r.day,r.started])).toEqual([
   ['court',true,true],['tbd',true,false],['next',false,false]])
  expect(labTeamFixtures({teamMatches:[next],startedTeamMatches:[game]},during)).toEqual(labTeamFixtures({teamMatches:[game,next]},during))
  expect(labTeamFixtures(week,new Date('2026-12-19T06:00:00Z')).map(r=>r.team.roomId)).toEqual(['next'])
 })
 it('keeps untimed future fixtures after a late court and before the following morning in the venue zone',()=>{
  const tbd=slot('tbd',{date:'2026-12-19',time:'',timeZone:'America/Los_Angeles'})
  const late=slot('late',{...tbd,key:'late',id:'late',time:'23:59'})
  const morning=slot('morning',{...tbd,key:'morning',id:'morning',date:'2026-12-20',time:'00:01'})
  const entries=[morning,tbd,late]
  const teamMatches=entries.map(({id,date,time})=>({roomId:id,revision:id,scope:{teamName:id,leagueName:'City',flight:'4.0'},
   match:{opponent:'Spinners',date,time,facility:'Park',timeZone:'America/Los_Angeles'}}))
  expect(labTeamFixtures({teamMatches},now).map(row=>row.team.roomId)).toEqual(['late','tbd','morning'])
  expect(plan(entries).lead).toBe(late)
 })
 it('surfaces a reply on an open day while keeping the earlier booking accessible',()=>{
  const booking=slot('practice',{date:'2026-12-19',kind:'practice'})
  const invite=slot('away',{date:'2026-12-20',readiness:'No reply yet'})
  const second=slot('home',{date:'2026-12-21',readiness:'No reply yet'})
  expect(plan([second,booking,invite])).toMatchObject({lead:invite,preview:booking,extras:[second],openDay:false})
  const accepted={...invite,readiness:'In'}
  expect(plan([accepted,booking])).toMatchObject({lead:booking,preview:accepted,pending:[],extras:[],openDay:true})
  expect(plan([invite,booking,slot('today')]).lead?.id).toBe('today')
 })
 it('orders actual court starts across venues, with an untimed event last',()=>{
  const east=slot('east',{time:'17:00',timeZone:'America/New_York'})
  const west=slot('west',{time:'16:00',timeZone:'America/Los_Angeles'})
  const tbd=slot('tbd',{time:''})
  expect(plan([west,tbd,east]).day).toEqual([east,west,tbd])
  expect(dailyActivities([west,tbd,east])).toEqual([east,west,tbd])
 })
 it('keeps the first court and a different reply visible without repeating them',()=>{
  const first=slot('first',{kind:'practice',readiness:'No reply yet'})
  const second=slot('second',{source:'competition',kind:'league',time:'19:30',matchNeedsReply:true,readiness:'Schedule changed · Reply again'})
  const later=slot('later',{date:'2026-12-19',readiness:'No reply yet'})
  expect(plan([later,second,first])).toMatchObject({lead:first,preview:second,pending:[first,second,later],extras:[later],openDay:false})
  expect(plan([first]).preview).toBeUndefined()
  expect(plan([later]).openDay).toBe(false)
 })
 it('does not suggest warm-ups for declined or unanswered matches',()=>{
  const out=['Out','Out · Captain-confirmed','Can’t play'].map(readiness=>slot(readiness,{readiness}))
  expect(plan(out)).toMatchObject({day:[],openDay:true})
  expect(plan(out).lead).toBeUndefined()
  expect(dailyActivities([...out,slot('maybe',{readiness:'Maybe'}),slot('reply',{readiness:'No reply yet'})])).toEqual([])
 })
 it('prioritizes a booked court over a waitlist and previews a real match ahead of a league entry',()=>{
  const wait=slot('wait',{time:'16:00',kind:'practice',readiness:'Waitlist'})
  const practice=slot('practice',{kind:'practice'})
  const entry=slot('entry',{source:'competition',kind:'league',date:'2026-12-19',readiness:'Available'})
  const match=slot('match',{...entry,id:'match',key:'match',title:'match',date:'2026-12-20'})
  expect(plan([entry,match,practice,wait],['match'])).toMatchObject({lead:practice,preview:match,extras:[wait]})
  expect(plan([practice,entry]).preview).toBeUndefined()
  expect(plan([match],['match'])).toMatchObject({lead:match,openDay:true})
 })
})
