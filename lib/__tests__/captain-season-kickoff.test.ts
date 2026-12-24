import {describe,expect,it,vi} from 'vitest'
import type {SeasonRow} from '../team-season-contract'
import type {MatchReminderSend} from '../native-team-match-reminder-contract'
import {checkKickoffDates,reviewKickoff} from '../../mobile/src/season-kickoff'
import {ReminderChanged} from '../../mobile/src/team-match-reminder-data'
import {seasonReadiness} from '../../mobile/src/season-prep'

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const members=['Captain','Already in','Sasha','Jo'].map((name,i)=>({name,id:id(i)}))
const rows:SeasonRow[]=['Aces','Falcons','Tigers','Hawks'].map((opponent,i)=>({
 id:id(50+i),match:{opponent,date:'2099-05-0'+(i+1),time:'16:30',timeZone:'America/Chicago',facility:'City Club'},choice:null,counts:null
}))
const {dates}=seasonReadiness({rows,contacts:[],members,replies:rows.map(row=>({matchId:row.id,memberId:id(1),choice:'in'}))},id(0))
const list=async()=>rows
const review=async()=>({recipients:members,alreadySent:false})
const active=()=>true

describe('Captain season kickoff',()=>{
 it('bounds lookups and rejects duplicate matches before contacting any recipients',async()=>{
  const load=vi.fn(list)
  for(const picked of [[],dates,[dates[0],dates[0]]]){
   await expect(reviewKickoff(picked,load,()=>({review,send:vi.fn()}),active)).rejects.toThrow(ReminderChanged)
  }
  expect(load).toHaveBeenCalledTimes(1)
 })
 it('only sends the intersection of eligible players and outstanding replies, and trusts the final count',async()=>{
  const send=vi.fn<(pending:MatchReminderSend)=>Promise<number>>().mockResolvedValue(1)
  const batch=await reviewKickoff(dates.slice(0,2),list,()=>({review,send}),active)
  expect(send).not.toHaveBeenCalled()
  expect(batch.snapshot()[0].selected).toEqual(members.slice(2))
  expect((await batch.send()).map(d=>d.count)).toEqual([1,1])
  await batch.send()
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0].recipientIds).toEqual([id(2),id(3)])
  expect(send.mock.calls[0][0].requestId).not.toBe(send.mock.calls[1][0].requestId)
 })
 it('skips already reminded and newly ineligible dates',async()=>{
  const send=vi.fn()
  const batch=await reviewKickoff(dates.slice(0,2),list,key=>({
   send,review:async()=>({alreadySent:key===rows[0].id,recipients:[]})
  }),active)
  expect((await batch.send()).map(x=>x.status)).toEqual(['already','empty'])
  expect(send).not.toHaveBeenCalled()
 })
 it('checks for moves and cancellations before sending or exporting a preview',async()=>{
  const send=vi.fn()
  const moved=[rows[0],{...rows[1],match:{...rows[1].match,facility:'New venue'}}]
  const batch=await reviewKickoff(dates.slice(0,2),vi.fn(list).mockResolvedValueOnce(rows).mockResolvedValue(moved),()=>({review,send}),active)
  expect((await batch.send()).map(x=>x.status)).toEqual(['changed','changed'])
  expect(send).not.toHaveBeenCalled()
  expect(()=>checkKickoffDates(rows,rows.slice(0,3))).toThrow(ReminderChanged)
  expect(()=>checkKickoffDates(rows.slice(0,2),rows,{wholeCalendar:true})).toThrow(ReminderChanged)
  const now=new Date('2099-05-01T21:30Z')
  expect(()=>checkKickoffDates(rows.slice(1),rows,{now,wholeCalendar:true})).not.toThrow()
  expect(()=>checkKickoffDates(rows,rows,{now})).toThrow(ReminderChanged)
 })
 it('reuses the same key after uncertain delivery without replaying successful dates',async()=>{
  const send=vi.fn<(pending:MatchReminderSend)=>Promise<number>>().mockResolvedValue(1).mockResolvedValueOnce(1).mockRejectedValueOnce(Error('network'))
  const batch=await reviewKickoff(dates.slice(0,3),list,()=>({review,send}),active)
  expect((await batch.send()).map(d=>d.status)).toEqual(['sent','unconfirmed','ready'])
  expect((await batch.send()).map(d=>d.status)).toEqual(['sent','sent','sent'])
  expect(send).toHaveBeenCalledTimes(4)
  expect(send.mock.calls[2][0]).toEqual(send.mock.calls[1][0])
 })
 it('stops on stale recipients and requires a fresh review',async()=>{
  const send=vi.fn().mockRejectedValueOnce(new ReminderChanged())
  const batch=await reviewKickoff(dates.slice(0,2),list,()=>({review,send}),active)
  expect((await batch.send()).map(d=>d.status)).toEqual(['changed','ready'])
  await batch.send()
  expect(send).toHaveBeenCalledTimes(1)
 })
 it('blocks double taps and stops after leaving the team',async()=>{
  let open=true
  const send=vi.fn(async()=>{open=false;return 1})
  const batch=await reviewKickoff(dates.slice(0,2),list,()=>({review,send}),()=>open)
  const first=batch.send()
  await Promise.all([expect(batch.send()).rejects.toThrow(ReminderChanged),expect(first).rejects.toThrow(ReminderChanged)])
  expect(send).toHaveBeenCalledTimes(1)
 })
})
